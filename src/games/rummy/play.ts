/** Rummy with friends: collect sets and runs, lay them on the table, and be the first with empty hands. */
import * as THREE from 'three';
import { signal } from '@preact/signals';
import { all } from '../../engine/assets';
import { sfx } from '../../engine/audio';
import type { Label } from '../../engine/labels';
import { CardMesh, CARD_H, CARD_T, CARD_W, loadCards, moveCard, Pile } from '../../kit/cards';
import { Lounge } from '../../kit/lounge';
import { glide, Rack, type Nest } from '../../kit/nest';
import { freeField, rowsOf } from '../../kit/rows';
import { deeper, feltOf, type Print } from '../../kit/table';
import { rankWord } from '../../kit/words';
import { tr, two, type Two } from '../../lang';
import type { Card } from '../../rules/cards';
import { isMeld, newRummy, rumDiscard, rumDraw, rumLayOff, rumMeld, rumNext, rumRank, rumScore, same, type Rummy as Game, type RumStep } from '../../rules/rummy';
import { pref, setPref } from '../../state/save';
import type { Ctx } from '../registry';

export type Sorting = 'suit' | 'rank';
const SUIT_NAMES: Record<string, Two> = { S: ['spades', 'picas'], H: ['hearts', 'corazones'], D: ['diamonds', 'diamantes'], C: ['clubs', 'tréboles'] };
const nameOf = (c: Card) => tr(`the ${rankWord(c.rank)} of ${SUIT_NAMES[c.suit][0]}`, `${c.rank === 12 || c.rank === 11 ? 'la' : 'el'} ${rankWord(c.rank)} de ${SUIT_NAMES[c.suit][1]}`);
const TAKES: Two[] = [['I need that one!', '¡Esa me sirve!'], ['Thank you!', '¡Gracias!'], ['Just what I wanted.', 'Justo la que quería.']];
const LAYS: Two[] = [['Look at that!', '¡Miren esto!'], ['There we go.', 'Ahí va.'], ['Pretty, right?', 'Bonito, ¿verdad?']];

export class Rummy extends Lounge {
  readonly step = signal<'wait' | 'draw' | 'play'>('wait');
  /** What the chosen cards can do now. */
  readonly can = signal<{ lay: 'meld' | 'add' | null; drop: boolean }>({ lay: null, drop: false });
  readonly top = signal<Card | null>(null);
  readonly sorting = signal<Sorting>(pref<string>('rummy.sort', 'suit') as Sorting);
  protected readonly felt = { felt: deeper(feltOf('cards'), 0.7), rail: '#4a2418' };

  g: Game | null = null;
  rack!: Rack<CardMesh>;
  readonly picked = new Set<CardMesh>();
  private readonly deck = new Pile(52);
  private heap: CardMesh[] = [];
  private melds: CardMesh[][] = [];
  private offs: (() => void)[] = [];
  private left!: Label;
  private reply: ((s: RumStep[]) => void) | null = null;
  private mid = { deck: { x: 0, z: 0 }, heap: { x: 0, z: 0 }, size: 1, top: 0, from: -9 };

  constructor(ctx: Ctx) { super(ctx, 'rummy', ['moe', 'coral', 'ollie']); }

  async open() {
    const { ctx } = this, { root, scope, input } = ctx;
    await all([loadCards(), this.build()], ctx.loading);
    root.add(this.deck);
    this.left = ctx.labels.add(scope, new THREE.Vector3(), 'total small');
    this.settle();
    this.rack = new Rack<CardMesh>(scope, ctx.stage, input, { sort: true, tap: m => this.pick(m), drop: (m, at) => this.drop(m, at) });
    root.add(this.rack);
    input.tap(scope, this.deck, () => this.draw(false), { when: () => this.step.peek() === 'draw', reach: 40 });
    input.key(scope, (key, down) => {
      if (!down) return false;
      if (key === 'd') { this.draw(false); return true; }
      if (key === 't') { this.draw(true); return true; }
      if (key === 'Enter') { if (this.can.peek().lay) this.layDown(); else this.discard(); return true; }
      return false;
    });
    this.live();
    this.crew[0].host.play('wave');
    this.crew[0].host.speak(two(this.crew[0].pal.hello), undefined, 1800);
    this.phase.value = 'setup';
  }

  /** Two places for the cards in the middle. */
  protected print(g: CanvasRenderingContext2D, at: Print) {
    const m = this.places(), w = CARD_W * m.size * 1.1, h = CARD_H * m.size * 1.08;
    g.strokeStyle = 'rgba(247,212,136,.4)'; g.lineWidth = 0.014 * at.s;
    for (const p of [m.deck, m.heap]) { g.beginPath(); g.roundRect(at.x(p.x - w / 2), at.y(p.z - h / 2), w * at.s, h * at.s, 0.07 * at.s); g.stroke(); }
  }

  private places() {
    if (this.wide.peek()) return { deck: { x: -2.72, z: 0.42 }, heap: { x: -1.78, z: 0.42 }, size: 1.18, top: -0.34, from: -1.16 };
    const { safe } = this.ctx.stage, k = Math.min(1, Math.max(0, (safe.h / safe.w - 1.25) / 0.4));
    return { deck: { x: -0.5, z: 0.02 + 0.28 * k }, heap: { x: 0.5, z: 0.02 + 0.28 * k }, size: 0.88 + 0.14 * k, top: 0.55 + 0.32 * k, from: -9 };
  }

  protected settle() {
    const m = this.mid = this.places();
    this.deck.position.set(m.deck.x, 0, m.deck.z); this.deck.scale.setScalar(m.size);
    this.heap.forEach((c, i) => { c.position.set(m.heap.x, CARD_T * (i + 0.6), m.heap.z); c.scale.setScalar(m.size); });
    this.left?.to(new THREE.Vector3(m.deck.x, 0.1, m.deck.z + 0.56 * m.size));
    if (this.melds.length) void this.spread(true);
  }

  protected override names() {
    const g = this.g, on = this.phase.peek() === 'play' || this.phase.peek() === 'over';
    this.crew.forEach((r, i) => {
      const n = g && on ? g.hands[i + 1]?.length ?? 0 : -1;
      r.plate.set(n < 0 ? r.pal.name : `${r.pal.name}\n${n}`);
      r.plate.look(`seat${g && on && g.winner === i + 1 ? ' win' : g && on && g.winner === null && g.turn === i + 1 ? ' on' : ''}`);
    });
    this.left?.set(g && on ? String(g.stock.length) : '');
  }

  // ---- what the player does ----
  draw(open: boolean) {
    if (this.step.peek() !== 'draw' || (open && !this.g!.discard.length)) return;
    this.reply?.([{ do: 'draw', discard: open }]);
  }

  private pick(m: CardMesh) {
    if (this.phase.peek() !== 'play') return;
    if (this.picked.has(m)) this.picked.delete(m); else this.picked.add(m);
    sfx('pick', { vol: 0.45 });
    this.check();
  }

  private cards() { return [...this.picked].map(m => m.tag as Card); }
  /** The table meld all these cards go with. */
  private home(cs: Card[]) { return cs.length ? this.g!.melds.findIndex(m => isMeld([...m, ...cs])) : -1; }
  private mayDrop(c: Card) { const g = this.g!; return !(g.took && same(c, g.took) && g.hands[0].length > 1); }

  /** What can the chosen cards do? The answer lights up on the table and in the dock. */
  private check() {
    const g = this.g, cs = this.cards(), play = this.step.peek() === 'play' && !!g;
    const at = play ? this.home(cs) : -1, meld = play && isMeld(cs);
    this.can.value = { lay: meld ? 'meld' : at >= 0 ? 'add' : null, drop: play && cs.length === 1 && this.mayDrop(cs[0]) };
    this.rack.raise(this.picked);
    for (const m of this.rack.items) m.light(this.picked.has(m) ? (meld || at >= 0 ? 0.9 : 0.45) : 0);
    this.melds.forEach((ms, k) => { const on = play && cs.length > 0 && isMeld([...g!.melds[k], ...cs]); for (const m of ms) m.light(on ? 0.8 : 0, '#7dffd0'); });
    this.ctx.stage.dirty();
  }

  /** Lays the chosen cards down as a new meld, or adds them to one on the table. */
  layDown(at = -1) {
    if (this.step.peek() !== 'play') return;
    const cs = this.cards();
    if (at < 0 && isMeld(cs)) { this.reply?.([{ do: 'meld', cards: cs }]); return; }
    const k = at >= 0 && isMeld([...this.g!.melds[at], ...cs]) ? at : at < 0 ? this.home(cs) : -1;
    if (k >= 0) this.reply?.(this.adding(cs, k)); else if (cs.length) this.no();
  }

  /** Cards join a meld one after the other, always one that fits already. */
  private adding(cs: Card[], meld: number): RumStep[] {
    const out: RumStep[] = [], rest = [...cs], now = [...this.g!.melds[meld]];
    while (rest.length) {
      const i = rest.findIndex(c => isMeld([...now, c]));
      if (i < 0) break;
      const [card] = rest.splice(i, 1);
      now.push(card); out.push({ do: 'lay', card, meld });
    }
    return out;
  }

  discard() {
    const cs = this.cards();
    if (this.step.peek() !== 'play' || cs.length !== 1) return;
    if (!this.mayDrop(cs[0])) { this.no(tr('You just took this card: discard another one.', 'Acabas de tomar esta carta: descarta otra.')); return; }
    this.reply?.([{ do: 'discard', card: cs[0] }]);
  }

  private no(text?: string) {
    sfx('no', { vol: 0.6 });
    if (text) this.status.value = text;
    for (const m of this.picked) void this.ctx.scope.tween(300, k => { m.body.position.x = Math.sin(k * Math.PI * 5) * 0.04 * (1 - k); });
  }

  /** A card was dragged onto the table. */
  private drop(m: CardMesh, at: { x: number; y: number }): boolean {
    const p = this.ctx.stage.onPlane(at.x, at.y), g = this.g, step = this.step.peek();
    if (!p || !g || step === 'wait') return false;
    if (step === 'draw') { sfx('no', { vol: 0.6 }); this.status.value = tr('First draw a card.', 'Primero roba una carta.'); return false; }
    const { heap, size } = this.mid, c = m.tag as Card;
    if (Math.abs(p.x - heap.x) < 0.5 * size && Math.abs(p.z - heap.z) < 0.62 * size) {
      if (!this.mayDrop(c)) { this.no(tr('You just took this card: discard another one.', 'Acabas de tomar esta carta: descarta otra.')); return false; }
      this.reply?.([{ do: 'discard', card: c }]);
      return true;
    }
    const near = this.melds.findIndex(ms => ms.some(o => Math.abs(o.position.x - p.x) < 0.42 * o.scale.x + 0.08 && Math.abs(o.position.z - p.z) < 0.52 * o.scale.x + 0.08));
    const group = this.picked.has(m) ? this.cards() : [c];
    if (near >= 0 && isMeld([...g.melds[near], ...group])) { this.reply?.(this.adding(group, near)); return true; }
    if (isMeld(group)) { this.reply?.([{ do: 'meld', cards: group }]); return true; }
    const k = this.home(group);
    if (k >= 0) { this.reply?.(this.adding(group, k)); return true; }
    this.no();
    return false;
  }

  /** Shows a good next step. */
  hint() {
    const g = this.g, step = this.step.peek();
    if (!g || step === 'wait') return;
    const s = rumNext(g), of = (c: Card) => this.rack.items.find(m => m.tag === c)!;
    sfx('bell', { vol: 0.5 });
    this.picked.clear();
    if (s.do === 'draw') this.status.value = s.discard ? tr(`Take ${nameOf(this.top.peek()!)}: it helps you.`, `Toma ${nameOf(this.top.peek()!)}: te sirve.`) : tr('The open card does not help you: draw from the deck.', 'La carta abierta no te ayuda: roba del mazo.');
    else if (s.do === 'meld') { for (const c of s.cards) this.picked.add(of(c)); this.status.value = tr('These belong together: lay them down.', 'Estas van juntas: bájalas.'); }
    else if (s.do === 'lay') { this.picked.add(of(s.card)); this.status.value = tr('This card fits on the table: add it.', 'Esta carta encaja en la mesa: agrégala.'); }
    else { this.picked.add(of(s.card)); this.status.value = tr(`You need ${nameOf(s.card)} the least: discard it.`, `La que menos te sirve es ${nameOf(s.card)}: descártala.`); }
    this.check();
  }

  sort(by: Sorting = this.sorting.peek() === 'suit' ? 'rank' : 'suit') {
    this.sorting.value = by; setPref('rummy.sort', by);
    const key = this.ranker();
    this.rack.order([...this.rack.items].sort((a, b) => key(a.tag as Card) - key(b.tag as Card)));
    sfx('shuffle', { vol: 0.35 });
  }
  private ranker() {
    const suit = (c: Card) => 'SHCD'.indexOf(c.suit);
    return this.sorting.peek() === 'suit' ? (c: Card) => suit(c) * 20 + rumRank(c) : (c: Card) => rumRank(c) * 10 + suit(c);
  }

  // ---- the game ----
  private nest(p: number): Nest<CardMesh> { return p ? this.crew[p - 1].fan : this.rack; }

  private fresh(card: Card) {
    const m = new CardMesh(card), { deck, size } = this.mid;
    m.tag = card;
    m.position.set(deck.x, this.deck.height * size, deck.z); m.scale.setScalar(size);
    this.ctx.root.add(m);
    return m;
  }

  private give(p: number, m: CardMesh) {
    if (p) { this.nest(p).join(m); return; }
    const key = this.ranker(), v = key(m.tag as Card), at = this.rack.items.findIndex(o => key(o.tag as Card) > v);
    this.rack.join(m, at < 0 ? this.rack.items.length : at);
  }

  protected override reset() {
    const { root } = this.ctx;
    this.picked.clear();
    for (let p = 0; p <= this.crew.length; p++) { const nest = this.nest(p); for (const m of [...nest.items]) { nest.leave(m, root); m.removeFromParent(); } }
    for (const m of [...this.heap, ...this.melds.flat()]) m.removeFromParent();
    for (const off of this.offs) off();
    this.offs = []; this.heap = []; this.melds = []; this.g = null; this.top.value = null;
    this.deck.setCount(52);
    for (const r of this.crew) { r.fan.show(false); r.note.set(''); }
    this.names();
  }

  protected async game() {
    const { scope } = this.ctx;
    this.phase.value = 'busy';
    this.reset();
    sfx('shuffle');
    await scope.wait(420);
    const g = this.g = newRummy(this.rng, this.n + 1), many = g.hands[0].length;
    for (let k = 0; k < many; k++) for (let p = 1; p <= g.hands.length; p++) {
      const who = p % g.hands.length;
      this.give(who, this.fresh(g.hands[who][k]));
      sfx('card', { vol: 0.5 });
      await scope.wait(56);
    }
    this.deck.setCount(g.stock.length);
    await scope.wait(300);
    await this.toHeap(this.fresh(g.discard[0]), 460);
    this.phase.value = 'play';
    while (g.winner === null) { this.names(); if (g.turn === 0) await this.mine(); else await this.theirs(g.turn); }
    await this.end();
  }

  private async mine() {
    const g = this.g!;
    for (const r of this.crew) r.host.relax();
    while (g.winner === null && g.turn === 0) {
      this.step.value = g.drawn ? 'play' : 'draw';
      if (!g.drawn) sfx('pop', { vol: 0.5 });
      this.status.value = g.drawn ? tr('Lay down sets and runs, then discard one card', 'Baja grupos y escaleras, y descarta una carta') : tr('Your turn: draw from the deck, or take the open card', 'Tu turno: roba del mazo o toma la carta abierta');
      this.check();
      this.heap[this.heap.length - 1]?.light(g.drawn ? 0 : 0.5);
      const steps = await new Promise<RumStep[]>(r => { this.reply = r; });
      this.reply = null; this.step.value = 'wait';
      this.heap[this.heap.length - 1]?.light(0);
      this.picked.clear(); this.check();
      for (const s of steps) if (g.winner === null) await this.act(0, s);
    }
  }

  private async theirs(p: number) {
    const g = this.g!, { scope } = this.ctx, { host, pal } = this.crew[p - 1];
    this.status.value = tr(`${pal.name} is playing…`, `Juega ${pal.name}…`);
    let first = true;
    while (g.winner === null && g.turn === p) {
      host.look(this.mid.heap.x, this.mid.heap.z, 0.6);
      await scope.wait(first ? 480 + this.rng() * 380 : 420);
      const s = rumNext(g);
      if (s.do === 'draw' && s.discard && this.rng() < 0.4) host.speak(two(TAKES[Math.floor(this.rng() * 3)]), undefined, 1200);
      if (s.do === 'meld' && this.rng() < 0.5) host.speak(two(LAYS[Math.floor(this.rng() * 3)]), undefined, 1300);
      await this.act(p, s);
      first = false;
    }
    host.relax();
  }

  private async act(p: number, s: RumStep) {
    const g = this.g!, { root, scope } = this.ctx, nest = this.nest(p), mesh = (c: Card) => nest.items.find(m => m.tag === c)!;
    if (s.do === 'draw') {
      const had = new Set(g.hands[p]), empty = !s.discard && !g.stock.length;
      rumDraw(g, s.discard);
      if (g.winner !== null) return;
      if (empty) await this.turnOver();
      const card = g.hands[p].find(c => !had.has(c))!;
      let m: CardMesh;
      if (s.discard) {
        m = this.heap.pop()!;
        const under = g.discard[g.discard.length - 1];
        if (!this.heap.length && under) this.restore(under);
      } else { m = this.fresh(card); this.deck.setCount(g.stock.length); }
      sfx('card');
      this.give(p, m);
      this.names(); this.top.value = g.discard[g.discard.length - 1] ?? null;
      if (!p) { m.light(0.8, '#ffffff'); void scope.wait(900).then(() => { if (!this.picked.has(m)) m.light(0); }); }
      await scope.wait(p ? 380 : 330);
      return;
    }
    if (s.do === 'discard') {
      const m = mesh(s.card);
      if (!rumDiscard(g, s.card)) return;
      m.light(0); nest.leave(m, root);
      this.names();
      await this.toHeap(m, 380);
      return;
    }
    const cards = s.do === 'meld' ? s.cards : [s.card], ms = cards.map(mesh);
    if (s.do === 'meld' ? !rumMeld(g, cards) : !rumLayOff(g, s.card, s.meld)) return;
    for (const m of ms) { m.light(0); nest.leave(m, root); }
    const k = s.do === 'meld' ? this.melds.push(ms) - 1 : s.meld;
    if (s.do === 'lay') this.melds[k].push(...ms);
    this.melds[k] = g.melds[k].map(c => this.melds[k].find(m => m.tag === c)!);
    for (const m of ms) this.offs.push(this.ctx.input.tap(scope, m, () => { if (this.picked.size) this.layDown(this.melds.findIndex(x => x.includes(m))); }, { reach: 20 }));
    this.names();
    await this.spread(false, new Set(ms));
    const at = this.ctx.stage.project(ms[Math.floor(ms.length / 2)].position);
    this.ctx.fx.sparks(at, '#ffd873', p ? 6 : 12);
    if (!p) sfx('coin', { vol: 0.6 });
  }

  /** Every meld finds its place again; new cards fly in. */
  private async spread(jump: boolean, fresh: Set<CardMesh> = new Set()) {
    const { stage, scope } = this.ctx, f = freeField(stage, this.mid.top, Math.max(this.rack?.tall ?? 0, 150) + 8, 14, 3.3);
    if (this.mid.from > -9) f.x0 = Math.max(f.x0, this.mid.from);
    const { scale, at } = rowsOf(this.melds.map(m => m.length), f, this.wide.peek() ? 1.1 : 0.94, 0.36);
    const jobs: Promise<void>[] = [];
    let k = 0;
    this.melds.forEach((ms, i) => ms.forEach((m, j) => {
      const [x, z] = at[i][j], to = { x, z, y: CARD_T * scale * (j + 0.6), turn: 0, up: true, scale };
      if (jump) { m.position.set(x, to.y, z); m.scale.setScalar(scale); m.rotation.set(0, 0, 0); }
      else if (fresh.has(m)) jobs.push(glide(scope, m, to, 420, { delay: k++ * 70, lift: 0.4 }));
      else jobs.push(moveCard(scope, m, to, 260, { lift: 0, sound: null }));
    }));
    await Promise.all(jobs);
  }

  private tapHeap(m: CardMesh) {
    this.offs.push(this.ctx.input.tap(this.ctx.scope, m, () => { if (this.heap[this.heap.length - 1] === m) { if (this.step.peek() === 'draw') this.draw(true); else this.discard(); } }, { reach: 34 }));
  }

  /** The card under the last one we still show. */
  private restore(card: Card) {
    const m = this.fresh(card);
    m.face(true); m.position.set(this.mid.heap.x, CARD_T, this.mid.heap.z);
    this.tapHeap(m); this.heap.push(m);
  }

  private async toHeap(m: CardMesh, ms: number) {
    const { scope } = this.ctx, k = this.heap.length, j = () => this.rng() - 0.5;
    await glide(scope, m, { x: this.mid.heap.x + j() * 0.05, z: this.mid.heap.z + j() * 0.05, y: CARD_T * (k + 0.6), turn: j() * 0.22, up: true, scale: this.mid.size }, ms);
    this.tapHeap(m);
    this.heap.push(m);
    if (this.heap.length > 7) { this.heap.shift()!.removeFromParent(); for (const c of this.heap) c.position.y -= CARD_T; }
    this.top.value = m.tag as Card;
  }

  /** The deck ran out: the open pile becomes the new one. */
  private async turnOver() {
    const { scope } = this.ctx, last = this.heap.pop()!, { deck, size } = this.mid;
    sfx('shuffle');
    await Promise.all(this.heap.map((m, i) => moveCard(scope, m, { x: deck.x, z: deck.z, y: 0.02 * i, up: false, scale: size }, 360, { delay: i * 40, sound: null })));
    for (const m of this.heap) m.removeFromParent();
    this.heap = [last]; last.position.y = CARD_T;
    this.deck.setCount(this.g!.stock.length + 1);
  }

  private async end() {
    const g = this.g!, w = g.winner!, won = w === 0, points = rumScore(g), out = !g.hands[w].length, { scope } = this.ctx;
    this.status.value = '';
    for (const r of this.crew) r.fan.show(true);
    this.names();
    await scope.wait(out ? 500 : 900);
    const how = out ? '' : tr('The deck ran out: the lowest hand wins. ', 'Se acabó el mazo: gana la mano más baja. ');
    if (won) this.finish(true, tr('Rummy! You win!', '¡Rummy! ¡Ganaste!'), how + tr(`${points} points were left in their hands.`, `Quedaron ${points} puntos en sus manos.`), Math.max(50, points));
    else {
      const r = this.crew[w - 1];
      r.host.play('victory'); r.host.speak(two(r.pal.glad), undefined, 2200);
      this.finish(false, tr(`${r.pal.name} wins`, `Gana ${r.pal.name}`), how + tr(`${points} points were left in the other hands.`, `Quedaron ${points} puntos en las otras manos.`));
    }
    this.names();
  }
}

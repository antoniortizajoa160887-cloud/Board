/** Go Fish around a real pond: ask your friends for cards, or catch one yourself, and collect sets of four. */
import * as THREE from 'three';
import { signal } from '@preact/signals';
import { all } from '../../engine/assets';
import { sfx } from '../../engine/audio';
import { CardMesh, CARD_T, loadCards, rankText } from '../../kit/cards';
import type { Host } from '../../kit/host';
import { Lounge } from '../../kit/lounge';
import { glide, Rack, type Nest } from '../../kit/nest';
import { deeper, feltOf } from '../../kit/table';
import { rankWord, rankWords } from '../../kit/words';
import { tr, two, type Two } from '../../lang';
import type { Card } from '../../rules/cards';
import { fishAsk, fishBot, newFish, type Fish } from '../../rules/rummy';
import { pref, setPref } from '../../state/save';
import type { Ctx } from '../registry';
import { Pond } from './pond';

export interface Wish { who: number; rank: number; have: number }
const YES: Two[] = [['Here you go!', '¡Aquí tienes!'], ['How did you know?', '¿Cómo lo supiste?'], ['Oh, all right…', 'Ay, está bien…']];
const NO: Two[] = [['Go fish!', '¡A pescar!'], ['Nope. Go fish!', 'No tengo. ¡A pescar!'], ['Splash! Go fish!', '¡Al agua! ¡A pescar!']];

export class GoFish extends Lounge {
  readonly step = signal<'wait' | 'ask' | 'fish' | 'give'>('wait');
  readonly rank = signal(0);
  readonly wish = signal<Wish | null>(null);
  readonly help = signal<boolean>(pref<number>('gofish.help', 1) === 1);
  protected readonly felt = { felt: deeper(feltOf('lagoon'), 0.62), rail: '#7a4a22' };

  g: Fish | null = null;
  rack!: Rack<CardMesh>;
  readonly pond: Pond;
  private meshes = new Map<Card, CardMesh>();
  private books: CardMesh[][][] = [];
  private readonly met = new Set<Host>();
  private asked: ((v: [who: number, rank: number]) => void) | null = null;
  private caught: ((m: CardMesh) => void) | null = null;
  private given: (() => void) | null = null;
  private row = { x: 0, z: 2.7, step: 0.24, scale: 0.4 };

  constructor(ctx: Ctx) { super(ctx, 'gofish', ['pip', 'moe', 'zip']); this.pond = new Pond(ctx.scope); }

  async open() {
    const { ctx } = this, { root, scope, input, stage } = ctx;
    root.add(this.pond);
    await all([loadCards(), this.build()], ctx.loading);
    this.rack = new Rack<CardMesh>(scope, stage, input, { sort: true, tap: m => this.choose((m.tag as Card).rank) });
    root.add(this.rack);
    // Anywhere in the water catches the nearest card.
    input.raw(scope, { up: at => {
      if (this.step.peek() !== 'fish') return;
      const p = stage.onPlane(at.x, at.y);
      if (p && this.pond.inside(p.x, p.z)) this.fish(this.pond.near(p.x, p.z));
    } });
    input.key(scope, (key, down) => {
      if (!down) return false;
      if (key === 'Enter' && this.step.peek() === 'give') { this.give(); return true; }
      if (key === 'Enter' && this.step.peek() === 'fish') { this.fish(); return true; }
      if ('123'.includes(key) && this.step.peek() === 'ask') { this.ask(Number(key)); return true; }
      return false;
    });
    this.live();
    this.fill(newFish(this.rng, this.n + 1).pond);
    this.crew[0].host.play('wave');
    this.crew[0].host.speak(two(this.crew[0].pal.hello), undefined, 1800);
    this.phase.value = 'setup';
  }

  protected print() { /* The pond is the picture. */ }

  protected settle() {
    const { stage, input, scope } = this.ctx;
    if (this.wide.peek()) {
      this.pond.dig(2.15, 0.98, 0, 0.22, 0.52);
      this.row = { x: 2.85, z: 0.75, step: 0.2, scale: 0.46 };
    } else {
      const under = Math.max(this.rack?.tall ?? 0, 138), low = Math.min(2.86, stage.onPlane(stage.safe.x + stage.safe.w / 2, stage.safe.y + stage.safe.h - under)?.z ?? 2.6);
      const top = this.n > 1 ? 0.02 : -0.2, end = low - 0.52, rz = Math.min(1.3, (end - top) / 2);
      this.pond.dig(1.46, rz, 0, top + rz, 0.46);
      this.row = { x: 0, z: end + 0.32, step: 0.22, scale: 0.42 };
    }
    // Friends can be asked by touching them.
    for (const r of this.crew) if (!this.met.has(r.host)) {
      this.met.add(r.host);
      const who = () => this.crew.findIndex(c => c.host === r.host) + 1;
      input.tap(scope, r.host, () => this.ask(who()), { when: () => this.step.peek() === 'ask' && this.rank.peek() > 0 && who() > 0, reach: 20 });
    }
    this.books.forEach((bs, p) => bs.forEach((b, k) => b.forEach((m, i) => { const at = this.shelf(p, k, i); m.position.set(at.x, at.y!, at.z); m.rotation.y = at.turn!; m.scale.setScalar(at.scale!); })));
  }

  /** Where a finished set lies: mine above my hand, a friend's between cards and pond. */
  private shelf(p: number, k: number, i: number) {
    const lay = (x: number, z: number, turn: number, scale: number) => ({ x: x + i * 0.012, z: z - i * 0.012, y: 0.004 + CARD_T * scale * (i + 0.6), turn, up: true, scale });
    if (!p) { const { x, z, step, scale } = this.row; return this.wide.peek() ? lay(x + (k % 5) * step * 0.9 - 0.36, z + Math.floor(k / 5) * 0.5 - 0.2, 0.06 * ((k * 7) % 3 - 1), scale) : lay(x + (k - ((this.books[0]?.length ?? 1) - 1) / 2) * step * 1.35, z, 0.05 * ((k * 7) % 3 - 1), scale); }
    const f = this.crew[p - 1].spot.fan, dx = this.pond.position.x - f.x, dz = this.pond.position.z - f.z, l = Math.hypot(dx, dz) || 1, wide = this.wide.peek(), out = wide ? 0.5 : 0.36, off = (k - 1.5) * (wide ? 0.22 : 0.175);
    return lay(f.x + (dx / l) * out + (dz / l) * off, f.z + (dz / l) * out - (dx / l) * off, f.turn * 0.5, wide ? 0.42 : 0.35);
  }

  protected override names() {
    const g = this.g, on = this.phase.peek() === 'play' || this.phase.peek() === 'over', best = g ? Math.max(...g.books.map(b => b.length)) : 0;
    this.crew.forEach((r, i) => {
      const p = i + 1, n = g && on ? g.books[p]?.length ?? 0 : -1;
      r.plate.set(n < 0 ? r.pal.name : `${r.pal.name}\n${n}`);
      r.plate.look(`seat${g?.over && n === best ? ' win' : g && on && !g.over && (g.turn === p || (this.step.peek() === 'ask' && this.rank.peek() > 0 && g.hands[p].length)) ? ' on' : ''}`);
      const has = g && on && !g.over && this.help.peek() ? [...(g.asked.get(p) ?? [])].filter(x => g.hands[p].some(c => c.rank === x)).sort((a, b) => a - b) : [];
      r.note.set(has.length ? `${tr('has', 'tiene')} ${has.slice(-4).map(rankText).join(' ')}` : '');
      r.note.look('act');
    });
  }

  setHelp(on: boolean) { this.help.value = on; setPref('gofish.help', on ? 1 : 0); this.names(); }

  // ---- what the player does ----
  choose(rank: number) {
    if (this.step.peek() !== 'ask') return;
    this.rank.value = rank;
    this.mark();
    this.status.value = this.crew.length > 1 ? tr(`Who do you ask for ${rankWords(rank)}?`, `¿A quién le pides ${rankWords(rank)}?`) : tr(`Ask ${this.crew[0].pal.name} for ${rankWords(rank)}`, `Pídele ${rankWords(rank)} a ${this.crew[0].pal.name}`);
  }

  private mark() {
    const r = this.rank.peek(), ms = this.rack.items.filter(m => (m.tag as Card).rank === r);
    this.rack.raise(new Set(ms));
    for (const m of this.rack.items) m.light(ms.includes(m) ? 0.7 : 0);
    this.names();
    this.ctx.stage.dirty();
  }

  ask(who: number) {
    const g = this.g, rank = this.rank.peek();
    if (this.step.peek() !== 'ask' || !g || !rank || !g.hands[who]?.length) return;
    this.asked?.([who, rank]);
  }
  /** Catches a card; without one, whichever floats on top. */
  fish(m: CardMesh | null = this.pond.cards[Math.floor(this.rng() * this.pond.cards.length)]?.m ?? null) { if (m && this.step.peek() === 'fish') this.caught?.(m); }
  give() { this.given?.(); }

  hint() {
    const g = this.g;
    if (!g || this.step.peek() !== 'ask') return;
    const mine = [...new Set(g.hands[0].map(c => c.rank))], count = (r: number) => g.hands[0].filter(c => c.rank === r).length;
    sfx('bell', { vol: 0.5 });
    const sure = mine.flatMap(r => g.hands.map((_, p) => [p, r] as [number, number])).filter(([p, r]) => p && g.asked.get(p)?.has(r) && g.hands[p].some(c => c.rank === r)).sort((a, b) => count(b[1]) - count(a[1]))[0];
    if (sure) {
      this.choose(sure[1]);
      const name = this.crew[sure[0] - 1].pal.name;
      this.status.value = tr(`${name} asked for ${rankWords(sure[1])} before, so ${name} has some.`, `${name} ya pidió ${rankWords(sure[1])}, así que tiene alguno.`);
      return;
    }
    const best = mine.sort((a, b) => count(b) - count(a) || this.rng() - 0.5)[0], who = g.hands.map((h, p) => [p, p ? h.length : -1]).sort((a, b) => b[1] - a[1])[0][0];
    this.choose(best);
    this.status.value = tr(`Try ${rankWords(best)}: ${this.crew[who - 1].pal.name} holds the most cards.`, `Prueba con ${rankWords(best)}: ${this.crew[who - 1].pal.name} tiene más cartas.`);
  }

  // ---- the game ----
  private nest(p: number): Nest<CardMesh> { return p ? this.crew[p - 1].fan : this.rack; }

  private card(c: Card) {
    let m = this.meshes.get(c);
    if (!m) { m = new CardMesh(c); m.tag = c; this.meshes.set(c, m); }
    return m;
  }

  private fill(cards: Card[]) {
    cards.forEach((c, k) => { const m = this.card(c), s = this.pond.spot(k, cards.length, this.rng); this.ctx.root.add(m); this.pond.float(m, s.x, s.z, s.turn); });
  }

  private join(p: number, m: CardMesh) {
    if (p) { this.nest(p).join(m); return; }
    const v = (o: CardMesh) => { const c = o.tag as Card; return c.rank * 10 + 'SHCD'.indexOf(c.suit); }, at = this.rack.items.findIndex(o => v(o) > v(m));
    this.rack.join(m, at < 0 ? this.rack.items.length : at);
  }

  protected override reset() {
    const { root } = this.ctx;
    for (let p = 0; p <= this.crew.length; p++) for (const m of [...this.nest(p).items]) this.nest(p).leave(m, root);
    for (const c of [...this.pond.cards]) this.pond.take(c.m, root);
    for (const m of this.meshes.values()) m.removeFromParent();
    this.meshes.clear(); this.books = []; this.g = null; this.wish.value = null; this.rank.value = 0;
    this.names();
    this.fill(newFish(this.rng, this.n + 1).pond);
  }

  protected async game() {
    const { scope, root } = this.ctx;
    this.phase.value = 'busy';
    this.reset();
    // The cards that will be dealt lie in the water too at first.
    for (const c of [...this.pond.cards]) { this.pond.take(c.m, root); c.m.removeFromParent(); }
    this.meshes.clear();
    const g = this.g = newFish(this.rng, this.n + 1), early = g.books.map(b => [...b]);
    this.books = g.hands.map(() => []);
    this.fill(g.pond);
    sfx('splash', { vol: 0.5 });
    await scope.wait(450);
    const many = Math.max(...g.hands.map(h => h.length));
    for (let k = 0; k < many; k++) for (let p = 1; p <= g.hands.length; p++) {
      const who = p % g.hands.length, c = g.hands[who][k];
      if (!c) continue;
      const m = this.card(c), s = this.pond.spot(k * 4 + p, 40, this.rng);
      m.position.set(s.x + this.pond.position.x, 0.05, s.z + this.pond.position.z); m.scale.setScalar(this.pond.scale1);
      root.add(m);
      this.pond.drip(m.position.x, m.position.z);
      this.join(who, m);
      sfx('card', { vol: 0.5 });
      await scope.wait(58);
    }
    await scope.wait(350);
    this.phase.value = 'play';
    for (let p = 0; p < early.length; p++) for (const r of early[p]) await this.collect(p, r);
    while (!g.over) { this.names(); if (g.turn === 0) await this.mine(); else await this.theirs(g.turn); }
    await this.end();
  }

  private async mine() {
    const g = this.g!;
    for (const r of this.crew) r.host.relax();
    if (!g.hands[0].some(c => c.rank === this.rank.peek())) this.rank.value = 0;
    this.step.value = 'ask';
    sfx('pop', { vol: 0.5 });
    if (this.rank.peek()) this.choose(this.rank.peek()); else { this.mark(); this.status.value = tr('Your turn: tap a card you want more of', 'Tu turno: toca una carta de la que quieras más'); }
    const [who, rank] = await new Promise<[number, number]>(r => { this.asked = r; });
    this.asked = null; this.step.value = 'wait';
    await this.asking(0, who, rank);
  }

  private async theirs(p: number) {
    const g = this.g!, { scope } = this.ctx, { pal } = this.crew[p - 1];
    this.status.value = tr(`${pal.name} is thinking…`, `${pal.name} está pensando…`);
    await scope.wait(500 + this.rng() * 400);
    const [who, rank] = fishBot(g, this.rng);
    await this.asking(p, who, rank);
  }

  /** One question with its answer, whoever asks. */
  private async asking(p: number, who: number, rank: number) {
    const g = this.g!, { scope, root } = this.ctx, have = g.hands[who].filter(c => c.rank === rank), asker = this.crew[p - 1], other = this.crew[who - 1], words = rankWords(rank);
    if (p) {
      const q = who ? tr(`${other.pal.name}, any ${words}?`, `${other.pal.name}, ¿tienes ${words}?`) : tr(`Do you have any ${words}?`, `¿Tienes ${words}?`);
      const at = other?.host.position;
      if (at) asker.host.look(at.x, at.z, 0.9); else asker.host.relax();
      asker.host.play('talk'); asker.host.speak(q, undefined, 1700);
      this.status.value = `${asker.pal.name}: ${q}`;
    } else this.status.value = tr(`“${other.pal.name}, any ${words}?”`, `“${other.pal.name}, ¿tienes ${words}?”`);
    await scope.wait(p ? 850 : 420);
    // The answer.
    if (!who) {
      this.wish.value = { who: p, rank, have: have.length };
      const ms = this.rack.items.filter(m => (m.tag as Card).rank === rank);
      this.rack.raise(new Set(ms)); for (const m of ms) m.light(0.8, '#ff9d7a');
      this.step.value = 'give';
      // Whoever doesn't press the button gives the cards after a while anyway.
      await Promise.race([new Promise<void>(r => { this.given = r; }), scope.wait(6000)]);
      this.given = null; this.step.value = 'wait'; this.wish.value = null;
      this.rack.raise(new Set()); for (const m of ms) m.light(0);
    } else {
      if (asker) other.host.look(asker.host.position.x, asker.host.position.z, 0.9); else other.host.relax();
      other.host.play(have.length ? 'talk' : 'shrug');
      other.host.speak(two((have.length ? YES : NO)[Math.floor(this.rng() * 3)]), undefined, 1500);
      await scope.wait(620);
    }
    let pick: number | undefined;
    if (!have.length && g.pond.length) {
      if (p) pick = Math.floor(this.rng() * g.pond.length);
      else {
        this.status.value = tr('Go fish! Tap a card in the pond', '¡A pescar! Toca una carta del estanque');
        this.pond.light(true); this.step.value = 'fish';
        const m = await new Promise<CardMesh>(r => { this.caught = r; });
        this.caught = null; this.step.value = 'wait'; this.pond.light(false);
        pick = g.pond.indexOf(m.tag as Card);
      }
    }
    const r = fishAsk(g, who, rank, pick);
    if (have.length) {
      for (const c of have) { const m = this.card(c); this.nest(who).leave(m, root); this.join(p, m); sfx('card'); await scope.wait(150); }
      if (!p) { sfx('take', { vol: 0.6 }); this.status.value = tr(`You got ${have.length}: go again!`, `¡Te dieron ${have.length}: sigue jugando!`); }
      await scope.wait(380);
    } else if (r.drew) await this.catch(p, r.drew, r.drew.rank === rank);
    else this.status.value = tr('The pond is empty.', 'El estanque está vacío.');
    this.names();
    for (const b of r.books) await this.collect(p, b);
    // Whoever has no cards left catches one, if there is one.
    for (let q = 0; q < g.hands.length; q++) for (const c of g.hands[q]) if (this.pond.find(c)) { await scope.wait(120); await this.catch(q, c, false); }
    this.names();
    if (asker) asker.host.relax();
    if (other) other.host.relax();
    await scope.wait(p ? 260 : 120);
  }

  /** A card jumps out of the water into a hand. */
  private async catch(p: number, c: Card, lucky: boolean) {
    const { scope, root, fx, stage } = this.ctx, m = this.card(c);
    this.pond.take(m, root);
    const at = stage.project(m.position);
    sfx('splash', { vol: p ? 0.35 : 0.6 }); fx.bubbles(at, p ? 6 : 12);
    const { x, z } = m.position;
    await scope.tween(260, k => { m.position.set(x, 0.05 + 0.6 * k, z); m.rotation.x = k * 0.5; });
    this.join(p, m);
    if (lucky) {
      sfx('gem', { vol: 0.7 }); fx.stars(at, 8);
      const name = p ? this.crew[p - 1].pal.name : '';
      this.status.value = p ? tr(`${name} caught the right card and goes again!`, `¡${name} pescó la carta y sigue jugando!`) : tr('What a catch! That is the one: go again!', '¡Qué pesca! Es la que pedías: ¡sigue jugando!');
      if (p) this.crew[p - 1].host.play('cheer');
    } else if (!p) this.status.value = tr(`You caught ${c.rank === 14 || c.rank === 8 ? 'an' : 'a'} ${rankWord(c.rank)}`, `Pescaste ${c.rank === 11 || c.rank === 12 ? 'una' : 'un'} ${rankWord(c.rank).replace(/^uno$/, 'as')}`);
    if (!p) { m.light(0.9, '#b8fbff'); void scope.wait(1100).then(() => m.light(0)); }
    await scope.wait(p ? 420 : lucky ? 900 : 700);
  }

  /** Four of a kind: they meet over the pond, shine, and go to their owner's shelf. */
  private async collect(p: number, rank: number) {
    const { scope, root, fx, stage } = this.ctx, nest = this.nest(p), ms = ['S', 'H', 'C', 'D'].map(s => [...this.meshes.values()].find(m => (m.tag as Card).rank === rank && (m.tag as Card).suit === s)!);
    const { x, z } = this.pond.position, big = this.wide.peek() ? 1.1 : 0.95;
    for (const m of ms) if (nest.items.includes(m)) nest.leave(m, root); else if (!m.parent) { root.add(m); m.position.set(x, 0.1, z); }
    this.names();
    sfx('bell');
    await Promise.all(ms.map((m, i) => glide(scope, m, { x: x + (i - 1.5) * 0.56 * big, z: z + 0.1 + Math.abs(i - 1.5) * 0.04, y: 0.5 + i * 0.01, turn: -(i - 1.5) * 0.07, up: true, scale: big }, 440, { delay: i * 60, lift: 0.3 })));
    const at = stage.project(new THREE.Vector3(x, 0.5, z));
    fx.stars(at, p ? 7 : 14); fx.sparks(at, '#ffd873', p ? 10 : 22);
    sfx(p ? 'gem' : 'clear', { vol: 0.7 });
    if (p) { this.crew[p - 1].host.play('cheer'); this.status.value = tr(`${this.crew[p - 1].pal.name} has all four ${rankWords(rank)}`, `${this.crew[p - 1].pal.name} tiene los cuatro ${rankWords(rank)}`); }
    else { this.shout.value = { text: tr(`Four ${rankWords(rank)}!`, `¡Cuatro ${rankWords(rank)}!`), tone: 'win', at: Math.max(90, at.y - (this.wide.peek() ? 130 : 110)) }; void scope.wait(1100).then(() => { if (this.phase.peek() === 'play') this.shout.value = null; }); }
    await scope.wait(p ? 520 : 820);
    const k = this.books[p].push(ms) - 1;
    await Promise.all(ms.map((m, i) => glide(scope, m, this.shelf(p, k, i), 420, { delay: i * 30, lift: 0.15, sound: i ? null : undefined })));
    if (!p) this.books[0].forEach((b, j) => { if (j !== k) b.forEach((m, i) => void glide(scope, m, this.shelf(0, j, i), 220, { lift: 0, sound: null })); });
  }

  private async end() {
    const g = this.g!, n = g.books.map(b => b.length), best = Math.max(...n), tops = n.flatMap((v, p) => (v === best ? [p] : [])), me = n[0], won = !tops.includes(0) ? false : tops.length > 1 ? null : true;
    this.names();
    await this.ctx.scope.wait(500);
    const sets = tr(`You collected ${me} of 13 sets.`, `Juntaste ${me} de 13 grupos.`);
    if (won) this.finish(true, tr('You win!', '¡Ganaste!'), sets, me * 20);
    else if (won === null) this.finish(null, tr('A tie!', '¡Empate!'), sets);
    else { const r = this.crew[tops[0] - 1]; r.host.play('victory'); r.host.speak(two(r.pal.glad), undefined, 2200); this.finish(false, tr(`${r.pal.name} wins with ${best}`, `Gana ${r.pal.name} con ${best}`), sets); }
    this.names();
  }
}

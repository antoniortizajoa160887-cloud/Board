/** Crazy Colors: match the top card by color or sign, and be the first with empty hands. */
import * as THREE from 'three';
import { signal } from '@preact/signals';
import { all } from '../../engine/assets';
import { easeInOut } from '../../engine/clock';
import { sfx } from '../../engine/audio';
import { announce } from '../../kit/voice';
import type { Label } from '../../engine/labels';
import { CardMesh, CARD_T, loadCards, Pile } from '../../kit/cards';
import { Lounge } from '../../kit/lounge';
import { glide, Rack, type Nest } from '../../kit/nest';
import { paint, type G } from '../../kit/paint';
import { deeper, feltOf } from '../../kit/table';
import { tr, two, type Two } from '../../lang';
import { botChoice, botJumpIn, canJumpIn, canPlay, COLORS, drawTurn, isWild, newGame, pass, play, roundPoints, type CCard, type CColor, type GameState, type PlayOpts, type Rules } from '../../rules/colors';
import { profile, save } from '../../state/save';
import type { Ctx } from '../registry';
import { COLOR_NAMES, faceOf, TONES } from './faces';

type Act = { do: 'play'; card: CCard; opts: PlayOpts } | { do: 'draw' } | { do: 'keep' };
const VALUES: Record<string, Two> = { freeze: ['Freeze', 'Congelar'], flip: ['Flip', 'Girar'], plus2: ['+2', '+2'] };
const order = (c: CCard) => (c.color ? COLORS.indexOf(c.color) * 100 : 900) + ('0123456789'.includes(c.value) ? Number(c.value) : 20 + c.value.length);
const LAST: Two[] = [['Last card!', '¡Última carta!'], ['Only one left!', '¡Solo me queda una!'], ['One more and I win!', '¡Una más y gano!']];
const OUCH: Two[] = [['Oh no!', '¡Ay, no!'], ['Seriously?', '¿En serio?'], ['I will remember that!', '¡Me las vas a pagar!']];

/** The glowing ring on the table: its color is the color in play, its arrows show who is next. */
class Ring extends THREE.Group {
  private readonly disc: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly glow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  dir = 1;
  constructor() {
    super();
    const flat = (r: number, map: THREE.Texture, opacity: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, opacity }));
      m.raycast = () => {};
      this.add(m);
      return m;
    };
    this.glow = flat(1.62, paint(256, 256, g => {
      const l = g.createRadialGradient(128, 128, 20, 128, 128, 128);
      l.addColorStop(0, 'rgba(255,255,255,.5)'); l.addColorStop(0.62, 'rgba(255,255,255,.42)'); l.addColorStop(0.75, 'rgba(255,255,255,.16)'); l.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = l; g.fillRect(0, 0, 256, 256);
    }, { keep: true }), 0.55);
    this.glow.position.y = 0.003;
    this.disc = flat(1.32, paint(768, 768, g => arrows(g), { keep: true }), 1);
    this.disc.position.y = 0.006;
  }
  tint(color: string) { this.disc.material.color.set(color); this.glow.material.color.set(color); }
  turn(by: number) { this.disc.rotation.y -= by * this.dir; }
  get flip() { return this.disc.scale.x; }
  set flip(x: number) { this.disc.scale.x = Math.abs(x) < 0.02 ? 0.02 : x; }
}
function arrows(g: G) {
  g.translate(384, 384);
  g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.shadowColor = '#fff';
  g.shadowBlur = 16; g.lineWidth = 9;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    g.beginPath(); g.arc(0, 0, 350, a + 0.3, a + Math.PI / 2 - 0.12); g.stroke();
    // The arrow head points clockwise.
    g.save(); g.rotate(a + 0.12); g.translate(350, 0);
    g.beginPath(); g.moveTo(-25, -30); g.lineTo(0, 24); g.lineTo(25, -30); g.lineTo(0, -16); g.closePath(); g.fill();
    g.restore();
  }
  g.globalAlpha = 0.5; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 326, 0, 7); g.stroke();
}

export class Colors extends Lounge {
  readonly rules = signal<Rules>({ ...profile.colors.rules });
  /** What the player has to say before a card counts. */
  readonly ask = signal<'color' | 'swap' | null>(null);
  readonly can = signal<'wait' | 'turn' | 'keep' | 'jump'>('wait');
  readonly pending = signal(0);
  protected readonly felt = { felt: deeper(feltOf('midnight'), 0.8), rail: '#0c5a62' };

  s: GameState | null = null;
  private rack!: Rack<CardMesh>;
  private readonly ring = new Ring();
  private readonly deck = new Pile(60);
  private heap: CardMesh[] = [];
  private size = 1.2;
  private mid = { deck: { x: 0, z: 0 }, heap: { x: 0, z: 0 } };
  private tag!: Label;
  private reply: ((a: Act) => void) | null = null;
  private jump: ((c: CCard) => void) | null = null;
  private asked: CCard | null = null;

  constructor(ctx: Ctx) { super(ctx, 'colors', ['pip', 'coral', 'zip']); }

  async open() {
    const { ctx } = this, { root, scope, input } = ctx;
    await all([loadCards(), this.build()], ctx.loading);
    root.add(this.ring, this.deck);
    this.tag = ctx.labels.add(scope, new THREE.Vector3(), 'gain');
    this.settle();
    this.rack = new Rack<CardMesh>(scope, ctx.stage, input, { sort: true, tap: c => { this.touch(c); }, drop: c => this.touch(c) });
    root.add(this.rack);
    this.ring.tint('#8fa0ff');
    input.tap(scope, this.deck, () => this.draw(), { when: () => this.can.peek() === 'turn', reach: 44 });
    input.key(scope, (key, down) => {
      if (!down) return false;
      if (key === 'd' || key === ' ') { if (this.can.peek() === 'keep') this.keep(); else this.draw(); return true; }
      const i = '1234567890'.indexOf(key);
      if (i >= 0 && this.ask.peek() === 'color' && i < 4) { this.pick(COLORS[i]); return true; }
      if (i >= 0 && this.rack.items[i]) { this.touch(this.rack.items[i]); return true; }
      return false;
    });
    scope.frame(dt => this.ring.turn(dt * 0.00016), true);
    this.live();
    this.crew[0].host.play('wave');
    this.crew[0].host.speak(two(this.crew[0].pal.hello), undefined, 1800);
    this.phase.value = 'setup';
  }

  protected print() { /* the ring is all this table needs */ }

  protected settle() {
    const w = this.wide.peek(), { safe } = this.ctx.stage, z = w ? 0.5 : 0.55 + 0.31 * Math.min(1, Math.max(0, (safe.h / safe.w - 1.25) / 0.4));
    this.size = 1.42;
    this.mid = { deck: { x: -0.64, z: z - 0.02 }, heap: { x: 0.52, z: z + 0.02 } };
    this.ring.position.set(0, 0, z);
    this.ring.scale.setScalar(w ? 1.2 : 1.17);
    this.deck.position.set(this.mid.deck.x, 0, this.mid.deck.z); this.deck.scale.setScalar(this.size);
    this.heap.forEach((c, i) => { c.position.set(this.mid.heap.x, CARD_T * (i + 0.6), this.mid.heap.z); c.scale.setScalar(this.size); });
    this.tag?.to(new THREE.Vector3(this.mid.heap.x + 0.42 * this.size, 0.1, this.mid.heap.z - 0.5 * this.size));
  }

  protected override names() {
    const s = this.s, on = this.phase.peek() === 'play' || this.phase.peek() === 'over';
    this.crew.forEach((r, i) => {
      const n = s && on ? s.players[i + 1]?.hand.length ?? 0 : -1;
      r.plate.set(n < 0 ? r.pal.name : `${r.pal.name}\n${n}`);
      r.plate.look(`seat${s && on && s.winner === i + 1 ? ' win' : s && on && s.winner === null && s.current === i + 1 ? ' on' : ''}`);
    });
  }

  setRule(k: keyof Rules, on: boolean) { this.rules.value = { ...this.rules.value, [k]: on }; profile.colors.rules = { ...this.rules.value }; save(); }

  // ---- what the player does ----
  draw() { if (this.can.peek() === 'turn') this.reply?.({ do: 'draw' }); }
  keep() { if (this.can.peek() === 'keep') { sfx('tap'); this.reply?.({ do: 'keep' }); } }
  pick(color: CColor) { if (this.ask.peek() === 'color' && this.asked) { sfx('power', { vol: 0.6 }); this.reply?.({ do: 'play', card: this.asked, opts: { color } }); } }
  swap(p: number) { if (this.ask.peek() === 'swap' && this.asked) this.reply?.({ do: 'play', card: this.asked, opts: { swapWith: p } }); }
  cancel() { if (this.ask.peek()) { sfx('back'); this.ask.value = null; this.asked = null; this.mark(); this.tell(); } }

  /** A card was tapped or dragged onto the table. */
  private touch(m: CardMesh): boolean {
    const s = this.s, c = m.tag as CCard, can = this.can.peek();
    if (!s || this.phase.peek() !== 'play' || can === 'wait') return false;
    if (can === 'jump') { if (!canJumpIn(s, 0, c)) return this.refuse(m); this.jump?.(c); return true; }
    const hand = s.players[0].hand, i = hand.indexOf(c);
    if (!canPlay(s, c) || (s.drawnPlayable !== null && s.drawnPlayable !== i)) return this.refuse(m);
    const last = hand.length === 1;
    if (!last && (isWild(c) || (c.value === '7' && this.rules.peek().sevenZero && this.n > 1))) {
      this.asked = c;
      this.ask.value = isWild(c) ? 'color' : 'swap';
      this.rack.raise([m]);
      for (const o of this.rack.items) o.light(o === m ? 0.95 : 0);
      this.status.value = isWild(c) ? tr('Which color comes next?', '¿Qué color sigue?') : tr('Swap your cards with…', 'Cambiar tus cartas con…');
      sfx('pick');
      return false;
    }
    this.reply?.({ do: 'play', card: c, opts: {} });
    return true;
  }

  private refuse(m: CardMesh) {
    sfx('no', { vol: 0.6 });
    void this.ctx.scope.tween(300, k => { m.body.position.x = Math.sin(k * Math.PI * 5) * 0.045 * (1 - k); });
    return false;
  }

  /** Raises and lights what can be played now. */
  private mark() {
    const s = this.s!, can = this.can.peek(), hand = s.players[0].hand;
    const ok = this.rack.items.filter(m => {
      const c = m.tag as CCard;
      if (can === 'jump') return canJumpIn(s, 0, c);
      return can !== 'wait' && canPlay(s, c) && (s.drawnPlayable === null || hand[s.drawnPlayable] === c);
    });
    this.rack.raise(ok);
    for (const m of this.rack.items) m.light(ok.includes(m) ? 0.85 : 0, can === 'jump' ? '#7dfff0' : '#ffd76a');
    this.deck.position.y = can === 'turn' && !ok.length ? 0.05 : 0;
    return ok.length;
  }

  private tell() {
    const s = this.s!, can = this.can.peek(), t = s.discard[s.discard.length - 1], ok = this.rack.high.size;
    if (can === 'keep') this.status.value = tr('It fits! Play it, or keep it', '¡Sirve! Juégala o quédatela');
    else if (can === 'jump') this.status.value = tr('The same card! Tap it to jump in', '¡La misma carta! Tócala y cuélate');
    else if (can === 'turn') {
      const color = two(COLOR_NAMES[s.color]), sign = isWild(t) ? '' : VALUES[t.value] ? two(VALUES[t.value]) : t.value;
      this.status.value = s.pending ? (ok ? tr(`+${s.pending} is coming: pass it on, or take ${s.pending} cards`, `Viene un +${s.pending}: pásalo o roba ${s.pending} cartas`) : tr(`Take ${s.pending} cards`, `Roba ${s.pending} cartas`))
        : !ok ? tr('Nothing fits: draw a card', 'Nada sirve: roba una carta') : sign ? tr(`Your turn: play ${color} or ${sign}`, `Tu turno: juega ${color} o ${sign}`) : tr(`Your turn: play ${color}`, `Tu turno: juega ${color}`);
    } else if (s.winner === null) this.status.value = s.current ? tr(`${this.crew[s.current - 1].pal.name} is thinking…`, `${this.crew[s.current - 1].pal.name} está pensando…`) : '';
  }

  // ---- the game ----
  private nest(p: number): Nest<CardMesh> { return p ? this.crew[p - 1].fan : this.rack; }

  private fromDeck(card: CCard) {
    const m = new CardMesh(null);
    m.tag = card;
    m.body.material[0] = faceOf(card);
    m.position.set(this.deck.position.x, this.deck.height * this.size, this.deck.position.z);
    m.scale.setScalar(this.size);
    this.ctx.root.add(m);
    this.deck.setCount(Math.max(2, this.s!.draw.length));
    return m;
  }

  /** Gives a card to a player, the player's own ones in order. */
  private give(p: number, m: CardMesh) {
    if (p) { this.nest(p).join(m); return; }
    const c = m.tag as CCard, at = this.rack.items.findIndex(o => order(o.tag as CCard) > order(c));
    this.rack.join(m, at < 0 ? this.rack.items.length : at);
  }

  protected override reset() {
    const { root } = this.ctx;
    for (const p of [0, ...this.crew.map((_, i) => i + 1)]) { const nest = this.nest(p); for (const m of [...nest.items]) { nest.leave(m, root); m.removeFromParent(); } }
    for (const c of this.heap) c.removeFromParent();
    this.heap = []; this.s = null; this.tag.set('');
    this.deck.setCount(60);
    this.ring.tint('#8fa0ff');
    this.names();
    for (const r of this.crew) r.note.set('');
  }

  protected async game() {
    const { scope, root } = this.ctx;
    this.phase.value = 'busy';
    this.reset();
    sfx('shuffle');
    await scope.wait(420);
    const s = this.s = newGame(this.rng, ['', ...this.crew.map(r => r.pal.name)], this.rules.peek());
    for (let k = 0; k < 7; k++) for (let p = 1; p <= s.players.length; p++) {
      const who = p % s.players.length;
      this.give(who, this.fromDeck(s.players[who].hand[k]));
      sfx('card', { vol: 0.5 });
      await scope.wait(58);
    }
    await scope.wait(320);
    const first = this.fromDeck(s.discard[0]);
    root.add(first);
    await this.toHeap(first, 460);
    this.phase.value = 'play';
    this.ring.dir = 1; this.ring.flip = 1;
    for (;;) {
      this.show();
      if (s.winner !== null) break;
      if (s.current === 0) await this.mine(); else await this.theirs(s.current);
    }
    await this.end();
  }

  private show() {
    const s = this.s!;
    this.ring.tint(TONES[s.color][1]);
    this.pending.value = s.pending;
    this.tag.set(s.pending ? `+${s.pending}` : '');
    this.names();
    this.tell();
    this.ctx.stage.dirty();
  }

  private async toHeap(m: CardMesh, ms = 400) {
    const { scope } = this.ctx, k = this.heap.length, j = () => (this.rng() - 0.5);
    await glide(scope, m, { x: this.mid.heap.x + j() * 0.06, z: this.mid.heap.z + j() * 0.06, y: CARD_T * (k + 0.6), turn: j() * 0.34, up: true, scale: this.size }, ms);
    sfx('pick', { vol: 0.35 });
    this.heap.push(m);
    if (this.heap.length > 9) { this.heap.shift()!.removeFromParent(); for (const c of this.heap) c.position.y -= CARD_T; }
  }

  private async mine() {
    const s = this.s!, drawn = s.drawnPlayable !== null;
    for (const r of this.crew) { r.host.relax(); }
    this.can.value = drawn ? 'keep' : 'turn';
    if (!drawn) sfx('pop', { vol: 0.5 });
    this.mark(); this.tell();
    const act = await new Promise<Act>(r => { this.reply = r; });
    this.reply = null; this.ask.value = null; this.asked = null;
    this.can.value = 'wait';
    this.rack.raise([]); for (const m of this.rack.items) m.light(0);
    this.deck.position.y = 0;
    if (act.do === 'keep') pass(s, this.rng);
    else if (act.do === 'draw') await this.take(0);
    else await this.put(0, act.card, act.opts);
  }

  private async theirs(p: number) {
    const s = this.s!, { scope } = this.ctx, host = this.crew[p - 1].host;
    const twin = s.players[0].hand.some(c => canJumpIn(s, 0, c));
    host.look(this.mid.heap.x, this.mid.heap.z, 0.2);
    let jumped: CCard | null = null;
    if (twin) {
      this.can.value = 'jump'; this.mark(); this.tell(); sfx('bell', { vol: 0.5 });
      jumped = await Promise.race([scope.wait(2300).then(() => null), new Promise<CCard>(r => { this.jump = r; })]);
      this.jump = null; this.can.value = 'wait'; this.mark();
    } else await scope.wait(s.drawnPlayable !== null ? 380 : 620 + this.rng() * 480);
    if (jumped) { this.cry(tr('Jumped in!', '¡Te colaste!'), 'win'); return this.put(0, jumped, {}); }
    const quick = botJumpIn(s, this.rng);
    if (quick && quick.p !== s.current) {
      const c = s.players[quick.p].hand[quick.idx];
      this.crew[quick.p - 1].host.speak(tr('Same card! My turn!', '¡La misma! ¡Voy yo!'), undefined, 1300);
      return this.put(quick.p, c, {});
    }
    const choice = botChoice(s, this.rng);
    if (choice) return this.put(p, s.players[p].hand[choice.idx], choice.opts);
    if (s.drawnPlayable !== null) pass(s, this.rng); else await this.take(p);
  }

  /** A slim word across the table. */
  private cry(text: string, tone: 'win' | 'lose' | 'push', ms = 1150) {
    const { stage, scope } = this.ctx, at = stage.project(new THREE.Vector3(0, 0, this.mid.heap.z + 0.98 * this.size)).y;
    const s = { text, tone, at };
    this.shout.value = s;
    void scope.wait(ms).then(() => { if (this.shout.peek() === s) this.shout.value = null; });
  }
  private flag(p: number, text: string, cls: string, ms = 1300) {
    const note = this.crew[p - 1]?.note;
    if (!note) return;
    note.look(`act ${cls}`); note.set(text);
    void this.ctx.scope.wait(ms).then(() => note.set(''));
  }

  private async put(p: number, card: CCard, opts: PlayOpts) {
    const s = this.s!, { scope, root, fx, stage } = this.ctx, n = s.players.length, dir = s.dir;
    const nest = this.nest(p), m = nest.items.find(o => o.tag === card)!;
    if (!play(s, p, s.players[p].hand.indexOf(card), this.rng, opts)) return;
    m.light(0);
    nest.leave(m, root);
    this.names();
    await this.toHeap(m, p ? 430 : 360);
    const at = stage.project(m.getWorldPosition(new THREE.Vector3())), next = (((p + dir) % n) + n) % n, victim = this.crew[next - 1];
    this.ring.tint(TONES[s.color][1]);
    if (isWild(card)) {
      sfx('gem', { vol: 0.8 }); fx.ring(at, TONES[s.color][0], 120); fx.stars(at, 8, TONES[s.color][0]);
      if (p) this.flag(p, two(COLOR_NAMES[s.color]), 'call');
    }
    if (card.value === 'freeze' && s.winner === null) {
      sfx('gem'); fx.sparks(at, '#c8f3ff', 14);
      if (next) { this.flag(next, tr('Skips', 'Pierde turno'), 'fold'); if (this.rng() < 0.45) victim.host.speak(two(OUCH[Math.floor(this.rng() * 3)]), undefined, 1100); victim.host.play('shrug'); } else this.cry(tr('You lose a turn', 'Pierdes un turno'), 'lose');
      await scope.wait(620);
    } else if (card.value === 'flip' && s.winner === null) {
      sfx('whoosh');
      const a = this.ring.flip, b = s.dir;
      await scope.tween(420, k => { this.ring.flip = a + (b - a) * k; }, easeInOut);
      this.ring.dir = s.dir;
    } else if ((card.value === 'plus2' || card.value === 'wild4') && s.winner === null) {
      sfx('stamp', { vol: 0.6 });
      const many = card.value === 'plus2' ? 2 : 4;
      if (s.pending) this.show();
      else if (next) { this.flag(next, `+${many}`, 'raise'); victim.host.play('shrug'); } else this.cry(tr(`You draw ${many}`, `Robas ${many}`), 'lose');
      await scope.wait(380);
    } else if ((card.value === '7' || card.value === '0') && this.rules.peek().sevenZero && s.winner === null) {
      sfx('whoosh');
      this.cry(card.value === '0' ? tr('Hands move on!', '¡Las manos pasan!') : tr('Hands swapped!', '¡Cambio de manos!'), 'push');
    }
    await this.sync();
    if (s.winner === null && s.players[p].hand.length === 1) {
      announce('a/last');
      if (p) { this.crew[p - 1].host.speak(two(LAST[Math.floor(this.rng() * 3)]), undefined, 1500); this.flag(p, tr('Last card!', '¡Última carta!'), 'allin', 2000); } else this.cry(tr('Last card!', '¡Última carta!'), 'win');
      sfx('bell');
      await scope.wait(500);
    }
  }

  private async take(p: number) {
    const s = this.s!, got = drawTurn(s, this.rng);
    if (p && got.length > 1) { this.flag(p, `+${got.length}`, 'raise'); if (this.rng() < 0.5) this.crew[p - 1].host.speak(two(OUCH[Math.floor(this.rng() * 3)]), undefined, 1100); }
    this.tag.set('');
    await this.sync();
  }

  /** Lets every card go to the hand it belongs to now: from the deck, or from hand to hand. */
  private async sync() {
    const s = this.s!, { scope, root } = this.ctx, have = new Map<CCard, [number, CardMesh]>();
    s.players.forEach((_, p) => { for (const m of this.nest(p).items) have.set(m.tag as CCard, [p, m]); });
    let moved = false, fresh = 0;
    for (let p = 0; p < s.players.length; p++) for (const card of s.players[p].hand) {
      const at = have.get(card);
      if (at?.[0] === p) continue;
      if (at) { at[1].light(0); this.nest(at[0]).leave(at[1], root); this.give(p, at[1]); moved = true; }
      else {
        this.give(p, this.fromDeck(card)); fresh++;
        sfx('card', { vol: 0.7 });
        this.names();
        await scope.wait(p ? 110 : 190);
      }
    }
    if (moved || fresh) { this.names(); await scope.wait(moved ? 620 : 240); }
  }

  private async end() {
    const s = this.s!, won = s.winner === 0, points = roundPoints(s), left = s.players[0].hand.length, { scope } = this.ctx;
    await scope.wait(350);
    if (won) {
      const prize = Math.max(50, points);
      this.finish(true, tr('You win!', '¡Ganaste!'), tr(`${points} points were left in their hands.`, `Quedaron ${points} puntos en sus manos.`), prize);
    } else {
      const r = this.crew[s.winner! - 1];
      r.host.play('victory'); r.host.speak(two(r.pal.glad), undefined, 2200);
      this.finish(false, tr(`${r.pal.name} wins`, `Gana ${r.pal.name}`), left === 1 ? tr('You had just one card left.', 'Te quedó una sola carta.') : tr(`You had ${left} cards left.`, `Te quedaron ${left} cartas.`));
    }
    this.names();
  }
}

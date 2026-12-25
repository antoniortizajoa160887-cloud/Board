/** Five Dice: a leather cup, a tray to throw into, five places for the dice you keep, and a score card. */
import * as THREE from 'three';
import { signal } from '@preact/signals';
import { all, type CharacterId } from '../../engine/assets';
import { sfx } from '../../engine/audio';
import { announce, announceEnd } from '../../kit/voice';
import { Cup, Tray } from '../../kit/cup';
import { Die, IVORY, moveDie, NAVY, Toss } from '../../kit/dice';
import type { Shout } from '../../kit/casino';
import { Host } from '../../kit/host';
import type { Rival } from '../../kit/rivals';
import { halfRound } from '../../kit/shapes';
import { deeper, feltOf, printEdge, Table } from '../../kit/table';
import { lang, tr, two, type Two } from '../../lang';
import { bestBox, bestKeep, botBox, botKeep, BOXES, boxScore, done, learn, rollDie, score, total, type Box, type Sheet } from '../../rules/dice';
import { makeRng } from '../../rules/rng';
import { feat } from '../../state/progress';
import { addChips, pref, setPref } from '../../state/save';
import type { Ctx } from '../registry';
import perfect from './perfect';

export type Who = 'alone' | 'coral' | 'ollie' | 'pip';
export const RIVALS: Record<Who, Rival & { hello: Two; pay: number }> = {
  alone: { who: 'moe', name: ['Alone', 'A solas'], pay: 0, hello: ['Let us see how high you get!', '¡A ver hasta dónde llegas!'], note: ['Only you and the score card. Beat your own record.', 'Solo tú y la hoja. Supera tu propio récord.'] },
  coral: { who: 'coral', name: ['Coral', 'Coral'], pay: 100, hello: ['I play with my heart, darling.', 'Yo juego con el corazón, cariño.'], note: ['Coral throws and hopes. Good for a start.', 'Coral tira y espera. Bien para empezar.'] },
  ollie: { who: 'ollie', name: ['Ollie', 'Ollie'], pay: 200, hello: ['A fair game. You first!', 'Juego limpio. ¡Tú primero!'], note: ['Ollie plays well, without taking big risks.', 'Ollie juega bien, sin grandes riesgos.'] },
  pip: { who: 'pip', name: ['Pip', 'Pip'], pay: 400, hello: ['I counted every chance.', 'Yo conté cada posibilidad.'], note: ['Pip counts the chances before every roll.', 'Pip calcula las posibilidades antes de cada tirada.'] },
};
const S = 0.34, AREA = { x0: -1.47, x1: 1.47, z0: -0.98, z1: 0.64 }, ROW = 1.12;
const slot = (k: number) => ({ x: -1.3 + k * 0.47, z: ROW });

export class FiveDice {
  readonly phase = signal<'busy' | 'play' | 'over'>('busy');
  readonly turn = signal<0 | 1>(0);
  /** Rolls left in this turn, the dice on the table (null before the first roll), and the ones kept. */
  readonly left = signal(3);
  readonly dice = signal<number[] | null>(null);
  readonly keep = signal<boolean[]>([false, false, false, false, false]);
  readonly pick = signal<Box | null>(null);
  readonly cards = signal<[Sheet, Sheet]>([{}, {}]);
  readonly fresh = signal('');
  readonly shout = signal<Shout | null>(null);
  /** A few words in the middle of the top line. */
  readonly note = signal('');
  readonly sheet = signal(false);
  readonly gain = signal(0);
  readonly rival = signal<Who>(pref<string>('fivedice.rival', 'ollie') as Who);
  against: Who = 'ollie';

  private host: Host | null = null;
  private readonly hosts = new Map<CharacterId, Host>();
  private readonly sets: Die[][] = [];
  private cup!: Cup;
  private spots: { x: number; z: number; yaw: number }[] = [];
  private slots: (number | null)[] = [null, null, null, null, null];
  private readonly rng = makeRng((Math.random() * 2 ** 32) >>> 0);

  constructor(private readonly ctx: Ctx) {}

  get best() { return pref<number>('fivedice.best', 0); }

  async open() {
    const { ctx } = this, { scope, stage, root, input } = ctx;
    learn(perfect);
    if (!RIVALS[this.rival.peek()]) this.rival.value = 'ollie';
    await all([this.friend(RIVALS[this.rival.peek()].who)], ctx.loading);
    const shape = halfRound(6.2, -1.4, 2.9), table = new Table({ shape, felt: deeper(feltOf('boards'), 0.62), rail: '#27306f', print: (g, at) => printEdge(g, at, shape, 0.1) });
    this.cup = new Cup(); this.cup.rest = { x: 1.22, z: ROW + 0.02 }; this.cup.home();
    root.add(table, new Tray(AREA, { slots: 5, size: S, first: slot(0), step: 0.47 }), this.cup);
    for (const look of [IVORY, NAVY]) {
      const set = Array.from({ length: 5 }, () => { const d = new Die(S, look); d.visible = false; root.add(d); return d; });
      this.sets.push(set);
    }
    this.sets[0].forEach((d, i) => input.tap(scope, d, () => this.toggle(i), { when: () => this.phase.peek() === 'play' && !!this.dice.peek() && this.left.peek() > 0, reach: 24 }));
    input.tap(scope, this.cup, () => { this.roll(); }, { when: () => this.phase.peek() === 'play' && this.left.peek() > 0, reach: 20 });
    input.key(scope, (key, down) => {
      if (!down || this.phase.peek() !== 'play') return false;
      if (key === ' ' || key === 'r') { this.roll(); return true; }
      if (/^[1-5]$/.test(key) && this.dice.peek() && this.left.peek()) { this.toggle(+key - 1); return true; }
      if (key === 'Enter' && this.pick.peek()) { this.take(); return true; }
      return false;
    });
    input.onAny = () => { if (this.phase.peek() === 'busy') scope.hurry(); };
    stage.shadowBox(2.4, 0, 0.2);
    scope.onEnd(stage.onResize(() => this.view(0)));
    scope.onEnd(lang.subscribe(() => stage.dirty()));
    this.view(0);
    this.start();
  }

  private async friend(who: CharacterId) {
    let h = this.hosts.get(who);
    if (!h) { h = await Host.seat(this.ctx, who, { z: -1.86, size: 2 }); this.hosts.set(who, h); }
    for (const o of this.hosts.values()) o.visible = o === h;
    this.host = h;
  }

  private view(ms: number) {
    const { stage } = this.ctx, { w, h } = stage.safe, low = h < w * 0.78;
    // On short phones the tray comes first; the friend looks over its rim.
    stage.view({ pitch: low ? 66 : 58, fov: 30, see: low ? [[-1.72, 0, 1.4], [1.72, 0, 1.4], [0, 0, -1.2]] : [[-1.74, 0, 1.42], [1.74, 0, 1.42], [0, 1.16, -1.86]], align: 0.3, pad: 0.012 }, ms);
    stage.dirty();
  }

  start() {
    this.sheet.value = false; this.against = this.rival.peek(); setPref('fivedice.rival', this.against);
    this.cards.value = [{}, {}]; this.fresh.value = ''; this.shout.value = null;
    this.ctx.scope.run(async () => {
      const r = RIVALS[this.against];
      this.phase.value = 'busy';
      for (const s of this.sets) for (const d of s) d.visible = false;
      await this.friend(r.who);
      this.host!.play('wave', { times: 1 }); this.host!.speak(two(r.hello), undefined, 2000);
      this.begin(0);
    });
  }

  private begin(side: 0 | 1) {
    this.note.value = ''; this.turn.value = side; this.left.value = 3; this.dice.value = null; this.pick.value = null;
    this.keep.value = [false, false, false, false, false]; this.slots = [null, null, null, null, null];
    for (const s of this.sets) for (const d of s) d.visible = false;
    void this.cup.goTo(this.ctx.scope, side ? { x: -1.3, z: -1.62 } : { x: 1.22, z: ROW + 0.02 }, !!this.cup.moved);
    this.cup.fill(this.sets[side][0].material);
    if (side === 0) { this.phase.value = 'play'; this.host!.relax(); } else { this.phase.value = 'busy'; this.ctx.scope.run(() => this.theirs()); }
  }

  // ---- throwing ----
  private async toss(side: 0 | 1) {
    const { scope, stage } = this.ctx, set = this.sets[side], keep = this.keep.peek(), go = [0, 1, 2, 3, 4].filter(i => !keep[i]), old = this.dice.peek();
    const values = (old ?? [1, 1, 1, 1, 1]).map((v, i) => (keep[i] ? v : rollDie(this.rng)));
    if (old) await Promise.all(go.map((i, k) => this.cup.catch1(scope, set[i], k * 60)));
    for (const i of go) set[i].visible = false;
    const back = side ? -1 : 1, hand = { x: side ? -0.5 : 0.55, y: 1.05, z: back * (side ? 1.75 : 2.1) };
    const throwing = new Toss({ count: go.length, size: S, walls: AREA, rest: { x0: AREA.x0 + 0.03, x1: AREA.x1 - 0.03, z0: AREA.z0 + 0.03, z1: AREA.z1 - 0.03 }, from: hand, aim: { x: (this.rng() - 0.5) * 0.7, z: -0.12 }, flight: 0.4, spin: 15 }, this.rng);
    await this.cup.shake(scope, hand, back);
    for (const i of go) set[i].visible = true;
    void this.cup.goHome(scope, 520);
    await throwing.play(scope, go.map(i => set[i]), go.map(i => values[i]));
    go.forEach((i, k) => { const d = set[i], f = new THREE.Vector3(1, 0, 0).applyQuaternion(d.quaternion.clone().multiply(Die.pose(values[i]).invert())); d.value = values[i]; this.spots[i] = { ...throwing.rest[k], yaw: Math.atan2(-f.z, f.x) }; });
    this.left.value--; this.dice.value = values;
    if (new Set(values).size === 1) { sfx('gem'); for (const d of set) this.ctx.fx.sparks(stage.project(d.position), '#ffd873', 10); this.cry(tr('Five of a kind!', '¡Cinco iguales!'), 'big', 1700); }
  }

  /** Puts a die on the row of kept dice, or back into the tray. */
  private move(side: 0 | 1, i: number, on: boolean) {
    const d = this.sets[side][i];
    if (on) { const k = this.slots.indexOf(null); this.slots[k] = i; this.keep.value = this.keep.peek().map((x, j) => (j === i ? true : x)); return moveDie(this.ctx.scope, d, { ...slot(k), y: 0.015 }, 260, { lift: 0.35 }); }
    this.slots[this.slots.indexOf(i)] = null; this.keep.value = this.keep.peek().map((x, j) => (j === i ? false : x));
    return moveDie(this.ctx.scope, d, this.spots[i], 260, { lift: 0.35 });
  }
  toggle(i: number) { if (this.phase.peek() !== 'play' || !this.dice.peek()) return; sfx('pick', { vol: 0.5 }); void this.move(0, i, !this.keep.peek()[i]); }

  roll() {
    if (this.phase.peek() !== 'play' || !this.left.peek()) return;
    if (this.keep.peek().every(Boolean)) { this.ctx.toast(tr('All five are kept. Score them, or put one back.', 'Guardaste los cinco. Anótalos o devuelve uno.'), 'info'); return; }
    this.phase.value = 'busy'; this.pick.value = null; this.note.value = '';
    this.ctx.scope.run(async () => {
      this.host!.look(0, 0, 0.6);
      await this.toss(0);
      if (!this.left.peek()) this.pick.value = bestBox(this.cards.peek()[0], this.dice.peek()!);
      this.phase.value = 'play';
    });
  }

  /** The bulb: keeps the best dice, or points at the best box. */
  help() {
    const d = this.dice.peek(), s = this.cards.peek()[0];
    if (this.phase.peek() !== 'play' || !d) return;
    sfx('pick');
    const k = this.left.peek() ? bestKeep(s, d, this.left.peek()) : null;
    if (!k) { this.pick.value = bestBox(s, d); this.hint(tr('Take this box', 'Anota aquí')); return; }
    this.pick.value = null;
    k.forEach((on, i) => { if (on !== this.keep.peek()[i]) void this.move(0, i, on); });
    this.hint(k.some(Boolean) ? tr('Keep these', 'Guarda estos') : tr('Throw all five', 'Tira los cinco'));
  }
  private hint(text: string) {
    this.note.value = text;
    void this.ctx.scope.wait(3200).then(() => { if (this.note.peek() === text) this.note.value = ''; }).catch(() => {});
  }

  choose(b: Box) {
    if (this.phase.peek() !== 'play' || !this.dice.peek() || this.cards.peek()[0][b] !== undefined) return;
    if (this.pick.peek() === b) { this.take(); return; }
    this.pick.value = b; sfx('tap');
  }

  take() {
    const b = this.pick.peek();
    if (this.phase.peek() !== 'play' || !b) return;
    this.phase.value = 'busy';
    this.ctx.scope.run(() => this.write(0, b));
  }

  private async write(side: 0 | 1, b: Box) {
    const { scope, fx } = this.ctx, d = this.dice.peek()!, v = boxScore(b, d), s = { ...this.cards.peek()[side] }, before = s.extra ?? 0;
    score(s, b, d);
    this.cards.value = side ? [this.cards.peek()[0], s] : [s, this.cards.peek()[1]];
    this.fresh.value = `${side}${b}`; this.pick.value = null;
    sfx(v ? 'stamp' : 'no', { vol: v ? 0.7 : 0.5 });
    const cell = document.getElementById(`fd-${b}`)?.getBoundingClientRect(), at = cell && { x: cell.right - (side ? 20 : 60), y: cell.top + cell.height / 2 };
    if (at && v) fx.sparks(at, side ? '#9fd8ff' : '#ffd873', v >= 25 ? 22 : 9);
    if ((s.extra ?? 0) > before) this.cry(tr('+100 for another five of a kind!', '¡+100 por otros cinco iguales!'), 'big', 1800);
    if (v >= 25 || (b === 'five' && v)) { sfx(v >= 40 ? 'win' : 'level', { vol: 0.8 }); if (at && v >= 40) fx.stars(at, 8); if (!side) this.host!.play('cheer', { times: 1 }); }
    if (side === 0 && b === 'five' && v) { feat('fivedice'); fx.confetti(80); announce('g/big'); }
    await scope.wait(side ? 750 : 620);
    const vs = this.against !== 'alone';
    if (done(s) && (side === 1 || !vs)) { await this.end(); return; }
    this.begin(vs ? (side ? 0 : 1) : 0);
  }

  private async theirs() {
    const { scope } = this.ctx, h = this.host!, me = this.against, s = this.cards.peek()[1];
    h.look(0, 0, 0.7);
    await scope.wait(420);
    for (;;) {
      await this.toss(1);
      const d = this.dice.peek()!, left = this.left.peek();
      if (!left) break;
      let k: boolean[] | null = me === 'pip' ? bestKeep(s, d, left) : botKeep(s, d);
      if (me === 'coral' && this.rng() < 0.35) k = d.map(() => this.rng() < 0.45);
      if (!k || k.every(Boolean)) break;
      h.play('think', { times: 1 });
      await scope.wait(380);
      await Promise.all(k.map((on, i) => (on === this.keep.peek()[i] ? null : this.move(1, i, on))));
      await scope.wait(320);
    }
    const b = me === 'pip' ? bestBox(s, this.dice.peek()!) : botBox(s, this.dice.peek()!);
    await scope.wait(420);
    this.pick.value = b; sfx('tap', { vol: 0.5 });
    await scope.wait(560);
    await this.write(1, b);
  }

  private cries = 0;
  private cry(text: string, tone: Shout['tone'], ms: number) {
    const n = ++this.cries;
    this.shout.value = { text, tone, at: this.ctx.stage.project(new THREE.Vector3(0, 0, -0.95)).y };
    void this.ctx.scope.wait(ms).then(() => { if (n === this.cries) this.shout.value = null; }).catch(() => {});
  }

  private async end() {
    const { ctx } = this, { scope, fx } = ctx, vs = this.against !== 'alone', [a, b] = this.cards.peek().map(total), won = vs ? a > b : a >= 200;
    const record = a > this.best, gain = vs ? (a > b ? RIVALS[this.against].pay : a === b ? 50 : 0) : Math.floor(a / 2);
    if (record) setPref('fivedice.best', a);
    this.gain.value = gain; if (gain) addChips(gain);
    announceEnd(a === b && vs ? null : won);
    if (won) { sfx('bigwin'); fx.confetti(100); this.host!.play(vs ? 'shrug' : 'victory', { times: 1 }); } else { sfx(vs && a !== b ? 'lose' : 'level'); this.host!.play(vs ? 'victory' : 'cheer', { times: 1 }); }
    ctx.played({ won: vs ? (a === b ? null : won) : won, gain, score: a });
    await scope.wait(1300);
    this.phase.value = 'over';
  }

  /** Boxes still open for this player. */
  open1(side: 0 | 1) { return BOXES.filter(b => this.cards.peek()[side][b] === undefined); }
}

/** Dominoes on the harbor table, for the player and one to three friends. */
import { signal } from '@preact/signals';
import * as THREE from 'three';
import { loop, sfx } from '../../engine/audio';
import type { Label } from '../../engine/labels';
import { Rack } from '../../kit/nest';
import { Lounge } from '../../kit/lounge';
import { paint, rounded } from '../../kit/paint';
import { feltOf, type Print } from '../../kit/table';
import { tr, two } from '../../lang';
import { domBot, domDraw, domMoves, domPass, domPlay, domScore, ends, endSum, fives, fullSet, handPips, isDouble, newDomGame, over, withTile, type DomGame, type DomMode, type DomMove, type Tile } from '../../rules/dominoes';
import { shuffle } from '../../rules/rng';
import { pref, setPref } from '../../state/save';
import type { Ctx } from '../registry';
import { Course } from './line';
import { Domino, put, Ring, send, Stand, THICK, type Put } from './tiles';

type Act = { do: 'play'; move: DomMove } | { do: 'draw' } | { do: 'pass' } | { do: 'next' };
type Side = 'L' | 'R';
export type Can = 'wait' | 'play' | 'side' | 'draw' | 'pass' | 'next';
export const MATCH = 100;

export class Dominoes extends Lounge {
  protected readonly felt = { felt: feltOf('boards'), rail: '#5b3413', planks: ['#6d4229', '#2a140b'] as [string, string], rope: '#d8b67c' };
  readonly can = signal<Can>('wait');
  readonly mode = signal<DomMode>(pref<string>('dominoes.mode', 'draw') as DomMode);
  readonly match = signal<boolean>(pref<number>('dominoes.match', 0) === 1);
  readonly pile = signal(0);
  readonly mine = signal(0);
  /** The round on the table (also used by the self-play test). */
  g: DomGame | null = null;

  private readonly tiles = new Map<string, Domino>(fullSet().map(t => [t.join(), new Domino(t)]));
  private get all() { return [...this.tiles.values()]; }
  private rack!: Rack<Domino>;
  private stands: Stand[] = [];
  private ring: Ring | null = null;
  private points: number[] = [];
  private round = 0;
  private reply: ((a: Act) => void) | null = null;
  private moves: DomMove[] = [];
  private picked: Domino | null = null;
  private readonly ghosts = { L: ghost(), R: ghost() };
  /** The place to tap for a tile from the pile. */
  private readonly pad = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false }));
  private left!: Label; private sum!: Label; private gain!: Label;
  private course = this.layout(false);

  constructor(ctx: Ctx) { super(ctx, 'dominoes', ['moe', 'coral', 'pip']); }

  private layout(wide: boolean) { return new Course([1, 0.9, 0.81, 0.73, 0.656, 0.59].map(k => k * (wide ? 0.37 : 0.3)), () => { const f = this.field(); return { w: f.w, h: f.h }; }); }
  /** The object of a tile, whichever way round it is written. */
  private piece(t: Tile) { return this.tiles.get((t[0] <= t[1] ? [t[0], t[1]] : [t[1], t[0]]).join())!; }
  get points5() { return this.mode.peek() === 'fives' || this.match.peek(); }

  async open() {
    const { ctx } = this, { root, scope, input } = ctx;
    this.rack = new Rack<Domino>(scope, ctx.stage, input, {
      size: [1, 2], tall: [106, 122], apart: true, sort: true,
      tap: d => this.touch(d), drop: (d, at) => this.drop(d, at), grab: d => this.grab(d),
    });
    this.left = ctx.labels.add(scope, new THREE.Vector3(), 'total'); this.sum = ctx.labels.add(scope, new THREE.Vector3(), 'total'); this.gain = ctx.labels.add(scope, new THREE.Vector3(), 'gain');
    root.add(this.rack, this.pad, this.ghosts.L, this.ghosts.R, ...this.all);
    await this.build();
    ctx.loading(0.8);
    for (const s of ['L', 'R'] as Side[]) input.tap(scope, this.ghosts[s], () => this.choose(s), { when: () => this.can.peek() === 'side' && this.ghosts[s].visible, reach: 40 });
    input.tap(scope, this.pad, () => this.draw(), { when: () => this.can.peek() === 'draw', reach: 40 });
    input.key(scope, (key, down) => {
      if (!down) return false;
      if (key === 'd' || key === ' ' || key === 'Enter') { if (this.can.peek() === 'next') this.next(); else if (this.can.peek() === 'pass') this.pass(); else this.draw(); return true; }
      if (key === 'ArrowLeft' || key === 'ArrowRight') { this.choose(key === 'ArrowLeft' ? 'L' : 'R'); return true; }
      if (key === 'h') { this.hint(); return true; }
      const i = '1234567890'.indexOf(key);
      if (i >= 0 && this.rack.items[i]) { this.touch(this.rack.items[i]); return true; }
      return false;
    });
    scope.frame((_, now) => { const k = 0.72 + 0.28 * Math.sin(now / 210); for (const s of ['L', 'R'] as Side[]) (this.ghosts[s].material as THREE.MeshBasicMaterial).opacity = k; }, true);
    this.live();
    this.crew[0].host.play('wave');
    this.crew[0].host.speak(two(this.crew[0].pal.hello), undefined, 1800);
    this.phase.value = 'setup';
  }

  // ---- places ----
  /** Where a friend's rack stands: in front of the name plate. */
  private rackAt(i: number) { const f = this.crew[i].spot.fan, by = this.wide.peek() ? 0.25 : 0.2; return { x: f.x * (this.wide.peek() ? 0.93 : 0.96), z: f.z + by }; }
  /** The free part of the table: between the friends' racks and the player's own tiles. */
  private field() {
    const { stage } = this.ctx, { x, y, w, h } = stage.safe, wide = this.wide.peek();
    const low = stage.onPlane(x + w / 2, y + h - Math.max(this.rack?.tall ?? 0, 110) - 20), z1 = Math.min(low?.z ?? 2, wide ? 2.35 : 2.6);
    const y0 = this.yardAt(0), racks = Math.max(...this.crew.map((_, i) => this.rackAt(i).z)) + 0.15, z0 = wide || this.n > 2 ? racks : Math.max(racks, y0.z + y0.size * 1.35 + 0.14), edge = stage.onPlane(x + w - 12, y + h * 0.62)?.x ?? 1.6;
    return { x: 0, z: (z0 + z1) / 2, w: wide ? 5.5 : Math.min(3.5, edge * 2), h: z1 - z0 };
  }
  private yardAt(k: number): Put {
    const wide = this.wide.peek(), size = wide ? 0.27 : 0.2, col = k % 4, level = Math.floor(k / 4), y = (level + 0.5) * THICK * size + 0.002;
    const jig = ((k * 37) % 7 - 3) * 0.012;
    if (wide) return { x: 3.12 + (col % 2) * size * 1.12, z: 0.42 + (col >> 1) * size * 2.12, y, size, closed: true, turn: jig };
    const x = this.n === 1 ? 0.92 : -0.33, z = this.rackAt(0).z + (this.n === 1 ? 0 : -0.1);
    return { x: x + col * size * 1.1, z, y, size, closed: true, turn: jig };
  }
  private ringSpot() { const wide = this.wide.peek(); return { x: 0, z: wide ? 0.62 : 0.68, r: wide ? 1.2 : 0.98, size: wide ? 0.3 : 0.255 }; }

  protected print(_g: CanvasRenderingContext2D, _at: Print) { /* the wood and the gold bands are enough */ }

  protected settle() {
    if (!this.rack) return;
    const wide = this.wide.peek(), n = this.n, { root, scope } = this.ctx;
    this.crew.forEach((r, i) => {
      const at = { ...this.rackAt(i), turn: r.spot.fan.turn, size: wide ? 0.22 : n > 2 ? 0.143 : 0.155, most: wide ? 1.75 : n > 2 ? 1.02 : 1.16 };
      if (this.stands[i]) this.stands[i].shift(at); else root.add(this.stands[i] = new Stand(scope, at));
      this.stands[i].visible = true;
    });
    for (let i = n; i < this.stands.length; i++) this.stands[i].visible = false;
    const y0 = this.yardAt(0), y1 = this.yardAt(3);
    this.course = this.layout(wide);
    this.pad.position.set((y0.x + y1.x) / 2, 0.12, (y0.z + y1.z) / 2);
    this.left?.to(new THREE.Vector3((y0.x + y1.x) / 2, 0.1, Math.max(y0.z, y1.z) + y0.size * 1.35));
    if (this.g) { this.g.yard.forEach((t, k) => put(this.piece(t), this.yardAt(k))); void this.lineOut(null, 1); }
    else if (this.phase.peek() !== 'play') this.stand();
  }
  /** The ring of standing tiles before a game. */
  private stand() {
    this.ring = new Ring(this.all, this.ringSpot());
    this.ring.stand();
    for (const d of this.all) { d.light(0); d.shade = false; }
  }

  protected override names() {
    const g = this.g, on = !!g && this.phase.peek() !== 'setup';
    this.crew.forEach((r, i) => {
      const n = g?.hands[i + 1]?.length ?? 0;
      r.plate.set(!on ? r.pal.name : `${r.pal.name}\n${this.points5 ? `${this.points[i + 1] ?? 0} ${tr('pts', 'pts')}` : n}`);
      r.plate.look(`seat${on && g!.winner === i + 1 ? ' win' : on && !over(g!) && g!.turn === i + 1 ? ' on' : ''}`);
    });
    this.mine.value = this.points[0] ?? 0;
  }

  setMode(m: DomMode) { this.mode.value = m; setPref('dominoes.mode', m); }
  setMatch(on: boolean) { this.match.value = on; setPref('dominoes.match', on ? 1 : 0); }

  // ---- what the player does ----
  draw() { if (this.can.peek() === 'draw') this.reply?.({ do: 'draw' }); }
  pass() { if (this.can.peek() === 'pass') this.reply?.({ do: 'pass' }); }
  next() { if (this.can.peek() === 'next') this.reply?.({ do: 'next' }); }

  private movesOf(d: Domino) { const g = this.g; return g ? this.moves.filter(m => this.piece(g.hands[0][m.tile]) === d) : []; }
  touch(d: Domino) {
    const can = this.can.peek();
    if (can !== 'play' && can !== 'side') { if (can !== 'wait') { sfx('no'); this.tell(); } return; }
    if (this.picked === d) { this.unpick(); return; }
    const ms = this.movesOf(d);
    if (!ms.length) { sfx('no'); this.unpick(); void this.shiver(d); return; }
    if (ms.length === 1) { this.reply?.({ do: 'play', move: ms[0] }); return; }
    this.picked = d; this.can.value = 'side'; sfx('pick');
    this.aim(d, ms.map(m => m.side)); this.mark(); this.tell();
  }
  choose(side: Side) {
    const move = this.picked && this.movesOf(this.picked).find(m => m.side === side);
    if (this.can.peek() === 'side' && move) this.reply?.({ do: 'play', move });
  }
  private unpick() { if (!this.picked) return; this.picked = null; this.aim(null); this.can.value = 'play'; this.mark(); this.tell(); }
  private grab(d: Domino | null) {
    if (this.can.peek() !== 'play' && this.can.peek() !== 'side') return;
    if (d) { this.picked = null; this.can.value = 'play'; this.aim(d, this.movesOf(d).map(m => m.side)); }
    else if (this.can.peek() === 'play') this.aim(null);
  }
  private drop(d: Domino, at: { x: number; y: number }) {
    const ms = this.can.peek() === 'play' ? this.movesOf(d) : [];
    if (!ms.length) { sfx('no'); return false; }
    const far = (s: Side) => { const p = this.ctx.stage.project(this.ghosts[s].position); return Math.hypot(p.x - at.x, p.y - at.y); };
    const move = ms.length === 1 ? ms[0] : ms.reduce((a, b) => (far(a.side) <= far(b.side) ? a : b));
    this.reply?.({ do: 'play', move });
    return true;
  }
  hint() {
    if (this.can.peek() !== 'play' && this.can.peek() !== 'side') { this.tell(); return; }
    const g = this.g!, m = domBot(g, this.rng); if (!m) return;
    const d = this.piece(g.hands[0][m.tile]);
    this.unpick(); sfx('star', { vol: 0.6 });
    this.picked = d; this.can.value = 'side'; this.aim(d, [m.side]); this.mark();
    d.light(1, '#6ff2e0');
    this.status.value = tr('A good one. Tap where it glows to put it there.', 'Esta es buena. Toca donde brilla para ponerla.');
  }
  private async shiver(d: Domino) {
    const body = d.body; this.status.value = tr('That one does not fit now.', 'Esa no encaja ahora.');
    await this.ctx.scope.tween(300, k => { body.position.x = Math.sin(k * 19) * 0.09 * (1 - k); }); body.position.x = 0;
  }

  /** Shows where a tile would lie. */
  private aim(d: Domino | null, sides: Side[] = []) {
    const g = this.g; this.ghosts.L.visible = this.ghosts.R.visible = false;
    this.ctx.stage.dirty();
    if (!d || !g || !sides.length) return;
    if (!g.line.length) { const o = this.ghosts[sides[0]], f = this.field(), l = this.course.peek([d.tile], 0).lies[0]; o.position.set(f.x + l.x, 0.03, f.z + l.z); o.rotation.y = Math.atan2(l.dx, l.dz); o.scale.setScalar(this.course.size); o.visible = true; return; }
    const now = this.course.peek(g.line, g.start), f = this.field();
    for (const s of sides) {
      const line = withTile(g.line, d.tile, s), start = g.start + (s === 'L' ? 1 : 0), to = this.course.peek(line, start), at = s === 'L' ? 0 : line.length - 1, by = s === 'L' ? 1 : at - 1, old = s === 'L' ? 0 : g.line.length - 1;
      const o = this.ghosts[s], l = to.lies[at], q = to.lies[by], e = now.lies[old], k = now.size / to.size;
      o.position.set(f.x + e.x + (l.x - q.x) * k, 0.03, f.z + e.z + (l.z - q.z) * k);
      o.rotation.y = Math.atan2(l.dx, l.dz); o.scale.setScalar(now.size); o.visible = true;
    }
  }
  /** Raises what fits, darkens what does not, and lights the two free ends. */
  private mark() {
    const g = this.g!, can = this.can.peek(), on = can === 'play' || can === 'side', fit = new Set(on ? this.moves.map(m => this.piece(g.hands[0][m.tile])) : []);
    this.rack.raise(this.picked ? [this.picked] : fit);
    for (const d of this.rack.items) { d.shade = on ? !fit.has(d) : can === 'draw' || can === 'pass'; d.light(d === this.picked ? 1 : on && fit.has(d) ? 0.55 : 0); }
    g.line.forEach((t, i) => this.piece(t).light(on && (i === 0 || i === g.line.length - 1) && !this.picked ? 0.7 : 0));
    g.yard.forEach((t, i) => this.piece(t).light(can === 'draw' && i < 4 ? 0.9 : 0));
    this.ctx.stage.dirty();
  }
  private tell() {
    const g = this.g, can = this.can.peek(); if (!g) return;
    const e = ends(g), fit = e ? (e[0] === e[1] ? `${e[0]}` : tr(`${e[0]} or ${e[1]}`, `${e[0]} o ${e[1]}`)) : '';
    this.status.value = can === 'side' ? tr('It fits both ends. Tap where it should go.', 'Encaja en los dos lados. Toca dónde ponerla.')
      : can === 'draw' ? tr(`Nothing with ${fit}. Take from the pile.`, `Nada con ${fit}. Toma del montón.`)
      : can === 'pass' ? tr(`Nothing with ${fit}. You have to pass.`, `Nada con ${fit}. Tienes que pasar.`)
      : can === 'play' ? (e ? tr(`Your turn: a tile with ${fit}.`, `Tu turno: una ficha con ${fit}.`) : g.opener ? tr('You have the highest double. Open with it.', 'Tienes el doble más alto. Sal con él.') : tr('You open. Any tile you like.', 'Sales tú. Con la que quieras.'))
      : g.turn && !over(g) ? tr(`${this.crew[g.turn - 1].pal.name} is thinking …`, `${this.crew[g.turn - 1].pal.name} está pensando …`) : '';
  }

  // ---- a game ----
  protected override reset() {
    this.g = null; this.points = []; this.round = 0; this.course.clear(); this.aim(null); this.can.value = 'wait';
    this.left.set(''); this.sum.set(''); this.gain.set('');
    for (const r of this.crew) r.note.set('');
    this.collect(); this.stand(); this.names();
  }
  /** Every tile leaves the hands and the racks. */
  private collect() {
    const { root } = this.ctx;
    for (const d of [...this.rack.items]) this.rack.leave(d, root);
    for (const s of this.stands) { for (const d of [...s.items]) s.leave(d, root); s.show(false); }
    for (const d of this.all) { d.light(0); d.shade = false; }
  }

  protected async game() {
    const { scope } = this.ctx;
    this.phase.value = 'busy'; this.status.value = '';
    this.points = Array(this.n + 1).fill(0) as number[]; this.round = 0;
    let first = -1;
    if (this.ring) { const r = this.ring; this.ring = null; await r.fall(scope, i => sfx('tick', { vol: 0.55, rate: 0.75 + (i % 5) * 0.05 + i * 0.012 })); await scope.wait(160); }
    for (;;) {
      this.round++;
      await this.deal(first);
      const g = this.g!;
      this.phase.value = 'play';
      while (!over(g)) { this.names(); if (g.turn === 0) await this.my(); else await this.theirs(g.turn); }
      await this.settleUp();
      if (!this.match.peek() || Math.max(...this.points) >= MATCH) break;
      first = g.winner ?? first;
      this.can.value = 'next';
      this.status.value = tr(`Round ${this.round} is over. First to ${MATCH} points wins.`, `Terminó la ronda ${this.round}. Gana quien llegue a ${MATCH} puntos.`);
      await new Promise<Act>(r => { this.reply = r; }); this.reply = null; this.can.value = 'wait'; this.shout.value = null;
      sfx('tap'); this.phase.value = 'busy';
    }
    this.finale();
  }

  private async deal(first: number) {
    const { scope } = this.ctx, wide = this.wide.peek(), spot = this.ringSpot(), size = wide ? 0.27 : 0.21, rnd = this.rng;
    this.g = null; this.course.clear(); this.collect(); this.left.set(''); this.sum.set('');
    for (const r of this.crew) { r.note.set(''); r.host.relax(); }
    // Face down, and stirred well.
    const cell = (k: number): Put => ({ x: spot.x + ((k % 7) - 3) * size * 1.2 + (rnd() - 0.5) * size * 0.14, z: spot.z + (Math.floor(k / 7) - 1.5) * size * 2.2 + (rnd() - 0.5) * size * 0.14, size, closed: true, turn: (rnd() - 0.5) * 0.24 });
    const still = loop('tumble', 0.5), all = this.all, order = () => shuffle(all.map((_, i) => i), rnd);
    for (const [ms, by, lift] of [[620, 1.5, 0.3], [560, -1.7, 0.09], [480, 1.2, 0.07]]) { const at = order(); await Promise.all(all.map((d, i) => send(scope, d, cell(at[i]), ms, { lift: lift * (0.4 + rnd() * 0.9), round: { x: spot.x, z: spot.z, by }, delay: rnd() * 60 }))); }
    still(0.25);
    const g = this.g = newDomGame(rnd, this.n + 1, this.mode.peek(), first);
    for (let k = 0; k < 7; k++) for (let p = 0; p <= this.n; p++) {
      const d = this.piece(g.hands[p][k]);
      if (p) this.stands[p - 1].join(d); else this.rack.join(d);
      sfx('slide', { vol: 0.3, rate: 1.1 + rnd() * 0.25 });
      await scope.wait(46);
    }
    await Promise.all(g.yard.map((t, k) => send(scope, this.piece(t), this.yardAt(k), 420, { lift: 0.1 + k * 0.012, delay: k * 24 })));
    this.count(); this.names();
    await scope.wait(280);
  }
  private count() { const n = this.g?.yard.length ?? 0; this.pile.value = n; this.left.set(n ? `${n}` : ''); }

  private async my() {
    const g = this.g!, { scope } = this.ctx;
    for (const r of this.crew) r.host.relax();
    sfx('pop', { vol: 0.5 });
    for (;;) {
      this.moves = domMoves(g, 0);
      this.can.value = this.moves.length ? 'play' : g.yard.length && g.mode !== 'block' ? 'draw' : 'pass';
      this.mark(); this.tell();
      const act = await new Promise<Act>(r => { this.reply = r; });
      this.reply = null; this.picked = null; this.can.value = 'wait'; this.aim(null); this.mark();
      if (act.do === 'play') return this.lay(0, act.move);
      if (act.do === 'pass') { domPass(g); sfx('knock', { vol: 0.6 }); this.status.value = tr('You pass.', 'Pasas.'); await scope.wait(420); return undefined; }
      this.status.value = '';
      while (!domMoves(g, 0).length && domDraw(g)) { this.rack.join(this.piece(g.hands[0][g.hands[0].length - 1])); sfx('slide', { vol: 0.5 }); this.count(); await scope.wait(330); }
      if (domMoves(g, 0).length) sfx('pop');
      if (g.line.length) void this.lineOut(null, 240);
    }
  }

  private async theirs(p: number) {
    const g = this.g!, { scope } = this.ctx, r = this.crew[p - 1], say = (en: string, es: string, ms = 1300) => r.host.speak(tr(en, es), undefined, ms);
    this.tell();
    r.host.look(r.spot.fan.x * 0.9, r.spot.fan.z + 0.1, 0.2);
    await scope.wait(480 + this.rng() * 520);
    if (!domMoves(g, p).length && g.mode !== 'block' && g.yard.length) {
      say('Nothing fits …', 'Nada encaja …', 1100);
      while (!domMoves(g, p).length && domDraw(g)) { this.stands[p - 1].join(this.piece(g.hands[p][g.hands[p].length - 1])); sfx('slide', { vol: 0.35 }); this.count(); this.names(); await scope.wait(300); }
      await scope.wait(240);
    }
    const m = domBot(g, this.rng);
    if (!m) { domPass(g); sfx('knock', { vol: 0.6 }); say('I pass.', '¡Paso!'); r.host.play('shrug'); await scope.wait(760); return; }
    const t = g.hands[p][m.tile];
    if (isDouble(t) && t[0] > 3) say(`Double ${t[0]}!`, `¡Doble ${t[0]}!`, 1200);
    else if (g.hands[p].length === 2) say('Just one left!', '¡Me queda una!', 1500);
    await this.lay(p, m);
  }

  /** A tile goes from a hand to the end of the line. */
  private async lay(p: number, m: DomMove) {
    const g = this.g!, { root, stage, fx, scope } = this.ctx, t = g.hands[p][m.tile], d = this.piece(t), twin = isDouble(t);
    if (p) { this.stands[p - 1].leave(d, root); this.crew[p - 1].host.point(0, this.field().z, 220); } else this.rack.leave(d, root);
    d.light(0); d.shade = false;
    const gain = domPlay(g, m);
    sfx('whoosh', { vol: 0.25 });
    this.names();
    await this.lineOut(d, p ? 430 : 330);
    sfx('wood', { rate: twin ? 1.05 : 1.28, vol: 0.9 }); if (twin) stage.shake(0.035, 220);
    fx.sparks(stage.project(d.position), '#ffe6a8', twin ? 12 : 6, 0.6);
    this.names();
    if (g.mode === 'fives') {
      const f = this.field(), n = endSum(g.line);
      this.sum.to(new THREE.Vector3(f.x - f.w / 2 + 0.4, 0.05, this.n > 2 ? f.z - f.h / 2 + 0.05 : this.rackAt(0).z + 0.02)); this.sum.set(tr(`Ends ${n}`, `Puntas ${n}`)); this.sum.look(`total small${fives(n) ? ' win' : ''}`);
      if (gain) await this.score(p, gain, d);
    }
    await scope.wait(p ? 160 : 90);
  }
  private async score(p: number, n: number, d: Domino) {
    const { stage, fx, scope } = this.ctx;
    this.points[p] += n; this.names();
    this.gain.to(d.position.clone().setY(0.2)); this.gain.set(`+${n}`); sfx(p ? 'coin' : 'gem'); fx.stars(stage.project(d.position), p ? 5 : 10);
    if (p) this.crew[p - 1].host.play('cheer');
    await scope.wait(760); this.gain.set('');
  }

  /** Every tile of the line takes its place; `fresh` flies in. */
  private async lineOut(fresh: Domino | null, ms: number) {
    const g = this.g!, f = this.field(), { size, lies } = this.course.plan(g.line, g.start), { scope } = this.ctx;
    await Promise.all(g.line.map((t, i) => {
      const d = this.piece(t), l = lies[i], to: Put = { x: f.x + l.x, z: f.z + l.z, size, turn: Math.atan2(l.dx, l.dz) + (d.tile[0] === t[0] ? 0 : Math.PI) };
      if (d === fresh) return send(scope, d, to, ms, { lift: 0.42 });
      return Math.hypot(d.position.x - to.x, d.position.z - to.z) < 0.003 && Math.abs(d.scale.x - size) < 0.002 ? undefined : ms < 2 ? put(d, to) : send(scope, d, to, ms * 0.9, { lift: 0 });
    }));
  }

  /** The end of a round: open hands and the dots in them. */
  private async settleUp() {
    const g = this.g!, { scope } = this.ctx, won = g.winner, got = domScore(g);
    this.names(); this.status.value = ''; this.sum.set(''); this.aim(null); this.mark();
    for (const d of this.rack.items) d.shade = false;
    if (g.blocked) { sfx('stamp'); this.shout.value = { text: tr('Blocked!', '¡Cerrado!'), sub: tr('Nobody can go on. The fewest dots win.', 'Nadie puede seguir. Gana quien tenga menos puntos.'), tone: 'push' }; }
    else { sfx(won ? 'over' : 'win'); this.shout.value = { text: tr('Domino!', '¡Dominó!'), sub: won ? tr(`${this.crew[won - 1].pal.name} has no tiles left.`, `${this.crew[won - 1].pal.name} no tiene más fichas.`) : tr('Your last tile is on the table.', 'Tu última ficha está en la mesa.'), tone: won ? 'lose' : 'win' }; }
    await scope.wait(700);
    this.stands.slice(0, this.n).forEach((s, i) => { s.show(true); this.crew[i].note.set(g.hands[i + 1].length ? `${handPips(g.hands[i + 1])}` : ''); });
    sfx('flip');
    if (won !== null && got) this.points[won] += got;
    this.names();
    this.crew.forEach((r, i) => { if (won === i + 1) { r.host.play('victory'); r.host.speak(two(r.pal.glad), undefined, 1800); } });
    await scope.wait(1500);
    if (this.match.peek() && won !== null) this.shout.value = { text: won ? tr(`${this.crew[won - 1].pal.name} gets ${got}`, `${got} para ${this.crew[won - 1].pal.name}`) : tr(`+${got} for you`, `+${got} para ti`), tone: won ? 'lose' : 'win' };
    else this.shout.value = null;
  }

  private finale() {
    const g = this.g!, mode = this.mode.peek(), long = this.match.peek(), my = handPips(g.hands[0]);
    if (!long && mode !== 'fives') {
      const left = domScore(g);
      if (g.tied) this.finish(null, tr('A tie!', '¡Empate!'), tr(`Blocked, and two hands have the same dots. You had ${my}.`, `Cerrado, y dos manos tienen los mismos puntos. Tú tenías ${my}.`));
      else if (g.winner === 0) this.finish(true, g.blocked ? tr('Fewest dots: you win!', '¡Menos puntos: ganaste!') : tr('Domino! You win!', '¡Dominó! ¡Ganaste!'), tr(`${left} dots were left in the other hands.`, `Quedaron ${left} puntos en las otras manos.`), 40 + left * 2);
      else this.finish(false, tr(`${this.crew[g.winner! - 1].pal.name} wins`, `Gana ${this.crew[g.winner! - 1].pal.name}`), my ? tr(`You had ${my} dots left.`, `Te quedaron ${my} puntos.`) : '');
      return;
    }
    const top = Math.max(...this.points), best = this.points.flatMap((v, i) => (v === top ? [i] : [])), list = [`${tr('You', 'Tú')} ${this.points[0]}`, ...this.crew.map((r, i) => `${r.pal.name} ${this.points[i + 1]}`)].join(' · ');
    if (best.length > 1 && best[0] === 0) this.finish(null, tr('A tie!', '¡Empate!'), list);
    else if (best[0] === 0) this.finish(true, tr('You win!', '¡Ganaste!'), list, (long ? 150 : 40) + top * 2);
    else this.finish(false, tr(`${this.crew[best[0] - 1].pal.name} wins`, `Gana ${this.crew[best[0] - 1].pal.name}`), list);
  }
}

/** The glowing outline that shows where a tile can go. */
function ghost() {
  const map = paint(140, 260, (g, w, h) => {
    g.shadowColor = '#ffc94f'; g.shadowBlur = 14; g.strokeStyle = '#ffe08a'; g.lineWidth = 7; g.fillStyle = 'rgba(255,205,96,.5)';
    rounded(g, 20, 20, w - 40, h - 40, 12); g.fill(); g.stroke();
    g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(w / 2, h / 2 - 20); g.lineTo(w / 2, h / 2 + 20); g.moveTo(w / 2 - 20, h / 2); g.lineTo(w / 2 + 20, h / 2); g.stroke();
  }, { mip: true });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 2.36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
  m.visible = false; m.renderOrder = 3;
  return m;
}

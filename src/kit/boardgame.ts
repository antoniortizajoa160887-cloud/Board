/** A game for two on a board of squares: the table on the harbor terrace, pieces that are carried by hand, rows of taken pieces. */
import * as THREE from 'three';
import { all, warm } from '../engine/assets';
import { sfx } from '../engine/audio';
import { clock, easeInOut, type Scope } from '../engine/clock';
import { lang } from '../lang';
import type { Ctx } from '../games/registry';
import { Board8, fly, type BoardLook, type Man } from './board8';
import { Duel, type Foe, type FoeId } from './duel';
import { halfRound } from './shapes';
import { feltOf, printEdge, Table } from './table';

/** A piece that knows what it is: the sign tells whose it is, the number which one. */
export interface Piece extends Man { code: number }

/** Runs a search a little in every frame. */
export async function ponderIn<T>(scope: Scope, it: Generator<void, T>, least = 600): Promise<T> {
  const from = clock.now();
  for (;;) {
    const stop = performance.now() + 9;
    let r = it.next();
    while (!r.done && performance.now() < stop) r = it.next();
    if (r.done) { const left = least - (clock.now() - from); if (left > 0) await scope.wait(left); return r.value; }
    await scope.wait(12);
  }
}

export abstract class BoardDuel extends Duel {
  board!: Board8;
  /** Pieces off the board: [mine, taken by the friend; the friend's, taken by me]. */
  readonly out: [Piece[], Piece[]] = [[], []];
  /** The sign of the player's own pieces. */
  protected own: 1 | -1 = 1;
  protected readonly z = 0.62;
  protected readonly cell: number = 0.392;
  protected readonly sides: 8 | number = 8;

  protected abstract look(): BoardLook;
  protected abstract make(code: number): Piece;
  /** Gives a piece another shape: a crown, a promotion. False when it needs a new piece. */
  protected recode?(p: Piece, code: number): boolean;
  protected abstract can(cell: number): boolean;
  protected abstract pick(cell: number): void;
  protected abstract drop(from: number, to: number): boolean;
  protected planks: [string, string] = ['#84583a', '#35190f'];
  protected rope = '#d8b67c';

  constructor(ctx: Ctx, id: string, foes: Record<FoeId, Foe>, first?: FoeId) {
    super(ctx, id, foes, first);
    this.seat = { z: -1.84, size: 2, lean: 20 };
  }

  async open() {
    const { ctx } = this, { scope, stage, root, input } = ctx, shape = halfRound(6.6, -1.38, 3.5);
    await all([this.friend()], ctx.loading);
    const table = new Table({ shape, felt: feltOf('boards'), planks: this.planks, rope: this.rope, print: (g, at) => printEdge(g, at, shape, 0.13, 0.02) });
    root.add(table);
    this.board = new Board8(ctx, this.look(), this.cell, this.sides); this.board.place(0, this.z);
    this.board.hands({ can: c => this.can(c), pick: c => this.pick(c), drop: (a, b) => this.drop(a, b), when: () => this.phase.peek() === 'play' });
    input.key(scope, (key, down) => {
      if (!down || this.phase.peek() !== 'play') return false;
      if (key === 'h') { this.help(); return true; }
      if ((key === 'z' || key === 'Backspace') && this.undo && this.canUndo.peek()) { this.undo(); return true; }
      return false;
    });
    input.onAny = () => { if (this.phase.peek() === 'busy') scope.hurry(400); };
    stage.shadowBox(2.7, 0, 0.5);
    scope.onEnd(stage.onResize(() => this.view(0)));
    scope.onEnd(lang.subscribe(() => stage.dirty()));
    this.view(0);
    if (!this.resume()) this.start();
    warm(...Object.values(this.foes).map(f => f.who));
  }
  protected view(ms: number) {
    const { stage } = this.ctx, w = this.board.size / 2, { w: sw, h: sh } = stage.safe, low = sh < sw * 0.8, tall = sh > sw * 1.45, front = this.z + w, room = low ? 0.1 : 0.36;
    if (low !== this.low) { this.low = low; this.rows(0); this.rows(1); }
    // On a tall phone there is room for a bigger friend and a steeper look at the squares.
    this.seat = { z: tall ? -1.9 : -1.84, size: tall ? 2.5 : 2, lean: tall ? 26 : 20 }; this.host.sit(this.seat);
    stage.view({ pitch: low ? 60 : tall ? 62 : 58, fov: 30, see: [[-w - 0.04, 0, front + room], [w + 0.04, 0, front + room], [0, low ? 1.08 : 1.14, -1.84], [0, 0, front + room + 0.04]], align: 0.4, pad: 0.012 }, ms);
  }
  /** Sets up the game that was left open. */
  protected resume() { return false; }

  /** Low, wide screens keep the taken pieces beside the board, so that it can be bigger. */
  private low = false;
  /** Where the n-th taken piece lies. */
  spot(side: 0 | 1, i: number, of = this.out[side].length) {
    if (this.low) { const w = this.board.size / 2, s = side ? 1 : -1; return new THREE.Vector3(s * (w + 0.26 + (i % 2) * 0.27), 0, this.z + s * (w - 0.2 - (i >> 1) * 0.27)); }
    const step = Math.min(0.265, (this.board.size - 0.3) / Math.max(1, of - 1)), w = this.board.size / 2, near = side === 1;
    return new THREE.Vector3(-w + 0.15 + i * step, 0, this.z + (near ? w + 0.2 : -w - 0.17));
  }
  /** Carries a taken piece to its row beside the board. */
  async takeOff(p: Piece, delay = 0, ms = 460) {
    const { scope } = this.ctx, side = p.code * this.own > 0 ? 0 : 1;
    this.out[side].push(p); p.cell = -1;
    this.rows(side, p);
    const from = p.scale.x;
    await Promise.all([
      fly(scope, p, this.spot(side, this.out[side].length - 1), ms, 0.5, easeInOut, delay),
      scope.tween(ms, k => { p.scale.setScalar(from + (0.66 - from) * k); }, easeInOut, delay),
    ]);
  }
  private rows(side: 0 | 1, but?: Piece) { this.out[side].forEach((p, i) => { if (p !== but) p.position.copy(this.spot(side, i)); }); }

  /** Brings the pieces into the given order, whatever lies where now. Used to start, to take back and to go on. */
  async sync(codes: ArrayLike<number>, ms = 460, step = 14) {
    const { scope } = this.ctx, b = this.board, free: Piece[] = [], jobs: Promise<unknown>[] = [];
    for (const [c, m] of [...b.men]) if ((m as Piece).code !== (codes[c] || 0)) { b.lift(c); free.push(m as Piece); }
    const spare = [...free, ...this.out[0], ...this.out[1]];
    this.out[0].length = this.out[1].length = 0;
    const need: number[] = []; for (let c = 0; c < codes.length; c++) if (codes[c] && !b.men.has(c)) need.push(c);
    let n = 0;
    const seat = (p: Piece, c: number) => {
      const from = p.scale.x, wait = n++ * step;
      b.men.set(c, p); p.cell = c; if (!p.parent) { p.position.copy(this.spot(p.code * this.own > 0 ? 0 : 1, 0, 1)).setY(0.1); b.crowd.add(p); }
      jobs.push(fly(scope, p, b.at(c), ms, 0.45, easeInOut, wait), scope.tween(ms, k => { p.scale.setScalar(from + (1 - from) * k); }, easeInOut, wait));
    };
    const rest: number[] = [];
    for (const c of need) { const i = spare.findIndex(p => p.code === codes[c]); if (i >= 0) seat(spare.splice(i, 1)[0], c); else rest.push(c); }
    for (const c of rest) {
      const i = this.recode ? spare.findIndex(p => p.code * codes[c] > 0 && this.recode!(p, codes[c])) : -1;
      seat(i >= 0 ? spare.splice(i, 1)[0] : this.make(codes[c]), c);
    }
    for (const p of spare) jobs.push(this.takeOff(p, 0, ms));
    if (n) sfx('whoosh', { vol: 0.35 });
    await Promise.all(jobs);
    this.rows(0); this.rows(1);
  }
  /** A small shake of the head from a piece that can't move. */
  shiver(p: THREE.Object3D) { const x = p.position.x; this.ctx.scope.run(() => this.ctx.scope.tween(260, k => { p.position.x = x + Math.sin(k * Math.PI * 4) * 0.035 * (1 - k); })); }
}

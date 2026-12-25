/** Star Checkers: you at the bottom, one or two friends across, and a race for the far point. */
import { signal } from '@preact/signals';
import * as THREE from 'three';
import { all, warm } from '../../engine/assets';
import { sfx } from '../../engine/audio';
import { easeInOut, easeOut } from '../../engine/clock';
import { ponderIn } from '../../kit/boardgame';
import { Duel, foes } from '../../kit/duel';
import { Host, type Seat } from '../../kit/host';
import { halfRound } from '../../kit/shapes';
import { feltOf, printEdge, Table } from '../../kit/table';
import { lang, tr } from '../../lang';
import { buzz } from '../../platform';
import { across, goalOf, newStars, ponderStar, reach, starMove, type Marbles, type Players } from '../../rules/stars';
import { pref, setPref } from '../../state/save';
import type { Ctx } from '../registry';
import { type Marble, REACH, SIDE, StarBoard } from './board';

const Z = 1.02;

export class Stars extends Duel {
  board!: StarBoard;
  readonly players = signal<number>(pref<number>('stars.players', 2));
  readonly marbles = signal<number>(pref<number>('stars.marbles', 10));
  /** Who moves now, and how many marbles everybody has across. */
  readonly who = signal(0);
  readonly home = signal<number[]>([0, 0, 0]);
  private g = newStars(2);
  /** Every move so far as from * 128 + to. */
  private moves: number[] = [];
  private first = 1;
  private from = -1;
  private ways = new Map<number, number[]>();
  private moe: Host | null = null;

  constructor(ctx: Ctx) {
    super(ctx, 'stars', foes([80, 150, 300],
      ['Moves as she feels. A good start.', 'Mueve como le parece. Un buen comienzo.'],
      ['Builds long jumps.', 'Prepara saltos largos.'],
      ['Builds jumps and blocks yours.', 'Prepara saltos y bloquea los tuyos.']));
  }
  get trio() { return this.g.homes.length === 3; }
  get size() { return this.g.marbles; }

  async open() {
    const { ctx } = this, { scope, stage, root, input } = ctx, shape = halfRound(6.8, -1.4, 4.1);
    await all([this.friend()], ctx.loading);
    root.add(new Table({ shape, felt: feltOf('boards'), planks: ['#84583a', '#35190f'], rope: '#d8b67c', print: (g, at) => printEdge(g, at, shape, 0.13, 0.02) }));
    this.board = new StarBoard(ctx, Z);
    this.board.hands({
      useful: () => [...[...this.board.men].filter(([, m]) => m.side === 0).map(([c]) => c), ...this.ways.keys()],
      own: c => this.board.men.get(c)?.side === 0, pick: c => this.pick(c), drop: (_, to) => this.move(to, true), when: () => this.phase.peek() === 'play',
    });
    input.key(scope, (key, down) => {
      if (!down || this.phase.peek() !== 'play') return false;
      if (key === 'h') { this.help(); return true; }
      if ((key === 'z' || key === 'Backspace') && this.canUndo.peek()) { this.undo(); return true; }
      return false;
    });
    input.onAny = () => { if (this.phase.peek() === 'busy') scope.hurry(400); };
    stage.shadowBox(2.9, 0, 0.9);
    scope.onEnd(stage.onResize(() => this.view(0)));
    scope.onEnd(lang.subscribe(() => stage.dirty()));
    this.view(0);
    if (!this.resume()) this.start();
    warm('coral', 'ollie', 'pip');
  }
  private view(ms: number) {
    const { stage } = this.ctx, { w, h } = stage.safe, tall = h > w * 1.45, low = h < w * 0.8, size = tall ? 2.35 : 2, lean = tall ? 26 : 20, side = tall ? 0.98 : 1.6;
    this.seat = this.trio ? { x: side, z: -1.86, turn: tall ? -10 : -16, size: size * 0.94, lean, bubble: [-0.4, 1.02] } : { z: -1.86, size, lean };
    this.host?.sit(this.seat);
    if (this.moe) { const seat: Seat = { x: -side, z: -1.86, turn: tall ? 10 : 16, size: size * 0.82, lean, bubble: [0.4, 1.02] }; this.moe.sit(seat); this.moe.visible = this.trio; }
    stage.view({ pitch: tall ? 62 : 59, fov: 30, see: [[-SIDE - 0.1, 0, Z + REACH / 2], [SIDE + 0.1, 0, Z + REACH / 2], [0, low ? 1.06 : 1.14, -1.86], [0, 0, Z + REACH + (low ? 0.1 : 0.34)]], align: 0.4, pad: 0.012 }, ms);
  }
  private async seats() {
    if (this.trio && !this.moe) this.moe = await Host.seat(this.ctx, 'moe', { x: -1, z: -1.86, size: 1.9 });
    this.view(0);
  }
  private tell() { this.home.value = [0, 1, 2].map(p => (p < this.g.homes.length ? across(this.g, p) : 0)); const of = `/${this.g.marbles}`; this.count.value = [this.home.value[0] + of, this.home.value[1] + of]; }

  private resume() {
    try {
      const o = JSON.parse(this.saved() || 'null') as { m: number[]; s: number; p: Players; n: Marbles } | null; if (!o?.m.length) return false;
      const g = newStars(o.p, o.n, o.s);
      for (const m of o.m) { if (g.board[m >> 7] !== g.turn || !reach(g, m >> 7).has(m & 127)) return false; starMove(g, m >> 7, m & 127); }
      if (g.winner !== null) return false;
      this.g = g; this.moves = o.m; this.first = o.s; g.board.forEach((p, i) => { if (p >= 0) this.board.put(p, i); });
      this.ctx.scope.run(async () => { await this.seats(); await this.turn(); }); return true;
    } catch { return false; }
  }
  protected async begin() {
    const n = this.players.peek() as Players, k = this.marbles.peek() as Marbles, { scope } = this.ctx; setPref('stars.players', n); setPref('stars.marbles', k);
    this.first = (this.first + 1) % n; this.moves = []; this.unpick(); this.board.unmark();
    this.g = newStars(n, k, this.first); this.tell(); await this.seats();
    // The marbles of the last game roll away, new ones drop into their holes.
    const old = [...this.board.men.values()]; this.board.men.clear();
    if (old.length) sfx('roll', { vol: 0.5 });
    await Promise.all(old.map((m, i) => scope.tween(420, q => { m.scale.setScalar(Math.max(0.001, 1 - q)); m.position.y = this.board.high + 0.35 * q; }, easeInOut, i * 8).then(() => m.removeFromParent())));
    const jobs: Promise<unknown>[] = [];
    this.g.homes.forEach((_, p) => { let i = 0; this.g.board.forEach((o, c) => {
      if (o !== p) return;
      const m = this.board.put(p, c), y = m.position.y, wait = p * 90 + i++ * 55; m.visible = false;
      jobs.push(scope.tween(300, q => { m.visible = true; m.position.y = y + 1.1 * (1 - q * q); }, undefined, wait).then(() => { m.position.y = y; sfx('knock', { vol: 0.28, rate: 1.2 + i * 0.03 }); }));
    }); });
    await Promise.all(jobs);
    await this.turn();
  }

  private async turn(): Promise<void> {
    const { g } = this, round = this.round, p = g.turn, { scope } = this.ctx;
    this.tell();
    if (g.winner !== null) return this.won(g.winner);
    this.who.value = p; this.mine.value = p === 0;
    if (p === 0) {
      const mine = this.moves.filter((_, i) => (i + this.first) % g.homes.length === 0).length;
      this.save(mine ? JSON.stringify({ m: this.moves, s: this.first, p: g.homes.length, n: g.marbles }) : ''); this.canUndo.value = mine > 0;
      this.note.value = this.moves.length < 4 ? tr('Tap one of your green marbles.', 'Toca una de tus canicas verdes.') : tr('Your move.', 'Te toca.'); this.phase.value = 'play';
      return;
    }
    const host = p === 1 ? this.host : this.moe!, name = p === 1 ? this.name : 'Moe', level = p === 1 ? this.foe.level : 2;
    this.phase.value = 'busy'; this.note.value = tr(`${name} is thinking…`, `${name} está pensando…`);
    const [from, to] = await ponderIn(scope, ponderStar(g, level, this.rng, 900), 560);
    if (round !== this.round) return;
    await this.play(from, to, host);
    if (round === this.round) return this.turn();
  }

  /** One marble makes its way; the path stays lit until the next move. */
  private async play(from: number, to: number, host?: Host, quick = false) {
    const { scope, stage, fx } = this.ctx, { g, board } = this, side = g.board[from], way = reach(g, from).get(to)!, before = across(g, side);
    this.note.value = ''; starMove(g, from, to); this.moves.push(from * 128 + to);
    const m = board.shift(from, to); board.unmark(); board.mark('last', way);
    const look = (i: number) => { const p = board.world(way[Math.min(i, way.length - 1)]); host?.look(p.x, p.z, 0.5); };
    look(1);
    if (quick) { const a = m.position.clone(), b = board.at(to); await scope.tween(130, k => { m.position.lerpVectors(a, b, k); }, easeOut); sfx('knock', { vol: 0.5, rate: 1.3 }); }
    else await board.walk(scope, m, way, i => look(i + 1));
    if (side === 0) buzz();
    if (way.length > 4) { const p = stage.project(board.world(to)); fx.stars(p, 7, side ? '#ffd27a' : '#6ff5e6'); if (side === 0) this.toastJump(way.length - 1); }
    if (across(g, side) > before) { sfx('gem', { vol: 0.5 }); fx.ring(stage.project(board.world(to)), side === 0 ? '#5ff5e4' : '#ffb36a', 46); }
    host?.relax(); await scope.wait(host ? 160 : 60);
  }
  private toastJump(n: number) { this.cry(tr(`${n} jumps!`, `¡${n} saltos!`), 'win', 1000); }

  private unpick() { this.from = -1; this.ways.clear(); this.board.unmark('from', 'go', 'hint'); }
  private pick(c: number) {
    const mine = c >= 0 && this.board.men.get(c)?.side === 0;
    if (!mine) { if (this.from >= 0) { if (c >= 0 && this.move(c)) return; this.unpick(); } this.note.value = tr('Tap one of your green marbles.', 'Toca una de tus canicas verdes.'); return; }
    if (c === this.from) return;
    this.unpick(); this.ways = reach(this.g, c); this.from = c;
    if (!this.ways.size) { this.from = -1; sfx('no', { vol: 0.5 }); this.shiver(this.board.men.get(c)!); this.note.value = tr('This marble is closed in. Try another one.', 'Esta canica está encerrada. Prueba otra.'); return; }
    sfx('pick', { vol: 0.6 }); this.board.unmark('last'); this.board.mark('from', [c]); this.board.mark('go', [...this.ways.keys()]);
    this.note.value = tr('Tap a glowing hole.', 'Toca un hueco que brilla.');
  }
  private shiver(m: Marble) { const x = m.position.x; this.ctx.scope.run(() => this.ctx.scope.tween(260, k => { m.position.x = x + Math.sin(k * Math.PI * 4) * 0.03 * (1 - k); })); }
  private move(to: number, quick = false) {
    const from = this.from; if (from < 0 || !this.ways.has(to)) return false;
    this.phase.value = 'busy'; this.canUndo.value = false; this.unpick();
    this.ctx.scope.run(async () => { const round = this.round; await this.play(from, to, undefined, quick); if (round === this.round) await this.turn(); });
    return true;
  }

  private async won(p: number) {
    const { scope, stage, fx } = this.ctx, { g, board } = this; this.phase.value = 'busy'; this.note.value = '';
    // The marbles that arrived jump for joy, one after the other.
    await Promise.all(goalOf(g, p).slice().reverse().map((c, i) => { const m = board.men.get(c)!, y = m.position.y; return scope.tween(420, k => { m.position.y = y + 0.34 * 4 * k * (1 - k); }, undefined, i * 80).then(() => { m.position.y = y; fx.stars(stage.project(board.world(c)), 3, '#ffe08a'); sfx('gem', { vol: 0.35, rate: 1 + i * 0.05 }); }); }));
    const of = `/${g.marbles}`, mine = this.moves.filter((_, i) => (i + this.first) % g.homes.length === 0).length;
    const lines: [string, string][] = [[tr('Your moves', 'Tus jugadas'), `${mine}`], [tr('Your marbles across', 'Tus canicas que llegaron'), across(g, 0) + of], [this.name, across(g, 1) + of], ...(g.homes.length === 3 ? [['Moe', across(g, 2) + of] as [string, string]] : [])];
    if (p === 2) this.victor = this.moe;
    const name = p === 1 ? this.name : 'Moe';
    if (p === 0) await this.finish(true, tr('First across!', '¡Llegaste primero!'), tr('All your marbles are home in the far point.', 'Todas tus canicas llegaron a la punta de enfrente.'), lines, mine);
    else await this.finish(false, tr(`${name} was faster`, `${name} fue más rápido`.replace('Coral fue más rápido', 'Coral fue más rápida')), tr('Line marbles up with gaps between them: the next ones can jump all the way.', 'Alinea canicas dejando huecos: las siguientes podrán saltar todo el camino.'), lines);
  }

  help() {
    this.phase.value = 'busy'; this.unpick(); this.note.value = tr('Let me think…', 'Déjame pensar…');
    this.ctx.scope.run(async () => {
      const round = this.round, [from, to] = await ponderIn(this.ctx.scope, ponderStar(this.g, 3, this.rng, 700), 200); if (round !== this.round) return;
      const way = reach(this.g, from).get(to)!; this.phase.value = 'play'; sfx('pop'); this.pick(from); this.board.mark('go', []); this.board.mark('hint', way);
      this.note.value = way.length > 3 ? tr(`${way.length - 1} jumps in one go!`, `¡${way.length - 1} saltos de una vez!`) : tr('This way looks good.', 'Este camino se ve bien.');
    });
  }
  undo() {
    this.phase.value = 'busy'; this.canUndo.value = false; this.unpick(); this.board.unmark(); const n = this.g.homes.length, { scope } = this.ctx;
    scope.run(async () => {
      for (let mine = false; !mine && this.moves.length;) {
        const m = this.moves.pop()!; mine = (this.moves.length + this.first) % n === 0;
        const man = this.board.shift(m & 127, m >> 7), a = man.position.clone(), b = this.board.at(m >> 7); sfx('whoosh', { vol: 0.35 });
        await scope.tween(260, k => { man.position.lerpVectors(a, b, k); man.position.y += 0.35 * 4 * k * (1 - k); }, easeInOut);
      }
      this.g = newStars(n as Players, this.g.marbles, this.first); for (const m of this.moves) starMove(this.g, m >> 7, m & 127);
      await this.turn();
    });
  }
  /** For checks: the marble's place on the screen, and a move by its numbers. */
  get test() {
    const { stage } = this.ctx, v = new THREE.Vector3();
    return { g: this.g, moves: this.moves, at: (c: number) => stage.project(v.copy(this.board.world(c))), go: (from: number, to: number) => { this.pick(from); return this.move(to); }, think: (level: 1 | 2 | 3) => { const it = ponderStar(this.g, level, this.rng, 200); let r = it.next(); while (!r.done) r = it.next(); return r.value; } };
  }
}

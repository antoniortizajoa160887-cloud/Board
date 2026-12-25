/** Four in a Row: a golden frame on the harbor terrace; discs fall in from above. */
import * as THREE from 'three';
import { all, warm } from '../../engine/assets';
import { sfx } from '../../engine/audio';
import { easeInOut, easeOut, linear } from '../../engine/clock';
import { ponderIn } from '../../kit/boardgame';
import { Duel, foes } from '../../kit/duel';
import { goldMetal, halfRound, lacquer } from '../../kit/shapes';
import { feltOf, printEdge, Table } from '../../kit/table';
import { tr } from '../../lang';
import { buzz } from '../../platform';
import { COLS, drop, emptyGrid, full, landRow, ponder, ROWS, think, winLine, type Grid, type Side } from '../../rules/four';
import { pref, setPref } from '../../state/save';
import type { Ctx } from '../registry';
import { colX, Disc, FOOT, Frame, rowY, TOP } from './frame';

const FOES = foes([60, 120, 240],
  ['Drops her discs where they look pretty', 'Suelta sus discos donde se ven bonitos'],
  ['Sees your next two or three moves', 'Ve tus próximas dos o tres jugadas'],
  ['Looks fourteen moves ahead', 'Mira catorce jugadas adelante']);
const HOVER = TOP + 0.36, G = 17;

export class Four extends Duel {
  private g: Grid = emptyGrid();
  /** The columns played so far; `starts` made the first move. */
  private moves: number[] = [];
  private starts: Side = -1;
  private readonly discs = new Map<number, Disc>();
  private readonly top = new THREE.Group();
  private frame!: Frame;
  private held: Disc | null = null;
  private col = 3;
  private pressed = false;
  private wide = false;
  private line: THREE.Mesh | null = null;
  private readonly drum = new THREE.Group();

  constructor(ctx: Ctx) { super(ctx, 'four', FOES); }

  /** The middle of a place, in the frame. */
  private spot(r: number, c: number) { return new THREE.Vector3(colX(c), rowY(r), 0); }
  private isWide() { const { width, height } = this.ctx.stage; return width > height * 1.1; }
  private look(ms = 0) {
    const w = this.wide;
    this.ctx.stage.view({
      pitch: w ? 11 : 12, yaw: w ? -7 : 0, fov: 28, align: w ? 0.2 : 0.55, pad: 0.015,
      see: [[-1.97, 0, 0.55], [1.97, 0, 0.55], [0, 0, w ? 1 : 0.95], [0, HOVER + 0.25, 0.1], ...(w ? [[4.25, 0.6, -1], [-2.6, 0.6, 0]] : [[0, 4.95, -1.4]]) as [number, number, number][]],
    }, ms);
  }
  private place() {
    this.wide = this.isWide();
    // On a computer the friend stands beside the frame, on a phone on a drum behind it, looking over the top.
    this.seat = this.wide ? { x: 3.35, z: -1.3, turn: -18, size: 4.1, sink: 1.4, lean: 5, bubble: [-1.35, 2.75] } : { z: -1.45, size: 4.1, sink: -0.72, lean: 3, bubble: [1.05, 5.05] };
    this.drum.visible = !this.wide;
  }

  async open() {
    const { ctx } = this, { scope, stage, root, input } = ctx, shape = halfRound(6.4, -1.15, 3.3);
    this.place(); stage.keyFrom.set(1.8, 5.2, 7.5); await all([this.friend()], ctx.loading);
    root.add(new Table({ shape, felt: feltOf('boards'), planks: ['#84583a', '#35190f'], rope: '#d8b67c', print: (g, at) => printEdge(g, at, shape, 0.13, 0.02) }));
    this.frame = new Frame(); this.top.add(this.frame); this.top.position.z = 0.25; root.add(this.top);
    for (const [r, h, y, m] of [[0.78, 1.5, -0.07, lacquer('#3a1c4a', 0.35)], [0.81, 0.06, 0.65, goldMetal()], [0.8, 0.04, 0.42, goldMetal()], [0.8, 0.04, 0.1, goldMetal()]] as const) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 48), m); c.position.set(0, y, -1.45); c.receiveShadow = true; this.drum.add(c); }
    const front = new THREE.DirectionalLight('#fff1d8', 1.25); front.position.set(-2.4, 3.2, 9); root.add(this.drum, front);
    stage.shadowBox(3.9, 0, 0.6); this.look();
    scope.onEnd(stage.onResize(() => { if (this.wide !== this.isWide()) { this.place(); for (const h of this.hosts.values()) h.sit(this.seat); } this.look(); }));

    const at = (x: number, y: number) => {
      const p = new THREE.Vector3(), r = stage.ray(x, y).ray; if (!r.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.3), p)) return -1;
      return Math.abs(p.x) > 1.9 || p.y < FOOT - 0.3 || p.y > HOVER + 1 ? -1 : Math.max(0, Math.min(COLS - 1, Math.round(p.x / (colX(1) - colX(0)) + 3)));
    };
    const free = () => this.phase.peek() === 'play' && !this.sheet.peek();
    input.raw(scope, {
      down: t => { const c = at(t.x, t.y); this.pressed = c >= 0 && free(); if (this.pressed) this.aim(c); },
      move: t => { if (!this.pressed || !free()) return; const c = at(t.x, t.y); if (c >= 0) this.aim(c); },
      up: t => { if (!this.pressed) return; this.pressed = false; const c = at(t.x, t.y); if (c >= 0 && free()) this.pick(c); },
      hover: p => { if (!p || !free()) return; const c = at(p.x, p.y); if (c >= 0) this.aim(c); },
    });
    input.key(scope, (key, down) => {
      if (!down || !free()) return;
      const k = key.toLowerCase();
      if (k === 'arrowleft' || k === 'arrowright') { this.aim((this.col + (k === 'arrowleft' ? COLS - 1 : 1)) % COLS); return true; }
      if (k === 'enter' || k === ' ' || k === 'arrowdown') { this.pick(this.col); return true; }
      if (/^[1-7]$/.test(k)) { this.aim(+k - 1); this.pick(+k - 1); return true; }
      if (k === 'h') { this.help(); return true; }
      if ((k === 'z' || k === 'backspace') && this.canUndo.peek()) { this.undo(); return true; }
    });
    scope.frame((_, now) => { if (this.held && this.phase.peek() === 'play') { const h = this.held; h.position.x += (colX(this.col) - h.position.x) * 0.28; h.position.y = HOVER + Math.sin(now / 420) * 0.018; stage.dirty(); } }, true);
    void warm('pip', 'ollie');
    if (!this.resume()) this.start();
  }

  /** Games won against each friend: mine, theirs. */
  private book(): Record<string, [number, number]> { try { return JSON.parse(pref<string>('four.wins', '{}')) as Record<string, [number, number]>; } catch { return {}; } }
  private wins() { return this.book()[this.against] ?? [0, 0]; }
  private tell() { this.count.value = this.wins(); }
  private put(n: number, side: Side, r: number, c: number) { const d = new Disc(side); d.position.copy(this.spot(r, c)); this.discs.set(n, d); this.top.add(d); return d; }

  private resume() {
    try {
      const o = JSON.parse(this.saved() || 'null') as { m: number[]; s: Side } | null; if (!o?.m.length) return false;
      let g = emptyGrid(), s = o.s; this.moves = []; this.starts = o.s;
      for (const c of o.m) { const r = landRow(g, c); if (r < 0 || winLine(g)) return false; this.put(r * COLS + c, s, r, c); g = drop(g, c, s)!; s = -s as Side; this.moves.push(c); }
      if (winLine(g) || full(g)) return false;
      this.g = g; this.tell(); this.ctx.scope.run(() => this.turn(s)); return true;
    } catch { return false; }
  }
  protected async begin() {
    this.starts = -this.starts as Side; this.tell(); this.frame.aim(null); this.dropHeld();
    await this.empty(); this.g = emptyGrid(); this.moves = [];
    await this.turn(this.starts);
  }
  private dropHeld() { this.held?.removeFromParent(); this.held = null; }

  /** The floor of the frame opens and all discs fall out. */
  private async empty() {
    if (this.line) { this.line.removeFromParent(); this.line = null; }
    if (!this.discs.size) return;
    const { scope } = this.ctx, all = [...this.discs.entries()]; this.discs.clear(); sfx('tumble', { vol: 0.6 });
    await Promise.all(all.map(async ([n, d]) => {
      const r = Math.floor(n / COLS), from = d.position.y, delay = (ROWS - 1 - r) * 45 + Math.random() * 60, t = Math.sqrt((2 * (from + 0.5)) / G) * 1000;
      await scope.tween(t, k => { d.position.y = from - (from + 0.5) * k * k; d.rotation.z = k * (d.side > 0 ? 1.4 : -1.4); }, linear, delay); d.removeFromParent();
    }));
  }

  private aim(c: number) {
    if (c !== this.col) sfx('tick', { vol: 0.25, rate: 1.15 });
    this.col = c; const r = landRow(this.g, c); this.frame.aim(r < 0 ? null : { r, c }); this.ctx.stage.dirty();
  }

  private async turn(side: Side): Promise<void> {
    const { scope, stage } = this.ctx, round = this.round, w = winLine(this.g);
    if (w) return this.won(w);
    if (full(this.g)) return this.finish(null, tr('A draw', 'Empate'), tr('The frame is full and nobody has four in a row.', 'El marco está lleno y nadie tiene cuatro en línea.'), [[tr('Discs', 'Discos'), `${COLS * ROWS}`]]);
    this.mine.value = side === 1;
    const d = new Disc(side); this.held = d; this.top.add(d);
    if (side === 1) {
      this.save(this.moves.length ? JSON.stringify({ m: this.moves, s: this.starts }) : ''); this.canUndo.value = this.moves.length > 1;
      d.position.set(colX(this.col), HOVER + 0.5, 0); await scope.tween(200, k => { d.position.y = HOVER + 0.5 * (1 - k); d.scale.setScalar(0.4 + 0.6 * k); }, easeOut);
      if (round !== this.round) return;
      this.note.value = tr('Tap a column to drop your disc.', 'Toca una columna para soltar tu disco.'); this.phase.value = 'play'; this.aim(this.col);
      return;
    }
    this.phase.value = 'busy'; this.note.value = tr(`${this.name} is thinking…`, `${this.name} está pensando…`);
    const home = new THREE.Vector3(this.wide ? 1.6 : 0.55, HOVER + 0.1, -0.15); d.position.copy(home); d.scale.setScalar(0.01); void scope.tween(220, k => d.scale.setScalar(Math.max(0.01, k)), easeOut);
    if (this.foe.level > 1) this.host.play('think');
    const c = await ponderIn(scope, ponder(this.g, -1, this.foe.level, this.rng), 700);
    if (round !== this.round) return;
    this.host.actor.settle(); this.host.look(colX(c), 0.4, 2.6);
    const from = d.position.x; await scope.tween(180 + Math.abs(colX(c) - from) * 130, k => { d.position.x = from + (colX(c) - from) * k; d.position.y = home.y + (HOVER - home.y) * k; d.position.z = home.z * (1 - k); }, easeInOut);
    if (round !== this.round) return;
    await scope.wait(90); await this.fall(c, -1); this.host.relax(); stage.dirty();
    return this.turn(1);
  }

  private pick(c: number) {
    if (landRow(this.g, c) < 0) { sfx('no'); this.note.value = tr('This column is full.', 'Esta columna está llena.'); return; }
    this.phase.value = 'busy'; this.canUndo.value = false; this.note.value = ''; this.col = c; this.frame.aim(null);
    this.ctx.scope.run(async () => { const h = this.held; if (h && Math.abs(h.position.x - colX(c)) > 0.02) { const x = h.position.x; await this.ctx.scope.tween(90, k => { h.position.x = x + (colX(c) - x) * k; }, easeOut); } await this.fall(c, 1); await this.turn(-1); });
  }

  /** The held disc falls into a column and bounces twice. */
  private async fall(c: number, side: Side) {
    const { scope, stage } = this.ctx, d = this.held!, r = landRow(this.g, c), to = rowY(r); this.held = null;
    this.g = drop(this.g, c, side)!; this.moves.push(c); this.discs.set(r * COLS + c, d); d.position.x = colX(c); d.position.z = 0; d.scale.setScalar(1);
    // Fall, a bounce, a smaller one: heights and times as gravity gives them.
    const h = d.position.y - to, up = [h * 0.085, h * 0.014], t0 = Math.sqrt((2 * h) / G), t1 = 2 * Math.sqrt((2 * up[0]) / G), t2 = 2 * Math.sqrt((2 * up[1]) / G), total = t0 + t1 + t2, y = d.position.y, spin = (this.rng() - 0.5) * 1.6; let hits = 0;
    const hit = (n: number, vol: number) => { if (hits < n) { hits = n; sfx('disc', { vol, rate: 0.86 + r * 0.045 }); if (n === 1) { buzz(); void scope.tween(150, k => { this.top.position.y = -0.012 * Math.sin(k * Math.PI); }, linear); } } };
    await scope.tween(total * 1000, k => {
      const t = k * total;
      if (t < t0) d.position.y = y - (G / 2) * t * t;
      else if (t < t0 + t1) { hit(1, 0.9); const s = (t - t0) / t1; d.position.y = to + up[0] * 4 * s * (1 - s); }
      else { hit(2, 0.35); const s = Math.min(1, (t - t0 - t1) / t2); d.position.y = to + up[1] * 4 * s * (1 - s); }
      d.rotation.z = spin * Math.min(1, t / t0); stage.dirty();
    }, linear);
    d.position.y = to;
  }

  /** The four discs light up and a golden bar runs through them. */
  private async won(cells: number[]) {
    const { scope, stage, fx } = this.ctx, side = this.g[cells[0]] as Side, four = cells.map(n => this.discs.get(n)!); this.phase.value = 'busy'; this.frame.aim(null);
    const a = four[0].position.clone(), b = four[3].position.clone(), len = a.distanceTo(b), bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, len, 8, 16), goldMetal()); bar.geometry.translate(0, len / 2, 0);
    bar.position.set(a.x, a.y, 0.15); bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); bar.scale.y = 0.001; this.top.add(bar); this.line = bar;
    for (const [i, d] of four.entries()) void scope.tween(420, k => { d.glow.emissiveIntensity = 0.75 * k; }, easeOut, i * 130).then(() => fx.stars(stage.project(d.getWorldPosition(new THREE.Vector3())), 5, side > 0 ? '#9ff5ea' : '#ffc2ba'));
    sfx('stamp'); await scope.tween(560, k => { bar.scale.y = Math.max(0.001, k); }, easeInOut);
    void scope.frame((_, now) => { if (this.line !== bar) return; for (const d of four) d.glow.emissiveIntensity = 0.6 + Math.sin(now / 190) * 0.3; stage.dirty(); }, true);
    const [me, him] = this.wins(); setPref('four.wins', JSON.stringify({ ...this.book(), [this.against]: side > 0 ? [me + 1, him] : [me, him + 1] })); this.tell();
    const lines: [string, string][] = [[tr('Discs you dropped', 'Discos que soltaste'), `${this.moves.filter((_, i) => (i % 2 === 0) === (this.starts === 1)).length}`], [tr(`You against ${this.name}`, `Tú contra ${this.name}`), `${this.wins()[0]} : ${this.wins()[1]}`]];
    await scope.wait(500);
    if (side > 0) await this.finish(true, tr('Four in a row!', '¡Cuatro en línea!'), tr(`You lined them up before ${this.name}.`, `Los alineaste antes que ${this.name}.`), lines, this.moves.length);
    else await this.finish(false, tr(`${this.name} has four`, `${this.name} tiene cuatro`), tr('Next time, watch for three in a row with a free end.', 'La próxima, vigila tres en línea con un extremo libre.'), lines);
  }

  help() {
    this.phase.value = 'busy'; this.note.value = tr('Let me think…', 'Déjame pensar…');
    this.ctx.scope.run(async () => {
      const round = this.round, { col, value } = await ponderIn(this.ctx.scope, think(this.g, 1, { depth: 42, ms: 700 }), 200); if (round !== this.round) return;
      this.phase.value = 'play'; this.aim(col); sfx('pop');
      const block = [...Array(COLS).keys()].some(c => { const n = drop(this.g, c, -1); return n && winLine(n) && c === col; });
      this.note.value = value > 5000 ? tr('From here you can win!', '¡Desde aquí puedes ganar!') : block ? tr(`Here you stop ${this.name}'s four.`, `Aquí detienes los cuatro de ${this.name}.`) : tr('This column is best.', 'Esta columna es la mejor.');
    });
  }
  undo() {
    this.phase.value = 'busy'; this.canUndo.value = false; this.frame.aim(null); this.dropHeld();
    this.ctx.scope.run(async () => {
      for (let i = 0; i < 2 && this.moves.length; i++) {
        const c = this.moves.pop()!, r = landRow(this.g, c) + 1, n = r * COLS + c, d = this.discs.get(n)!, y = d.position.y; this.discs.delete(n); this.g = this.g.slice(); this.g[n] = 0; sfx('whoosh', { vol: 0.4 });
        await this.ctx.scope.tween(260, k => { d.position.y = y + (HOVER + 0.5 - y) * k; d.scale.setScalar(1 - k * 0.6); }, easeInOut); d.removeFromParent();
      }
      await this.turn(this.moves.length % 2 === 0 ? this.starts : -this.starts as Side);
    });
  }
  get test() { return { g: this.g, pick: (c: number) => { this.aim(c); this.pick(c); }, best: () => { const it = think(this.g, 1, { depth: 8 }); let r = it.next(); while (!r.done) r = it.next(); return r.value.col; } }; }
}

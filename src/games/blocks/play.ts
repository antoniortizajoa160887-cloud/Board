/** Reef Blocks: steer the piece, let it sink, fill rows, and let the tide help when it is ready. */
import { signal } from '@preact/signals';
import * as THREE from 'three';
import { warm } from '../../engine/assets';
import { sfx } from '../../engine/audio';
import { Arcade, type Press } from '../../kit/arcade';
import { Host } from '../../kit/host';
import { num, tr } from '../../lang';
import { Bag, cellsOf, FORMS, H, pace, rowPoints, ROWS_PER_LEVEL, Tank, TIDE, TIDE_ROWS, W, type Cell, type Piece, type Placed } from '../../rules/reefBlocks';
import { pref } from '../../state/save';
import type { Ctx } from '../registry';
import { C, cx, cy, TankView, TH, TW } from './tank';

const FLASH = 0.3, LOCK = 0.5, FIRST = 0.18, NEXT = 0.05;

export class Blocks extends Arcade {
  /** What comes next, what is kept, how many pearls the tide has. */
  readonly nexts = signal<number[]>([]);
  readonly kept = signal(-1);
  readonly tide = signal(0);
  readonly rows = signal(0);
  readonly speed = signal<number>(pref<number>('blocks.speed', 1));
  tank = new Tank();
  private bag = new Bag(Math.random);
  private queue: Piece[] = [];
  private shelf: Piece | null = null;
  private swapped = false;
  private view!: TankView;
  private zip: Host | null = null;
  /** The sinking piece. */
  private p: Piece | null = null;
  private x = 0;
  private y = 0;
  private fall = 0;
  private rest = 0;
  private moves = 0;
  private held4 = 0;
  /** How far the picture is behind the rules: columns, rows, quarter turns. */
  private readonly off = { x: 0, y: 0, turn: 0 };
  private state: 'fall' | 'flash' | 'settle' | 'fill' = 'fall';
  private timer = 0;
  private chain = 0;
  private going: number[] = [];
  private readonly lift = new Map<Cell, number>();
  private speedy = 0;
  private soft = false;
  private grey = 0;

  constructor(ctx: Ctx) { super(ctx, 'blocks'); }

  private isWide() { const { width, height } = this.ctx.stage; return width > height * 1.1; }
  private look(ms = 0) {
    const w = this.view.stand.half, wide = this.isWide();
    this.ctx.stage.view({ pitch: 4, yaw: wide ? -5 : 0, fov: 24, pad: 0.008, align: wide ? 0 : 0.5, see: [[-w, 0, 0.3], [w, 0, 0.3], [0, TH + (this.ctx.stage.height < 500 ? 0.95 : 0.42), 0], [0, -0.5, 0.3]] }, ms);
  }

  async open() {
    const { stage, root, scope, input, loading } = this.ctx;
    stage.keyFrom.set(2.2, 6.4, 9);
    this.view = new TankView(); root.add(this.view);
    const front = new THREE.DirectionalLight('#eaf6ff', 0.9); front.position.set(-2.5, 5, 9); root.add(front);
    stage.shadowBox(4.4, 0, 0); this.look(); loading(0.6);
    scope.onEnd(stage.onResize(() => { this.look(); this.friend(); }));
    this.friend(); this.steer(); this.fresh(); loading(1);
    void input;
  }
  /** Zip watches from a rock beside the tank where there is room. */
  private friend() {
    if (this.zip || !this.isWide() || this.ctx.stage.height < 500) return;
    const { ctx } = this;
    ctx.scope.run(async () => {
      await warm('zip');
      if (this.zip) return;
      const x = this.view.stand.half + 1.5, rock = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 0.62, 40), new THREE.MeshStandardMaterial({ color: '#16246e', roughness: 0.35 })), rim = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.04, 10, 60), new THREE.MeshStandardMaterial({ color: '#cf9a48', metalness: 0.42, roughness: 0.36, emissive: '#4a2c08', emissiveIntensity: 0.34 }));
      rock.position.set(x, -0.31, -0.2); rim.position.set(x, 0, -0.2); rim.rotation.x = Math.PI / 2;
      this.zip = await Host.seat(ctx, 'zip', { x, z: -0.2, turn: -16, size: 3.1, sink: 0, lean: 0, bubble: [0, 3.4] });
      ctx.root.add(rock, rim); this.zip.play('wave', { times: 1 });
    });
  }

  protected chips() { return Math.min(1500, this.score.value / 40); }
  protected fresh() {
    this.tank = new Tank(); this.bag = new Bag(Math.random); this.queue = [this.bag.next(1), this.bag.next(1), this.bag.next(1)];
    this.shelf = null; this.kept.value = -1; this.tide.value = 0; this.rows.value = 0; this.grey = 0; this.lift.clear(); this.p = null; this.state = 'fall'; this.chain = 0; this.going = [];
    this.view.tint(1); this.tell(); this.draw();
  }
  protected override begin() { super.begin(); sfx('splash', { vol: 0.5 }); this.bring(); }

  private tell() { this.nexts.value = this.queue.slice(0, 3).map(p => p.form); }
  /** Seconds for one row now. */
  private beat() { const s = this.speed.value, l = this.level.value; return pace(s === 0 ? Math.min(3, l) : s === 2 ? l + 4 : l); }
  private worth() { return this.speed.value === 0 ? Math.min(3, this.level.value) : this.level.value; }

  private bring(piece?: Piece) {
    const p = piece ?? this.queue.shift()!;
    while (this.queue.length < 3) this.queue.push(this.bag.next(this.level.value));
    this.tell();
    const f = FORMS[p.form], c = cellsOf(p.form, p.turn), top = Math.max(...c.map(k => k[1]));
    this.x = Math.floor((W - f.size) / 2); this.y = H - top; this.fall = 0; this.rest = 0; this.moves = 0; this.off.x = this.off.turn = 0; this.off.y = 0.6;
    this.p = p; this.state = 'fall';
    if (!this.tank.fits(c, this.x, this.y)) this.lose();
  }
  private cells() { return cellsOf(this.p!.form, this.p!.turn); }
  private lands() { return this.p ? this.tank.bottom(this.cells(), this.x, this.y) : 0; }

  // ---- steering ---------------------------------------------------------------------------------
  shift(d: number): boolean {
    if (!this.p || this.state !== 'fall' || !this.tank.fits(this.cells(), this.x + d, this.y)) return false;
    this.x += d; this.off.x -= d; this.touched(); sfx('tick', { vol: 0.28, rate: 1.15 }); return true;
  }
  turn() {
    if (!this.p || this.state !== 'fall') return;
    const t = (this.p.turn + 1) % 4, to = this.tank.turned(this.p.form, t, this.x, this.y);
    if (!to) { sfx('no', { vol: 0.3 }); return; }
    this.off.x += this.x - to.x; this.off.y += this.y - to.y; this.off.turn += 1;
    this.p.turn = t; this.x = to.x; this.y = to.y; this.touched(); sfx('slide', { vol: 0.35, rate: 1.3 });
  }
  /** Moving a piece that already rests gives a little more time, but not for ever. */
  private touched() { if (this.moves++ < 12) this.rest = 0; }
  drop() {
    if (!this.p || this.state !== 'fall') return;
    const to = this.lands(), n = this.y - to;
    for (const [a, b] of this.cells()) this.view.fizz(cx(this.x + a), cy(this.y + b), 1);
    this.off.y += n; this.y = to; this.score.value += n * 2; this.lock(true);
  }
  /** Puts the piece on the shelf, or takes the one from there: once for every piece. */
  keep() {
    if (!this.p || this.state !== 'fall' || this.swapped) { sfx('no', { vol: 0.3 }); return; }
    const out = this.shelf; this.shelf = { ...this.p, turn: 0 }; this.kept.value = this.p.form; this.swapped = true; sfx('open', { vol: 0.5 });
    this.bring(out ?? undefined);
  }
  protected override pressed(p: Press) {
    if (p === 'left' || p === 'right') { this.held4 = -FIRST; this.shift(p === 'left' ? -1 : 1); }
    else if (p === 'up') this.turn();
    else if (p === 'a') this.drop();
    else if (p === 'b') this.pour();
  }
  protected override special(key: string) { if (key !== 'c') return false; this.keep(); return true; }
  private steer() {
    const { input, scope, stage } = this.ctx, live = () => this.phase.peek() === 'play';
    let from: { x: number; y: number; at: number; done: number; moved: boolean; piece: Piece | null } | null = null;
    const cell = () => { const a = stage.project(new THREE.Vector3(0, TH / 2, 0)), b = stage.project(new THREE.Vector3(C, TH / 2, 0)); return Math.max(14, b.x - a.x); };
    input.raw(scope, {
      down: t => { from = live() ? { x: t.x, y: t.y, at: performance.now(), done: 0, moved: false, piece: this.p } : null; },
      move: t => {
        if (!from || !live()) return;
        const c = cell(), want = Math.round((t.x - from.x) / c);
        while (want !== from.done) { const d = Math.sign(want - from.done); from.moved = true; if (!this.shift(d)) { from.x += d * c; break; } from.done += d; }
        if (t.y - from.y > c * 1.3 && Math.abs(t.x - from.x - from.done * c) < c) { from.moved = true; this.soft = from.piece === this.p; }
        if (from.piece !== this.p) this.soft = false;
      },
      up: t => {
        const f = from; from = null; this.soft = false;
        if (!f || !live()) return;
        const ms = performance.now() - f.at, dy = t.y - f.y;
        if (dy > 46 && dy / ms > 0.7 && f.piece === this.p) this.drop(); else if (!f.moved && ms < 420) this.turn();
      },
    });
  }

  // ---- the rules, step by step ------------------------------------------------------------------
  protected step(dt: number) {
    if (this.state === 'flash') { this.timer -= dt; if (this.timer <= 0) this.gone(); return; }
    if (this.state === 'settle') {
      this.speedy += 34 * dt; let still = true;
      for (const [c, l] of this.lift) { const n = l - this.speedy * dt; if (n <= 0) this.lift.delete(c); else { this.lift.set(c, n); still = false; } }
      if (still) { if (this.speedy > 3) { sfx('plop', { vol: 0.5 }); this.thump(); } this.check(); }
      return;
    }
    if (!this.p) return;
    const side = this.held.left ? -1 : this.held.right ? 1 : 0;
    if (side) { this.held4 += dt; while (this.held4 >= NEXT) { this.held4 -= NEXT; if (!this.shift(side)) break; } }
    const low = this.y === this.lands();
    if (low) { this.rest += dt; if (this.rest >= LOCK) this.lock(false); return; }
    const quick = this.held.down || this.soft, beat = quick ? Math.min(0.045, this.beat()) : this.beat();
    this.fall += dt;
    if (this.fall >= beat) { this.fall = 0; this.y--; this.off.y += 1; this.rest = 0; if (quick) this.score.value += 1; }
  }
  private lock(hard: boolean) {
    const p = this.p!; this.tank.put(p, this.x, this.y); this.p = null; this.swapped = false; this.soft = false;
    const low = this.off.y; this.off.x = this.off.turn = 0;
    if (hard) { this.ctx.stage.shake(0.035, 160); sfx('push', { vol: 0.65 }); this.thump(); } else sfx('land', { vol: 0.55 });
    this.off.y = low > 1 ? 0 : low;
    if (this.tank.spilled()) return this.lose();
    this.chain = 0; this.check();
  }
  /** Full rows light up, or the next piece comes. */
  private check() {
    const full = this.tank.full();
    if (!full.length) { if (this.chain > 1) this.cheer(); this.chain = 0; if (this.p) { this.free(); this.state = 'fall'; } else this.bring(); return; }
    this.chain++; this.going = full; this.state = 'flash'; this.timer = FLASH;
    sfx('gem', { rate: 0.9 + this.chain * 0.12 }); if (full.length > 1) sfx('bell', { vol: 0.4, delay: 90 });
  }
  /** After a tide something may have sunk onto the piece in play. */
  private free() { while (!this.tank.fits(this.cells(), this.x, this.y)) this.y++; }
  private gone() {
    const out = this.tank.take(this.going), tide = this.going.length && this.chain === 0, n = this.going.length, mid = this.going.reduce((a, b) => a + b, 0) / n;
    for (const k of out) this.view.fizz(cx(k.x), cy(k.y), 3);
    sfx('splash', { vol: 0.55, rate: 1.1 }); sfx('pop', { vol: 0.6 }); this.thump(true);
    if (tide) this.add(out.length * 20 * this.worth(), new THREE.Vector3(0, cy(2), 0.4));
    else {
      const pts = rowPoints(n, this.chain, this.worth());
      this.add(pts, new THREE.Vector3(0, cy(mid), 0.4), this.chain > 1 ? `+${num(pts)}  ×${this.chain}` : ''); this.rows.value += n;
      if (n >= 3 || this.chain > 1) this.zip?.play('cheer', { times: 1 });
      if (n >= 3) this.say(n === 3 ? tr('Three rows!', '¡Tres filas!') : n === 4 ? tr('Four rows!', '¡Cuatro filas!') : tr('Five rows!', '¡Cinco filas!'), 'big', 1000);
      this.pearls(out);
      if (Math.floor(this.rows.value / ROWS_PER_LEVEL) + 1 > this.level.value) this.up();
    }
    this.going = []; this.lift.clear();
    for (const m of this.tank.sink()) this.lift.set(m.cell, m.from - m.to);
    this.speedy = 2; this.state = 'settle';
  }
  private pearls(out: Placed[]) {
    for (const k of out) if (k.cell.pearl) {
      this.score.value += 50 * this.worth(); sfx('coin', { vol: 0.6 });
      const at = this.ctx.stage.project(new THREE.Vector3(cx(k.x), cy(k.y), 0.3)); this.ctx.fx.sparks(at, '#ffe08a', 12);
      if (this.tide.value < TIDE && ++this.tide.value === TIDE) { this.say(tr('The tide is ready!', '¡La marea está lista!'), 'win', 1300, tr('It washes away three rows', 'Se lleva tres filas')); sfx('power'); }
    }
  }
  private up() {
    this.level.value++; this.view.tint(this.level.value); sfx('level');
    this.say(tr(`Level ${this.level.value}`, `Nivel ${this.level.value}`), 'win', 1200);
    if (this.level.value >= 10) this.ctx.feat('blocks');
  }
  private cheer() { this.say(tr(`Chain of ${this.chain}!`, `¡Cadena de ${this.chain}!`), 'big', 1100); }
  /** The tide takes the lowest rows. */
  pour() {
    if (this.tide.value < TIDE || this.state !== 'fall' || !this.p) { sfx('no', { vol: 0.35 }); return; }
    if (!this.tank.height()) return;
    this.tide.value = 0; this.chain = 0; this.going = Array.from({ length: Math.min(TIDE_ROWS, this.tank.height()) }, (_, i) => i); this.state = 'flash'; this.timer = 0.55;
    sfx('whoosh', { vol: 0.7 }); sfx('splash', { delay: 120 }); for (let i = 0; i < 26; i++) this.view.fizz((Math.random() - 0.5) * TW, Math.random() * C * 3, 1);
  }
  private lose() {
    this.p = null; this.state = 'fill'; this.grey = 0; this.zip?.play('shrug', { times: 1 });
    this.over(false, tr('The tank is full', 'El tanque está lleno'), tr(`You filled ${num(this.rows.value)} rows.`, `Llenaste ${num(this.rows.value)} filas.`), [[tr('Level', 'Nivel'), num(this.level.value)], [tr('Rows', 'Filas'), num(this.rows.value)]]);
  }

  // ---- the picture ------------------------------------------------------------------------------
  protected show(dt: number) {
    const o = this.off, k = Math.exp(-dt * 26);
    o.x *= k; o.turn *= Math.exp(-dt * 24);
    // A piece sinks evenly from row to row; after a drop it catches up quickly.
    if (this.p && this.state === 'fall' && !(this.held.down || this.soft)) o.y = o.y > 1.02 ? o.y * k : Math.max(0, o.y - dt / this.beat()); else o.y *= Math.exp(-dt * 30);
    if (this.state === 'fill') this.grey += dt * 16;
    this.view.flow(dt, this.tide.value); this.draw();
  }
  private draw() {
    const { blocks, pearls, ghosts } = this.view, flash = this.state === 'flash' ? 1 - this.timer / FLASH : 0;
    blocks.begin(); pearls.begin(); ghosts.begin();
    this.tank.rows.forEach((row, y) => row.forEach((c, x) => {
      if (!c) return;
      const go = this.going.includes(y), s = go ? (flash < 0.55 ? 1 + flash * 0.12 : Math.max(0.02, 1.07 - (flash - 0.55) * 2.2)) : 1, py = cy(y) + (this.lift.get(c) ?? 0) * C;
      const dull = this.state === 'fill' && y < this.grey;
      blocks.put(c.hue, cx(x), py, 0, { s, glow: go ? 0.25 + flash * 1.1 : 0, color: dull ? DULL : undefined });
      if (c.pearl) pearls.put(0, cx(x), py, C * 0.42, { s });
    }));
    if (this.p) {
      const size = FORMS[this.p.form].size, mx = this.x + size / 2, my = this.y + size / 2, a = (this.off.turn * Math.PI) / 2, ca = Math.cos(a), sa = Math.sin(a), hue = FORMS[this.p.form].hue, land = this.lands();
      cellsOf(this.p.form, this.p.turn).forEach(([u, v], i) => {
        const dx = this.x + u + 0.5 - mx, dy = this.y + v + 0.5 - my, px = (mx + this.off.x + dx * ca - dy * sa) * C - TW / 2, py = (my + this.off.y + dx * sa + dy * ca) * C;
        blocks.put(hue, px, py, 0.01, { rz: a, glow: 0.16 });
        if (i === this.p!.pearl) pearls.put(0, px, py, C * 0.43);
        if (this.state === 'fall' && land < this.y) ghosts.put(0, cx(this.x + u), cy(land + v), 0.05);
      });
    }
    blocks.done(); pearls.done(); ghosts.done();
  }
}
const DULL = new THREE.Color('#5a6488');

/** Machines with turning reels and lines: they turn, stop one after another, and show every line that pays. */
import * as THREE from 'three';
import { loop, sfx } from '../engine/audio';
import type { Label } from '../engine/labels';
import { num } from '../lang';
import { profile } from '../state/save';
import type { CabinetId } from './cabinet';
import { Machine } from './machine';
import { canvas, type G } from './paint';
import { Reels, type ReelLook } from './reels';
import { glowDot, Sheet, Sprites, type Sprite } from './sprites';

export type At = [reel: number, row: number];
/** Something the reels show off: the cells, their line and what it pays. */
export interface Show { cells: At[]; path?: number[]; color?: string; pay?: number }

/** Glowing ribbons over the window. */
class Ribbons extends THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  private readonly g: G;
  private readonly k: number;
  constructor(private readonly w: number, private readonly h: number) {
    const k = 640 / w, [c, g] = canvas(640, Math.round(h * k)), t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    super(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
    this.g = g; this.k = k;
    this.renderOrder = 1;
    this.visible = false;
  }
  draw(list: { at: { x: number; y: number }[]; color: string }[]) {
    const { g, k, w, h } = this;
    g.clearRect(0, 0, w * k, h * k);
    g.lineJoin = g.lineCap = 'round';
    for (const { at, color } of list) {
      const p = new Path2D();
      at.forEach((q, i) => p.lineTo((q.x + w / 2) * k, (h / 2 - q.y) * k + (i ? 0 : 0.01)));
      for (const [wide, tint, glow] of [[15, 'rgba(10, 6, 34, .55)', 0], [10, color, 24], [4, '#fffdf2', 0]] as const) {
        g.lineWidth = wide; g.strokeStyle = tint; g.shadowColor = color; g.shadowBlur = glow; g.stroke(p);
      }
      g.shadowBlur = 0;
    }
    this.visible = list.length > 0;
    this.material.map!.needsUpdate = true;
  }
}

export abstract class LineMachine<S extends string> extends Machine {
  reels!: Reels;
  protected grid: S[][] = [];
  protected abstract readonly lines: number[][];
  /** Everything over the reels, from the middle of the window. */
  protected readonly over = new THREE.Group();
  private ribbons!: Ribbons;
  private pops!: Sprites;
  private halos!: Sprites;
  private tag!: Label;
  private shows: Show[] = [];
  private lit: { s: Sprite; halo: Sprite; at: string; born: number }[] = [];
  private time = 0;
  /** Which show is on: −1 = all of them. */
  private turnOf = -1;
  private until = 0;

  protected async build(kind: CabinetId, beside: [CabinetId, CabinetId], pictures: Record<S, string>, strips: S[][], rows: number, look: ReelLook) {
    const { ctx } = this;
    let sheet!: Sheet, glow!: Sheet;
    await this.stand(kind, beside, [Sheet.make(pictures).then(s => { sheet = s; }), Sheet.make({ dot: glowDot('255,214,120') }, 128, 0).then(s => { glow = s; })]);
    const w = this.cabinet.window;
    this.reels = new Reels(ctx.scope, ctx.stage, sheet, strips, w.w * 1.025, w.h * 1.03, rows, look);
    this.over.add(this.reels, (this.ribbons = new Ribbons(this.reels.w, this.reels.h)), (this.halos = new Sprites(glow, 32, true)), (this.pops = new Sprites(sheet, 32)));
    this.over.position.set(w.x, w.y, -0.16);
    this.ribbons.position.z = 0.02; this.halos.position.z = 0.03; this.pops.position.z = 0.04;
    this.halos.renderOrder = 2; this.pops.renderOrder = 3;
    this.cabinet.add(this.over);
    this.tag = ctx.labels.add(ctx.scope, new THREE.Vector3(), 'prize');
    ctx.input.tap(ctx.scope, this.reels, () => this.press(), { reach: 0 });
    ctx.scope.frame(dt => this.pulse(dt), true);
  }

  protected symbol(r: number, row: number) { return this.grid[r]?.[row]; }

  /** Turns the reels to `stops`; held ones stay. `tease` makes a reel turn longer, `landed` runs as one stops. */
  protected async turn(stops: number[], grid: S[][], o: { held?: boolean[]; tease?: (r: number) => boolean; landed?: (r: number) => void } = {}) {
    const { scope } = this.ctx, fast = profile.settings.fast, stop = loop('reels', 0.4);
    this.rest();
    sfx('lever', { vol: 0.55 });
    this.cabinet.lamps = 'spin';
    this.reels.begin(stops.map((_, r) => !o.held?.[r]));
    try {
      await scope.wait(fast ? 300 : 700);
      for (const r of stops.keys()) {
        if (o.held?.[r]) continue;
        if (o.tease?.(r)) {
          this.reels.look((c, row) => c === r ? { light: 1.35, glow: 0.3 } : c < r && !this.wanted(grid[c][row]) ? { light: 0.5 } : {});
          sfx('power', { vol: 0.5, rate: 0.9 + r * 0.06 });
          await scope.wait(1150);
        }
        await this.reels.land(r, stops[r]);
        this.reels.look();
        o.landed?.(r);
        if (r < stops.length - 1) await scope.wait(fast ? 50 : 160);
      }
    } finally { stop(160); }
    this.grid = grid;
    await scope.wait(fast ? 120 : 260);
  }
  /** The symbols a tease is about: they stay bright. */
  protected wanted(_s: S) { return false; }

  /** Shows all wins at once, then one after another until the next spin. */
  protected present(shows: Show[]) {
    this.rest();
    if (!shows.length) return;
    this.shows = shows;
    this.turnOf = -1;
    this.until = this.time + (shows.length > 1 ? 1500 : 2600);
    this.focus();
  }

  /** Back to plain reels. */
  protected rest() {
    this.shows = [];
    this.lit = [];
    this.pops.empty(); this.halos.empty();
    this.ribbons.draw([]);
    this.tag.set('');
    this.reels.look();
    this.ctx.stage.dirty();
  }

  private focus() {
    const { shows, turnOf } = this, on = turnOf < 0 ? shows : [shows[turnOf]], bright = new Set(on.flatMap(s => s.cells.map(c => c.join()))), old = new Map(this.lit.map(l => [l.at, l]));
    this.reels.look((r, row) => (bright.has(`${r},${row}`) ? { hide: true, glow: 0.3 } : { light: 0.4 }));
    this.pops.empty(); this.halos.empty();
    this.lit = [...bright].map(at => {
      const [r, row] = at.split(',').map(Number), p = this.reels.spot(r, row), was = old.get(at);
      return { at, born: was?.born ?? this.time, halo: this.halos.put('dot', p.x, p.y, this.reels.size * 1.5, { alpha: 0.55 }), s: this.pops.put(this.symbol(r, row), p.x, p.y, this.reels.size) };
    });
    this.ribbons.draw(on.filter(s => s.path).map(s => ({ color: s.color ?? '#ffd873', at: this.along(s.path!) })));
    const one = turnOf >= 0 || shows.length === 1 ? on[0] : null;
    if (one?.pay) {
      const last = one.cells[one.cells.length - 1], p = this.reels.spot(last[0], last[1]);
      this.tag.to(this.at(p.x, p.y - this.reels.size * 0.36, 0.05));
      this.tag.set(`+${num(one.pay)}`);
    } else this.tag.set('');
    this.ctx.stage.dirty();
  }

  /** The line's way through the window, out to both edges. */
  private along(path: number[]) {
    const p = path.map((row, r) => this.reels.spot(r, row)), half = this.reels.w / 2;
    return [{ x: -half, y: p[0].y }, ...p, { x: half, y: p[p.length - 1].y }];
  }

  private pulse(dt: number) {
    this.time += dt;
    if (!this.shows.length) return;
    if (this.shows.length > 1 && this.time > this.until) {
      this.turnOf = (this.turnOf + 1) % this.shows.length;
      this.until = this.time + 1250;
      this.focus();
    }
    for (const l of this.lit) {
      const age = (this.time - l.born) / 1000, pop = Math.exp(-age * 5) * Math.sin(Math.min(1, age * 9) * Math.PI) * 0.34, k = this.reels.size * (1.07 + 0.045 * Math.sin(age * 6.2) + pop);
      l.s.w = l.s.h = k;
      l.s.turn = Math.sin(age * 3.1) * 0.045;
      l.halo.alpha = 0.4 + 0.2 * Math.sin(age * 6.2);
    }
    this.ctx.stage.dirty();
  }
}

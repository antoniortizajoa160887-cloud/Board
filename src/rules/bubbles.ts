/**
 * Bubble Arch: glass bubbles hang from a golden arch, some with a baby turtle inside. Three of one color together burst, and whatever lost its hold falls.
 * One bubble is one unit wide; x goes to the right, y goes DOWN from the top of the arch. Rows 0, 2, 4 … have W places, the rows between one less.
 */
import { randInt, type Rng } from './rng';

export const W = 9, ROW = Math.sqrt(3) / 2, RISE = W / 2;
/** Below this line no bubble may hang; the cannon turns around CANNON; the floor is at FLOOR. All measured from the top of the frame. */
export const LINE = 12.1, CANNON = 13.9, FLOOR = 15;
export const HUES = 6, SWING = 1.36;

export type Kind = 'glass' | 'turtle' | 'stone' | 'spark';
export interface Bubble { id: number; r: number; c: number; kind: Kind; hue: number }
export type AmmoKind = 'glass' | 'rainbow' | 'bolt' | 'blast';
export interface Ammo { kind: AmmoKind; hue: number }
export interface Path { pts: [number, number][]; r: number; c: number; long: number }
export interface Outcome {
  /** The bubble that was shot, if it stays. */
  stuck: Bubble | null; popped: Bubble[]; fell: Bubble[]; freed: Bubble[]; points: number;
  /** The arch came down a row. */ lower: boolean;
  /** Something hangs below the line. */ crossed: boolean;
  /** Every turtle is free. */ clear: boolean;
  /** A special bubble was earned. */ gift: boolean;
}

export const places = (r: number) => (r % 2 ? W - 1 : W);
export const xOf = (r: number, c: number) => c + 0.5 + (r % 2 ? 0.5 : 0);
export const yOf = (r: number) => 0.5 + r * ROW;
const far = (x: number, y: number) => (y < RISE ? Math.hypot(x - W / 2, RISE - y) : Math.abs(x - W / 2));
/** Is there a place here, inside the arch? */
export const inside = (r: number, c: number) => r >= 0 && c >= 0 && c < places(r) && far(xOf(r, c), yOf(r)) <= RISE - 0.4;
/** Does a bubble here touch the arch and hang from it? */
export const holds = (r: number, c: number) => yOf(r) < RISE && far(xOf(r, c), yOf(r)) >= RISE - 1.05;
export function around(r: number, c: number): [number, number][] { const s = r % 2 ? 0 : -1; return [[r, c - 1], [r, c + 1], [r - 1, c + s], [r - 1, c + s + 1], [r + 1, c + s], [r + 1, c + s + 1]]; }

const key = (r: number, c: number) => r * 16 + c;
/** Bubbles for one special one. */
export const CHARGE = 24;
const GIFTS: AmmoKind[] = ['rainbow', 'blast', 'bolt'];

export class Arch {
  readonly cells = new Map<number, Bubble>();
  /** Rows the arch has come down. */
  down = 0;
  /** Misses that are left before it comes down again. */
  pips: number;
  charge = 0;
  now: Ammo;
  next: Ammo;
  shots = 0;
  private gifts = 0;
  private ids = 1;

  constructor(readonly level: number, readonly patience: number, private readonly rng: Rng, fill = true) {
    this.pips = patience;
    if (fill) this.fill();
    this.next = this.draw(); this.now = this.draw();
  }

  get(r: number, c: number) { return this.cells.get(key(r, c)); }
  put(r: number, c: number, kind: Kind, hue: number): Bubble { const b = { id: this.ids++, r, c, kind, hue }; this.cells.set(key(r, c), b); return b; }
  get turtles() { let n = 0; for (const b of this.cells.values()) if (b.kind === 'turtle') n++; return n; }
  /** How far down the lowest bubble hangs, measured from the frame. */
  get lowest() { let y = 0; for (const b of this.cells.values()) y = Math.max(y, yOf(b.r) + this.down * ROW); return y; }

  // ---- a new arch full ------------------------------------------------------------------------
  private fill() {
    const { level, rng } = this, rows = Math.min(11, 8 + Math.floor(level / 4)), hues = level < 3 ? 4 : level < 10 ? 5 : HUES, shape = SHAPES[(level - 1) % SHAPES.length], look = LOOKS[(level * 3 + Math.floor(level / 7)) % LOOKS.length];
    const mix = [...Array(HUES).keys()]; for (let i = HUES - 1; i > 0; i--) { const k = randInt(rng, i + 1); [mix[i], mix[k]] = [mix[k], mix[i]]; }
    const seeds = [...Array(30 + level * 2)].map((_, i) => ({ x: rng() * W, y: rng() * rows * ROW, h: i % hues }));
    const free: [number, number][] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < places(r); c++) {
      const x = xOf(r, c) - W / 2, y = yOf(r);
      if (!inside(r, c) || !shape(x, y / (rows * ROW))) continue;
      const patch = seeds.reduce((a, b) => (Math.hypot(b.x - xOf(r, c), b.y - y) < Math.hypot(a.x - xOf(r, c), a.y - y) ? b : a)).h, q = look(x, y, patch), stray = rng() < 0.18 + Math.min(0.1, level * 0.01) ? randInt(rng, hues) : q;
      this.put(r, c, 'glass', mix[((stray % hues) + hues) % hues]); free.push([r, c]);
    }
    for (const b of this.loose()) this.cells.delete(key(b.r, b.c));
    const pick = (ok: (r: number, c: number) => boolean) => { const list = free.filter(([r, c]) => this.get(r, c)?.kind === 'glass' && ok(r, c)); return list.length ? this.get(...list[randInt(rng, list.length)]) : undefined; };
    const near = (r: number, c: number, kind: Kind) => [...this.cells.values()].some(b => b.kind === kind && Math.hypot(xOf(b.r, b.c) - xOf(r, c), yOf(b.r) - yOf(r)) < 1.9);
    for (let i = Math.min(7, 4 + Math.floor(level / 5)); i > 0; i--) { const b = pick((r, c) => (i % 3 ? holds(r, c) : r < rows * 0.6) && !near(r, c, 'turtle')) ?? pick(r => r < rows - 2); if (b) b.kind = 'turtle'; }
    if (level >= 3) for (let i = Math.min(3, Math.floor(level / 3)); i > 0; i--) { const b = pick((r, c) => !near(r, c, 'spark')); if (b) b.kind = 'spark'; }
    if (level >= 5) for (let i = Math.min(7, level - 3); i > 0; i--) { const b = pick((r, c) => r > 1 && !holds(r, c)); if (b) b.kind = 'stone'; }
  }

  /** A colour that is still there, now and then one that already hangs low. */
  private draw(): Ammo {
    const list = [...this.cells.values()].filter(b => b.kind === 'glass'), low = Math.max(0, ...list.map(b => b.r)) - 3, some = this.rng() < 0.55 ? list.filter(b => b.r >= low) : list, from = some.length ? some : list;
    let hue = from.length ? from[randInt(this.rng, from.length)].hue : randInt(this.rng, 3);
    if (this.now && this.next && hue === this.now.hue && hue === this.next.hue && from.length) hue = from[randInt(this.rng, from.length)].hue;
    return { kind: 'glass', hue };
  }
  /** The special bubble that comes next. */
  get gift() { return GIFTS[this.gifts % GIFTS.length]; }
  swap() { [this.now, this.next] = [this.next, this.now]; }

  // ---- shooting -------------------------------------------------------------------------------
  /** The way of a shot that leaves `turn` radians from straight up, and the place where it will stay. */
  aim(turn: number): Path {
    const lid = this.down * ROW, a = Math.max(-SWING, Math.min(SWING, turn)), step = 0.08; let x = W / 2, y = CANNON - lid, vx = Math.sin(a), long = 0; const vy = -Math.cos(a), pts: [number, number][] = [[x, y]];
    for (let i = 0; i < 1400; i++) {
      x += vx * step; y += vy * step; long += step;
      if (y >= RISE - 0.02) { if (x < 0.5) { x = 1 - x; vx = -vx; pts.push([0.5, y]); } else if (x > W - 0.5) { x = 2 * W - 1 - x; vx = -vx; pts.push([W - 0.5, y]); } }
      if ((y < RISE && far(x, y) > RISE - 0.5) || this.touches(x, y)) break;
    }
    pts.push([x, y]);
    let best: [number, number] = [0, 4], d = 1e9; const row = Math.round((y - 0.5) / ROW);
    for (let r = Math.max(0, row - 2); r <= row + 2; r++) for (let c = 0; c < places(r); c++) {
      if (!inside(r, c) || this.get(r, c)) continue;
      const q = Math.hypot(xOf(r, c) - x, yOf(r) - y); if (q < d && (holds(r, c) || around(r, c).some(([u, v]) => this.get(u, v)))) { d = q; best = [r, c]; }
    }
    return { pts, r: best[0], c: best[1], long };
  }
  private touches(x: number, y: number) {
    const row = Math.round((y - 0.5) / ROW);
    for (let r = row - 1; r <= row + 1; r++) { if (r < 0) continue; const m = Math.round(x - 0.5 - (r % 2 ? 0.5 : 0)); for (let c = m - 1; c <= m + 1; c++) if (this.get(r, c) && Math.hypot(xOf(r, c) - x, yOf(r) - y) < 0.88) return true; }
    return false;
  }

  /** The loaded bubble arrives; says everything that happens then. */
  land(r: number, c: number): Outcome {
    const ammo = this.now, me = this.put(r, c, 'glass', ammo.hue), pop = new Set<Bubble>(); this.shots++;
    if (ammo.kind === 'glass') { const g = this.group(me); if (g.length > 2) g.forEach(b => pop.add(b)); }
    else if (ammo.kind === 'rainbow') {
      const near = around(r, c).map(([u, v]) => this.get(u, v)).filter((b): b is Bubble => b?.kind === 'glass');
      for (const n of near) { me.hue = n.hue; const g = this.group(me); if (g.length > 2) g.forEach(b => pop.add(b)); }
      if (pop.size) pop.add(me);
    } else { pop.add(me); for (const b of this.cells.values()) if (ammo.kind === 'bolt' ? b.r === r : Math.hypot(xOf(b.r, b.c) - xOf(r, c), yOf(b.r) - yOf(r)) < 1.95) pop.add(b); }
    // Sparks next to a burst take their whole row along; turtles next to it come free.
    const freed = new Set<Bubble>(), list = [...pop];
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.kind === 'turtle') freed.add(b);
      if (b.kind === 'spark') for (const o of this.cells.values()) if (o.r === b.r && !pop.has(o)) { pop.add(o); list.push(o); }
      for (const [u, v] of around(b.r, b.c)) { const o = this.get(u, v); if (!o || pop.has(o) || b.kind === 'turtle') continue; if (o.kind === 'spark' || o.kind === 'turtle') { pop.add(o); list.push(o); } }
    }
    for (const b of pop) this.cells.delete(key(b.r, b.c));
    const fell = pop.size ? this.loose() : [];
    for (const b of fell) { this.cells.delete(key(b.r, b.c)); if (b.kind === 'turtle') freed.add(b); }
    const popped = [...pop].filter(b => b.kind !== 'turtle'), down = fell.filter(b => b.kind !== 'turtle'), n = popped.length;
    const points = n * 10 + Math.max(0, n - 3) * 10 + down.length * Math.min(100, 20 + down.length * 5) + freed.size * 250;
    let lower = false, gift = false;
    this.charge += Math.max(0, n - 2) + down.length;
    if (!n) { if (--this.pips <= 0) { this.pips = this.patience; this.down++; lower = true; } } else this.pips = Math.min(this.patience, this.pips + 1);
    this.now = this.next; this.next = this.draw();
    if (this.charge >= CHARGE) { this.charge -= CHARGE; if (this.charge >= CHARGE) this.charge = CHARGE - 1; this.next = { kind: GIFTS[this.gifts++ % GIFTS.length], hue: this.next.hue }; gift = true; }
    this.fresh();
    return { stuck: n ? null : me, popped, fell: down, freed: [...freed], points, lower, gift, clear: !this.turtles, crossed: this.lowest > LINE };
  }
  /** A colour that is no longer there is of no use in the cannon. */
  private fresh() {
    const left = new Set([...this.cells.values()].filter(b => b.kind === 'glass').map(b => b.hue)); if (!left.size) return;
    for (const a of [this.now, this.next]) if (a.kind === 'glass' && !left.has(a.hue)) a.hue = this.draw().hue;
  }
  group(b: Bubble): Bubble[] {
    const seen = new Set([b]), list = [b];
    for (let i = 0; i < list.length; i++) for (const [r, c] of around(list[i].r, list[i].c)) { const o = this.get(r, c); if (o && o.kind === 'glass' && o.hue === b.hue && !seen.has(o)) { seen.add(o); list.push(o); } }
    return list;
  }
  /** Everything that no longer hangs from the arch. */
  loose(): Bubble[] {
    const seen = new Set<Bubble>(), list: Bubble[] = [];
    for (const b of this.cells.values()) if (holds(b.r, b.c)) { seen.add(b); list.push(b); }
    for (let i = 0; i < list.length; i++) for (const [r, c] of around(list[i].r, list[i].c)) { const o = this.get(r, c); if (o && !seen.has(o)) { seen.add(o); list.push(o); } }
    return [...this.cells.values()].filter(b => !seen.has(b));
  }
  /** A wave washes the lowest rows away and lifts the arch: the price is a heart. */
  wave(): Bubble[] {
    const line = LINE - 4.5 * ROW - this.down * ROW, out = [...this.cells.values()].filter(b => yOf(b.r) > line); out.forEach(b => this.cells.delete(key(b.r, b.c)));
    const more = this.loose(); more.forEach(b => this.cells.delete(key(b.r, b.c)));
    this.down = Math.max(0, this.down - 2); this.pips = this.patience; this.fresh(); return [...out, ...more];
  }
}

/** Which places are filled: x from the middle, y from 0 (top) to 1 (lowest row). */
const SHAPES: ((x: number, y: number) => boolean)[] = [
  () => true,
  (x, y) => Math.abs(x) < 4.8 - Math.max(0, y - 0.45) * 7,
  (x, y) => y < 0.5 || Math.abs(x) > 1.6,
  (x, y) => y < 0.62 || Math.abs(Math.abs(x) - 2.2) < 1.2,
  (x, y) => Math.hypot(x, (y - 0.55) * 7) > 1.5,
  (x, y) => y < 0.4 || Math.abs(x) < 1.7 || Math.abs(x) > 3.4,
  (x, y) => y < 0.72 + 0.24 * Math.sin(x * 1.5),
  (x, y) => y < 0.45 || Math.abs(x + (y - 0.45) * 5 - 1.4) < 1.9 || Math.abs(x - (y - 0.45) * 5 + 1.4) < 1.9,
];
/** Which colour a place gets; `patch` is the colour of its patch of a random patchwork. */
const LOOKS: ((x: number, y: number, patch: number) => number)[] = [
  (_x, _y, p) => p, (_x, y) => Math.floor(y / 1.75), (x, y) => Math.floor((x + y * 0.577 + 20) / 1.6), (x, y) => Math.floor(Math.hypot(x, y - 4) / 1.35),
  (x, _y, p) => (p + Math.floor(Math.abs(x) / 2)) % 6, (x, y) => Math.floor((Math.abs(x) + y * 0.577) / 1.45), (x, y) => Math.floor((y + Math.sin(x * 1.3) * 0.7) / 1.5),
];

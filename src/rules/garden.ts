/**
 * Pearl Garden: a hedge garden of cells, always the same on both sides, without dead ends.
 * A pufferfish swims the lanes for pearls; jellyfish drift, watch over a corner, follow, or dash.
 * Positions are cells (centres are whole numbers); y grows downwards. Pure rules, no pictures.
 */
import { randInt, shuffle, type Rng } from './rng';

export type Dir = 0 | 1 | 2 | 3;
/** Up, right, down, left. */
export const WAYS: readonly (readonly [number, number])[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const back = (d: number) => ((d + 2) % 4) as Dir;

export type Habit = 'drift' | 'guard' | 'follow' | 'dash';
export interface Door { x: number; y: number; dir: Dir; set: 0 | 1 }
/** `whirls` are the rows of the two whirlpools in the left and right hedge: into one, out of the other. */
export interface Garden { w: number; h: number; open: number[]; start: [number, number]; gate: [number, number]; homes: [number, number][]; whirls: [number, number] | null; doors: Door[] }

export const isOpen = (g: Garden, x: number, y: number, d: number) => (g.open[y * g.w + x] & (1 << d)) !== 0;
const inside = (g: { w: number; h: number }, x: number, y: number) => x >= 0 && y >= 0 && x < g.w && y < g.h;
function link(g: Garden, x: number, y: number, d: number, on = true) {
  const [a, b] = WAYS[d], i = y * g.w + x, j = (y + b) * g.w + x + a, e = back(d);
  if (on) { g.open[i] |= 1 << d; g.open[j] |= 1 << e; } else { g.open[i] &= ~(1 << d); g.open[j] &= ~(1 << e); }
}
/** The same link on the other side of the garden. */
const mirror = (g: Garden, x: number, d: number): [number, Dir] => [g.w - 1 - x, (d === 1 ? 3 : d === 3 ? 1 : d) as Dir];
const both = (g: Garden, x: number, y: number, d: number, on = true) => { link(g, x, y, d, on); const [mx, md] = mirror(g, x, d); link(g, mx, y, md, on); };
const ways = (g: Garden, x: number, y: number) => [0, 1, 2, 3].filter(d => isOpen(g, x, y, d));

/** A post with no hedge left on it: four cells would become one open square. */
function bare(g: Garden): boolean {
  for (let y = 0; y < g.h - 1; y++) for (let x = 0; x < g.w - 1; x++) if (isOpen(g, x, y, 1) && isOpen(g, x, y, 2) && isOpen(g, x + 1, y, 2) && isOpen(g, x, y + 1, 1)) return true;
  return false;
}
/** Steps from one cell to every other; -1 where nothing leads. */
export function steps(g: Garden, x: number, y: number, shut?: (x: number, y: number, d: number) => boolean): number[] {
  const out = Array<number>(g.w * g.h).fill(-1), todo: [number, number][] = [[x, y]]; out[y * g.w + x] = 0;
  for (let i = 0; i < todo.length; i++) {
    const [a, b] = todo[i];
    for (const d of ways(g, a, b)) { const u = a + WAYS[d][0], v = b + WAYS[d][1]; if (out[v * g.w + u] < 0 && !shut?.(a, b, d)) { out[v * g.w + u] = out[b * g.w + a] + 1; todo.push([u, v]); } }
  }
  return out;
}

export interface Plan { w: number; h: number; jellies: Habit[]; whirls: boolean; doors: number; pace: number }
/** What a garden holds; `tall` for upright phones. */
export function planOf(level: number, tall: boolean): Plan {
  const l = Math.min(level, 9), size = [[6, 9], [7, 10], [7, 11], [7, 12], [8, 12]][Math.min(4, Math.floor((l - 1) / 1.5))], crowd: Habit[] = ['drift', 'guard', 'follow', 'dash', 'drift', 'follow'];
  return { w: tall ? size[0] : size[1] + 2, h: tall ? size[1] : size[0], jellies: crowd.slice(0, Math.min(crowd.length, l < 2 ? 2 : l < 4 ? 3 : l < 6 ? 4 : l < 8 ? 5 : 6)), whirls: l >= 2, doors: l < 3 ? 0 : l < 6 ? 1 : 2, pace: Math.min(1.35, 1 + (level - 1) * 0.045) };
}

export function makeGarden(p: Plan, rng: Rng): Garden {
  for (;;) { const g = grow(p, rng); if (g) return g; }
}
function grow(p: Plan, rng: Rng): Garden | null {
  const { w, h } = p, g: Garden = { w, h, open: Array(w * h).fill(0), start: [Math.floor(w / 2), h - 1], gate: [Math.floor((w - 1) / 2), 0], homes: [], whirls: null, doors: [] }, half = Math.ceil(w / 2);
  // One side is carved, the other is its picture in the water.
  const seen = new Set<number>(), stack: [number, number][] = [[half - 1, h - 1]]; seen.add((h - 1) * w + half - 1);
  while (stack.length) {
    const [x, y] = stack[stack.length - 1], next = shuffle([0, 1, 2, 3], rng).find(d => { const a = x + WAYS[d][0], b = y + WAYS[d][1]; return a >= 0 && a < half && b >= 0 && b < h && !seen.has(b * w + a); });
    if (next === undefined) { stack.pop(); continue; }
    both(g, x, y, next); const a = x + WAYS[next][0], b = y + WAYS[next][1]; seen.add(b * w + a); stack.push([a, b]);
  }
  if (w % 2 === 0) { const rows = shuffle(Array.from({ length: h }, (_, i) => i), rng); for (const y of [0, h - 1, ...rows.slice(0, 2)]) link(g, half - 1, y, 1); }
  const tryOpen = (x: number, y: number, d: number) => { if (!inside(g, x + WAYS[d][0], y + WAYS[d][1]) || isOpen(g, x, y, d)) return false; both(g, x, y, d); if (bare(g)) { both(g, x, y, d, false); return false; } return true; };
  // No dead ends: nobody gets stuck in a corner.
  for (let y = 0; y < h; y++) for (let x = 0; x < half; x++) if (ways(g, x, y).length < 2) { const from = ways(g, x, y)[0], order = [back(from), ...shuffle([0, 1, 2, 3].filter(d => d !== from && d !== back(from)), rng)]; order.find(d => tryOpen(x, y, d)); }
  for (let y = 0; y < h; y++) for (let x = 0; x < half; x++) if (ways(g, x, y).length < 2) return null;
  for (let n = Math.round(w * h * 0.07), t = 0; n > 0 && t < 200; t++) if (tryOpen(randInt(rng, half), randInt(rng, h), randInt(rng, 4))) n--;
  // Jellyfish start in the upper half, away from the start and from each other.
  const far = steps(g, ...g.start), spots = shuffle(Array.from({ length: w * h }, (_, i) => i), rng).filter(i => far[i] >= Math.min(8, h - 1)).sort((a, b) => Math.sign(far[b] - far[a]) * (far[a] > 14 && far[b] > 14 ? 0 : 1));
  for (const i of spots) { const c: [number, number] = [i % w, Math.floor(i / w)]; if (g.homes.length < p.jellies.length && g.homes.every(o => Math.abs(o[0] - c[0]) + Math.abs(o[1] - c[1]) > 2)) g.homes.push(c); }
  while (g.homes.length < p.jellies.length) g.homes.push([randInt(rng, w), randInt(rng, 2)]);
  if (p.whirls) { const a = 1 + randInt(rng, Math.max(1, Math.floor(h / 2) - 2)), b = Math.floor(h / 2) + 1 + randInt(rng, Math.max(1, Math.floor(h / 2) - 2)); g.whirls = rng() < 0.5 ? [a, b] : [b, a]; }
  // Golden doors: only where the garden stays in one piece when they are shut.
  for (let t = 0; g.doors.length < p.doors * 2 && t < 300; t++) {
    const x = randInt(rng, half), y = randInt(rng, h), d = randInt(rng, 2) + 1;
    if (!inside(g, x + WAYS[d][0], y + WAYS[d][1]) || !isOpen(g, x, y, d)) continue;
    const [mx, md] = mirror(g, x, d); if (mx === x || g.doors.some(o => Math.abs(o.x - x) + Math.abs(o.y - y) < 3)) continue;
    const set = (g.doors.length / 2 % 2) as 0 | 1, pair: Door[] = [{ x, y, dir: d as Dir, set }, { x: mx, y, dir: md, set }], all = [...g.doors, ...pair];
    if (steps(g, ...g.start, (a, b, e) => blocks(all, a, b, e)).every(s => s >= 0)) g.doors.push(...pair);
  }
  return g;
}
const blocks = (doors: Door[], x: number, y: number, d: number) => doors.some(o => (o.x === x && o.y === y && o.dir === d) || (o.x + WAYS[o.dir][0] === x && o.y + WAYS[o.dir][1] === y && back(o.dir) === d));

export interface Jelly { habit: Habit; home: [number, number]; x: number; y: number; dir: number; state: 'calm' | 'chase' | 'dash' | 'dizzy' | 'rest'; time: number; id: number }
export type Happening =
  | { k: 'pearl'; x: number; y: number; row: number } | { k: 'treat'; x: number; y: number; what: Treat } | { k: 'puff' | 'flat' | 'empty' | 'open' | 'clear' | 'doors' | 'hurt' }
  | { k: 'bump'; jelly: Jelly; points: number; x: number; y: number } | { k: 'seen'; jelly: Jelly } | { k: 'whirl'; from: [number, number]; to: [number, number] };
export type Treat = 'berry' | 'star' | 'heart';

export const SPEED = 3.15, AIR_TIME = 3.2, AIR_BACK = 11, DOOR_TIME = 5.5;
const key = (x: number, y: number) => y * 1000 + x;

export class Swim {
  readonly hero = { x: 0, y: 0, dir: -1, face: 2 };
  want = -1;
  jellies: Jelly[] = [];
  /** Pearls on half steps: 2x, 2y. */
  readonly pearls = new Set<number>();
  readonly total: number;
  events: Happening[] = [];
  air = 1;
  puffed = false;
  safe = 1.6;
  open = false;
  done = false;
  treat: { x: number; y: number; what: Treat; time: number } | null = null;
  /** Seconds until the golden doors change. */
  get doorsIn() { return this.clock; }
  /** Which doors stand open: set 0 or set 1. */
  turn = 0;
  private clock = DOOR_TIME;
  private treatIn = 9;
  private row = 0;
  private rowTime = 0;
  private bumps = 0;
  private field: number[] = [];
  private at = -1;

  constructor(readonly g: Garden, readonly plan: Plan, private rng: Rng) {
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) { this.pearls.add(key(x * 2, y * 2)); for (const d of [1, 2]) if (isOpen(g, x, y, d)) this.pearls.add(key(x * 2 + WAYS[d][0], y * 2 + WAYS[d][1])); }
    this.pearls.delete(key(g.start[0] * 2, g.start[1] * 2));
    this.total = this.pearls.size; this.home();
  }
  /** Everybody back to where they began. */
  home() {
    const { hero, g } = this; [hero.x, hero.y] = g.start; hero.dir = -1; hero.face = 2; this.want = -1; this.safe = 1.6; this.puffed = false;
    this.jellies = g.homes.slice(0, this.plan.jellies.length).map((h, id) => ({ habit: this.plan.jellies[id], home: h, x: h[0], y: h[1], dir: -1, state: 'calm', time: 0, id }));
  }
  shut(x: number, y: number, d: number) { return this.g.doors.length > 0 && blocks(this.g.doors.filter(o => o.set !== this.turn), x, y, d); }
  private can(x: number, y: number, d: number) { return d >= 0 && isOpen(this.g, x, y, d) && !this.shut(x, y, d); }
  /** The hero also fits through the whirlpools. */
  private may(x: number, y: number, d: number) { const { whirls: q, w } = this.g; return this.can(x, y, d) || (!!q && ((d === 3 && x === 0 && y === q[0]) || (d === 1 && x === w - 1 && y === q[1]))); }
  /** Swims along; `choose` is asked at every centre and answers with a way or -1. */
  private go(m: { x: number; y: number; dir: number }, far: number, choose: (x: number, y: number) => number) {
    for (let n = 0; far > 1e-6 && n < 8; n++) {
      const cx = Math.round(m.x), cy = Math.round(m.y);
      if (Math.abs(m.x - cx) < 1e-6 && Math.abs(m.y - cy) < 1e-6) { m.x = cx; m.y = cy; m.dir = choose(cx, cy); if (m.dir < 0) return; }
      const [a, b] = WAYS[m.dir], ahead = a ? (a > 0 ? Math.floor(m.x + 1e-6) + 1 : Math.ceil(m.x - 1e-6) - 1) - m.x : (b > 0 ? Math.floor(m.y + 1e-6) + 1 : Math.ceil(m.y - 1e-6) - 1) - m.y, d = Math.min(far, Math.abs(ahead));
      m.x += a * d; m.y += b * d; far -= d;
      if (Math.abs(m.x - Math.round(m.x)) < 1e-5) m.x = Math.round(m.x); if (Math.abs(m.y - Math.round(m.y)) < 1e-5) m.y = Math.round(m.y);
    }
  }
  private emit(e: Happening) { this.events.push(e); }
  puff(on: boolean) {
    if (on === this.puffed) return;
    if (on && this.air < 0.12) { this.emit({ k: 'empty' }); return; }
    this.puffed = on; this.bumps = 0; this.emit({ k: on ? 'puff' : 'flat' });
  }

  step(dt: number) {
    if (this.done) return;
    const { hero, g } = this;
    this.safe = Math.max(0, this.safe - dt); this.rowTime -= dt; if (this.rowTime < 0) this.row = 0;
    this.air = Math.max(0, Math.min(1, this.air + (this.puffed ? -dt / AIR_TIME : dt / AIR_BACK))); if (this.puffed && this.air <= 0) this.puff(false);
    if (g.doors.length) { this.clock -= dt; if (this.clock <= 0 && this.clear()) { this.clock = DOOR_TIME; this.turn = 1 - this.turn; this.at = -1; this.emit({ k: 'doors' }); } }
    // The hero turns where it can and turns back at any moment.
    if (this.want >= 0 && hero.dir >= 0 && this.want === back(hero.dir)) hero.dir = this.want;
    this.go(hero, SPEED * (this.puffed ? 0.8 : 1) * dt, (x, y) => (this.may(x, y, this.want) ? this.want : this.may(x, y, hero.dir) ? hero.dir : -1));
    if (this.open && Math.hypot(hero.x - g.gate[0], hero.y - g.gate[1]) < 0.3) { this.done = true; this.emit({ k: 'clear' }); }
    if (hero.dir >= 0) hero.face = hero.dir;
    if (this.done) return;
    this.pick();
    if (g.whirls && (hero.x < -0.5 || hero.x > g.w - 0.5)) { const left = hero.x < 0, [a, b] = g.whirls; this.emit({ k: 'whirl', from: [left ? 0 : g.w - 1, left ? a : b], to: [left ? g.w - 1 : 0, left ? b : a] }); hero.x += left ? g.w : -g.w; hero.y = left ? b : a; }
    const hx = Math.max(0, Math.min(g.w - 1, Math.round(hero.x))), hy = Math.round(hero.y), cell = hy * g.w + hx;
    if (cell !== this.at) { this.at = cell; this.field = steps(g, hx, hy, (x, y, d) => this.shut(x, y, d)); }
    for (const j of this.jellies) { this.drift(j, dt); if (this.touch(j)) return; }
    this.treats(dt);
  }
  /** Nobody stands in a doorway. */
  private clear() { return [this.hero, ...this.jellies].every(m => this.g.doors.every(o => Math.hypot(o.x + WAYS[o.dir][0] / 2 - m.x, o.y + WAYS[o.dir][1] / 2 - m.y) > 0.46)); }
  private pick() {
    const { hero } = this, a = Math.round(hero.x * 2), b = Math.round(hero.y * 2);
    if (Math.hypot(hero.x * 2 - a, hero.y * 2 - b) > 0.5 || !this.pearls.delete(key(a, b))) return;
    this.row++; this.rowTime = 0.55; this.emit({ k: 'pearl', x: a / 2, y: b / 2, row: this.row });
    if (!this.pearls.size) { this.open = true; this.emit({ k: 'open' }); }
  }
  private treats(dt: number) {
    const t = this.treat, { hero, g } = this;
    if (t) { t.time -= dt; if (Math.hypot(t.x - hero.x, t.y - hero.y) < 0.45) { this.treat = null; if (t.what === 'berry') this.air = 1; this.emit({ k: 'treat', x: t.x, y: t.y, what: t.what }); } else if (t.time <= 0) this.treat = null; return; }
    this.treatIn -= dt; if (this.treatIn > 0 || this.open) return;
    this.treatIn = 11 + this.rng() * 6; const r = this.rng(), i = randInt(this.rng, g.w * g.h);
    this.treat = { x: i % g.w, y: Math.floor(i / g.w), what: r < 0.55 ? 'berry' : r < 0.93 ? 'star' : 'heart', time: 11 };
  }

  /** The hero is straight ahead with nothing in between. */
  private sees(j: Jelly, far: number): number {
    const hx = Math.round(this.hero.x), hy = Math.round(this.hero.y); let x = Math.round(j.x), y = Math.round(j.y);
    const d = x === hx ? (hy < y ? 0 : 2) : y === hy ? (hx > x ? 1 : 3) : -1; if (d < 0 || (x === hx && y === hy)) return -1;
    for (let n = 0; n < far; n++) { if (!this.can(x, y, d)) return -1; x += WAYS[d][0]; y += WAYS[d][1]; if (x === hx && y === hy) return d; }
    return -1;
  }
  private drift(j: Jelly, dt: number) {
    const { g, plan } = this; j.time -= dt;
    if (j.state === 'dizzy') { const k = 1 - Math.exp(-dt * 1.7); j.x += (j.home[0] - j.x) * k; j.y += (j.home[1] - j.y) * k; if (j.time <= 0) { [j.x, j.y] = j.home; j.dir = -1; j.state = 'calm'; } return; }
    if (j.state === 'rest') { if (j.time <= 0) j.state = 'calm'; return; }
    if (j.state === 'chase' && j.time <= 0) j.state = 'calm';
    const base = { drift: 0.56, guard: 0.6, follow: 0.66, dash: 0.5 }[j.habit] * plan.pace, v = Math.min(0.97, j.state === 'chase' ? base * 1.2 : base) * (j.state === 'dash' ? 0 : 1) || 1.45;
    this.go(j, SPEED * v * dt, (x, y) => {
      const all = [0, 1, 2, 3].filter(d => this.can(x, y, d)), on = all.filter(d => j.dir < 0 || d !== back(j.dir)), ways = on.length ? on : all;
      if (j.state === 'dash') { if (this.can(x, y, j.dir)) return j.dir; j.state = 'rest'; j.time = 1.1; return -1; }
      const spot = this.sees(j, j.habit === 'follow' ? 6 : j.habit === 'dash' ? 7 : 2);
      if (spot >= 0 && j.state === 'calm' && !this.safe && !this.puffed) { this.emit({ k: 'seen', jelly: j }); if (j.habit === 'dash') { j.state = 'dash'; return spot; } j.state = 'chase'; j.time = j.habit === 'follow' ? 5 : 2.2; }
      const near = (field: number[], sign: number) => ways.reduce((a, d) => { const v = (e: number) => field[(y + WAYS[e][1]) * g.w + x + WAYS[e][0]] * sign; return v(d) < v(a) ? d : a; }, ways[0]);
      if (!ways.length) return -1;
      if (this.puffed && this.field[y * g.w + x] < 3) return near(this.field, -1);
      if (j.state === 'chase') return near(this.field, 1);
      if (j.habit === 'guard') { const dx = j.home[0] - x, dy = j.home[1] - y; if (Math.abs(dx) + Math.abs(dy) > 3) return ways.reduce((a, d) => (WAYS[d][0] * dx + WAYS[d][1] * dy > WAYS[a][0] * dx + WAYS[a][1] * dy ? d : a), ways[0]); }
      return ways[randInt(this.rng, ways.length)];
    });
  }
  private touch(j: Jelly): boolean {
    if (j.state === 'dizzy' || Math.hypot(j.x - this.hero.x, j.y - this.hero.y) > (this.puffed ? 0.62 : 0.46)) return false;
    if (this.puffed) { this.bumps++; j.state = 'dizzy'; j.time = 4.5; this.emit({ k: 'bump', jelly: j, points: 100 * 2 ** Math.min(4, this.bumps), x: j.x, y: j.y }); return false; }
    if (this.safe > 0) return false;
    this.emit({ k: 'hurt' }); return true;
  }
}

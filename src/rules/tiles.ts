/**
 * A world of square tiles with slopes, thin planks and moving floors, and bodies that run, jump and fall in it.
 * Units are tiles; x points right, y points up. No drawing here. Zip's levels and Storm Fort both stand on this.
 */

export const AIR = 0, ROCK = 1, CRATE = 2, BONUS = 3, SPENT = 4, PLANK = 5, LOOSE = 6, GATE = 7, RAMP = 10;

/** How high the floor of a slope stands at its left and at its right side. */
const RAMPS: [string, number, number][] = [['/', 0, 1], ['\\', 1, 0], ['1', 0, 0.5], ['2', 0.5, 1], ['3', 1, 0.5], ['4', 0.5, 0]];
const LEFT = new Float32Array(32), RIGHT = new Float32Array(32);
RAMPS.forEach(([, a, b], i) => { LEFT[RAMP + i] = a; RIGHT[RAMP + i] = b; });

/** Which letter of a drawn level is which tile; every other letter is an object that stands in the air. */
export const TILES: Record<string, number> = { '#': ROCK, X: CRATE, '?': BONUS, '=': PLANK, '-': LOOSE, D: GATE };
RAMPS.forEach(([c], i) => { TILES[c] = RAMP + i; });

export const isRamp = (c: number) => c >= RAMP;
/** Full blocks: they stop a body from every side. */
export const isBlock = (c: number) => (c >= ROCK && c <= SPENT) || c === GATE;

export class Grid {
  constructor(readonly w: number, readonly h: number, readonly cells = new Uint8Array(w * h)) {}

  /** Beside the world stands a wall, above and below it is nothing. */
  at(x: number, y: number) { return x < 0 || x >= this.w ? ROCK : y < 0 || y >= this.h ? AIR : this.cells[y * this.w + x]; }
  set(x: number, y: number, c: number) { if (x >= 0 && x < this.w && y >= 0 && y < this.h) this.cells[y * this.w + x] = c; }
  block(x: number, y: number) { return isBlock(this.at(x, y)); }
  /** Height of a slope's floor above its own tile, `u` = 0 at the left side, 1 at the right. */
  rise(c: number, u: number) { return LEFT[c] + (RIGHT[c] - LEFT[c]) * u; }
  tilt(c: number) { return RIGHT[c] - LEFT[c]; }
  copy() { return new Grid(this.w, this.h, this.cells.slice()); }

  /** The first floor at or under a point (blocks, slopes and planks), or -Infinity over a gap. */
  floor(x: number, y: number) {
    const cx = Math.floor(x);
    for (let cy = Math.min(this.h - 1, Math.floor(y + 0.01)); cy >= 0; cy--) {
      const c = this.at(cx, cy);
      if (isRamp(c)) return cy + this.rise(c, x - cx);
      if (c !== AIR && cy + 1 <= y + 0.51) return cy + 1;
    }
    return -Infinity;
  }
}

/** A floor that goes to and fro between two places, `w` = half its width. */
export interface Lift { x: number; y: number; dx: number; dy: number; w: number; period: number; phase: number }
const swing = (l: Lift, t: number) => 0.5 - 0.5 * Math.cos((t / l.period + l.phase) * Math.PI * 2);
export const liftX = (l: Lift, t: number) => l.x + l.dx * swing(l, t);
export const liftY = (l: Lift, t: number) => l.y + l.dy * swing(l, t);

/** `x` = middle, `y` = feet, `half` = half the width (less than half a tile), `tall` = height. */
export interface Body { x: number; y: number; vx: number; vy: number; half: number; tall: number; ground: boolean; tilt: number; lift: number }

/** What a body ran into during one step. */
export interface Bump { wall: number; wx: number; wy: number; head: boolean; hx: number; hy: number; land: number }
export const bump = (): Bump => ({ wall: 0, wx: 0, wy: 0, head: false, hx: 0, hy: 0, land: 0 });

const SKIN = 1e-4;
/** So high a step is taken without a jump: on foot, and at the edge of a ledge while falling. */
const STEP = 0.55, LEDGE = 0.3;
const NONE: Lift[] = [];

/** One small step of time for one body. Gravity is already in `vy`; `through` = it wants to drop through a plank. */
export function move(g: Grid, b: Body, dt: number, hit: Bump, lifts: readonly Lift[] = NONE, t = 0, through = false) {
  hit.wall = 0; hit.head = false; hit.land = 0;
  if (b.lift >= 0) b.x += liftX(lifts[b.lift], t) - liftX(lifts[b.lift], t - dt);
  sideways(g, b, dt, hit);
  if (b.vy > 0) upwards(g, b, dt, hit); else downwards(g, b, dt, hit, lifts, t, through);
}

function sideways(g: Grid, b: Body, dt: number, hit: Bump) {
  const dir = Math.sign(b.vx);
  if (!dir) return;
  const to = b.x + b.vx * dt, cx = Math.floor(to + dir * b.half), top = Math.floor(b.y + b.tall - SKIN);
  for (let cy = Math.floor(b.y + (b.ground ? STEP : LEDGE)); cy <= top; cy++) {
    if (!g.block(cx, cy)) continue;
    b.x = dir > 0 ? cx - b.half - SKIN : cx + 1 + b.half + SKIN;
    hit.wall = dir; hit.wx = cx; hit.wy = cy; b.vx = 0;
    return;
  }
  b.x = to;
}

function upwards(g: Grid, b: Body, dt: number, hit: Bump) {
  const to = b.y + b.vy * dt, cy = Math.floor(to + b.tall), l = Math.floor(b.x - b.half + SKIN), r = Math.floor(b.x + b.half - SKIN);
  b.ground = false; b.lift = -1; b.tilt = 0;
  const shut = (cx: number) => { const c = g.at(cx, cy); return isBlock(c) || isRamp(c); };
  const L = shut(l), R = shut(r);
  if (!L && !R) { b.y = to; return; }
  // Only a corner is in the way: slip past it.
  if (L !== R && l !== r) {
    const slip = L ? l + 1 - (b.x - b.half) : r - (b.x + b.half);
    if (Math.abs(slip) <= 0.3) { b.x += slip + Math.sign(slip) * SKIN; b.y = to; return; }
  }
  const mid = Math.floor(b.x);
  hit.head = true; hit.hx = shut(mid) ? mid : L ? l : r; hit.hy = cy;
  b.y = cy - b.tall; b.vy = 0;
}

function downwards(g: Grid, b: Body, dt: number, hit: Bump, lifts: readonly Lift[], t: number, through: boolean) {
  const to = b.y + b.vy * dt, up = b.ground ? STEP : LEDGE;
  // Someone who walks also follows the floor a little way down, so slopes don't become stairs.
  const low = b.ground ? Math.min(to, b.y - 0.1 - Math.abs(b.vx) * dt * 1.15) : to;
  let top = -Infinity, tilt = 0, lift = -1;

  // Slopes carry only what stands over them with its middle.
  const mid = Math.floor(b.x), u = b.x - mid;
  for (let cy = Math.floor(b.y + up); cy >= Math.floor(low); cy--) {
    const c = g.at(mid, cy);
    if (!isRamp(c)) continue;
    const h = cy + g.rise(c, u);
    if (h <= b.y + up && h >= low - SKIN) { top = h; tilt = g.tilt(c); }
    break;
  }
  if (top === -Infinity) {
    const l = Math.floor(b.x - b.half + 0.02), r = Math.floor(b.x + b.half - 0.02);
    for (let cy = Math.floor(b.y + up) - 1; cy >= Math.ceil(low - SKIN) - 1 && top === -Infinity; cy--) {
      for (let cx = l; cx <= r; cx++) {
        const c = g.at(cx, cy);
        if (isBlock(c) || ((c === PLANK || c === LOOSE) && !through && b.y >= cy + 1 - (b.ground ? 0.3 : 0.04))) { top = cy + 1; break; }
      }
    }
  }
  for (let i = 0; i < lifts.length; i++) {
    const f = lifts[i], h = liftY(f, t);
    if (h <= top || through || Math.abs(b.x - liftX(f, t)) > f.w + b.half * 0.6) continue;
    if (b.lift === i || (b.y >= liftY(f, t - dt) - 0.08 && to <= h + 0.02)) { top = h; tilt = 0; lift = i; }
  }

  if (top === -Infinity) { b.y = to; b.ground = false; b.lift = -1; b.tilt = 0; return; }
  if (!b.ground) hit.land = Math.max(0.01, -b.vy);
  b.y = top; b.vy = 0; b.ground = true; b.tilt = tilt; b.lift = lift;
}

/**
 * Four in a Row: seven columns, six rows; discs fall to the lowest free place and four in a line win.
 * Cells: 0 empty, 1 and -1 the two sides. Row 0 is the top.
 */
import type { Rng } from './rng';

export const COLS = 7, ROWS = 6;
export type Side = 1 | -1;
export type Grid = number[];

export const emptyGrid = (): Grid => Array(COLS * ROWS).fill(0);
export const at = (r: number, c: number) => r * COLS + c;

/** The row a disc falls to, or -1 when the column is full. */
export function landRow(g: ArrayLike<number>, c: number): number {
  for (let r = ROWS - 1; r >= 0; r--) if (!g[at(r, c)]) return r;
  return -1;
}
export function drop(g: Grid, c: number, side: Side): Grid | null {
  const r = landRow(g, c); if (r < 0) return null;
  const n = g.slice(); n[at(r, c)] = side; return n;
}

/** All 69 lines of four, and for every cell the lines that run through it. */
export const LINES: number[][] = [];
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
  if (r + dr * 3 < ROWS && c + dc * 3 < COLS && c + dc * 3 >= 0) LINES.push([0, 1, 2, 3].map(k => at(r + dr * k, c + dc * k)));
}
const THROUGH: number[][] = Array.from({ length: COLS * ROWS }, (_, i) => LINES.flatMap((l, n) => (l.includes(i) ? [n] : [])));

/** The four cells that win, or null. */
export function winLine(g: Grid): number[] | null {
  for (const l of LINES) { const s = g[l[0]]; if (s && l.every(i => g[i] === s)) return l; }
  return null;
}
export const full = (g: Grid) => g.every(v => v !== 0);
/** Columns that still take a disc, the middle first. */
export const open = (g: ArrayLike<number>) => ORDER.filter(c => !g[c]);

const ORDER = [3, 2, 4, 1, 5, 0, 6], WON = 10000, WORTH = [0, 1, 5, 18, 0];

/** A board that counts its lines as discs come and go, so that looking ahead is fast. */
class Count {
  readonly b = new Int8Array(COLS * ROWS);
  readonly high = new Int8Array(COLS).fill(ROWS - 1);
  private readonly has = { 1: new Int8Array(LINES.length), [-1]: new Int8Array(LINES.length) } as Record<Side, Int8Array>;
  /** Good for side 1 when positive. */
  score = 0;
  n = 0;
  h1 = 0; h2 = 0;
  constructor(g: Grid) { for (let c = 0; c < COLS; c++) for (let r = ROWS - 1; r >= 0; r--) { const s = g[at(r, c)]; if (s) this.put(c, s as Side); } }
  put(c: number, side: Side) { const cell = at(this.high[c]--, c); this.b[cell] = side; this.change(cell, side, 1); this.n++; }
  take(c: number) { const cell = at(++this.high[c], c), side = this.b[cell] as Side; this.change(cell, side, -1); this.b[cell] = 0; this.n--; }
  private change(cell: number, side: Side, by: 1 | -1) {
    const mine = this.has[side], his = this.has[-side as Side];
    for (const l of THROUGH[cell]) {
      this.score -= WORTH[his[l] ? 0 : mine[l]] * side - (mine[l] ? 0 : WORTH[his[l]] * side);
      mine[l] += by;
      this.score += WORTH[his[l] ? 0 : mine[l]] * side - (mine[l] ? 0 : WORTH[his[l]] * side);
    }
    const k = cell * 2 + (side > 0 ? 0 : 1); this.h1 ^= Z1[k]; this.h2 ^= Z2[k];
  }
  /** Whether a disc in this column makes four. */
  wins(c: number, side: Side) {
    const r = this.high[c]; if (r < 0) return false;
    const mine = this.has[side]; for (const l of THROUGH[at(r, c)]) if (mine[l] === 3) return true;
    return false;
  }
  /** Threes with a free fourth place: those on the rows that suit a side win long games. */
  threats() {
    let s = 0; const a = this.has[1], b = this.has[-1];
    for (let l = 0; l < LINES.length; l++) {
      const side = a[l] === 3 && !b[l] ? 1 : b[l] === 3 && !a[l] ? -1 : 0; if (!side) continue;
      const cell = LINES[l].find(i => !this.b[i])!, up = ROWS - Math.floor(cell / COLS), first = this.n % 2 === 0 ? this.turn : -this.turn;
      s += side * ((up % 2 === 1) === (side === first) ? 34 : 9);
    }
    return s;
  }
  turn: Side = 1;
}
let seed = 0x2f6e2b1;
const dice = () => { seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x297a2d39) | 0; return seed ^ (seed >>> 12); };
const Z1 = Int32Array.from({ length: 84 }, dice), Z2 = Int32Array.from({ length: 84 }, dice);
const SIZE = 1 << 17, NONE = -99999;

/** What the search remembers, and the parts of a step that need no waiting. */
class Memory {
  private readonly key = new Int32Array(SIZE);
  private readonly mem = new Int16Array(SIZE);
  private readonly deep = new Uint8Array(SIZE);
  private readonly how = new Uint8Array(SIZE);
  nodes = 0;
  /** Set by `enter`: the columns to try. */
  list: number[] = ORDER;
  constructor(readonly w: Count) {}

  /** The value of a position when it is known at once, else NONE and `list` holds the columns to try. */
  enter(s: Side, depth: number, a: number, b: number, ply: number): number {
    const { w } = this; this.nodes++;
    if (w.n === COLS * ROWS) return 0;
    for (const c of ORDER) if (w.wins(c, s)) return WON - ply;
    // A place where the other side would win must be taken; with two of them all is lost.
    let must = -1;
    for (const c of ORDER) if (w.wins(c, -s as Side)) { if (must >= 0) return ply + 1 - WON; must = c; }
    if (depth <= 0 && must < 0) { w.turn = s; return Math.max(-900, Math.min(900, (w.score + w.threats()) * s)); }
    if (must >= 0) { this.list = [must]; return NONE; }
    const i = (w.h1 >>> 0) % SIZE; this.list = ORDER;
    if (this.key[i] !== (w.h2 ^ s)) return NONE;
    const h = this.how[i], kind = h & 3, first = h >> 2;
    if (kind && this.deep[i] >= depth) { let v = this.mem[i]; v += v > WON / 2 ? -ply : v < -WON / 2 ? ply : 0; if (kind === 1 || (kind === 2 && v >= b) || (kind === 3 && v <= a)) return v; }
    if (kind) this.list = [first, ...ORDER.filter(c => c !== first)];
    return NONE;
  }
  keep(s: Side, depth: number, ply: number, from: number, b: number, best: number, move: number) {
    const i = (this.w.h1 >>> 0) % SIZE; this.key[i] = this.w.h2 ^ s; this.mem[i] = best + (best > WON / 2 ? ply : best < -WON / 2 ? -ply : 0);
    this.deep[i] = Math.max(0, depth); this.how[i] = (move << 2) | (best >= b ? 2 : best <= from ? 3 : 1);
  }
  /** The plain search for the last few steps. */
  look(s: Side, depth: number, a: number, b: number, ply: number): number {
    const known = this.enter(s, depth, a, b, ply); if (known !== NONE) return known;
    const { w, list } = this, from = a; let best = -WON * 2, move = 3;
    for (const c of list) {
      if (w.high[c] < 0) continue;
      w.put(c, s); const v = -this.look(-s as Side, depth - 1, -b, -a, ply + 1); w.take(c);
      if (v > best) { best = v; move = c; if (v > a) a = v; if (a >= b) break; }
    }
    this.keep(s, depth, ply, from, b, best, move); return best;
  }
}

/** Looks ahead for the best column. Gives time back now and then, so that the picture never stops. */
export function* think(g: Grid, side: Side, o: { depth: number; ms?: number; now?: () => number }): Generator<void, { col: number; value: number; depth: number }> {
  const w = new Count(g), m = new Memory(w), now = o.now ?? (() => performance.now()), end = now() + (o.ms ?? 1e9); let stop = false, last = 0;
  const deep = function* (s: Side, depth: number, a: number, b: number, ply: number): Generator<void, number> {
    if (depth < 5) { if (m.nodes - last > 1500) { last = m.nodes; yield; if (now() > end) stop = true; } return stop ? 0 : m.look(s, depth, a, b, ply); }
    const known = m.enter(s, depth, a, b, ply); if (known !== NONE) return known;
    const list = m.list, from = a; let best = -WON * 2, move = 3;
    for (const c of list) {
      if (w.high[c] < 0) continue;
      w.put(c, s); const v = -(yield* deep(-s as Side, depth - 1, -b, -a, ply + 1)); w.take(c);
      if (stop) return 0;
      if (v > best) { best = v; move = c; if (v > a) a = v; if (a >= b) break; }
    }
    m.keep(s, depth, ply, from, b, best, move); return best;
  };
  const free = ORDER.filter(c => w.high[c] >= 0); let col = free[0], value = 0, depth = 0;
  for (const c of free) if (w.wins(c, side)) return { col: c, value: WON, depth: 1 };
  for (let d = 1; d <= Math.min(o.depth, COLS * ROWS - w.n); d++) {
    let best = -WON * 2, pick = col;
    for (const c of [col, ...free.filter(x => x !== col)]) {
      w.put(c, side); const v = -(yield* deep(-side as Side, d - 1, -WON * 2, -best, 1)); w.take(c);
      if (stop) break;
      if (v > best) { best = v; pick = c; }
    }
    if (stop) break;
    col = pick; value = best; depth = d;
    if (Math.abs(best) > WON / 2) break;
  }
  return { col, value, depth };
}

/** A friend's column: 1 plays along, 2 looks a few moves ahead, 3 looks as far as time allows. */
export function* ponder(g: Grid, side: Side, level: 1 | 2 | 3, rng: Rng): Generator<void, number> {
  const free = open(g), w = new Count(g);
  for (const c of free) if (w.wins(c, side)) return c;
  if (level === 1) {
    if (rng() < 0.72) for (const c of free) if (w.wins(c, -side as Side)) return c;
    if (rng() < 0.35) return free[Math.floor(rng() * free.length)];
    return (yield* think(g, side, { depth: 2 })).col;
  }
  // The first discs change from game to game.
  if (w.n < 2) return [2, 3, 3, 3, 4][Math.floor(rng() * 5)];
  return (yield* think(g, side, level === 2 ? { depth: rng() < 0.3 ? 3 : 5 } : { depth: 42, ms: 1300 })).col;
}

/** The same at once, for tests. */
export function choose(g: Grid, side: Side, level: 1 | 2 | 3, rng: Rng): number {
  const it = ponder(g, side, level, rng); let r = it.next(); while (!r.done) r = it.next();
  return r.value;
}

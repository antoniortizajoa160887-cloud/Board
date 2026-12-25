/**
 * Sea Fleet: each side hides five ships on a 10 × 10 sea. They lie straight and never touch, not even at a corner.
 * Shots go in turns. Three of the ships carry a special shot that is lost when the ship goes down first.
 */
import { shuffle, type Rng } from './rng';

export const N = 10;
/** Squares of the flagship, the battleship, the submarine, the destroyer and the patrol boat. */
export const SHIPS = [5, 4, 3, 3, 2] as const;
export interface Boat { r: number; c: number; across: boolean }
export type Mark = 0 | 'miss' | 'hit' | 'dry';
export interface Echo { at: number; n: number }
/** `marks` is everything the other side knows: shots, and water that must be empty. */
export interface Sea { boats: Boat[]; marks: Mark[]; echoes: Echo[] }
export type Shot = 'miss' | 'hit' | 'sunk';
export type Special = 'barrage' | 'sonar' | 'torpedo';
/** Which ship carries which special shot. */
export const CARRIER: Record<Special, number> = { barrage: 1, sonar: 2, torpedo: 3 };
export const SPECIALS: Special[] = ['sonar', 'torpedo', 'barrage'];

const row = (i: number) => Math.floor(i / N), col = (i: number) => i % N;
const inside = (r: number, c: number) => r >= 0 && r < N && c >= 0 && c < N;
export const squares = (k: number, b: Boat) => Array.from({ length: SHIPS[k] }, (_, i) => (b.across ? b.r * N + b.c + i : (b.r + i) * N + b.c));
const legal = (k: number, b: Boat) => inside(b.r, b.c) && inside(b.r + (b.across ? 0 : SHIPS[k] - 1), b.c + (b.across ? SHIPS[k] - 1 : 0));
const around = (cells: number[]) => {
  const all = new Set<number>();
  for (const i of cells) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if (inside(row(i) + y, col(i) + x)) all.add(i + y * N + x);
  return all;
};

/** May ship `k` lie like this next to the others? */
export function fits(boats: (Boat | null)[], k: number, b: Boat) {
  if (!legal(k, b)) return false;
  const near = around(squares(k, b));
  return boats.every((o, j) => j === k || !o || !squares(j, o).some(i => near.has(i)));
}
/** The closest free place for ship `k`, turned the wished way when there is one. */
export function nearest(boats: Boat[], k: number, want: Boat): Boat {
  let best = boats[k], far = Infinity;
  for (const across of [want.across, !want.across]) for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const b = { r, c, across }, d = (r - want.r) ** 2 + (c - want.c) ** 2 + (across === want.across ? 0 : 30);
    if (d < far && fits(boats, k, b)) { far = d; best = b; }
  }
  return best;
}
export function placeFleet(rng: Rng): Boat[] {
  for (;;) {
    const boats: (Boat | null)[] = SHIPS.map(() => null);
    const ok = SHIPS.every((_, k) => {
      const all: Boat[] = [];
      for (const across of [true, false]) for (let i = 0; i < N * N; i++) { const b = { r: row(i), c: col(i), across }; if (fits(boats, k, b)) all.push(b); }
      if (!all.length) return false;
      boats[k] = all[Math.floor(rng() * all.length)];
      return true;
    });
    if (ok) return boats as Boat[];
  }
}

export const newSea = (boats: Boat[]): Sea => ({ boats, marks: Array<Mark>(N * N).fill(0), echoes: [] });
export const shipAt = (s: Sea, i: number) => s.boats.findIndex((b, k) => squares(k, b).includes(i));
export const isSunk = (s: Sea, k: number) => squares(k, s.boats[k]).every(i => s.marks[i] === 'hit');
export const afloat = (s: Sea) => SHIPS.filter((_, k) => !isSunk(s, k)).length;
export const lost = (s: Sea) => afloat(s) === 0;
/** Squares of ships that were never hit. */
export const whole = (s: Sea) => s.boats.reduce((n, b, k) => n + squares(k, b).filter(i => s.marks[i] !== 'hit').length, 0);
export const open = (s: Sea, i: number) => s.marks[i] === 0 || s.marks[i] === 'dry';

export function fire(s: Sea, i: number): Shot {
  const k = shipAt(s, i);
  if (k < 0) { s.marks[i] = 'miss'; return 'miss'; }
  s.marks[i] = 'hit';
  if (!isSunk(s, k)) return 'hit';
  for (const j of around(squares(k, s.boats[k]))) if (!s.marks[j]) s.marks[j] = 'dry';
  return 'sunk';
}

// ---- special shots ----
/** The squares a special shot reaches when it is aimed at `i`. */
export function reach(kind: Special, i: number): number[] {
  const r = row(i), c = col(i), out: number[] = [];
  if (kind === 'torpedo') return Array.from({ length: N }, (_, x) => r * N + x);
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if (inside(r + y, c + x) && (kind === 'sonar' || !x || !y)) out.push((r + y) * N + c + x);
  return out;
}
/** Counts the squares with a ship that is not hit yet. An empty field is marked as water. */
export function sonar(s: Sea, at: number): number {
  const field = reach('sonar', at), n = field.filter(i => !s.marks[i] && shipAt(s, i) >= 0).length;
  if (n) s.echoes.push({ at, n }); else for (const i of field) if (!s.marks[i]) s.marks[i] = 'dry';
  return n;
}
/** Runs along the row from the left until it meets a ship. */
export function torpedo(s: Sea, at: number): { hit: number; shot: Shot; path: number[] } {
  const path: number[] = [];
  for (const i of reach('torpedo', at)) {
    if (s.marks[i] !== 'hit' && shipAt(s, i) >= 0) return { hit: i, shot: fire(s, i), path };
    path.push(i);
    if (!s.marks[i]) s.marks[i] = 'dry';
  }
  return { hit: -1, shot: 'miss', path };
}

// ---- the friends ----
/** How many ways the ships still afloat can cover each open square. */
export function heat(s: Sea): number[] {
  const out = Array<number>(N * N).fill(0), left = SHIPS.map((n, k) => (isSunk(s, k) ? 0 : n)).filter(n => n > 0);
  const live = (i: number) => s.marks[i] === 'hit' && !isSunk(s, shipAt(s, i)), burning = s.marks.some((_, i) => live(i));
  for (const len of left) for (let i = 0; i < N * N; i++) for (const step of [1, N]) {
    if (step === 1 ? col(i) + len > N : row(i) + len > N) continue;
    const cells = Array.from({ length: len }, (_, j) => i + j * step);
    if (cells.some(j => s.marks[j] && !live(j))) continue;
    const hits = cells.filter(live).length;
    if (burning && !hits) continue;
    // Ships never touch: a ship next to a burning square must be the burning one.
    if ([...around(cells)].some(j => live(j) && !cells.includes(j))) continue;
    for (const j of cells) if (!s.marks[j]) out[j] += 30 ** Math.max(0, hits - 1);
  }
  for (const e of s.echoes) { const f = reach('sonar', e.at), rest = e.n - f.filter(i => s.marks[i] === 'hit').length; if (rest > 0) for (const i of f) out[i] *= 1 + rest; }
  return out;
}
const best = (list: number[], value: (i: number) => number, rng: Rng) => shuffle([...list], rng).reduce((a, b) => (value(b) > value(a) ? b : a));

/** Where a friend fires: 1 guesses, 2 follows a hit and spreads its shots, 3 counts every place a ship could lie. */
export function aimAt(s: Sea, level: 1 | 2 | 3, rng: Rng): number {
  const free = s.marks.flatMap((m, i) => (m === 0 ? [i] : []));
  if (!free.length) return s.marks.findIndex(m => m === 'dry');
  if (level === 1) {
    const near = free.filter(i => [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([y, x]) => { const r = row(i) + y, c = col(i) + x, j = r * N + c; return inside(r, c) && s.marks[j] === 'hit' && !isSunk(s, shipAt(s, j)); }));
    return near.length && rng() < 0.7 ? near[Math.floor(rng() * near.length)] : free[Math.floor(rng() * free.length)];
  }
  const h = heat(s), top = Math.max(...free.map(i => h[i])), hunting = !s.marks.some((m, i) => m === 'hit' && !isSunk(s, shipAt(s, i)));
  const list = level === 2 && hunting ? free.filter(i => h[i] > 0 && (row(i) + col(i)) % 2 === 0) : free.filter(i => h[i] > 0 && h[i] >= top * (level === 3 ? 0.999 : 0.62));
  return list.length ? list[Math.floor(rng() * list.length)] : free[Math.floor(rng() * free.length)];
}
/** A special shot a friend would like now, or null. */
export function wish(s: Sea, have: Special[], level: 1 | 2 | 3, turn: number, rng: Rng): { kind: Special; at: number } | null {
  if (level === 1 || turn < 3 || !have.length || rng() < (level === 2 ? 0.7 : 0.25)) return null;
  const live = s.marks.flatMap((m, i) => (m === 'hit' && !isSunk(s, shipAt(s, i)) ? [i] : [])), h = heat(s), all = s.marks.map((_, i) => i);
  if (live.length === 1 && have.includes('barrage')) return { kind: 'barrage', at: live[0] };
  if (live.length) return null;
  if (have.includes('sonar')) return { kind: 'sonar', at: best(all.filter(i => row(i) % 9 && col(i) % 9), i => reach('sonar', i).reduce((n, j) => n + h[j], 0), rng) };
  if (have.includes('torpedo') && turn > 5) return { kind: 'torpedo', at: best(all.filter(i => !col(i)), i => reach('torpedo', i).reduce((n, j) => n + h[j], 0), rng) };
  return null;
}

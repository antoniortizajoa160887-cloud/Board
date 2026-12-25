/**
 * Star Checkers (the old game of marbles on a six-pointed star with 121 holes).
 *   - Everybody starts with ten marbles (or six, for a short game) in one point of the star.
 *   - A marble steps to an empty hole beside it, or jumps over one marble into the empty hole right behind it,
 *     and may keep jumping. Nothing is ever taken.
 *   - Whoever first brings all marbles into the point across wins. When marbles of somebody else block that point,
 *     it is enough when it is full and most of them are yours.
 */
import type { Rng } from './rng';
import { think, type Game2 } from './think';

/** Six-sided coordinates: q to the right, r down to the right; the middle is 0, 0. */
export interface Hole { q: number; r: number }
export const HOLES: Hole[] = [];
const INDEX = new Map<number, number>();
for (let r = -8; r <= 8; r++) for (let q = -8; q <= 8; q++) {
  const s = -q - r;
  if ((q >= -4 && r >= -4 && s >= -4) || (q <= 4 && r <= 4 && s <= 4)) { INDEX.set(q * 64 + r, HOLES.length); HOLES.push({ q, r }); }
}
export const at = (q: number, r: number) => INDEX.get(q * 64 + r) ?? -1;
const DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
/** The six holes around a hole, and the six behind those; -1 where the board ends. */
export const NEIGHBOURS = HOLES.map(({ q, r }) => DIRS.map(([a, b]) => at(q + a, r + b)));
const BEYOND = HOLES.map(({ q, r }) => DIRS.map(([a, b]) => at(q + 2 * a, r + 2 * b)));

/** The points of the star, clockwise from the top. Each list starts at the tip. */
const INSIDE: ((h: Hole) => boolean)[] = [h => h.r < -4, h => h.q > 4, h => h.q + h.r > 4, h => h.r > 4, h => h.q < -4, h => h.q + h.r < -4];
const steps = (a: Hole, b: Hole) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
const MIDDLE = { q: 0, r: 0 };
export const POINTS = INSIDE.map(t => HOLES.map((h, i) => (t(h) ? i : -1)).filter(i => i >= 0).sort((a, b) => steps(HOLES[b], MIDDLE) - steps(HOLES[a], MIDDLE) || a - b));
export const opposite = (k: number) => (k + 3) % 6;
/** Steps from every hole to the tip of a point, and how far it lies beside the straight way there. */
const FAR = POINTS.map(p => Int8Array.from(HOLES, h => steps(h, HOLES[p[0]])));
const flat = ({ q, r }: Hole) => [q + r / 2, r * Math.sqrt(3) / 2];
const BESIDE = POINTS.map(p => { const [a, b] = flat(HOLES[p[0]]), n = Math.hypot(a, b); return Float32Array.from(HOLES, h => { const [x, y] = flat(h); return Math.abs(x * b - y * a) / n; }); });

export type Players = 2 | 3;
export type Marbles = 10 | 6;
export interface StarGame {
  /** The point every player starts from. Player 0 sits at the bottom. */
  homes: number[];
  marbles: Marbles;
  /** Whose marble lies in a hole; -1 = nobody's. */
  board: Int8Array;
  turn: number;
  winner: number | null;
  moves: number;
}
export function newStars(players: Players, marbles: Marbles = 10, first = 0): StarGame {
  const homes = players === 2 ? [3, 0] : [3, 1, 5], board = new Int8Array(HOLES.length).fill(-1);
  homes.forEach((k, p) => POINTS[k].slice(0, marbles).forEach(i => { board[i] = p; }));
  return { homes, marbles, board, turn: first, winner: null, moves: 0 };
}
export const goalOf = (g: StarGame, p: number) => POINTS[opposite(g.homes[p])].slice(0, g.marbles);
/** How many marbles of a player have arrived. */
export const across = (g: StarGame, p: number) => goalOf(g, p).filter(i => g.board[i] === p).length;

/** Every hole a marble can go to in this turn, with the shortest way there. */
export function reach(g: StarGame, from: number): Map<number, number[]> {
  const out = new Map<number, number[]>(), queue: number[][] = [[from]], seen = new Set([from]);
  for (const n of NEIGHBOURS[from]) if (n >= 0 && g.board[n] < 0) out.set(n, [from, n]);
  for (const path of queue) {
    const cur = path[path.length - 1];
    for (let d = 0; d < 6; d++) {
      const over = NEIGHBOURS[cur][d], land = BEYOND[cur][d];
      if (land < 0 || over === from || g.board[over] < 0 || g.board[land] >= 0 || seen.has(land)) continue;
      seen.add(land); const way = [...path, land]; queue.push(way);
      if (!out.has(land)) out.set(land, way);
    }
  }
  return out;
}
export function starMove(g: StarGame, from: number, to: number) {
  const p = g.board[from];
  g.board[from] = -1; g.board[to] = p; g.moves++;
  const goal = goalOf(g, p), mine = goal.filter(i => g.board[i] === p).length;
  if (mine === g.marbles || (mine >= g.marbles - 3 && mine > 3 && goal.every(i => g.board[i] >= 0))) g.winner = p;
  else g.turn = (g.turn + 1) % g.homes.length;
}

/* ---------- Thinking ---------- */
const stack = new Int16Array(128), stamp = new Uint32Array(121); let round = 0;
/** All moves of a player as from * 128 + to. */
function movesOf(b: Int8Array, p: number, out: number[] = []): number[] {
  for (let from = 0; from < 121; from++) {
    if (b[from] !== p) continue;
    round++; stamp[from] = round; let n = 0; stack[n++] = from;
    const near = NEIGHBOURS[from];
    b[from] = -1;
    while (n) {
      const cur = stack[--n], over = NEIGHBOURS[cur], land = BEYOND[cur];
      for (let d = 0; d < 6; d++) {
        const l = land[d];
        if (l < 0 || b[over[d]] < 0 || b[l] >= 0 || stamp[l] === round) continue;
        stamp[l] = round; stack[n++] = l; out.push(from * 128 + l);
      }
    }
    for (let d = 0; d < 6; d++) { const l = near[d]; if (l >= 0 && b[l] < 0 && stamp[l] !== round) out.push(from * 128 + l); }
    b[from] = p;
  }
  return out;
}
/** How good a player's marbles lie: near the tip across, near the straight way, nobody left behind. */
function rate(b: Int8Array, home: number, p: number, marbles: number): number {
  const k = (home + 3) % 6, far = FAR[k], side = BESIDE[k], goal = POINTS[k]; let v = 0, last = 0, out = 0;
  for (let i = 0; i < 121; i++) if (b[i] === p) { const d = far[i]; v -= d * 10 + side[i] * 1.3; if (d > last) last = d; if (d > (marbles === 10 ? 3 : 2)) out++; }
  v -= last * 5;
  if (out && out < 4) {
    // The last ones: what counts is the way to a hole that is still free.
    for (let i = 0; i < 121; i++) if (b[i] === p && far[i] > (marbles === 10 ? 3 : 2)) {
      let best = 16; for (let j = 0; j < marbles; j++) if (b[goal[j]] !== p) best = Math.min(best, steps(HOLES[i], HOLES[goal[j]]));
      v -= best * 6;
    }
  }
  if (!out) v += 600;
  return v;
}
const go = (b: Int8Array, m: number, p: number) => { b[m >> 7] = -1; b[m & 127] = p; };
const back = (b: Int8Array, m: number, p: number) => { b[m & 127] = -1; b[m >> 7] = p; };
/** The most promising moves first. */
function sorted(b: Int8Array, home: number, p: number, marbles: number, width: number): { m: number; v: number }[] {
  const list = movesOf(b, p).map(m => { go(b, m, p); const v = rate(b, home, p, marbles); back(b, m, p); return { m, v }; });
  return list.sort((x, y) => y.v - x.v).slice(0, width);
}
/** Looks several of its own moves ahead, as if nobody else were there. */
function* alone(b: Int8Array, home: number, p: number, marbles: number, depth: number, width: number): Generator<void, { m: number; v: number }> {
  let best = { m: -1, v: -Infinity };
  for (const o of sorted(b, home, p, marbles, width)) {
    let v = o.v;
    if (depth > 1 && v < 0) { go(b, o.m, p); v = o.v * 0.12 + (yield* alone(b, home, p, marbles, depth - 1, Math.max(5, width - 4))).v * 0.88; back(b, o.m, p); }
    if (v > best.v) best = { m: o.m, v };
    if (depth > 1) yield;
  }
  return best;
}
/** Two players: my marbles against yours, taking turns. */
interface Two { b: Int8Array; side: 0 | 1; homes: number[]; marbles: number }
const duel: Game2<Two, number> = {
  moves: s => sorted(s.b, s.homes[s.side], s.side, s.marbles, 11).map(o => o.m),
  play: (s, m) => { const b = s.b.slice(); go(b, m, s.side); return { ...s, b, side: s.side ? 0 : 1 }; },
  value: s => rate(s.b, s.homes[s.side], s.side, s.marbles) - rate(s.b, s.homes[1 - s.side], 1 - s.side, s.marbles),
};
/** Whether the two camps have passed each other. */
function apart(g: StarGame) {
  let a = -9, b = 9;
  g.board.forEach((p, i) => { const r = HOLES[i].r; if (p === 0 && r > a) a = r; if (p === 1 && r < b) b = r; });
  return a < b - 1;
}
/** The move of a player who is not a person. 1 = plays by feeling, 2 = looks at its own next moves, 3 = also at yours. */
export function* ponderStar(g: StarGame, level: 1 | 2 | 3, rng: Rng, ms = 1100): Generator<void, [number, number]> {
  const p = g.turn, home = g.homes[p], b = g.board.slice(); let m = -1;
  if (level === 1) m = sorted(b, home, p, g.marbles, 99).map(o => ({ m: o.m, v: o.v + rng() * 30 })).sort((x, y) => y.v - x.v)[0].m;
  else if (level === 2) m = (yield* alone(b, home, p, g.marbles, 2, 14)).m;
  else if (g.homes.length === 3 || apart(g)) m = (yield* alone(b, home, p, g.marbles, 3, 16)).m;
  else m = (yield* think(duel, { b, side: p as 0 | 1, homes: g.homes, marbles: g.marbles }, { depth: 4, ms }))!.move;
  return [m >> 7, m & 127];
}
/** The answer at once, for tests and tips. */
export function starBot(g: StarGame, rng: Rng, level: 1 | 2 | 3 = 2, ms = 1100): [number, number] {
  const it = ponderStar(g, level, rng, ms); let r = it.next(); while (!r.done) r = it.next(); return r.value;
}

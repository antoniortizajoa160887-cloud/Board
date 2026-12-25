/** Flip: put a disc so that it traps a line of the other color, and the whole line turns over. */
import { finish, think, WON, type Game2 } from './think';

export type Board = number[];
export type Side = 1 | -1;
export const PASS = -1;

/** For every square the squares seen in the eight directions. */
const RAYS: number[][][] = Array.from({ length: 64 }, (_, i) => {
  const out: number[][] = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if (!dr && !dc) continue;
    const ray: number[] = []; let r = (i >> 3) + dr, c = (i & 7) + dc;
    while (r >= 0 && c >= 0 && r < 8 && c < 8) { ray.push(r * 8 + c); r += dr; c += dc; }
    if (ray.length > 1) out.push(ray);
  }
  return out;
});

export function newBoard(): Board { const b: Board = Array(64).fill(0); b[27] = b[36] = -1; b[28] = b[35] = 1; return b; }
/** Discs that turn over when this side puts one here, nearest first. None = not allowed. */
export function flips(b: Board, side: Side, at: number): number[] {
  if (at < 0 || b[at]) return [];
  const out: number[] = [];
  for (const ray of RAYS[at]) {
    if (b[ray[0]] !== -side) continue;
    let k = 1; while (k < ray.length && b[ray[k]] === -side) k++;
    if (k < ray.length && b[ray[k]] === side) for (let i = 0; i < k; i++) out.push(ray[i]);
  }
  return out;
}
function allowed(b: Board, side: Side, at: number) {
  if (b[at]) return false;
  for (const ray of RAYS[at]) {
    if (b[ray[0]] !== -side) continue;
    let k = 1; while (k < ray.length && b[ray[k]] === -side) k++;
    if (k < ray.length && b[ray[k]] === side) return true;
  }
  return false;
}
export function places(b: Board, side: Side): number[] { const out: number[] = []; for (let i = 0; i < 64; i++) if (allowed(b, side, i)) out.push(i); return out; }
export function put(b: Board, side: Side, at: number): Board {
  const n = b.slice(); if (at < 0) return n;
  for (const c of flips(b, side, at)) n[c] = side;
  n[at] = side; return n;
}
export const discs = (b: Board, side: Side) => { let n = 0; for (const x of b) if (x === side) n++; return n; };
export const isOver = (b: Board) => !places(b, 1).length && !places(b, -1).length;

// What a square is worth: corners are safe for ever, the squares next to them give them away.
const ROW = [[120, -22, 18, 8], [-22, -46, -4, -3], [18, -4, 8, 2], [8, -3, 2, 1]];
const WORTH = Array.from({ length: 64 }, (_, i) => { const r = i >> 3, c = i & 7; return ROW[r > 3 ? 7 - r : r][c > 3 ? 7 - c : c]; });
const CORNERS: [number, number[]][] = [[0, [1, 8, 9]], [7, [6, 14, 15]], [56, [48, 49, 57]], [63, [54, 55, 62]]];

export interface Spot { b: Board; side: Side }
function value({ b, side }: Spot) {
  let s = 0, full = 0;
  for (let i = 0; i < 64; i++) if (b[i]) { s += b[i] === side ? WORTH[i] : -WORTH[i]; full++; }
  // Once a corner is taken, the squares beside it are good for its owner.
  for (const [c, near] of CORNERS) if (b[c]) for (const n of near) if (b[n]) s += (b[n] === side ? 1 : -1) * ((b[n] === b[c] ? 14 : 4) - WORTH[n]);
  s += (places(b, side).length - places(b, -side as Side).length) * 9;
  if (full > 52) s += (discs(b, side) - discs(b, -side as Side)) * 6;
  return s;
}
export const FLIP: Game2<Spot, number> = {
  moves: s => { const m = places(s.b, s.side); return m.length ? m.sort((x, y) => WORTH[y] - WORTH[x]) : [PASS]; },
  play: (s, m) => ({ b: put(s.b, s.side, m), side: -s.side as Side }),
  value,
  end: (s, m) => {
    if (m[0] !== PASS || places(s.b, -s.side as Side).length) return undefined;
    const d = discs(s.b, s.side) - discs(s.b, -s.side as Side);
    return d > 0 ? WON + d : d < 0 ? -WON + d : 0;
  },
};

/** A friend's choice: 1 grabs as many discs as possible, 3 looks far ahead and counts the end exactly. */
export function* ponder(b: Board, side: Side, level: 1 | 2 | 3, rng: () => number): Generator<void, number> {
  const m = places(b, side); if (!m.length) return PASS;
  if (level === 1) {
    if (rng() < 0.25) return m[Math.floor(rng() * m.length)];
    let best = -1, pick = m[0]; for (const c of m) { const n = flips(b, side, c).length + rng() * 1.5; if (n > best) { best = n; pick = c; } }
    return pick;
  }
  const empty = b.filter(x => !x).length;
  const t = (yield* think(FLIP, { b, side }, level === 2 ? { depth: 2 } : empty <= 9 ? { depth: 14, ms: 2200 } : { depth: 8, ms: 900 }))!;
  const good = t.all.filter(x => x.value >= t.value - (level === 2 ? 5 : 0));
  return good[Math.floor(rng() * good.length)].move;
}
export const choose = (b: Board, side: Side, level: 1 | 2 | 3, rng: () => number) => finish(ponder(b, side, level, rng));

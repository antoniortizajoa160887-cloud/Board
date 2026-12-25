/** Friends who play chess: from somebody who forgets to look twice to one who thinks many moves ahead. */
import { BISHOP, Chess, fromOf, KING, KNIGHT, PAWN, promoOf, QUEEN, RAYS, ROOK, spell, toOf, type Move } from './chess';

const WON = 30000, MID = [0, 88, 318, 332, 492, 985, 0], END = [0, 118, 292, 312, 545, 965, 0], PHASE = [0, 0, 1, 1, 2, 4, 0];
/** Worth of a piece on a square at the start and in the ending, seen from its own side (row 7 = home). */
const [M, E] = [new Int16Array(7 * 64), new Int16Array(7 * 64)];
for (let i = 0; i < 64; i++) {
  const r = i >> 3, c = i & 7, up = 7 - r, mid = 3.5 - Math.max(Math.abs(c - 3.5), Math.abs(r - 3.5)), file = Math.min(c, 7 - c), set = (k: number, m: number, e: number) => { M[k * 64 + i] = MID[k] + m; E[k * 64 + i] = END[k] + e; };
  set(PAWN, (file === 3 ? [0, -15, 6, 21, 27, 36, 60, 0] : file === 2 ? [0, 2, 2, 10, 15, 26, 50, 0] : [0, 5, 3, 2, 7, 20, 46, 0])[up], [0, 0, 4, 12, 28, 55, 95, 0][up]);
  set(KNIGHT, -36 + mid * 17 - (up ? 0 : 6) + (up > 2 && up < 6 && file > 1 ? 8 : 0), -30 + mid * 14);
  set(BISHOP, -12 + mid * 7 - (up ? 0 : 10) + (r === c || r + c === 7 ? 6 : 0), -8 + mid * 5);
  set(ROOK, (up === 6 ? 18 : 0) + (!up && file > 1 ? 7 : 0), up === 6 ? 10 : 0);
  set(QUEEN, mid * 3 + (up ? 0 : 3) - (up > 0 && up < 5 ? 4 : 0), -12 + mid * 10);
  set(KING, up === 0 ? [20, 32, 8, -10, 0, -10, 34, 22][c] : up === 1 ? -14 : -30 - 12 * up, -30 + mid * 20);
}
const PASSED = [0, 6, 10, 24, 44, 78, 128, 0];
const files = [new Uint8Array(8), new Uint8Array(8)], back = [new Uint8Array(8), new Uint8Array(8)];

/** How good a position is for the side to move, in hundredths of a pawn. */
export function judge(c: Chess): number {
  const { b } = c; let m = 0, e = 0, phase = 0; const pairs = [0, 0];
  files[0].fill(0); files[1].fill(0); back[0].fill(0); back[1].fill(7);
  for (let i = 0; i < 64; i++) { const p = b[i]; if (p === PAWN) { files[0][i & 7]++; back[0][i & 7] = Math.max(back[0][i & 7], i >> 3); } else if (p === -PAWN) { files[1][i & 7]++; back[1][i & 7] = Math.min(back[1][i & 7], i >> 3); } }
  for (let i = 0; i < 64; i++) {
    const p = b[i]; if (!p) continue;
    const s = p > 0 ? 1 : -1, k = p * s, at = s > 0 ? i : i ^ 56, me = s > 0 ? 0 : 1, f = i & 7, own = files[me], his = files[1 - me]; let a = M[k * 64 + at], z = E[k * 64 + at];
    phase += PHASE[k];
    if (k === PAWN) {
      if (own[f] > 1) { a -= 9; z -= 16; }
      if (!(f && own[f - 1]) && !(f < 7 && own[f + 1])) { a -= 12; z -= 12; }
      const up = 7 - (at >> 3); let free = true;
      for (let g = Math.max(0, f - 1); g <= Math.min(7, f + 1); g++) if (his[g] && (s > 0 ? back[1][g] < (i >> 3) : back[0][g] > (i >> 3))) free = false;
      if (free) { a += PASSED[up] >> 1; z += PASSED[up]; }
    } else if (k === ROOK) { if (!own[f]) { a += his[f] ? 10 : 20; z += 8; } }
    else if (k === KING) { if ((at >> 3) === 7 && f !== 3 && f !== 4) for (let g = Math.max(0, f - 1); g <= Math.min(7, f + 1); g++) a -= own[g] ? 0 : 14; }
    if (k === BISHOP) pairs[me]++;
    if (k === BISHOP || k === ROOK) { let n = 0; for (let d = k === BISHOP ? 4 : 0, y = k === ROOK ? 4 : 8; d < y; d++) for (const x of RAYS[d][i]) { n++; if (b[x]) break; } a += n * 3 - 12; z += n * 3 - 12; }
    m += a * s; e += z * s;
  }
  if (pairs[0] > 1) { m += 26; e += 38; } if (pairs[1] > 1) { m -= 26; e -= 38; }
  phase = Math.min(24, phase);
  return (Math.round((m * phase + e * (24 - phase)) / 24) * c.side) + 9;
}

/** Everything a search remembers. */
class Head {
  static readonly SIZE = 1 << 16;
  readonly key = new Int32Array(Head.SIZE); readonly best = new Int32Array(Head.SIZE); readonly val = new Int16Array(Head.SIZE); readonly deep = new Int8Array(Head.SIZE); readonly edge = new Int8Array(Head.SIZE);
  readonly good = new Int32Array(13 * 64); readonly killers = new Int32Array(256);
  nodes = 0; next = 0; stop = Infinity; out = false;
}
/** Takes until nothing hangs any more. */
function calm(c: Chess, h: Head, a: number, z: number, left = 8): number {
  h.nodes++; const now = judge(c); if (now >= z || !left) return now; if (now > a) a = now;
  const list = c.wild([], true), me = c.side, foe = -me as 1 | -1, b = c.b; let best = now;
  const score = list.map(m => { const t = Math.abs(b[toOf(m)]) || PAWN; return MID[t] * 8 - MID[Math.abs(b[fromOf(m)])] + (promoOf(m) === QUEEN ? 7000 : promoOf(m) ? -9000 : 0); });
  for (let i = 0; i < list.length; i++) {
    let k = i; for (let j = i + 1; j < list.length; j++) if (score[j] > score[k]) k = j;
    const m = list[k]; list[k] = list[i]; score[k] = score[i];
    if (!promoOf(m) && now + MID[Math.abs(b[toOf(m)]) || PAWN] + 160 < a) continue;
    c.play(m); if (c.attacked(c.kingOf(me), foe)) { c.back(); continue; }
    const v = -calm(c, h, -z, -a, left - 1); c.back();
    if (v > best) { best = v; if (v > a) a = v; if (a >= z) break; }
  }
  return best;
}
function* search(c: Chess, h: Head, depth: number, a: number, z: number, ply: number, skip: boolean): Generator<void, number> {
  if (ply && (c.quiet >= 100 || c.again())) return 0;
  const me = c.side, foe = -me as 1 | -1, danger = c.check; if (danger && ply < 24) depth++;
  if (depth <= 0) return calm(c, h, a, z);
  if (++h.nodes > h.next) { h.next = h.nodes + 150; yield; if (performance.now() > h.stop) h.out = true; }
  if (h.out) return 0;
  const slot = c.h1 & (Head.SIZE - 1), known = h.key[slot] === c.h2; let first = 0;
  if (known) {
    first = h.best[slot]; const v = h.val[slot], g = h.edge[slot];
    if (ply && h.deep[slot] >= depth && (g === 0 || (g > 0 ? v >= z : v <= a))) return v;
  }
  if (skip && !danger && depth >= 3 && z < WON - 500 && heavy(c)) { c.skip(); const v = -(yield* search(c, h, depth - 3, -z, -z + 1, ply + 1, false)); c.unskip(); if (h.out) return 0; if (v >= z) return z; }
  const list = c.wild([]), b = c.b, k1 = h.killers[ply * 2], k2 = h.killers[ply * 2 + 1];
  const score = list.map(m => { if (m === first) return 1e9; const t = Math.abs(b[toOf(m)]), p = b[fromOf(m)]; return t ? 1e7 + MID[t] * 8 - MID[Math.abs(p)] : promoOf(m) === QUEEN ? 9e6 : m === k1 ? 8e6 : m === k2 ? 7e6 : h.good[(p + 6) * 64 + toOf(m)]; });
  let best = -Infinity, pick = 0, n = 0; const low = a;
  for (let i = 0; i < list.length; i++) {
    let k = i; for (let j = i + 1; j < list.length; j++) if (score[j] > score[k]) k = j;
    const m = list[k], s = score[k], calmMove = s < 1e7 && !promoOf(m), p = b[fromOf(m)]; list[k] = list[i]; score[k] = score[i];
    c.play(m); if (c.attacked(c.kingOf(me), foe)) { c.back(); continue; }
    let v: number; n++;
    if (n === 1) v = -(yield* search(c, h, depth - 1, -z, -a, ply + 1, true));
    else {
      const late = depth >= 3 && n > 4 && calmMove && !danger && s < 7e6 ? (n > 14 ? 2 : 1) : 0;
      v = -(yield* search(c, h, depth - 1 - late, -a - 1, -a, ply + 1, true));
      if (v > a && (late || v < z)) v = -(yield* search(c, h, depth - 1, -z, -a, ply + 1, true));
    }
    c.back(); if (h.out) return 0;
    if (v > best) { best = v; pick = m; if (v > a) a = v; }
    if (a >= z) { if (calmMove) { if (k1 !== m) { h.killers[ply * 2 + 1] = k1; h.killers[ply * 2] = m; } h.good[(p + 6) * 64 + toOf(m)] += depth * depth; } break; }
  }
  if (!n) return danger ? ply - WON : 0;
  if (Math.abs(best) < WON - 300) { h.key[slot] = c.h2; h.best[slot] = pick; h.val[slot] = best; h.deep[slot] = depth; h.edge[slot] = best >= z ? 1 : best > low ? 0 : -1; }
  return best;
}
const heavy = (c: Chess) => { for (let i = 0; i < 64; i++) { const p = c.b[i] * c.side; if (p > PAWN && p < KING) return true; } return false; };

export interface Thought { move: Move; value: number; depth: number }
/** Looks deeper and deeper until the time is up, then gives the best move found. */
export function* think(c: Chess, o: { depth: number; ms: number }): Generator<void, Thought | null> {
  const list = c.moves(); if (!list.length) return null;
  const h = new Head(); let best: Thought = { move: list[0], value: 0, depth: 0 }; const start = performance.now(); h.stop = start + o.ms;
  for (let d = 1; d <= o.depth; d++) {
    // The best move so far goes first; then the others only have to prove that they are not better.
    let a = -Infinity, pick = 0; const order = [best.move, ...list.filter(m => m !== best.move)];
    for (const m of order) {
      c.play(m); let v = a === -Infinity ? -(yield* search(c, h, d - 1, -WON, WON, 1, true)) : -(yield* search(c, h, d - 1, -a - 1, -a, 1, true));
      if (!h.out && a !== -Infinity && v > a) v = -(yield* search(c, h, d - 1, -WON, -a, 1, true));
      c.back(); if (h.out) break;
      if (v > a) { a = v; pick = m; }
    }
    if (pick) best = { move: pick, value: a, depth: h.out ? d - 1 : d };
    if (h.out || list.length === 1 || Math.abs(a) > WON - 100 || performance.now() - start > o.ms * 0.55) break;
  }
  return best;
}

/** Well known ways to begin, so that games don't all start alike. */
const OPENINGS = ['e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1', 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3', 'e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f3 f6e4', 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3', 'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g7g6', 'e2e4 e7e6 d2d4 d7d5 b1c3 g8f6', 'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5', 'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7', 'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4', 'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8', 'd2d4 g8f6 c2c4 e7e6 g1f3 b7b6 g2g3 c8b7', 'd2d4 d7d5 g1f3 g8f6 c1f4 c7c5 e2e3', 'c2c4 e7e5 b1c3 g8f6 g1f3 b8c6', 'g1f3 d7d5 g2g3 g8f6 f1g2 e7e6 e1g1'].map(s => s.split(' '));
function opening(c: Chess, rng: () => number): Move | 0 {
  const past = c.list.map(spell), lines = OPENINGS.filter(l => l.length > past.length && past.every((m, i) => l[i] === m)); if (!lines.length || !past.length && c.side < 0) return 0;
  const next = lines[Math.floor(rng() * lines.length)][past.length]; return c.moves().find(m => spell(m) === next) ?? 0;
}

/** A friend's move. 1 looks one move ahead and sometimes forgets the answer, 2 looks at every answer, 3 thinks as deep as the time allows. */
export function* ponder(c: Chess, level: 1 | 2 | 3, rng: () => number): Generator<void, Move | 0> {
  const list = c.moves(); if (!list.length) return 0;
  if (level > 1 || rng() < 0.6) { const m = opening(c, rng); if (m) return m; }
  if (level === 3) return (yield* think(c, { depth: 20, ms: 1500 }))!.move;
  const h = new Head(), blind = level === 1 && rng() < 0.4, few = c.b.reduce((n, p) => n + (p ? 1 : 0), 0) < 10; let best = -Infinity, pick = list[0];
  for (const m of list) {
    c.play(m); const mate = !c.moves().length && c.check;
    const v = mate ? WON : (level === 1 ? (blind ? -judge(c) : -(yield* search(c, h, 1, -WON, WON, 1, false))) + rng() * 90 : -(yield* search(c, h, few ? 3 : 2, -WON, WON, 1, false)) + rng() * 26);
    c.back(); yield; if (v > best) { best = v; pick = m; }
  }
  return pick;
}

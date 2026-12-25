/** Chess: every rule, kept in one object that can play a move and take it back. */
export type Side = 1 | -1;
export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
/** A move in one number: from, to, the piece a pawn turns into, and its kind. */
export type Move = number;
export const fromOf = (m: Move) => m & 63, toOf = (m: Move) => (m >> 6) & 63, promoOf = (m: Move) => (m >> 12) & 7, kindOf = (m: Move) => m >> 15;
export const TWO = 1, PASSING = 2, CASTLE = 3;
const pack = (from: number, to: number, promo = 0, kind = 0): Move => from | (to << 6) | (promo << 12) | (kind << 15);
export type Ending = 'mate' | 'stuck' | 'quiet' | 'three' | 'bare';

// Squares run from 0 (a8) to 63 (h1); white moves up, towards 0.
const near = (steps: number[][], far: boolean) => steps.map(([dr, dc]) => Array.from({ length: 64 }, (_, i) => {
  const out: number[] = []; let r = (i >> 3) + dr, c = (i & 7) + dc;
  while (r >= 0 && c >= 0 && r < 8 && c < 8) { out.push(r * 8 + c); if (!far) break; r += dr; c += dc; }
  return out;
}));
const AROUND = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]];
export const RAYS = near(AROUND, true);
const join = (list: number[][][]) => Array.from({ length: 64 }, (_, i) => list.flatMap(l => l[i]));
const LEAPS = join(near([[-2, -1], [-2, 1], [2, -1], [2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2]], false)), STEPS = join(near(AROUND, false));

// Every piece on every square gets two random numbers; together they name a position.
let seed = 0x2f6e2b1;
const dice = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
const noise = (n: number) => Int32Array.from({ length: n }, dice);
const Z1 = noise(13 * 64), Z2 = noise(13 * 64), C1 = noise(16), C2 = noise(16), E1 = noise(64), E2 = noise(64), S1 = dice(), S2 = dice();
/** Which castling rights stay when something leaves or enters a square. */
const KEEP = new Uint8Array(64).fill(15); KEEP[60] = 12; KEEP[63] = 14; KEEP[56] = 13; KEEP[4] = 3; KEEP[7] = 11; KEEP[0] = 7;
const ROOM = 7;

export class Chess {
  readonly b = new Int8Array(64);
  side: Side = 1;
  /** Rights: 1 white short, 2 white long, 4 black short, 8 black long. */
  castle = 15;
  /** The square a pawn jumped over, if it can be taken there. */
  ep = -1;
  /** Half moves since the last pawn move or capture. */
  quiet = 0;
  h1 = 0; h2 = 0;
  /** Number of half moves played. */
  n = 0;
  private king = [60, 4];
  private trail = new Int32Array(ROOM * 256);

  constructor(fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1') {
    const [rows, side, castle, ep, quiet] = fen.split(' '); let i = 0;
    for (const ch of rows) {
      if (ch === '/') continue;
      if (ch >= '1' && ch <= '8') { i += +ch; continue; }
      const k = 'pnbrqk'.indexOf(ch.toLowerCase()) + 1; this.b[i] = ch < 'a' ? k : -k; if (k === KING) this.king[ch < 'a' ? 0 : 1] = i; i++;
    }
    this.side = side === 'b' ? -1 : 1; this.castle = [...'KQkq'].reduce((s, c, k) => s | ((castle ?? '').includes(c) ? 1 << k : 0), 0);
    this.ep = ep && ep !== '-' ? (8 - +ep[1]) * 8 + ep.charCodeAt(0) - 97 : -1; this.quiet = +(quiet ?? 0);
    for (let c = 0; c < 64; c++) if (this.b[c]) this.mix(this.b[c], c);
    this.h1 ^= C1[this.castle]; this.h2 ^= C2[this.castle]; if (this.side < 0) { this.h1 ^= S1; this.h2 ^= S2; } this.mixEp();
  }
  private mix(p: number, c: number) { const k = (p + 6) * 64 + c; this.h1 ^= Z1[k]; this.h2 ^= Z2[k]; }
  private mixEp() { if (this.ep >= 0) { this.h1 ^= E1[this.ep]; this.h2 ^= E2[this.ep]; } }

  play(m: Move) {
    const { b, side } = this, from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7, kind = m >> 15, p = b[from], hit = kind === PASSING ? to + 8 * side : to, took = b[hit];
    if ((this.n + 1) * ROOM > this.trail.length) { const t = new Int32Array(this.trail.length * 2); t.set(this.trail); this.trail = t; }
    const t = this.trail, i = this.n++ * ROOM; t[i] = m; t[i + 1] = took; t[i + 2] = this.castle; t[i + 3] = this.ep; t[i + 4] = this.quiet; t[i + 5] = this.h1; t[i + 6] = this.h2;
    this.mixEp();
    if (took) { b[hit] = 0; this.mix(took, hit); }
    b[from] = 0; this.mix(p, from); const q = promo ? promo * side : p; b[to] = q; this.mix(q, to);
    if (p === KING * side) {
      this.king[side > 0 ? 0 : 1] = to;
      if (kind === CASTLE) { const a = to > from ? to + 1 : to - 2, z = (from + to) >> 1, r = b[a]; b[a] = 0; b[z] = r; this.mix(r, a); this.mix(r, z); }
    }
    const c = this.castle & KEEP[from] & KEEP[to];
    if (c !== this.castle) { this.h1 ^= C1[this.castle] ^ C1[c]; this.h2 ^= C2[this.castle] ^ C2[c]; this.castle = c; }
    this.ep = -1;
    // Only a jump that a pawn can really answer makes a different position.
    if (kind === TWO && (((to & 7) > 0 && b[to - 1] === -p) || ((to & 7) < 7 && b[to + 1] === -p))) { this.ep = (from + to) >> 1; this.mixEp(); }
    this.quiet = took || p === side ? 0 : this.quiet + 1;
    this.side = -side as Side; this.h1 ^= S1; this.h2 ^= S2;
  }
  back(): Move {
    const t = this.trail, i = --this.n * ROOM, m = t[i], took = t[i + 1], b = this.b;
    const side = this.side = -this.side as Side, from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7, kind = m >> 15;
    this.castle = t[i + 2]; this.ep = t[i + 3]; this.quiet = t[i + 4]; this.h1 = t[i + 5]; this.h2 = t[i + 6];
    const p = promo ? side : b[to]; b[to] = 0; b[from] = p; if (took) b[kind === PASSING ? to + 8 * side : to] = took;
    if (p === KING * side) { this.king[side > 0 ? 0 : 1] = from; if (kind === CASTLE) { const a = to > from ? to + 1 : to - 2, z = (from + to) >> 1; b[a] = b[z]; b[z] = 0; } }
    return m;
  }
  /** The other side moves twice (only for the search). */
  skip() { const t = this.trail, i = this.n++ * ROOM; t[i] = 0; t[i + 3] = this.ep; t[i + 4] = this.quiet; t[i + 5] = this.h1; t[i + 6] = this.h2; this.mixEp(); this.ep = -1; this.quiet = 0; this.side = -this.side as Side; this.h1 ^= S1; this.h2 ^= S2; }
  unskip() { const t = this.trail, i = --this.n * ROOM; this.ep = t[i + 3]; this.quiet = t[i + 4]; this.h1 = t[i + 5]; this.h2 = t[i + 6]; this.side = -this.side as Side; }

  /** Could this side take something on that square? */
  attacked(c: number, by: Side) {
    const b = this.b, col = c & 7, row = by > 0 ? c + 8 : c - 8;
    if (row >= 0 && row < 64 && ((col > 0 && b[row - 1] === by) || (col < 7 && b[row + 1] === by))) return true;
    for (const x of LEAPS[c]) if (b[x] === KNIGHT * by) return true;
    for (const x of STEPS[c]) if (b[x] === KING * by) return true;
    for (let d = 0; d < 8; d++) for (const x of RAYS[d][c]) { const p = b[x]; if (!p) continue; if (p === QUEEN * by || p === (d < 4 ? ROOK : BISHOP) * by) return true; break; }
    return false;
  }
  kingOf(side: Side) { return this.king[side > 0 ? 0 : 1]; }
  /** Is the side to move in check? */
  get check() { return this.attacked(this.kingOf(this.side), -this.side as Side); }

  /** Moves without asking whether the own king is safe afterwards. */
  wild(out: Move[], takes = false) {
    const { b, side } = this;
    for (let c = 0; c < 64; c++) {
      const p = b[c] * side; if (p <= 0) continue;
      if (p === PAWN) {
        const up = c - 8 * side, last = up < 8 || up > 55, col = c & 7;
        if (!b[up]) { if (last) for (let k = QUEEN; k >= KNIGHT; k--) out.push(pack(c, up, k)); else if (!takes) { out.push(pack(c, up)); if ((side > 0 ? c > 47 : c < 16) && !b[up - 8 * side]) out.push(pack(c, up - 8 * side, 0, TWO)); } }
        for (const x of [col > 0 ? up - 1 : -1, col < 7 ? up + 1 : -1]) {
          if (x < 0) continue;
          if (b[x] * side < 0) { if (last) for (let k = QUEEN; k >= KNIGHT; k--) out.push(pack(c, x, k)); else out.push(pack(c, x)); }
          else if (x === this.ep) out.push(pack(c, x, 0, PASSING));
        }
      } else if (p === KNIGHT || p === KING) {
        for (const x of p === KNIGHT ? LEAPS[c] : STEPS[c]) { const q = b[x] * side; if (q < 0 || (!q && !takes)) out.push(pack(c, x)); }
        if (p === KING && !takes) this.castling(c, out);
      } else for (let d = p === BISHOP ? 4 : 0, z = p === ROOK ? 4 : 8; d < z; d++) for (const x of RAYS[d][c]) { const q = b[x] * side; if (!q) { if (!takes) out.push(pack(c, x)); continue; } if (q < 0) out.push(pack(c, x)); break; }
    }
    return out;
  }
  private castling(c: number, out: Move[]) {
    const { b, side } = this, foe = -side as Side, right = side > 0 ? this.castle : this.castle >> 2;
    if (!(right & 3) || this.attacked(c, foe)) return;
    if (right & 1 && !b[c + 1] && !b[c + 2] && !this.attacked(c + 1, foe) && !this.attacked(c + 2, foe)) out.push(pack(c, c + 2, 0, CASTLE));
    if (right & 2 && !b[c - 1] && !b[c - 2] && !b[c - 3] && !this.attacked(c - 1, foe) && !this.attacked(c - 2, foe)) out.push(pack(c, c - 2, 0, CASTLE));
  }
  /** Every move that is allowed. */
  moves(): Move[] {
    const me = this.side; return this.wild([]).filter(m => { this.play(m); const ok = !this.attacked(this.kingOf(me), -me as Side); this.back(); return ok; });
  }
  /** How often this position was there before. */
  again() { let n = 0; for (let k = this.n - 2, z = Math.max(0, this.n - this.quiet); k >= z; k -= 2) if (this.trail[k * ROOM + 5] === this.h1 && this.trail[k * ROOM + 6] === this.h2) n++; return n; }
  end(): Ending | null {
    if (!this.moves().length) return this.check ? 'mate' : 'stuck';
    if (this.quiet >= 100) return 'quiet';
    if (this.again() >= 2) return 'three';
    // Kings alone, or with one knight or bishop, can never win.
    let small = 0; for (let c = 0; c < 64; c++) { const p = Math.abs(this.b[c]); if (p === PAWN || p >= ROOK && p < KING) return null; if (p === KNIGHT || p === BISHOP) small++; }
    return small < 2 ? 'bare' : null;
  }
  /** The moves played so far, to save and to load a game. */
  get list(): Move[] { return Array.from({ length: this.n }, (_, i) => this.trail[i * ROOM]); }
  /** What the last move took, if anything. */
  get took() { return this.n ? this.trail[(this.n - 1) * ROOM + 1] : 0; }
}
/** e2e4, or e7e8q for a promotion. */
export const nameOf = (c: number) => 'abcdefgh'[c & 7] + (8 - (c >> 3));
export const spell = (m: Move) => nameOf(fromOf(m)) + nameOf(toOf(m)) + (promoOf(m) ? ' nbrq'[promoOf(m) - 1] : '');

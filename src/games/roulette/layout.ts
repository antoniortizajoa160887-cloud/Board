/** Where every bet lies on the roulette cloth, and which bet a finger points at. */
import { betKey, parseKey } from '../../rules/roulette';

/** A number cell is COL wide and ROW deep; the first one starts at (X0, Z0). The wheel is on the far side. */
export const COL = 0.7, ROW = 0.4, X0 = -0.55, Z0 = -2.2;
/** Depth of the zero and of the 2:1 cells, width of the two outside strips. */
export const ZERO = 0.46, COLUMN = 0.38, SIDE = 0.52;
export const X1 = X0 + COL * 3, Z1 = Z0 + ROW * 12;
/** The even-money bets from the wheel towards the player. */
export const EVENS = ['low', 'even', 'red', 'black', 'odd', 'high'] as const;

const numbers = (...nums: number[]) => betKey({ kind: 'numbers', nums });
const midX = (c: number) => X0 + COL * (c + 0.5), midZ = (r: number) => Z0 + ROW * (r + 0.5);

export interface Cell { x: number; z: number; w: number; d: number }

/** The printed box of a bet that has one of its own. */
export function cellOf(key: string): Cell | null {
  const b = parseKey(key);
  switch (b.kind) {
    case 'number': return b.n === 0 ? { x: (X0 + X1) / 2, z: Z0 - ZERO / 2, w: COL * 3, d: ZERO } : { x: midX((b.n - 1) % 3), z: midZ(Math.floor((b.n - 1) / 3)), w: COL, d: ROW };
    case 'dozen': return { x: X0 - SIDE / 2, z: Z0 + ROW * (b.d * 4 + 2), w: SIDE, d: ROW * 4 };
    case 'column': return { x: midX(b.c), z: Z1 + COLUMN / 2, w: COL, d: COLUMN };
    case 'numbers': return null;
    default: return { x: X0 - SIDE * 1.5, z: Z0 + ROW * (EVENS.indexOf(b.kind) * 2 + 1), w: SIDE, d: ROW * 2 };
  }
}

/** Where the chips of a bet lie. */
export function spotOf(key: string): { x: number; z: number } {
  const cell = cellOf(key);
  if (cell) return { x: cell.x, z: cell.z };
  const b = parseKey(key), nums = b.kind === 'numbers' ? b.nums : [], hi = nums[nums.length - 1], lo = nums[0];
  if (lo === 0) return { x: nums.length === 2 ? midX(hi - 1) : nums.length === 4 ? X0 : X0 + COL * (hi - 1), z: Z0 };
  const c = (lo - 1) % 3, r = Math.floor((lo - 1) / 3);
  if (nums.length === 3) return { x: X0, z: midZ(r) };
  if (nums.length === 6) return { x: X0, z: Z0 + ROW * (r + 1) };
  if (nums.length === 4) return { x: X0 + COL * (c + 1), z: Z0 + ROW * (r + 1) };
  return hi - lo === 1 ? { x: X0 + COL * (c + 1), z: midZ(r) } : { x: midX(c), z: Z0 + ROW * (r + 1) };
}

/** The bet at a place of the cloth. `band` is how close to a line counts as on it. */
export function betAt(x: number, z: number, band = 0.09): string | null {
  const edge = 0.1;
  if (x > X1 + edge || x < X0 - SIDE * 2 - edge || z < Z0 - ZERO - edge || z > Z1 + COLUMN + edge) return null;
  const bx = band * 1.35, bz = band;
  if (x < X0 - Math.min(bx, 0.1)) {
    if (z < Z0 || z > Z1) return null;
    if (x > X0 - SIDE) return `d${Math.min(2, Math.floor((z - Z0) / (ROW * 4)))}`;
    return EVENS[Math.min(5, Math.floor((z - Z0) / (ROW * 2)))];
  }
  // The nearest upright line (0 is the left edge of the numbers) and whether the finger is on it.
  const v = Math.round((x - X0) / COL), onV = v < 3 && Math.abs(x - (X0 + v * COL)) < bx;
  const col = Math.max(0, Math.min(2, Math.floor((x - X0) / COL)));
  if (z < Z0 - bz) return 'n0';
  if (z < Z0 + bz) return !onV ? numbers(0, col + 1) : v === 0 ? numbers(0, 1, 2, 3) : numbers(0, v, v + 1);
  if (z > Z1) return `c${col}`;
  const h = Math.round((z - Z0) / ROW), onH = h > 0 && h < 12 && Math.abs(z - (Z0 + h * ROW)) < bz;
  const row = Math.min(11, Math.floor((z - Z0) / ROW)), first = (r: number) => r * 3 + 1;
  if (onV && v === 0) return onH ? numbers(...[0, 1, 2, 3, 4, 5].map(i => first(h - 1) + i)) : numbers(first(row), first(row) + 1, first(row) + 2);
  if (onV && onH) return numbers(first(h - 1) + v - 1, first(h - 1) + v, first(h) + v - 1, first(h) + v);
  if (onV) return numbers(first(row) + v - 1, first(row) + v);
  if (onH) return numbers(first(h - 1) + col, first(h) + col);
  return `n${first(row) + col}`;
}

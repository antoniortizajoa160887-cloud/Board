/**
 * Reef Blocks: pieces of coral glass sink into a tank. A full row turns to bubbles, and every lump that loses
 * its hold sinks on by itself, which can fill the next row. y = 0 is the bottom.
 */
import { shuffle, type Rng } from './rng';

export const W = 9, H = 16;
/** Pearls that make a tide, and the rows a tide washes away. */
export const TIDE = 6, TIDE_ROWS = 3;
export const ROWS_PER_LEVEL = 8;

export type Spot = readonly [x: number, y: number];
export interface Form { size: number; cells: Spot[]; hue: number; from: number }
export interface Cell { id: number; hue: number; pearl: boolean }
export interface Piece { form: number; turn: number; /** Which of the cells holds a pearl, or -1. */ pearl: number }

const draw = (rows: string[], hue: number, from: number): Form => ({
  size: rows.length, hue, from, cells: rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === '#' ? [[x, rows.length - 1 - y] as const] : []))),
});
/** Three to five blocks each; the odd ones only join on later levels. */
export const FORMS: Form[] = [
  draw(['...', '###', '...'], 0, 1),
  draw(['##', '#.'], 1, 1),
  draw(['##', '##'], 2, 1),
  draw(['.#.', '###', '...'], 3, 1),
  draw(['#..', '###', '...'], 4, 1),
  draw(['..#', '###', '...'], 5, 1),
  draw(['....', '####', '....', '....'], 6, 1),
  draw(['.##', '##.', '...'], 7, 2),
  draw(['##.', '.##', '...'], 1, 2),
  draw(['#.#', '###', '...'], 0, 3),
  draw(['#..', '#..', '###'], 6, 4),
  draw(['.#.', '###', '.#.'], 3, 5),
];

/** The cells of a piece after its quarter turns (to the right), inside its own square. */
export function cellsOf(form: number, turn: number): Spot[] {
  const f = FORMS[form];
  let c: Spot[] = f.cells;
  for (let i = 0; i < ((turn % 4) + 4) % 4; i++) c = c.map(([x, y]) => [y, f.size - 1 - x] as const);
  return c;
}

/** Seconds a piece needs for one row. */
export const pace = (level: number) => Math.max(0.07, 0.86 * 0.845 ** (level - 1));
export const rowPoints = (rows: number, chain: number, level: number) => [0, 100, 250, 450, 700, 1000][Math.min(5, rows)] * chain * level;

/** Every form comes once before any comes again; the easy ones twice at the beginning. */
export class Bag {
  private left: number[] = [];
  constructor(private readonly rng: Rng) {}
  next(level: number): Piece {
    if (!this.left.length) {
      const ok = FORMS.map((_, i) => i).filter(i => FORMS[i].from <= level);
      this.left = shuffle(level < 3 ? [...ok, ...ok.slice(0, 4)] : ok, this.rng);
    }
    const form = this.left.pop()!;
    return { form, turn: 0, pearl: this.rng() < 0.34 ? Math.floor(this.rng() * FORMS[form].cells.length) : -1 };
  }
}

export interface Moved { cell: Cell; x: number; from: number; to: number }
export interface Placed { cell: Cell; x: number; y: number }

export class Tank {
  /** [y][x]; a few rows more than the tank shows, for pieces that stick out at the top. */
  readonly rows: (Cell | null)[][] = Array.from({ length: H + 4 }, () => Array<Cell | null>(W).fill(null));
  private ids = 0;

  at(x: number, y: number): Cell | null { return this.rows[y]?.[x] ?? null; }
  /** Room for these cells with their square's corner at (x, y)? */
  fits(cells: readonly Spot[], x: number, y: number): boolean {
    return cells.every(([a, b]) => x + a >= 0 && x + a < W && y + b >= 0 && !this.at(x + a, y + b));
  }
  /** How low a piece can sink from here. */
  bottom(cells: readonly Spot[], x: number, y: number): number { while (this.fits(cells, x, y - 1)) y--; return y; }
  /** A turn may push the piece a little to the side or up when it does not fit where it is. */
  turned(form: number, turn: number, x: number, y: number): { x: number; y: number } | null {
    const c = cellsOf(form, turn);
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [1, 1], [-1, 1], [2, 0], [-2, 0], [0, 2]]) if (this.fits(c, x + dx, y + dy)) return { x: x + dx, y: y + dy };
    return null;
  }
  put(p: Piece, x: number, y: number): Placed[] {
    return cellsOf(p.form, p.turn).map(([a, b], i) => {
      const cell: Cell = { id: ++this.ids, hue: FORMS[p.form].hue, pearl: i === p.pearl };
      this.rows[y + b][x + a] = cell;
      return { cell, x: x + a, y: y + b };
    });
  }
  full(): number[] { return this.rows.flatMap((r, y) => (r.every(Boolean) ? [y] : [])); }
  /** Takes rows out; what was in them comes back. */
  take(ys: number[]): Placed[] {
    const out: Placed[] = [];
    for (const y of ys) for (let x = 0; x < W; x++) { const cell = this.rows[y][x]; if (cell) out.push({ cell, x, y }); this.rows[y][x] = null; }
    return out;
  }
  /** Every lump of touching blocks sinks as one until something holds it. */
  sink(): Moved[] {
    const lump = new Map<Cell, number>(), lumps: { x: number; y: number }[][] = [];
    for (let y = 0; y < this.rows.length; y++) for (let x = 0; x < W; x++) {
      const c = this.rows[y][x];
      if (!c || lump.has(c)) continue;
      const mine: { x: number; y: number }[] = [], todo = [{ x, y }];
      lump.set(c, lumps.length);
      while (todo.length) {
        const p = todo.pop()!; mine.push(p);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = this.at(p.x + dx, p.y + dy); if (n && !lump.has(n)) { lump.set(n, lumps.length); todo.push({ x: p.x + dx, y: p.y + dy }); } }
      }
      lumps.push(mine);
    }
    const start = new Map<Cell, number>();
    for (const l of lumps) for (const p of l) start.set(this.rows[p.y][p.x]!, p.y);
    for (let moved = true; moved;) {
      moved = false;
      for (const [i, l] of lumps.entries()) {
        if (!l.every(p => p.y > 0 && (!this.at(p.x, p.y - 1) || lump.get(this.at(p.x, p.y - 1)!) === i))) continue;
        const cells = l.map(p => this.rows[p.y][p.x]!);
        for (const p of l) this.rows[p.y][p.x] = null;
        l.forEach((p, k) => { p.y--; this.rows[p.y][p.x] = cells[k]; });
        moved = true;
      }
    }
    return lumps.flat().flatMap(p => { const cell = this.rows[p.y][p.x]!, from = start.get(cell)!; return from === p.y ? [] : [{ cell, x: p.x, from, to: p.y }]; });
  }
  /** Blocks above the rim of the tank end the game. */
  spilled(): boolean { return this.rows.slice(H).some(r => r.some(Boolean)); }
  /** The highest block, 0 for an empty tank. */
  height(): number { for (let y = this.rows.length - 1; y >= 0; y--) if (this.rows[y].some(Boolean)) return y + 1; return 0; }
}

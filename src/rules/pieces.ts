/**
 * Levels put together from hand-drawn pieces: every piece is a block of text, a plan is a list of their names.
 * This part lays the ground and hands every other letter to the game that knows what it means.
 */
import { Grid, ROCK, TILES, isRamp } from './tiles';

/** Pieces by their name, rows from the top down. In the text each one starts with a line `@name`. */
export function readPieces(text: string): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const block of text.split('@').slice(1)) { const [name, ...rows] = block.split('\n'); out[name.trim()] = rows.filter(Boolean); }
  return out;
}

const FLIP: Record<string, string> = { '/': '\\', '\\': '/', 1: '4', 4: '1', 2: '3', 3: '2', M: 'W', W: 'M' };
const mirrored = (rows: string[]) => rows.map(r => [...r].reverse().map(c => FLIP[c] ?? c).join(''));

/** Rows of solid ground under a column, counted from the bottom of the drawing. */
const ground = (rows: string[], x: number) => { let n = 0; for (let y = rows.length - 1; y >= 0 && TILES[rows[y][x]] === ROCK; y--) n++; return n; };

const BELOW = 5, ABOVE = 5;

export interface Assembled { grid: Grid; deep: Float32Array }

/**
 * In a plan `*` keeps the piece's hidden thing (the letter O), `+` lets its extra letters in, `~` turns it round.
 * `hard` = which letter an extra one stands for. `put` gets every letter that is not ground: column by column, so that all ends up sorted from left to right.
 */
export function assemble(pieces: Record<string, string[]>, plan: string, hard: Record<string, string>, put: (letter: string, x: number, y: number) => void): Assembled {
  const parts = plan.split(' ').map(word => {
    const m = /^(~?)([a-z]+)([*+]*)$/.exec(word)!, drawn = pieces[m[2]];
    if (!drawn) throw new Error(`no piece called ${word}`);
    const rows = (m[1] ? mirrored(drawn) : drawn).map(r => [...r].map(c => (c === 'O' && !m[3].includes('*') ? '.' : c in hard ? (m[3].includes('+') ? hard[c] : '.') : c)).join(''));
    return { rows, at: 0 };
  });
  let level = 0, low = 0, high = 0, wide = 0;
  parts.forEach((p, i) => {
    p.at = i ? level - ground(p.rows, 0) : 0; level = p.at + ground(p.rows, p.rows[0].length - 1);
    low = Math.min(low, p.at); high = Math.max(high, p.at + p.rows.length); wide += p.rows[0].length;
  });
  const h = high - low + BELOW + ABOVE, grid = new Grid(wide, h), deep = new Float32Array(wide);
  let left = 0;
  for (const p of parts) {
    const n = p.rows.length, base = p.at - low + BELOW;
    for (let c = 0; c < p.rows[0].length; c++) {
      const x = left + c;
      if (TILES[p.rows[n - 1][c]] === ROCK) for (let y = 0; y < base; y++) grid.set(x, y, ROCK);
      if (TILES[p.rows[0][c]] === ROCK) for (let y = base + n; y < h; y++) grid.set(x, y, ROCK);
    }
    for (let c = 0; c < p.rows[0].length; c++) for (let r = 0; r < n; r++) {
      const ch = p.rows[r][c], x = left + c, y = base + n - 1 - r;
      if (ch in TILES) grid.set(x, y, TILES[ch]); else if (ch !== '.') put(ch, x, y);
    }
    left += p.rows[0].length;
  }
  // So deep may someone fall before a bubble fetches him: a little under the lowest ground near by, or under both sides of a wide gap.
  const tops = Array.from({ length: wide }, (_, x) => { let y = 0; while (y < h && (grid.at(x, y) === ROCK || isRamp(grid.at(x, y)))) y++; return y || Infinity; });
  const sides = tops.slice();
  for (let x = 1; x < wide; x++) if (sides[x] === Infinity) sides[x] = sides[x - 1];
  for (let x = wide - 2, near = tops[wide - 1]; x >= 0; x--) { if (tops[x] < Infinity) near = tops[x]; sides[x] = Math.min(sides[x], near); }
  for (let x = 0; x < wide; x++) deep[x] = Math.max(0.5, Math.min(...sides.slice(Math.max(0, x - 9), x + 10)) - 3.2);
  return { grid, deep };
}

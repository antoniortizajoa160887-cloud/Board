import { describe, expect, it } from 'vitest';
import { Bag, cellsOf, FORMS, H, pace, rowPoints, Tank, W, type Cell } from '../src/rules/reefBlocks';
import { makeRng } from '../src/rules/rng';

let id = 1000;
const cell = (): Cell => ({ id: ++id, hue: 0, pearl: false });
/** Fills a tank from a picture, top row first. */
const tank = (...rows: string[]) => { const t = new Tank(); rows.forEach((r, i) => [...r].forEach((c, x) => { if (c !== '.') t.rows[rows.length - 1 - i][x] = cell(); })); return t; };
const look = (t: Tank, n: number) => Array.from({ length: n }, (_, i) => t.rows[n - 1 - i].map(c => (c ? '#' : '.')).join(''));

describe('Reef Blocks', () => {
  it('forms have three to five blocks and come back after four turns', () => {
    FORMS.forEach((f, i) => { expect(f.cells.length).toBeGreaterThanOrEqual(3); expect(f.cells.length).toBeLessThanOrEqual(5); expect([...cellsOf(i, 4)].map(String).sort()).toEqual([...cellsOf(i, 0)].map(String).sort()); });
  });
  it('a piece sinks to the lowest free place and stays inside', () => {
    const t = tank('#........'), c = cellsOf(2, 0);
    expect(t.bottom(c, 0, 10)).toBe(1);
    expect(t.bottom(c, 1, 10)).toBe(0);
    expect(t.fits(c, W - 1, 3)).toBe(false);
    expect(t.fits(c, -1, 3)).toBe(false);
  });
  it('a turn at the wall is pushed inside', () => {
    const t = new Tank(), upright = cellsOf(6, 1), x = -Math.min(...upright.map(c => c[0]));
    expect(t.fits(upright, x, 5)).toBe(true);
    const to = t.turned(6, 2, x, 5)!;
    expect(to).not.toBeNull();
    expect(t.fits(cellsOf(6, 2), to.x, to.y)).toBe(true);
  });
  it('takes full rows and lets loose lumps sink on their own', () => {
    const t = tank(
      '##.....##',
      '#########',
      '##..###..',
      '##..###..');
    expect(t.full()).toEqual([2]);
    expect(t.take([2])).toHaveLength(W);
    const moved = t.sink();
    // The left lump rests one lower, the right one falls into its gap.
    expect(look(t, 3)).toEqual(['##.......', '##..###..', '##..#####']);
    expect(moved).toHaveLength(4);
  });
  it('can set off a chain', () => {
    const t = tank(
      '.......##',
      '#########',
      '#######..');
    t.take(t.full()); t.sink();
    expect(t.full()).toEqual([0]);
  });
  it('a lump sinks as one, also when it hangs over', () => {
    const t = tank(
      '.###.....',
      '.#.......',
      '.........',
      '...#.....');
    t.sink();
    expect(look(t, 3)).toEqual(['.###.....', '.#.#.....', '.........'].slice(0, 0).concat(['.........', '.###.....', '.#.#.....']));
  });
  it('the bag deals every form before it repeats, and odd ones only later', () => {
    const b = new Bag(makeRng(3)), first = Array.from({ length: 11 }, () => b.next(1).form);
    expect(new Set(first).size).toBe(7);
    expect(first.every(f => FORMS[f].from === 1)).toBe(true);
    const late = new Bag(makeRng(4)), all = Array.from({ length: FORMS.length }, () => late.next(9).form);
    expect(new Set(all).size).toBe(FORMS.length);
  });
  it('knows when the tank runs over', () => {
    const t = new Tank(); expect(t.spilled()).toBe(false); expect(t.height()).toBe(0);
    t.rows[H][3] = cell(); expect(t.spilled()).toBe(true); expect(t.height()).toBe(H + 1);
  });
  it('gets faster and pays more', () => {
    expect(pace(2)).toBeLessThan(pace(1)); expect(pace(40)).toBeGreaterThan(0.05);
    expect(rowPoints(2, 1, 1)).toBeGreaterThan(2 * rowPoints(1, 1, 1));
    expect(rowPoints(1, 3, 2)).toBe(600);
  });
});

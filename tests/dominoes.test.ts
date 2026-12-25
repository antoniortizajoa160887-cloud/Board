import { describe, expect, it } from 'vitest';
import { Course, lineUp, reach } from '../src/games/dominoes/line';
import { domBot, domDraw, domMoves, domPass, domPlay, domScore, ends, endSum, fives, fullSet, handPips, isDouble, newDomGame, over, type DomMode } from '../src/rules/dominoes';
import { makeRng } from '../src/rules/rng';

const MODES: DomMode[] = ['draw', 'block', 'fives'];

function round(rng: () => number, players: number, mode: DomMode, first = -1, each?: (g: ReturnType<typeof newDomGame>) => void) {
  const g = newDomGame(rng, players, mode, first);
  for (let k = 0; !over(g) && k < 500; k++) {
    const m = domBot(g, rng);
    if (m) domPlay(g, m); else if (!domDraw(g)) domPass(g);
    each?.(g);
  }
  return g;
}

describe('Dominoes', () => {
  it('has 28 tiles, deals 7 each, and the highest double has to open', () => {
    expect(fullSet().length).toBe(28);
    const g = newDomGame(makeRng(2), 4, 'block'), top = Math.max(...g.hands.flat().filter(isDouble).map(t => t[0]));
    expect(g.hands.every(h => h.length === 7)).toBe(true);
    expect(g.yard.length).toBe(0);
    const m = domMoves(g, g.turn);
    expect(m.length).toBe(1);
    expect(g.hands[g.turn][m[0].tile]).toEqual([top, top]);
    expect(domMoves(newDomGame(makeRng(2), 4, 'block', 1), 1).length).toBe(7);
  });

  it('every round ends, touching ends are equal and the winner is right', () => {
    const rng = makeRng(9);
    let ties = 0;
    for (let n = 0; n < 300; n++) {
      const g = round(rng, 2 + (n % 3), MODES[n % 3], n % 2 ? -1 : 0);
      expect(over(g)).toBe(true);
      for (let i = 1; i < g.line.length; i++) expect(g.line[i - 1][1]).toBe(g.line[i][0]);
      expect(g.line.length + g.yard.length + g.hands.flat().length).toBe(28);
      const sums = g.hands.map(handPips);
      if (g.tied) { ties++; expect(sums.filter(s => s === Math.min(...sums)).length).toBeGreaterThan(1); expect(domScore(g)).toBe(0); continue; }
      if (g.blocked) expect(sums[g.winner!]).toBe(Math.min(...sums)); else expect(g.hands[g.winner!].length).toBe(0);
      const left = sums.reduce((a, b) => a + b, 0) - sums[g.winner!];
      expect(Math.abs(domScore(g) - left)).toBeLessThanOrEqual(g.mode === 'fives' ? 2 : 0);
    }
    expect(ties).toBeLessThan(40);
  });

  it('offers both ends when a tile fits both, once when they are equal', () => {
    const g = newDomGame(makeRng(1), 2, 'block');
    g.opener = null; g.line = [[3, 5]]; g.turn = 0; g.hands[0] = [[3, 5]];
    expect(domMoves(g, 0).map(m => m.side).sort()).toEqual(['L', 'R']);
    g.line = [[3, 5], [5, 3]]; g.hands[0] = [[3, 1]];
    expect(domMoves(g, 0).length).toBe(1);
  });

  it('counts the free ends in a game of fives', () => {
    expect(endSum([[5, 5]])).toBe(10);
    expect(endSum([[6, 4]])).toBe(10);
    expect(endSum([[5, 5], [5, 0]])).toBe(10);
    expect(endSum([[6, 6], [6, 3]])).toBe(15);
    expect(endSum([[2, 6], [6, 3]])).toBe(5);
    expect(fives(12)).toBe(0); expect(fives(15)).toBe(15); expect(fives(0)).toBe(0);
    const g = newDomGame(makeRng(3), 2, 'fives', 0);
    g.hands[0] = [[5, 5], [1, 2]];
    expect(domPlay(g, { tile: 0, side: 'R' })).toBe(10);
  });

  it('a friend beats somebody who plays anything that fits', () => {
    const rng = makeRng(4);
    let won = 0, all = 0;
    for (let n = 0; n < 600; n++) {
      const g = newDomGame(rng, 2, 'block', n % 2);
      while (!over(g)) {
        const ms = domMoves(g, g.turn), m = g.turn ? ms[Math.floor(rng() * ms.length)] : domBot(g, rng);
        if (m) domPlay(g, m); else domPass(g);
      }
      if (g.winner !== null) { all++; if (g.winner === 0) won++; }
    }
    expect(won / all).toBeGreaterThan(0.56);
  });
});

/** The four corners of what a tile covers, as [x0, x1, z0, z1]. */
const box = (l: { x: number; z: number; dx: number; dz: number }) => { const w = l.dx ? 1 : 0.5, h = l.dx ? 0.5 : 1; return [l.x - w, l.x + w, l.z - h, l.z + h]; };
/** The middle of one half of a tile: 0 the first number, 1 the second. */
const half = (l: { x: number; z: number; dx: number; dz: number }, k: 0 | 1) => [l.x + (k ? 0.5 : -0.5) * l.dx, l.z + (k ? 0.5 : -0.5) * l.dz];

describe('The line on the table', () => {
  it('never puts a tile on another one, keeps inside the field, and equal ends touch', () => {
    const rng = makeRng(12);
    for (let n = 0; n < 160; n++) {
      const width = 4.2 + (n % 9) * 0.9;
      round(rng, 2, 'draw', -1, g => {
        const lies = lineUp(g.line, g.start, width, 0), b = reach(lies);
        expect(b.x0).toBeGreaterThan(-width - 1e-6); expect(b.x1).toBeLessThan(width + 1e-6);
        for (let i = 0; i < lies.length; i++) {
          const p = box(lies[i]);
          for (let k = 0; k < i; k++) { const q = box(lies[k]); expect(p[0] < q[1] - 1e-6 && q[0] < p[1] - 1e-6 && p[2] < q[3] - 1e-6 && q[2] < p[3] - 1e-6).toBe(false); }
          if (!i) continue;
          const [ax, az] = half(lies[i - 1], 1), [cx, cz] = half(lies[i], 0), far = Math.hypot(ax - cx, az - cz);
          // Halves with the same number lie side by side; a double lying across is a little further away.
          expect(far).toBeLessThan(isDouble(g.line[i - 1]) || isDouble(g.line[i]) ? 1.75 : 1.08);
        }
      });
    }
  });

  it('fits every round into a phone and a computer field', () => {
    const rng = makeRng(8);
    for (const [w, h] of [[3.2, 2.1], [6.4, 2.2]]) for (let n = 0; n < 80; n++) {
      const course = new Course([0.3, 0.27, 0.24, 0.215, 0.19, 0.17], () => ({ w, h }));
      const g = round(rng, 2, 'draw', -1, s => {
        const { size, lies } = course.plan(s.line, s.start), b = reach(lies.map(l => ({ ...l, x: l.x / size, z: l.z / size })));
        expect((b.x1 - b.x0) * size).toBeLessThan(w + 0.02);
        expect((b.z1 - b.z0) * size).toBeLessThan(h + 0.02);
      });
      expect(ends(g)).not.toBeNull();
    }
  });
});

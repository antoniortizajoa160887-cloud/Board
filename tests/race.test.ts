import { describe, expect, it } from 'vitest';
import { apply, atHome, BONUS, copyRace, endTurn, GOAL, isSafe, isWhirl, moves, NEST, newRace, RING, roll, stoneOf, think, type Race } from '../src/rules/race';
import { makeRng } from '../src/rules/rng';

const set = (at: number[][], dice: number[], turn = 0): Race => ({ ...newRace(at.length), at, dice, turn, rolled: [1, 2] });
const play = (levels: (1 | 2 | 3)[], seed: number, herd = 3) => {
  const g = newRace(levels.length, herd), rng = makeRng(seed);
  g.turn = seed % levels.length;
  let rolls = 0;
  for (; g.winner === null && rolls < 2000; rolls++) {
    roll(g, rng);
    for (let s = think(g, levels[g.turn], rng); s; s = think(g, levels[g.turn], rng)) apply(g, s);
    if (g.winner === null) endTurn(g);
  }
  return { g, rolls };
};

describe('turtle race', () => {
  it('gives everybody the same way', () => {
    for (let seat = 0; seat < 4; seat++) {
      const way = Array.from({ length: RING }, (_, r) => stoneOf(seat, r));
      expect(new Set(way).size).toBe(RING);
      expect(way[RING - 1]).toBe(seat * 10);
      expect(way.filter(isSafe).length).toBe(8);
      expect(way.map((s, r) => (isWhirl(s) ? r : -1)).filter(r => r >= 0)).toEqual([2, 12, 22, 32]);
    }
  });
  it('brings turtles out with a five or a six only', () => {
    const g = set([[NEST, NEST, NEST], [0, NEST, NEST]], [4, 5]);
    expect(moves(g)).toEqual([{ turtle: 0, die: 1, to: 0, end: 0, hits: null }]);
    expect(moves(set([[NEST, 3, 3], [0, NEST, NEST]], [BONUS])).map(m => m.turtle)).toEqual([1]);
  });
  it('sends a lone rival home, gives ten steps and leaves towers and safe stones alone', () => {
    // Player 1 sits across: its stone after r steps is player 0's after r + 20.
    const g = set([[4, NEST, NEST], [27, NEST, NEST]], [4, 1]), hit = moves(g).find(m => m.die === 0 && m.to === 8);
    expect(stoneOf(0, 7)).toBe(stoneOf(2, 27));
    expect(hit?.hits ?? null).toBeNull();
    const h = set([[4, NEST, NEST], [27, NEST, NEST]], [3, 1]), m = moves(h).find(x => x.to === 7)!;
    expect(m.hits).toEqual([1, 0]);
    expect(apply(h, m)).toEqual({ home: false, bonus: true });
    expect(h.at[1][0]).toBe(NEST); expect(h.dice).toEqual([1, BONUS]);
    expect(moves(set([[4, NEST, NEST], [27, 27, NEST]], [3])).length).toBe(0);
    expect(moves(set([[4, NEST, NEST], [25, NEST, NEST]], [1]))[0].hits).toBeNull();
  });
  it('rides the current and takes too many steps home', () => {
    const m = moves(set([[1, NEST, NEST], [0, NEST, NEST]], [1]))[0];
    expect([m.to, m.end]).toEqual([2, 6]);
    const g = set([[GOAL - 2, 3, GOAL], [0, NEST, NEST]], [6]), s = moves(g).find(x => x.turtle === 0)!;
    expect(s.end).toBe(GOAL); expect(apply(g, s)).toEqual({ home: true, bonus: true }); expect(atHome(g, 0)).toBe(2);
    const w = set([[GOAL - 1, GOAL, GOAL], [0, NEST, NEST]], [1]); apply(w, moves(w)[0]); expect(w.winner).toBe(0); expect(moves(w)).toEqual([]);
  });
  it('rolls again after doubles, but not three times', () => {
    const g = newRace(3); g.rolled = [2, 2]; g.doubles = 1; expect(endTurn(g)).toBe(true); expect(g.turn).toBe(0);
    g.rolled = [2, 2]; g.doubles = 3; expect(endTurn(g)).toBe(false); expect(g.turn).toBe(1);
  });
  it('ends every race, and planning helps', () => {
    let strong = 0, fair = 0, rolls = 0; const N = 160;
    for (let i = 0; i < N; i++) { const a = play([3, 1], i); strong += a.g.winner === 0 ? 1 : 0; rolls += a.rolls; fair += play([2, 1], i + 900).g.winner === 0 ? 1 : 0; }
    for (let i = 0; i < 12; i++) expect(play([3, 2, 1, 2], i, 4).g.winner).not.toBeNull();
    expect(strong / N).toBeGreaterThan(0.62); expect(fair / N).toBeGreaterThan(0.54); expect(rolls / N).toBeLessThan(90);
  });
  it('leaves the game alone while thinking', () => { const g = set([[5, 9, NEST], [20, 3, NEST]], [6, 5]), was = JSON.stringify(g); think(g, 3, makeRng(1)); expect(JSON.stringify(g)).toBe(was); expect(copyRace(g)).toEqual(g); });
});

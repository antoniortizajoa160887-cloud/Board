import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/rules/rng';
import { across, at, goalOf, HOLES, NEIGHBOURS, newStars, POINTS, reach, starBot, starMove, type Marbles, type Players } from '../src/rules/stars';

type Level = 1 | 2 | 3;
function play(levels: Level[], marbles: Marbles, seed: number, first = 0) {
  const g = newStars(levels.length as Players, marbles, first), rng = makeRng(seed); let slow = 0;
  while (g.winner === null && g.moves < 900) {
    const t = performance.now(), [from, to] = starBot(g, rng, levels[g.turn], 60); slow = Math.max(slow, performance.now() - t);
    expect(g.board[from]).toBe(g.turn); expect(reach(g, from).has(to)).toBe(true);
    starMove(g, from, to);
  }
  return { g, slow };
}

describe('Star Checkers', () => {
  it('has 121 holes and six points of ten, tips first', () => {
    expect(HOLES.length).toBe(121);
    expect(POINTS.every(p => p.length === 10)).toBe(true);
    expect(new Set(POINTS.flat()).size).toBe(60);
    expect(NEIGHBOURS[at(0, 0)].every(n => n >= 0)).toBe(true);
    for (const p of POINTS) expect(NEIGHBOURS[p[0]].filter(n => n >= 0).length).toBe(2);
    expect(POINTS[3][0]).toBe(at(-4, 8)); expect(POINTS[0][0]).toBe(at(4, -8));
  });
  it('jumps chain over marbles, one step goes anywhere free', () => {
    const g = newStars(2); g.board.fill(-1);
    const a = at(0, 0); g.board[a] = 0; g.board[at(1, 0)] = 1; g.board[at(3, 0)] = 1;
    const r = reach(g, a);
    expect(r.get(at(4, 0))).toEqual([a, at(2, 0), at(4, 0)]);
    expect(r.get(at(-1, 0))).toEqual([a, at(-1, 0)]);
    expect(r.has(at(1, 0))).toBe(false); expect(r.has(at(5, 0))).toBe(false); expect(r.has(a)).toBe(false);
    expect(r.size).toBe(5 + 2);
  });
  it('a full point with a stranger inside is enough', () => {
    const g = newStars(2); g.board.fill(-1);
    const goal = goalOf(g, 0); goal.forEach((i, k) => { g.board[i] = k < 2 ? 1 : 0; });
    g.board[goal[9]] = -1; const from = NEIGHBOURS[goal[9]].find(n => n >= 0 && !goal.includes(n))!; g.board[from] = 0;
    starMove(g, from, goal[9]);
    expect(across(g, 0)).toBe(8); expect(g.winner).toBe(0);
  });
  it('every game ends, with two and three players, long and short', () => {
    for (const [levels, n] of [[[1, 1], 10], [[2, 1], 6], [[1, 2, 2], 10], [[2, 2, 1], 6]] as [Level[], Marbles][]) {
      const { g } = play(levels, n, 5); expect(g.winner).not.toBeNull();
    }
  });
  it('the friends get stronger', () => {
    let a = 0, b = 0;
    for (let i = 0; i < 6; i++) { if (play([2, 1], 10, 20 + i, i % 2).g.winner === 0) a++; if (play([3, 2], 10, 40 + i, i % 2).g.winner === 0) b++; }
    console.log('2 beats 1:', a, 'of 6, 3 beats 2:', b, 'of 6');
    expect(a).toBeGreaterThanOrEqual(5); expect(b).toBeGreaterThanOrEqual(3);
  }, 60000);
});

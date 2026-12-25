import { describe, expect, it } from 'vitest';
import { apply, count, legalMoves, ponder, startBoard, type Board } from '../src/rules/checkers';
import { choose, discs, flips, isOver, newBoard, PASS, places, put, type Side } from '../src/rules/flip';
import { makeRng } from '../src/rules/rng';
import { finish } from '../src/rules/think';

describe('checkers friends', () => {
  const board = (o: Record<number, number>): Board => { const b = Array(64).fill(0); for (const k in o) b[+k] = o[k]; return b; };
  it('takes two pieces rather than one', () => {
    // 42 may take 33 and 17 in a row, or go nowhere else.
    const b = board({ 42: 1, 33: -1, 17: -1, 35: -1, 7: -1 }), m = finish(ponder(b, 1, 3, makeRng(1)))!;
    expect(m.caps.length).toBe(2);
  });
  it('does not walk into a jump', () => {
    const b = board({ 44: 1, 60: 1, 26: -1, 1: -1 }), m = finish(ponder(b, 1, 3, makeRng(3)))!, after = apply(b, m);
    expect(legalMoves(after, -1).some(x => x.caps.length)).toBe(false);
  });
  it('the strong friend beats the easy one', () => {
    let good = 0;
    for (let n = 0; n < 4; n++) {
      const rng = makeRng(50 + n); let b = startBoard(), side: 1 | -1 = n % 2 ? 1 : -1, moves = 0;
      for (; moves < 160; moves++) { const m = finish(ponder(b, side, side === 1 ? 2 : 1, rng)); if (!m) break; b = apply(b, m); side = -side as 1 | -1; }
      if (count(b, 1) > count(b, -1)) good++;
    }
    expect(good).toBeGreaterThanOrEqual(3);
  }, 30000);
});

describe('flip', () => {
  it('starts with four discs and four places', () => {
    const b = newBoard();
    expect(places(b, 1).length).toBe(4); expect(discs(b, 1)).toBe(2); expect(discs(b, -1)).toBe(2);
  });
  it('turns every trapped line over and nothing else', () => {
    const b = Array(64).fill(0); b[1] = b[2] = b[8] = b[16] = b[9] = -1; b[3] = b[24] = 1;
    expect(flips(b, 1, 0).sort((x, y) => x - y)).toEqual([1, 2, 8, 16]);
    const n = put(b, 1, 0); expect(n[9]).toBe(-1); expect(discs(n, 1)).toBe(7);
  });
  it('friends finish a game, and the strong one wins most of them', () => {
    let won = 0;
    for (let g = 0; g < 4; g++) {
      const rng = makeRng(g + 9); let b = newBoard(), side: Side = g % 2 ? 1 : -1, passes = 0;
      while (!isOver(b)) { const m = choose(b, side, side === 1 ? 2 : 1, rng); if (m === PASS) passes++; else expect(flips(b, side, m).length).toBeGreaterThan(0); b = put(b, side, m); side = -side as Side; if (passes > 60) break; }
      if (discs(b, 1) > discs(b, -1)) won++;
    }
    expect(won).toBeGreaterThanOrEqual(3);
  });
});

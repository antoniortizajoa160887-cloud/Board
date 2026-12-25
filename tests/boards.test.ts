import { describe, expect, it } from 'vitest';
import { apply, count, legalMoves, ponder, startBoard, type Board } from '../src/rules/checkers';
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

import { describe, expect, it } from 'vitest';
import { drawKeno, kenoPay, kenoReturn } from '../src/rules/keno';
import { makeRng } from '../src/rules/rng';

describe('keno', () => {
  it('draws 20 different numbers from 1 to 80', () => {
    const d = drawKeno(makeRng(4));
    expect(new Set(d).size).toBe(20);
    expect(Math.min(...d)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...d)).toBeLessThanOrEqual(80);
  });
  it('pays by the table, twice with the gold ball', () => {
    expect(kenoPay(1, 1, 5)).toBe(17);
    expect(kenoPay(8, 5, 25)).toBe(250);
    expect(kenoPay(8, 5, 25, true)).toBe(500);
    expect(kenoPay(8, 3, 25, true)).toBe(0);
  });
  for (let p = 1; p <= 10; p++) {
    it(`${p} picks returns 88–96%`, () => {
      const r = kenoReturn(p);
      expect(r).toBeGreaterThan(0.88);
      expect(r).toBeLessThan(0.96);
    });
  }
});

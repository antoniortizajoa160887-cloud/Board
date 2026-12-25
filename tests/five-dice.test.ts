import { describe, expect, it } from 'vitest';
import perfect from '../src/games/five-dice/perfect';
import { bestBox, bestKeep, botBox, botKeep, done, learn, rollDie, score, total, type Box, type Sheet } from '../src/rules/dice';
import { makeRng } from '../src/rules/rng';

learn(perfect);
const play = (seed: number, keep: (s: Sheet, d: number[], left: number) => boolean[] | null, box: (s: Sheet, d: number[]) => Box) => {
  const rng = makeRng(seed), s: Sheet = {};
  while (!done(s)) {
    let d = [1, 2, 3, 4, 5].map(() => rollDie(rng));
    for (let left = 2; left; left--) { const k = keep(s, d, left); if (!k || k.every(Boolean)) break; d = d.map((v, i) => (k[i] ? v : rollDie(rng))); }
    score(s, box(s, d), d);
  }
  return total(s);
};

describe('five dice, played well', () => {
  it('keeps what a good player keeps', () => {
    expect(bestKeep({}, [6, 6, 6, 2, 3], 2)).toEqual([true, true, true, false, false]);
    expect(bestKeep({}, [2, 3, 4, 5, 6], 2)).toBeNull();
    expect(bestBox({}, [2, 3, 4, 5, 6])).toBe('large');
    expect(bestBox({}, [4, 4, 4, 4, 4])).toBe('five');
    // With a short run in hand and the long run still open, the four in a row stay.
    const k = bestKeep({ ones: 1, twos: 6, threes: 9, chance: 20, three: 20 }, [2, 3, 4, 5, 5], 1)!;
    expect(k.filter(Boolean).length === 4 || k === null).toBe(true);
  });
  it('beats the simple player clearly', () => {
    let good = 0, plain = 0;
    const n = 150;
    for (let i = 0; i < n; i++) { good += play(i + 1, bestKeep, bestBox); plain += play(i + 1, (s, d) => botKeep(s, d), botBox); }
    expect(good / n).toBeGreaterThan(plain / n + 25);
    expect(good / n).toBeGreaterThan(228);
  });
});

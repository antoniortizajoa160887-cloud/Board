/**
 * Keno: pick 1 to 10 numbers from 1–80, the machine draws 20. Pay depends on how many of your picks are drawn.
 * The last ball is gold: when it is one of your numbers, the win counts double.
 */
import { shuffle, type Rng } from './rng';

export const KENO_MAX = 80, KENO_DRAW = 20;

/** PAYS[picks][hits] = what comes back per chip bet (stake included). */
export const KENO_PAYS: Record<number, Record<number, number>> = {
  1: { 1: 3.5 },
  2: { 2: 14 },
  3: { 2: 2, 3: 40 },
  4: { 2: 1, 3: 5, 4: 120 },
  5: { 3: 3, 4: 18, 5: 480 },
  6: { 3: 2, 4: 5, 5: 60, 6: 1400 },
  7: { 3: 1, 4: 3, 5: 18, 6: 220, 7: 4000 },
  8: { 4: 2, 5: 10, 6: 75, 7: 1000, 8: 10000 },
  9: { 4: 1, 5: 5, 6: 30, 7: 250, 8: 3000, 9: 25000 },
  10: { 5: 4, 6: 18, 7: 100, 8: 800, 9: 5000, 10: 50000 },
};

export function drawKeno(rng: Rng): number[] {
  return shuffle(Array.from({ length: KENO_MAX }, (_, i) => i + 1), rng).slice(0, KENO_DRAW);
}

export const kenoPay = (picks: number, hits: number, bet: number, gold = false) => Math.floor((KENO_PAYS[picks]?.[hits] ?? 0) * bet * (gold ? 2 : 1));

const choose = (n: number, k: number) => { let r = 1; for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1); return r; };

/** Exact chance of hitting `hits` of `picks` numbers. */
export const hitChance = (picks: number, hits: number) => (choose(KENO_DRAW, hits) * choose(KENO_MAX - KENO_DRAW, picks - hits)) / choose(KENO_MAX, picks);

/** Exact return for a pick count (1.0 = break even). With h hits the gold ball is one of them h times in 20. */
export const kenoReturn = (picks: number) => Object.entries(KENO_PAYS[picks]).reduce((a, [h, m]) => a + hitChance(picks, +h) * m * (1 + +h / KENO_DRAW), 0);

/** Random picks for "Quick pick". */
export const quickPick = (n: number, rng: Rng) => shuffle(Array.from({ length: KENO_MAX }, (_, i) => i + 1), rng).slice(0, n).sort((a, b) => a - b);

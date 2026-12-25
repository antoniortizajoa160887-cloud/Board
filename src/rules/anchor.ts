/**
 * Anchor Sevens: three reels, three rows, five lines (the rows and both diagonals). An anchor is wild
 * and doubles the win, three anchors on the middle row are the jackpot, and now and then the machine
 * lets you hold reels for one more spin. No drawing here.
 */
import { randInt, type Rng } from './rng';
import { jackpotDrops, makeStrip, windowAt } from './slots';

export type Fruit = 'cherry' | 'melon' | 'bell' | 'bar1' | 'bar2' | 'bar3' | 'seven' | 'diamond' | 'anchor';
export const FRUITS: Fruit[] = ['cherry', 'melon', 'bell', 'bar1', 'bar2', 'bar3', 'seven', 'diamond', 'anchor'];

export const FRUIT_WEIGHTS: Record<Fruit, number> = {
  cherry: 6, melon: 5, bell: 5, bar1: 5, bar2: 3, bar3: 2, seven: 2, diamond: 1, anchor: 1,
};

/** Three alike on a line, times the bet on that line. */
export const FRUIT_PAYS: Record<Exclude<Fruit, 'anchor'>, number> = {
  diamond: 150, seven: 45, bar3: 40, bar2: 20, bell: 10, bar1: 8, melon: 6, cherry: 4,
};
/** Three anchors on a line that is not the middle one. */
export const ANCHORS = 300;
/** Three bars that are not alike. */
export const ANY_BARS = 2;
/** Cherries on the first two reels only. */
export const TWO_CHERRIES = 2;

/** The five lines, as the row on each reel. */
export const FIVE_LINES: number[][] = [[1, 1, 1], [0, 0, 0], [2, 2, 2], [0, 1, 2], [2, 1, 0]];

export const DRUMS: Fruit[][] = [1, 4, 8].map(k => makeStrip(FRUIT_WEIGHTS, k));

export interface FruitWin { line: number; kind: Fruit | 'bars'; count: number; pay: number; jackpot: boolean }

const BARS = new Set<Fruit>(['bar1', 'bar2', 'bar3']);

/** What three symbols on a line pay, times the line bet. */
export function fruitPay(a: Fruit, b: Fruit, c: Fruit): { kind: Fruit | 'bars'; count: number; pay: number } | null {
  const all = [a, b, c], wild = all.filter(s => s === 'anchor').length, rest = all.filter(s => s !== 'anchor');
  const times = [1, 2, 4, 8][wild];
  if (wild === 3) return { kind: 'anchor', count: 3, pay: ANCHORS };
  if (rest.every(s => s === rest[0])) return { kind: rest[0], count: 3, pay: FRUIT_PAYS[rest[0] as Exclude<Fruit, 'anchor'>] * times };
  if (rest.every(s => BARS.has(s))) return { kind: 'bars', count: 3, pay: ANY_BARS * times };
  return a === 'cherry' && b === 'cherry' ? { kind: 'cherry', count: 2, pay: TWO_CHERRIES } : null;
}

export interface AnchorSpin { stops: number[]; grid: Fruit[][]; lines: FruitWin[]; pay: number; jackpot: boolean }

export function judgeAnchor(stops: number[], bet: number): AnchorSpin {
  const grid = stops.map((stop, r) => windowAt(DRUMS[r], stop)), lines: FruitWin[] = [];
  FIVE_LINES.forEach((rows, line) => {
    const w = fruitPay(grid[0][rows[0]], grid[1][rows[1]], grid[2][rows[2]]);
    if (!w) return;
    const jackpot = line === 0 && w.kind === 'anchor';
    lines.push({ line, kind: w.kind, count: w.count, pay: jackpot ? 0 : w.pay * bet / FIVE_LINES.length, jackpot });
  });
  return { stops, grid, lines, pay: lines.reduce((a, w) => a + w.pay, 0), jackpot: lines.some(l => l.jackpot) };
}

export function spinAnchor(rng: Rng, bet: number, held: (number | null)[] = [null, null, null]): AnchorSpin {
  const free = held.every(h => h === null);
  const stops = free && jackpotDrops(rng, bet)
    ? DRUMS.map(d => d.indexOf('anchor'))
    : DRUMS.map((d, r) => held[r] ?? randInt(rng, d.length));
  return judgeAnchor(stops, bet);
}

/** The average win, times the bet, of a spin with these reels held (null = the reel turns). */
export function holdValue(held: (number | null)[]): number {
  const spread = DRUMS.map((d, r) => held[r] === null ? d.map((_, i) => i) : [held[r] as number]);
  let sum = 0;
  for (const [line, rows] of FIVE_LINES.entries()) {
    const odds = spread.map((stops, r) => {
      const m = new Map<Fruit, number>();
      for (const s of stops) { const f = windowAt(DRUMS[r], s)[rows[r]]; m.set(f, (m.get(f) ?? 0) + 1 / stops.length); }
      return [...m];
    });
    for (const [a, p] of odds[0]) for (const [b, q] of odds[1]) for (const [c, r] of odds[2]) {
      const w = fruitPay(a, b, c);
      if (w && !(line === 0 && w.kind === 'anchor')) sum += p * q * r * w.pay;
    }
  }
  return sum / FIVE_LINES.length;
}

/** The best reels to hold after a spin, and what that is worth against holding nothing. */
export function bestHold(stops: number[]): { held: boolean[]; worth: number; open: number } {
  const open = holdValue([null, null, null]);
  let best = { held: [false, false, false], worth: open };
  for (let m = 1; m < 7; m++) {
    const held = [0, 1, 2].map(r => !!(m & (1 << r))), worth = holdValue(held.map((h, r) => h ? stops[r] : null));
    if (worth > best.worth) best = { held, worth };
  }
  return { ...best, open };
}

/** How often a spin without a win offers to hold reels. */
export const HOLD_CHANCE = 0.14;

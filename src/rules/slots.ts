/**
 * Lagoon Nights: five reels, three rows, ten lines. Three moons anywhere open free spins with double
 * wins, and the jackpot is five otter coins on the middle line. No drawing here.
 */
import { randInt, type Rng } from './rng';

export type Sym = 'pearl' | 'star' | 'shell' | 'bell' | 'bar' | 'seven' | 'wild' | 'jackpot' | 'moon';

export const SYMBOLS: Sym[] = ['pearl', 'star', 'shell', 'bell', 'bar', 'seven', 'wild', 'jackpot', 'moon'];

/** How many times each symbol sits on a reel. */
export const WEIGHTS: Record<Sym, number> = {
  pearl: 11, star: 10, shell: 9, bell: 7, bar: 5, seven: 3, wild: 2, jackpot: 1, moon: 2,
};

/** Line pays for 3, 4 and 5 in a row from the left, times the bet on that line. */
export const PAYTABLE: Record<Exclude<Sym, 'moon'>, [number, number, number]> = {
  pearl: [4, 12, 40],
  star: [5, 15, 50],
  shell: [7, 20, 80],
  bell: [12, 40, 150],
  bar: [25, 80, 300],
  seven: [45, 175, 777],
  wild: [75, 400, 2500],
  jackpot: [50, 500, 0], // five = the jackpot
};

/** Three, four or five moons anywhere: times the whole bet, and how many free spins. */
export const MOON_PAY = [0, 0, 0, 2, 10, 50];
export const MOON_SPINS = [0, 0, 0, 8, 12, 20];
/** Every win of a free spin counts this many times. */
export const FREE_TIMES = 2;

export const REELS = 5;
export const ROWS = 3;

/** The ten lines, as the row (0 top, 1 middle, 2 bottom) on each reel. */
export const LINES: number[][] = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2],
  [2, 2, 1, 0, 0],
  [1, 0, 0, 0, 1],
  [1, 2, 2, 2, 1],
  [1, 0, 1, 2, 1],
];

/** One reel with every symbol spread evenly around it, so equal ones keep their distance. */
export function makeStrip<S extends string>(weights: Record<S, number>, seed: number): S[] {
  const at: { s: S; k: number }[] = [];
  (Object.keys(weights) as S[]).forEach((s, j) => {
    const n = weights[s], shift = ((j + 1) * 0.618034 + seed * 0.414214) % 1;
    for (let i = 0; i < n; i++) at.push({ s, k: ((i + shift) / n) % 1 });
  });
  return at.sort((a, b) => a.k - b.k).map(x => x.s);
}

export const STRIPS: Sym[][] = Array.from({ length: REELS }, (_, i) => makeStrip(WEIGHTS, i * 3 + 1));

/** grid[reel][row] */
export type Grid = Sym[][];

/** What a reel shows when it stops with symbol `stop` on the middle row. */
export function windowAt<S>(strip: S[], stop: number, rows = 3): S[] {
  const n = strip.length, up = Math.floor(rows / 2);
  return Array.from({ length: rows }, (_, r) => strip[(((stop - up + r) % n) + n) % n]);
}

export const gridAt = (stops: number[]): Grid => stops.map((stop, r) => windowAt(STRIPS[r], stop));

export interface LineWin { line: number; sym: Sym; count: number; pay: number; jackpot: boolean }

/** Best win on one line. A wild stands for any symbol but the moon and the otter coin. */
export function lineWin(syms: Sym[], lineBet: number, line: number): LineWin | null {
  let best: LineWin | null = null;
  const consider = (sym: Exclude<Sym, 'moon'>, count: number) => {
    if (count < 3 || best?.jackpot) return;
    const jackpot = sym === 'jackpot' && count === 5;
    const pay = jackpot ? 0 : PAYTABLE[sym][count - 3] * lineBet;
    if (!best || jackpot || pay > best.pay) best = { line, sym, count, pay, jackpot };
  };
  const run = (ok: (s: Sym) => boolean) => { let n = 0; while (n < syms.length && ok(syms[n])) n++; return n; };
  consider('jackpot', run(s => s === 'jackpot'));
  const wilds = run(s => s === 'wild');
  consider('wild', wilds);
  for (const sym of SYMBOLS) {
    if (sym === 'wild' || sym === 'jackpot' || sym === 'moon') continue;
    const n = run(s => s === sym || s === 'wild');
    if (n > wilds) consider(sym, n);
  }
  return best;
}

export function evaluateGrid(grid: Grid, lineBet: number): LineWin[] {
  const wins: LineWin[] = [];
  LINES.forEach((rows, i) => {
    const w = lineWin(rows.map((row, reel) => grid[reel][row]), lineBet, i);
    if (w) wins.push(w);
  });
  return wins;
}

export interface NightSpin {
  stops: number[];
  grid: Grid;
  lines: LineWin[];
  /** Where the moons lie, as [reel, row]. */
  moons: [number, number][];
  /** Chips won, the jackpot left out. */
  pay: number;
  /** Free spins won. */
  free: number;
  jackpot: boolean;
}

/** What a stop of all reels is worth. `times` is 2 in the free spins. */
export function judge(stops: number[], bet: number, times = 1): NightSpin {
  const grid = gridAt(stops), lines = evaluateGrid(grid, bet / LINES.length).map(w => ({ ...w, pay: w.pay * times }));
  const moons: [number, number][] = [];
  grid.forEach((col, r) => col.forEach((s, row) => { if (s === 'moon') moons.push([r, row]); }));
  return {
    stops, grid, lines, moons,
    pay: lines.reduce((a, w) => a + w.pay, 0) + MOON_PAY[moons.length] * bet * times,
    free: MOON_SPINS[moons.length],
    jackpot: lines.some(w => w.jackpot),
  };
}

/** The jackpot starts here and grows by a share of every bet, on all the machines that show it, until someone wins it. */
export const JACKPOT_SEED = 25000;
export const JACKPOT_SHARE = 0.02;
/** Chance of the jackpot per chip bet: a bigger bet has a better chance, so no bet is a worse deal than another. */
export const JACKPOT_ODDS = 1.2e-6;
export const jackpotDrops = (rng: Rng, bet: number) => rng() < Math.min(0.04, bet * JACKPOT_ODDS);

export function spin(rng: Rng, bet: number, times = 1): NightSpin {
  const stops = jackpotDrops(rng, bet) ? STRIPS.map(s => s.indexOf('jackpot')) : STRIPS.map(s => randInt(rng, s.length));
  return judge(stops, bet, times);
}

/**
 * Coral Cascade: five columns of six. Eight or more alike anywhere pay, the winners turn into bubbles
 * and what lies above falls into the gaps, again and again. Pearl orbs multiply everything won in the
 * drop, and four chests open free spins. No drawing here.
 */
import type { Rng } from './rng';

export type Sea = 'drop' | 'shell' | 'star' | 'jelly' | 'crystal' | 'turtle' | 'horse' | 'orb' | 'chest';
export const SEA: Sea[] = ['drop', 'shell', 'star', 'jelly', 'crystal', 'turtle', 'horse', 'orb', 'chest'];
export const COLS = 5, HIGH = 6;

/** How often each one falls: the orbs come more often in the free spins, the chests less. */
export const SEA_WEIGHTS: Record<Sea, number> = {
  drop: 17, shell: 16.5, star: 16, jelly: 15, crystal: 14, turtle: 13, horse: 11.5, orb: 0.8, chest: 2.7,
};
const FREE_WEIGHTS: Record<Sea, number> = { ...SEA_WEIGHTS, orb: 2.2, chest: 1.7 };

export type Paying = Exclude<Sea, 'orb' | 'chest'>;
/** Pays for 8–9, 10–11 and 12 or more, times the bet. */
export const SEA_PAYS: Record<Paying, [number, number, number]> = {
  horse: [1.5, 6, 25],
  turtle: [0.8, 3, 12],
  crystal: [0.5, 1.6, 6],
  jelly: [0.4, 1.2, 4],
  star: [0.3, 0.8, 3],
  shell: [0.25, 0.6, 2.5],
  drop: [0.2, 0.5, 2],
};
/** Bets are multiples of this, so every win is a whole number of chips. */
export const REEF_STEP = 20;
export const NEED = 8;
export const tierOf = (n: number) => n >= 12 ? 2 : n >= 10 ? 1 : 0;

/** Multipliers an orb can hold, and how often. */
export const ORBS: [number, number][] = [[2, 50], [3, 25], [4, 10], [5, 8], [8, 4], [10, 2], [25, 1]];

export const CHEST_SPINS = [0, 0, 0, 0, 8, 10, 15];
export const CHEST_PAY = [0, 0, 0, 0, 2, 5, 50];

export interface Cell { sea: Sea; id: number; times?: number }
/** grid[column][row], row 0 on top. */
export type Reef = Cell[][];

export interface Group { sea: Paying; cells: [number, number][]; pay: number }
export interface Step { reef: Reef; groups: Group[] }
export interface ReefSpin {
  /** Every state of the reef: the last one has no winning groups. */
  steps: Step[];
  /** The orbs that lie on the reef at the end, with their places. */
  orbs: { at: [number, number]; times: number }[];
  chests: [number, number][];
  /** Won before the orbs, times the bet. */
  base: number;
  times: number;
  pay: number;
  free: number;
}

function pick<T>(rng: Rng, list: [T, number][]): T {
  let k = rng() * list.reduce((a, x) => a + x[1], 0);
  for (const [v, w] of list) if ((k -= w) < 0) return v;
  return list[0][0];
}

const bag = (w: Record<Sea, number>) => SEA.map(s => [s, w[s]] as [Sea, number]);
const BAG = bag(SEA_WEIGHTS), FREE_BAG = bag(FREE_WEIGHTS);

/** `kept` is the total the orbs of earlier free spins have added up to. */
export function spinReef(rng: Rng, bet: number, kept: number | null = null): ReefSpin {
  let next = 0, base = 0;
  const cell = (): Cell => {
    const sea = pick(rng, kept === null ? BAG : FREE_BAG);
    return { sea, id: next++, ...(sea === 'orb' ? { times: pick(rng, ORBS) } : {}) };
  };
  let reef: Reef = Array.from({ length: COLS }, () => Array.from({ length: HIGH }, cell));
  const steps: Step[] = [];
  for (let guard = 0; guard < 60; guard++) {
    const at = new Map<Sea, [number, number][]>();
    reef.forEach((col, c) => col.forEach((x, r) => at.set(x.sea, [...(at.get(x.sea) ?? []), [c, r]])));
    const groups: Group[] = [];
    for (const [sea, cells] of at) {
      if (sea === 'orb' || sea === 'chest' || cells.length < NEED) continue;
      groups.push({ sea, cells, pay: Math.round(SEA_PAYS[sea][tierOf(cells.length)] * bet) });
    }
    steps.push({ reef, groups });
    if (!groups.length) break;
    base += groups.reduce((a, g) => a + g.pay, 0);
    const gone = new Set(groups.flatMap(g => g.cells.map(([c, r]) => c * HIGH + r)));
    reef = reef.map((col, c) => {
      const left = col.filter((_, r) => !gone.has(c * HIGH + r));
      return [...Array.from({ length: HIGH - left.length }, cell), ...left];
    });
  }
  const orbs: ReefSpin['orbs'] = [], chests: ReefSpin['chests'] = [];
  reef.forEach((col, c) => col.forEach((x, r) => {
    if (x.sea === 'orb') orbs.push({ at: [c, r], times: x.times! });
    if (x.sea === 'chest') chests.push([c, r]);
  }));
  const own = orbs.reduce((a, o) => a + o.times, 0), n = Math.min(6, chests.length);
  // In the free spins the orbs add up from spin to spin, but only count when the reef pays.
  const times = base > 0 ? Math.max(1, kept === null ? own : own ? kept + own : 1) : 1;
  return { steps, orbs, chests, base, times, pay: base * times + CHEST_PAY[n] * bet, free: CHEST_SPINS[n] };
}

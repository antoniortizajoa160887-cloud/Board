/** Pearl Diver: go deeper for more pearls, or bring them home before the puffer comes. First to 100 wins. */
import type { Rng } from './rng';

export const GOAL = 100;
/** Gold clams wait at these numbers of pearls in the net, and add some more. */
export const CLAMS = [20, 40, 60], CLAM = 5;

export interface Dive { banked: number[]; net: number; turn: number; winner: number | null; dives: number[] }
export type Catch = { kind: 'puffer'; all: boolean } | { kind: 'pearls'; n: number; double: boolean; clams: number[] };

export const newDive = (players: number): Dive => ({ banked: Array(players).fill(0), net: 0, turn: 0, winner: null, dives: Array(players).fill(0) });
const pass = (g: Dive) => { g.net = 0; g.dives[g.turn]++; g.turn = (g.turn + 1) % g.banked.length; };

/** One throw for the diver. Any 1 brings the puffer; two 1s together also empty the chest; doubles count twice. */
export function dive(g: Dive, dice: number[]): Catch {
  if (dice.includes(1)) {
    const all = dice.length === 2 && dice[0] + dice[1] === 2;
    if (all) g.banked[g.turn] = 0;
    pass(g);
    return { kind: 'puffer', all };
  }
  const double = dice.length === 2 && dice[0] === dice[1], n = dice.reduce((a, v) => a + v, 0) * (double ? 2 : 1), clams: number[] = [];
  for (let i = 0; i < n; i++) if (CLAMS.includes(++g.net)) { clams.push(g.net); g.net += CLAM; }
  return { kind: 'pearls', n, double, clams };
}
/** The net holds enough to win. */
export const enough = (g: Dive) => g.banked[g.turn] + g.net >= GOAL;
export function comeUp(g: Dive) {
  g.banked[g.turn] += g.net;
  if (g.banked[g.turn] >= GOAL) { g.winner = g.turn; g.dives[g.turn]++; g.net = 0; return; }
  pass(g);
}

/** Perfect play, worked out beforehand: from how many pearls on one comes up. Rows: my chest 0, 10 … 90; across: the other's; 0 = go for the win. */
const BEST = ['21.23.25.25.40.40.41.49.49.0 20.20.20.20.25.40.40.41.41.0 24.24.24.23.26.26.25.35.0.0 20.20.20.22.21.22.22.40.0.0 22.22.29.27.26.26.28.0.0.0 22.22.21.20.20.21.0.0.0.0 14.14.13.12.12.0.0.0.0.0 16.20.0.0.0.0.0.0.0.0 0.0.0.0.0.0.0.0.0.0 0.0.0.0.0.0.0.0.0.0', '40.40.40.40.40.40.40.44.44.0 25.25.25.25.25.25.25.40.0.0 25.25.27.27.27.32.35.0.0.0 20.20.20.20.20.40.0.0.0.0 26.26.23.26.26.0.0.0.0.0 20.20.20.0.0.0.0.0.0.0 13.12.21.0.0.0.0.0.0.0 20.0.0.0.0.0.0.0.0.0 0.0.0.0.0.0.0.0.0.0 0.0.0.0.0.0.0.0.0.0'].map(t => t.split(' ').map(r => r.split('.').map(Number)));
/** What a good player does. */
export function wise(g: Dive, dice = 1): boolean {
  if (enough(g)) return true;
  if (g.banked.length === 1) return g.net >= (dice === 2 ? 25 : 20);
  const at = (n: number) => Math.min(9, Math.round(n / 10)), from = BEST[dice - 1][at(g.banked[g.turn])][at(g.banked[1 - g.turn])];
  return from > 0 && g.net >= from;
}
export type Style = 'coral' | 'ollie' | 'pip';
/** Whether the computer comes up now: Coral gets scared early, Ollie is steady, Pip knows the best moment. `nerve` is a number from 0 to 1 that stays the same for one dive. */
export function comesUp(g: Dive, style: Style, nerve: number, dice = 1): boolean {
  if (enough(g)) return true;
  if (style === 'pip') return wise(g, dice);
  return g.net >= (style === 'ollie' ? 16 + Math.round(nerve * 6) : 8 + Math.round(nerve * 7));
}
export const throwDice = (rng: Rng, n: number) => Array.from({ length: n }, () => 1 + Math.floor(rng() * 6));

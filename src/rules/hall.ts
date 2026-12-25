/**
 * The engine behind every game where somebody calls balls or cards and a table of friends covers them:
 * Bingo, Poker Bingo and Picture Bingo. Everybody pays into a few pots. The first board to finish a
 * pot's pattern takes that pot, and players who finish on the same call split it. The last pot of the
 * list ends the calling.
 */
import { shuffle, type Rng } from './rng';

/** What is printed on a board, cell by cell. An empty string is a free cell. */
export type Board = readonly string[];

/** A pot and the patterns that win it, as lists of cells. */
export interface Pot { id: string; wins: readonly (readonly number[])[] }

export type Called = ReadonlySet<string>;
/** Who won which pot: seat numbers, more than one when they split it. */
export type Winners = Record<string, number[]>;
export interface Call { id: string; won: Winners }
export interface Round { calls: Call[]; winners: Winners }

const count = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Rows, columns and the two long diagonals of a square board. */
export const lines = (n: number): number[][] => [
  ...count(n).map(r => count(n).map(c => r * n + c)),
  ...count(n).map(c => count(n).map(r => r * n + c)),
  count(n).map(i => i * (n + 1)),
  count(n).map(i => (i + 1) * (n - 1)),
];
export const corners = (n: number) => [0, n - 1, n * (n - 1), n * n - 1];
export const whole = (n: number) => count(n * n);

const open = (board: Board, cell: number, called: Called) => board[cell] !== '' && !called.has(board[cell]);

/** How many cells the board still needs for the pot, on its best pattern. 0 means it is done. */
export function missing(board: Board, pot: Pot, called: Called): number {
  let least = Infinity;
  for (const win of pot.wins) {
    let left = 0;
    for (const cell of win) if (open(board, cell, called)) left++;
    if (left < least) least = left;
  }
  return least;
}

/** The finished patterns of a pot on this board. */
export const finished = (board: Board, pot: Pot, called: Called) => pot.wins.filter(win => win.every(cell => !open(board, cell, called)));

/** Plays the calling to its end. `seats` holds each player's boards; the screen replays the calls. */
export function callAll(deck: readonly string[], pots: readonly Pot[], seats: readonly (readonly Board[])[]): Round {
  const called = new Set<string>();
  const winners: Winners = Object.fromEntries(pots.map(p => [p.id, []]));
  const calls: Call[] = [];
  const last = pots[pots.length - 1].id;
  for (const id of deck) {
    called.add(id);
    const won: Winners = {};
    for (const pot of pots) {
      if (winners[pot.id].length) continue;
      const who = count(seats.length).filter(s => seats[s].some(b => missing(b, pot, called) === 0));
      if (who.length) winners[pot.id] = won[pot.id] = who;
    }
    calls.push({ id, won });
    if (winners[last].length) break;
  }
  return { calls, winners };
}

/** Splits an amount between winners; the odd chips go to the first of them. */
export function split(amount: number, winners: readonly number[], pay: number[]) {
  winners.forEach((s, k) => { pay[s] += Math.floor(amount / winners.length) + (k ? 0 : amount % winners.length); });
}

/** What every seat takes home when each pot holds `size` chips. */
export function payouts(winners: Winners, size: number, seats: number): number[] {
  const pay = Array.from({ length: seats }, () => 0);
  for (const id in winners) split(size, winners[id], pay);
  return pay;
}

/** Everything in the game once, in a random order. */
export const deckOf = (ids: readonly string[], rng: Rng) => shuffle([...ids], rng);

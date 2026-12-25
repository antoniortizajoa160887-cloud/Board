/**
 * Bingo with 75 balls and friends at the table. Three pots:
 *   Line      first to cover a whole row, column or diagonal
 *   Corners   first to cover the four corners
 *   Full      first to cover a whole card; this ends the game
 */
import { corners, lines, whole, type Board, type Pot } from './hall';
import { shuffle, type Rng } from './rng';

export const BALLS = 75;
export const LETTERS = 'BINGO';
/** The column a ball belongs to, 0-4: B 1-15, I 16-30, N 31-45, G 46-60, O 61-75. */
export const columnOf = (n: number) => Math.floor((n - 1) / 15);
export const letterOf = (n: number) => LETTERS[columnOf(n)];

/** The name of a ball on a card and back to its number. */
export const ball = (n: number) => `n${n}`;
export const numberOf = (id: string) => Number(id.slice(1));
export const ALL_BALLS = Array.from({ length: BALLS }, (_, i) => ball(i + 1));

export const POTS: Pot[] = [
  { id: 'five', wins: lines(5) },
  { id: 'corners', wins: [corners(5)] },
  { id: 'full', wins: [whole(5)] },
];

/** A new card: five numbers in each column, the middle is free. */
export function makeCard(rng: Rng): Board {
  const cols = [0, 1, 2, 3, 4].map(c => shuffle(Array.from({ length: 15 }, (_, i) => c * 15 + i + 1), rng).slice(0, 5));
  return Array.from({ length: 25 }, (_, i) => (i === 12 ? '' : ball(cols[i % 5][Math.floor(i / 5)])));
}

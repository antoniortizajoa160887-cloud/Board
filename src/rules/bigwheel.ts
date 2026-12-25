/** The Lagoon Wheel: 24 sectors, bets on the number that stops at the top. No drawing here. */
import { randInt, type Rng } from './rng';

/** What one chip on this sector wins, plus the chip itself. 'again' pays nothing and doubles the next stop. */
export type Sector = 1 | 2 | 6 | 10 | 20 | 'again';
export const PAYS: Exclude<Sector, 'again'>[] = [1, 2, 6, 10, 20];

/** Clockwise from the top. */
export const RIM: Sector[] = [
  20, 1, 2, 1, 6, 1, 2, 10, 1, 2, 1, 6, 'again', 1, 2, 1, 6, 2, 1, 10, 1, 2, 1, 2,
];

export interface Landing { sector: number; value: Sector; times: number }

/** One spin with everything it leads to: after "again" the wheel turns once more for double. */
export function turnWheel(rng: Rng): Landing[] {
  const out: Landing[] = [];
  let times = 1;
  for (let i = 0; i < 6; i++) {
    const sector = randInt(rng, RIM.length), value = RIM[sector];
    out.push({ sector, value, times });
    if (value !== 'again') break;
    times *= 2;
  }
  return out;
}

/** Profit of a bet on `on` when the wheel ended at `end`; null = lost. */
export const wheelProfit = (on: number, bet: number, end: Landing) =>
  end.value === on ? bet * on * end.times : null;

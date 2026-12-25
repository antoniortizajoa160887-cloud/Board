/**
 * Craps. Line bets: Pass, Don't Pass (12 is a push) and odds behind the pass at the true price.
 * One roll: Field (2 and 12 pay double), Any Seven (4 to 1), Any Craps (7 to 1).
 * Place bets on a number win every time it comes and stay down; a 7 takes them. They rest while there is no point.
 * Hardways win when the number comes as a double, before it comes any other way or a 7.
 */
export type CrapsBet = 'pass' | 'dontPass' | 'odds' | 'field' | 'any7' | 'anyCraps';
export type PlaceBet = 'place4' | 'place5' | 'place6' | 'place8' | 'place9' | 'place10';
export type HardBet = 'hard4' | 'hard6' | 'hard8' | 'hard10';
export type DiceBet = CrapsBet | PlaceBet | HardBet;

export interface CrapsState { point: number | null; bets: Partial<Record<DiceBet, number>> }
export type RollMessage = 'natural' | 'craps' | 'point' | 'hit' | 'seven-out' | 'roll';
export interface RollResult { returned: Partial<Record<DiceBet, number>>; lost: DiceBet[]; newPoint: number | null; message: RollMessage }

export const POINTS = [4, 5, 6, 8, 9, 10];
export const isPoint = (n: number) => POINTS.includes(n);

/** True odds on a point: 4/10 pay 2 to 1, 5/9 pay 3 to 2, 6/8 pay 6 to 5. Returns the winnings (not the stake). */
export function oddsWin(point: number, amount: number): number {
  if (point === 4 || point === 10) return amount * 2;
  if (point === 5 || point === 9) return Math.floor(amount * 3 / 2);
  return Math.floor(amount * 6 / 5);
}
/** What a place bet wins: 9 to 5 on 4/10, 7 to 5 on 5/9, 7 to 6 on 6/8. */
export function placeWin(n: number, amount: number): number {
  const [a, b] = n === 4 || n === 10 ? [9, 5] : n === 5 || n === 9 ? [7, 5] : [7, 6];
  return Math.floor((amount * a) / b);
}
export const hardOdds = (n: number) => (n === 4 || n === 10 ? 7 : 9);

/** What one roll does to a bet: a profit (0 = it comes back), null = lost, undefined = it stays, `pays` = it wins and stays. */
export type DiceFate = number | null | undefined | { pays: number };

export function diceFate(bet: DiceBet, amount: number, point: number | null, d1: number, d2: number): DiceFate {
  const sum = d1 + d2;
  switch (bet) {
    case 'field': return sum === 2 || sum === 12 ? amount * 2 : [3, 4, 9, 10, 11].includes(sum) ? amount : null;
    case 'any7': return sum === 7 ? amount * 4 : null;
    case 'anyCraps': return sum === 2 || sum === 3 || sum === 12 ? amount * 7 : null;
    case 'pass':
      if (point === null) return sum === 7 || sum === 11 ? amount : [2, 3, 12].includes(sum) ? null : undefined;
      return sum === point ? amount : sum === 7 ? null : undefined;
    case 'dontPass':
      if (point === null) return sum === 7 || sum === 11 ? null : sum === 12 ? 0 : sum < 4 ? amount : undefined;
      return sum === point ? null : sum === 7 ? amount : undefined;
    case 'odds': return point === null ? 0 : sum === point ? oddsWin(point, amount) : sum === 7 ? null : undefined;
  }
  const n = Number(bet.replace(/\D/g, ''));
  if (bet.startsWith('place')) return point === null ? undefined : sum === n ? { pays: placeWin(n, amount) } : sum === 7 ? null : undefined;
  return sum === n ? (d1 === d2 ? amount * hardOdds(n) : null) : sum === 7 ? null : undefined;
}

/** What a roll means for the line, and the point after it. */
export function rollMeans(point: number | null, sum: number): { point: number | null; message: RollMessage } {
  if (point === null) return sum === 7 || sum === 11 ? { point, message: 'natural' } : isPoint(sum) ? { point: sum, message: 'point' } : { point, message: 'craps' };
  return sum === point ? { point: null, message: 'hit' } : sum === 7 ? { point: null, message: 'seven-out' } : { point, message: 'roll' };
}

/** Settles one roll. Bets that stay on the table keep their chips in state.bets; settled ones are removed. */
export function roll(state: CrapsState, d1: number, d2: number): RollResult {
  const returned: RollResult['returned'] = {}, lost: DiceBet[] = [];
  for (const [b, amount] of Object.entries(state.bets) as [DiceBet, number][]) {
    const f = diceFate(b, amount, state.point, d1, d2);
    if (f === undefined) continue;
    if (f === null) { lost.push(b); delete state.bets[b]; }
    else if (typeof f === 'object') returned[b] = f.pays;
    else { returned[b] = amount + f; delete state.bets[b]; }
  }
  const { point, message } = rollMeans(state.point, d1 + d2);
  state.point = point;
  return { returned, lost, newPoint: point, message };
}

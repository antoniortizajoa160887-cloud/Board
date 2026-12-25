/**
 * Turtle Race: two to four players bring their turtles once around the lagoon and into the pearl shell.
 *
 *   - 40 stones lie in a ring. Everyone starts from a stone of their own, runs all the way round, turns in at
 *     their gate and climbs three more stones to the shell. Too many steps are fine there.
 *   - Two dice a turn, and each one moves one turtle. A 5 or a 6 also brings a turtle from the beach to the start.
 *   - Landing on a lone rival sends it back to its beach. Two turtles of one colour on a stone make a tower:
 *     nobody else can stop there. On start stones and lily pads everybody is safe.
 *   - A turtle that stops on a whirl rides the current four stones on.
 *   - Sending a rival home and reaching the shell both give ten steps more.
 *   - Doubles roll again, but only twice in a row.
 */
import type { Rng } from './rng';

export const RING = 40, QUARTER = 10, LANE = 3, GOAL = RING + LANE, NEST = -1, RIDE = 4, BONUS = 10;

/** The stone of the ring (0–39) under a turtle that has made `rel` steps, or −1 on the beach, in the lane or at home. */
export const stoneOf = (seat: number, rel: number) => (rel >= 0 && rel < RING ? (seat * QUARTER + 1 + rel) % RING : -1);
export const isStart = (stone: number) => stone % QUARTER === 1;
export const isPad = (stone: number) => stone % QUARTER === 6;
export const isSafe = (stone: number) => isStart(stone) || isPad(stone);
export const isWhirl = (stone: number) => stone % QUARTER === 3;

export interface Race {
  /** The corner (0–3) of every player. */
  seats: number[];
  /** Steps made by every turtle of every player. */
  at: number[][];
  turn: number;
  /** What is still to be used: dice, and tens for a rival sent home or a turtle at home. */
  dice: number[];
  rolled: [number, number] | null;
  doubles: number;
  winner: number | null;
}
export interface Step { turtle: number; die: number; to: number; /** Where the current takes it, or the same place. */ end: number; hits: [number, number] | null }

export const newRace = (players: number, herd = 3): Race => {
  const seats = players === 2 ? [0, 2] : players === 3 ? [0, 1, 2] : [0, 1, 2, 3];
  return { seats, at: seats.map(() => Array.from({ length: herd }, (_, i) => (i ? NEST : 0))), turn: 0, dice: [], rolled: null, doubles: 0, winner: null };
};
export const copyRace = (g: Race): Race => ({ ...g, at: g.at.map(a => a.slice()), dice: g.dice.slice() });
export const atHome = (g: Race, p: number) => g.at[p].filter(r => r === GOAL).length;

export function roll(g: Race, rng: Rng): [number, number] {
  const r: [number, number] = [1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6)];
  g.rolled = r; g.dice = [...r]; g.doubles = r[0] === r[1] ? g.doubles + 1 : 0;
  return r;
}

/** Every turtle on a stone of the ring, as [player, turtle]. */
export const on = (g: Race, stone: number): [number, number][] => g.at.flatMap((a, p) => a.flatMap((r, t) => (stone >= 0 && stoneOf(g.seats[p], r) === stone ? [[p, t] as [number, number]] : [])));

/** What the player whose turn it is can do: one entry for every die value and every place a turtle of theirs stands on. */
export function moves(g: Race): Step[] {
  if (g.winner !== null) return [];
  const p = g.turn, seat = g.seats[p], out: Step[] = [], seen = new Set<string>();
  g.dice.forEach((d, die) => g.at[p].forEach((rel, turtle) => {
    if (rel === GOAL || seen.has(`${d}/${rel}`)) return;
    seen.add(`${d}/${rel}`);
    if (rel === NEST) { if (d === 5 || d === 6) out.push({ turtle, die, to: 0, end: 0, hits: null }); return; }
    const to = Math.min(GOAL, rel + d), end = isWhirl(stoneOf(seat, to)) ? to + RIDE : to, stone = stoneOf(seat, end);
    const there = stone >= 0 && !isSafe(stone) ? on(g, stone).filter(([q]) => q !== p) : [];
    if (there.length < 2) out.push({ turtle, die, to, end, hits: there[0] ?? null });
  }));
  return out;
}

export function apply(g: Race, s: Step): { home: boolean; bonus: boolean } {
  const p = g.turn, mine = g.at[p], home = s.end === GOAL;
  mine[s.turtle] = s.end;
  g.dice.splice(s.die, 1);
  if (s.hits) g.at[s.hits[0]][s.hits[1]] = NEST;
  if (mine.every(r => r === GOAL)) { g.winner = p; g.dice = []; return { home, bonus: false }; }
  const bonus = home || !!s.hits;
  if (bonus) g.dice.push(BONUS);
  return { home, bonus };
}

/** Ends the turn. Says whether the same player rolls again. */
export function endTurn(g: Race): boolean {
  const again = g.winner === null && !!g.rolled && g.rolled[0] === g.rolled[1] && g.doubles < 3;
  g.dice = []; g.rolled = null;
  if (!again) { g.turn = (g.turn + 1) % g.seats.length; g.doubles = 0; }
  return again;
}

/** The chance (of 36) that a turtle this many stones behind lands here with its next roll. */
const REACH = [0, 11, 12, 13, 14, 15, 16, 6, 5, 4, 3, 2, 1];

/** How a player stands: steps made, less what may be lost, less what the others have. */
export function worth(g: Race, p: number, care = 1): number {
  let v = 0;
  g.at.forEach((a, q) => {
    const k = q === p ? 1 : -0.55 / (g.seats.length - 1);
    for (const r of a) {
      v += k * (r === NEST ? -7 : r === GOAL ? GOAL + 9 : r + (r >= RING ? 5 : 0));
      const stone = stoneOf(g.seats[q], r);
      if (q !== p || stone < 0 || isSafe(stone) || on(g, stone).length > 1) continue;
      let safe = 1;
      g.at.forEach((b, o) => { if (o !== p) for (const s of b) {
        const from = stoneOf(g.seats[o], s); if (from < 0) continue;
        const gap = (stone - from + RING) % RING; if (s + gap >= RING) continue;
        safe *= 1 - (REACH[gap] ?? 0) / 36;
        if (stone % QUARTER === 7) safe *= 1 - (REACH[gap - RIDE] ?? 0) / 36;
      } });
      v -= care * (1 - safe) * (r + 12);
    }
  });
  return v;
}

/** The first step of the best way to use everything on the table. */
function best(g: Race, p: number, care: number, depth = 5): { v: number; step: Step | null } {
  let top = { v: -Infinity, step: null as Step | null };
  const list = depth ? moves(g) : [];
  for (const s of list) {
    const n = copyRace(g); apply(n, s);
    const v = n.winner === p ? 1e6 : best(n, p, care, depth - 1).v;
    if (v > top.v) top = { v, step: s };
  }
  return list.length ? top : { v: worth(g, p, care), step: null };
}

/** The computer's next step: 1 follows its nose, 2 looks at one die at a time, 3 plans the whole roll. */
export function think(g: Race, level: 1 | 2 | 3, rng: Rng): Step | null {
  const list = moves(g);
  if (!list.length) return null;
  if (level === 3) return best(g, g.turn, 1).step;
  const at = g.at[g.turn], score = (s: Step) => {
    if (level === 1) return rng() * 10 + (s.end === GOAL ? 4 : 0) + (s.hits ? 2 : 0) + at[s.turtle] * 0.12;
    const n = copyRace(g); apply(n, s); return worth(n, g.turn, 0.5) + rng() * 5;
  };
  return list.map(s => [score(s), s] as const).reduce((a, b) => (b[0] > a[0] ? b : a))[1];
}

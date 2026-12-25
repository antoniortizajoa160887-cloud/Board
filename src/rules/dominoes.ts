/**
 * Dominoes with a double-six set (28 tiles) for 2 to 4 players, 7 tiles each.
 *   draw   whoever has nothing that fits takes tiles from the pile until one does
 *   block  whoever has nothing that fits passes
 *   fives  like draw, and a tile scores at once when the two free ends add up to 5, 10, 15 …
 * The first empty hand wins the round and gets the dots left in the other hands.
 * When nobody can go on, the hand with the fewest dots wins; two equal ones share it and nobody scores.
 */
import { shuffle, type Rng } from './rng';

export type Tile = [number, number];
export type DomMode = 'draw' | 'block' | 'fives';

export interface DomGame {
  mode: DomMode;
  hands: Tile[][];
  yard: Tile[];
  /** The line on the table from left to right; ends that touch are equal. */
  line: Tile[];
  /** Where in the line the first tile of the round lies. */
  start: number;
  turn: number;
  passes: number;
  winner: number | null;
  /** The round is over without a winner. */
  tied: boolean;
  blocked: boolean;
  /** The tile that has to open the round: the highest double. */
  opener: Tile | null;
  /** One bit for every number a player had nothing for when they passed. */
  lacks: number[];
}

export const fullSet = (): Tile[] => {
  const out: Tile[] = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) out.push([a, b]);
  return out;
};

export const pips = (t: Tile) => t[0] + t[1];
export const handPips = (h: readonly Tile[]) => h.reduce((s, t) => s + pips(t), 0);
export const isDouble = (t: Tile) => t[0] === t[1];
export const sameTile = (a: Tile, b: Tile) => (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0]);
export const over = (g: DomGame) => g.winner !== null || g.tied;

/** The numbers at the two free ends. */
export const ends = (g: Pick<DomGame, 'line'>): [number, number] | null => (g.line.length ? [g.line[0][0], g.line[g.line.length - 1][1]] : null);

/** What the free ends add up to; a double lies across and counts with both halves. */
export function endSum(line: readonly Tile[]) {
  if (!line.length) return 0;
  const a = line[0], b = line[line.length - 1];
  return line.length === 1 ? pips(a) : (isDouble(a) ? 2 : 1) * a[0] + (isDouble(b) ? 2 : 1) * b[1];
}
export const fives = (sum: number) => (sum > 0 && sum % 5 === 0 ? sum : 0);

/** Without `first` the highest double opens (or the heaviest tile); later rounds start with last round's winner. */
export function newDomGame(rng: Rng, players: number, mode: DomMode, first = -1): DomGame {
  const set = shuffle(fullSet(), rng);
  const hands = Array.from({ length: players }, (_, i) => set.slice(i * 7, i * 7 + 7));
  let turn = first, opener: Tile | null = null;
  if (first < 0) {
    let best = -1;
    hands.forEach((h, i) => h.forEach(t => { const v = (isDouble(t) ? 100 : 0) + pips(t); if (v > best) { best = v; turn = i; opener = t; } }));
  }
  return { mode, hands, yard: set.slice(players * 7), line: [], start: 0, turn, passes: 0, winner: null, tied: false, blocked: false, opener, lacks: hands.map(() => 0) };
}

export interface DomMove { tile: number; side: 'L' | 'R' }

/** Every way the player can put down a tile. */
export function domMoves(g: DomGame, p: number): DomMove[] {
  const e = ends(g), out: DomMove[] = [];
  g.hands[p].forEach((t, tile) => {
    if (!e) { if (!g.opener || sameTile(t, g.opener)) out.push({ tile, side: 'R' }); return; }
    const l = t.includes(e[0]), r = t.includes(e[1]);
    if (l) out.push({ tile, side: 'L' });
    if (r && !(l && e[0] === e[1])) out.push({ tile, side: 'R' });
  });
  return out;
}

/** The line with this tile added. */
export function withTile(line: readonly Tile[], t: Tile, side: 'L' | 'R'): Tile[] {
  if (!line.length) return [t];
  const e = side === 'L' ? line[0][0] : line[line.length - 1][1], back: Tile = [t[1], t[0]];
  return side === 'L' ? [t[1] === e ? t : back, ...line] : [...line, t[0] === e ? t : back];
}

function next(g: DomGame) { g.turn = (g.turn + 1) % g.hands.length; }

/** Puts a tile down and returns what it scores right away. */
export function domPlay(g: DomGame, m: DomMove): number {
  const t = g.hands[g.turn].splice(m.tile, 1)[0], first = !g.line.length;
  g.line = withTile(g.line, t, m.side);
  if (!first && m.side === 'L') g.start++;
  g.passes = 0; g.opener = null;
  const gain = g.mode === 'fives' ? fives(endSum(g.line)) : 0;
  if (!g.hands[g.turn].length) g.winner = g.turn; else next(g);
  return gain;
}

/** Takes one tile from the pile; false when there is none to take. */
export function domDraw(g: DomGame): boolean {
  if (g.mode === 'block' || !g.yard.length) return false;
  g.hands[g.turn].push(g.yard.pop()!);
  g.lacks[g.turn] = 0;
  return true;
}

export function domPass(g: DomGame) {
  const e = ends(g);
  if (e) g.lacks[g.turn] |= (1 << e[0]) | (1 << e[1]);
  if (++g.passes < g.hands.length) { next(g); return; }
  g.blocked = true;
  const totals = g.hands.map(handPips), low = Math.min(...totals), best = totals.flatMap((t, i) => (t === low ? [i] : []));
  if (best.length > 1) g.tied = true; else g.winner = best[0];
}

/** What the winner gets: the dots in every other hand, to the nearest five in a game of fives. */
export function domScore(g: DomGame) {
  if (g.winner === null) return 0;
  const left = g.hands.reduce((s, h, i) => (i === g.winner ? s : s + handPips(h)), 0);
  return g.mode === 'fives' ? Math.round(left / 5) * 5 : left;
}

/** A friend's choice: heavy tiles and doubles early, something left for both ends, and numbers the next player had nothing for. */
export function domBot(g: DomGame, rng: Rng = Math.random): DomMove | null {
  const all = domMoves(g, g.turn), hand = g.hands[g.turn], foe = (g.turn + 1) % g.hands.length;
  const late = g.hands.some((h, i) => i !== g.turn && h.length <= 2);
  let best: DomMove | null = null, top = -Infinity;
  for (const m of all) {
    const t = hand[m.tile], rest = hand.filter((_, i) => i !== m.tile), line = withTile(g.line, t, m.side), [a, b] = [line[0][0], line[line.length - 1][1]];
    let v = pips(t) * (late ? 1.7 : 0.85) + (isDouble(t) ? 4 : 0) + rng() * 1.5 + (rest.length ? 0 : 1000);
    for (const e of new Set([a, b])) v += Math.min(2, rest.filter(x => x.includes(e)).length) * 3 + ((g.lacks[foe] >> e) & 1) * 5;
    if (g.mode === 'fives') v += fives(endSum(line)) * 2.5;
    if (v > top) { top = v; best = m; }
  }
  return best;
}

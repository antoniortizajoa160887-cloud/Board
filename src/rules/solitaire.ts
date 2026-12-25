/** Klondike solitaire: seven rows, a home for each suit that runs from ace to king, and a stock to draw from. */
import { isRed, shuffledDeck, type Card, type Suit } from './cards';
import type { Rng } from './rng';

/** Homes stand in this order. */
export const HOMES: Suit[] = ['S', 'H', 'C', 'D'];
/** Piles by number: 0 to 6 are the rows, 7 to 10 the homes. */
export const HOME = 7, WASTE = 11, STOCK = 12;
export type Pile = number;
export type Draw = 1 | 3;

export interface Sol {
  rows: Card[][];
  /** How many cards at the start of each row still lie face down. */
  down: number[];
  homes: Card[][];
  waste: Card[];
  stock: Card[];
  draw: Draw;
}
export interface Move { from: Pile; n: number; to: Pile }

/** The ace is the lowest card here. */
export const low = (c: Card) => (c.rank === 14 ? 1 : c.rank);
export const pile = (s: Sol, p: Pile) => (p < HOME ? s.rows[p] : p < WASTE ? s.homes[p - HOME] : p === WASTE ? s.waste : s.stock);
export const copy = (s: Sol): Sol => ({ rows: s.rows.map(r => [...r]), down: [...s.down], homes: s.homes.map(h => [...h]), waste: [...s.waste], stock: [...s.stock], draw: s.draw });
export const atHome = (s: Sol) => s.homes.reduce((n, h) => n + h.length, 0);
export const solved = (s: Sol) => atHome(s) === 52;

export function newSol(rng: Rng, draw: Draw): Sol {
  const deck = shuffledDeck(rng), rows = Array.from({ length: 7 }, (_, i) => deck.splice(0, i + 1));
  return { rows, down: rows.map((_, i) => i), homes: [[], [], [], []], waste: [], stock: deck, draw };
}

/** Whether the last `n` cards of a pile may go to another one. */
export function allowed(s: Sol, { from, n, to }: Move): boolean {
  if (from === to || from === STOCK || to >= WASTE || n < 1) return false;
  const src = pile(s, from);
  if (n > (from < HOME ? src.length - s.down[from] : Math.min(1, src.length))) return false;
  const c = src[src.length - n], dst = pile(s, to), top = dst[dst.length - 1];
  if (to >= HOME) return n === 1 && c.suit === HOMES[to - HOME] && low(c) === dst.length + 1;
  return top ? isRed(top) !== isRed(c) && low(top) === low(c) + 1 : low(c) === 13;
}

/** Moves the cards and turns up the card below them; true when one was turned. */
export function shift(s: Sol, { from, n, to }: Move): boolean {
  const src = pile(s, from);
  pile(s, to).push(...src.splice(src.length - n));
  if (from < HOME && src.length && s.down[from] === src.length) { s.down[from]--; return true; }
  return false;
}

/** Draws from the stock, or turns the waste over when the stock is empty. */
export function drawCards(s: Sol): 'draw' | 'again' | null {
  if (s.stock.length) { for (let i = Math.min(s.draw, s.stock.length); i; i--) s.waste.push(s.stock.pop()!); return 'draw'; }
  if (!s.waste.length) return null;
  s.stock = s.waste.reverse(); s.waste = [];
  return 'again';
}

/** Where tapped cards would like to go: home first, then the row where it helps most. */
export function target(s: Sol, from: Pile, n: number): Pile | null {
  if (n === 1 && from < HOME || from === WASTE) for (let h = HOME; h < WASTE; h++) if (allowed(s, { from, n: 1, to: h })) return h;
  const rows = s.rows.map((_, to) => to).filter(to => allowed(s, { from, n, to }));
  const busy = rows.find(to => s.rows[to].length);
  if (busy !== undefined) return busy;
  // A king that already stands on the table itself has nothing to win in another empty row.
  return rows.length && !(from < HOME && s.rows[from].length === n) ? rows[0] : null;
}

/** A card may go home without ever being missed when both cards that could lie on it are at home or about to be. */
const safe = (s: Sol, c: Card) => low(c) <= 2 || HOMES.every((suit, h) => isRed({ rank: 2, suit }) === isRed(c) || s.homes[h].length >= low(c) - 1);

/** Every move that brings the game on, the best first. */
export function ideas(s: Sol): (Move & { worth: number })[] {
  const out: (Move & { worth: number })[] = [];
  const add = (from: Pile, n: number, to: Pile, worth: number) => { if (allowed(s, { from, n, to })) out.push({ from, n, to, worth }); };
  const kings = s.waste.some(c => c.rank === 13) || s.stock.some(c => c.rank === 13) || s.rows.some((r, i) => s.down[i] > 0 && r[s.down[i]]?.rank === 13);
  for (const from of [0, 1, 2, 3, 4, 5, 6, WASTE]) {
    const src = pile(s, from), top = src[src.length - 1];
    if (!top) continue;
    const home = HOME + HOMES.indexOf(top.suit), turns = from < HOME && s.down[from] > 0 && src.length - s.down[from] === 1;
    add(from, 1, home, safe(s, top) ? 90 : turns ? 70 : 34);
    if (from === WASTE) { for (let to = 0; to < 7; to++) add(from, 1, to, top.rank === 13 ? 44 : 40); continue; }
    const run = src.length - s.down[from], first = src[s.down[from]];
    for (let to = 0; to < 7; to++) {
      // The whole run: turns a card up, or empties a row a king is waiting for.
      if (s.down[from]) add(from, run, to, 60 + s.down[from]);
      else if (first.rank !== 13 && kings) add(from, run, to, 30);
      // Part of a run, when the card above it can then go home.
      for (let n = 1; n < run; n++) { const c = src[src.length - n - 1]; if (low(c) === s.homes[HOMES.indexOf(c.suit)].length + 1) add(from, n, to, 50); }
    }
  }
  return out.sort((a, b) => b.worth - a.worth);
}

/** What to do now: a move, a card from the stock, or null when nothing helps any more. */
export function advice(s: Sol): Move | 'draw' | null {
  const best = ideas(s)[0];
  if (best) return best;
  // Would any card of the stock help once it is turned?
  const t = copy(s);
  for (let i = 0, end = (t.stock.length + t.waste.length) * 2 + 2; i < end; i++) { if (!drawCards(t)) return null; if (ideas(t).length) return 'draw'; }
  return null;
}

/** Everything lies open, so the rest can go home by itself. */
export const open = (s: Sol) => s.down.every(d => !d) && (s.draw === 1 || (!s.stock.length && !s.waste.length)) && !solved(s);

/** One quick game with a little luck in the choices; the moves of a won game, else null. 'draw' is a turn of the stock. */
export function playOut(start: Sol, rng: Rng, noise = 26): (Move | 'draw')[] | null {
  const s = copy(start), log: (Move | 'draw')[] = [];
  for (let idle = 0; log.length < 420;) {
    if (solved(s)) return log;
    const list = ideas(s);
    let pick: Move | null = null, top = -1e9;
    for (const m of list) { const w = m.worth + (rng() - 0.5) * noise * 2; if (w > top) { top = w; pick = m; } }
    // Now and then a card from the stock is better than a weak move.
    if (pick && (top > 38 || rng() > 0.25)) { shift(s, pick); log.push({ from: pick.from, n: pick.n, to: pick.to }); idle = 0; continue; }
    if (!drawCards(s) || ++idle > (s.stock.length + s.waste.length) * 2 + 4) return null;
    log.push('draw');
  }
  return null;
}

/** A deal that is known to have a way to win. */
export function winnable(rng: Rng, draw: Draw, deals = 60, tries = draw === 1 ? 14 : 24): Sol {
  let s = newSol(rng, draw);
  for (let d = 0; d < deals; d++) {
    for (let k = 0; k < tries; k++) if (playOut(s, rng)) return s;
    s = newSol(rng, draw);
  }
  return s;
}

// ---- keeping a game for later -------------------------------------------------------------------
const RANKS = 'A23456789TJQK';
const word = (cs: Card[]) => cs.map(c => RANKS[low(c) - 1] + c.suit).join('');
const cards = (t: string): Card[] => (t.match(/../g) ?? []).map(x => ({ rank: RANKS.indexOf(x[0]) + 1 || 1, suit: x[1] as Suit })).map(c => (c.rank === 1 ? { ...c, rank: 14 } : c));

export const pack = (s: Sol) => [s.draw, s.down.join(''), ...s.rows.map(word), ...s.homes.map(word), word(s.waste), word(s.stock)].join('/');
export function unpack(t: string): Sol | null {
  const p = t.split('/');
  if (p.length !== 15) return null;
  const s: Sol = { draw: p[0] === '3' ? 3 : 1, down: [...p[1]].map(Number), rows: p.slice(2, 9).map(cards), homes: p.slice(9, 13).map(cards), waste: cards(p[13]), stock: cards(p[14]) };
  const all = [...s.rows, ...s.homes, s.waste, s.stock].flat();
  return new Set(all.map(c => c.rank + c.suit)).size === 52 && all.length === 52 && s.down.length === 7 ? s : null;
}

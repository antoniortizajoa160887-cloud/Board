/** Video poker: three pay tables, what a hand is worth, and the best cards to hold (worked out exactly). */
import type { Card } from './cards';

export type VariantId = 'jacks' | 'deuces' | 'bonus';
export type Rank =
  | 'royal' | 'deuces4' | 'wildRoyal' | 'five' | 'straightFlush' | 'aces' | 'lows' | 'four' | 'fullHouse' | 'flush' | 'straight' | 'three' | 'twoPair' | 'jacks';

/** What each hand pays, times the bet, best first. */
export const TABLES: Record<VariantId, [Rank, number][]> = {
  jacks: [['royal', 800], ['straightFlush', 50], ['four', 25], ['fullHouse', 9], ['flush', 6], ['straight', 4], ['three', 3], ['twoPair', 2], ['jacks', 1]],
  deuces: [['royal', 800], ['deuces4', 200], ['wildRoyal', 25], ['five', 16], ['straightFlush', 10], ['four', 4], ['fullHouse', 4], ['flush', 3], ['straight', 2], ['three', 1]],
  bonus: [['royal', 800], ['straightFlush', 50], ['aces', 80], ['lows', 40], ['four', 25], ['fullHouse', 8], ['flush', 5], ['straight', 4], ['three', 3], ['twoPair', 2], ['jacks', 1]],
};

export interface Worth { rank: Rank | null; pay: number; /** The cards that make the hand. */ made: number[] }

const WHEEL = 0b1000000001111;
const ROYAL = 0b1111100000000;
const HIGH = 0b1111000000000;
/** Every set of ranks (bit 0 = two … bit 12 = ace) that fits into one straight: 2 = as royal cards, 1 = otherwise. */
const RUN = (() => {
  const t = new Uint8Array(8192), whole = [WHEEL, ...Array.from({ length: 9 }, (_, i) => 31 << i)];
  for (let m = 0; m < 8192; m++) if (whole.some(w => (m & w) === m)) t[m] = (m & ROYAL) === m ? 2 : 1;
  return t;
})();

/**
 * The hand as sets of ranks: seen at least once, twice, three times, four times; wild deuces are counted apart.
 * Answers with the place in the pay table, or -1.
 */
type Judge = (one: number, two: number, three: number, four: number, flush: boolean, wild: number) => number;

const plain = (v: VariantId): Judge => {
  const at = (r: Rank) => TABLES[v].findIndex(x => x[0] === r);
  const royal = at('royal'), sf = at('straightFlush'), aces = at('aces'), lows = at('lows'), quads = at('four'), full = at('fullHouse'), flushed = at('flush'), straight = at('straight'), trips = at('three'), pairs = at('twoPair'), jacks = at('jacks');
  return (one, two, three, four, flush) => {
    if (four) return aces < 0 ? quads : four === 4096 ? aces : four <= 4 ? lows : quads;
    if (three) return two !== three ? full : trips;
    if (two) return two & (two - 1) ? pairs : two & HIGH ? jacks : -1;
    const run = RUN[one];
    if (flush) return run === 2 ? royal : run ? sf : flushed;
    return run ? straight : -1;
  };
};
const wild: Judge = (one, two, three, four, flush, w) => {
  if (w === 4) return 1;
  const most = (four ? 4 : three ? 3 : two ? 2 : 1) + w;
  if (most >= 5) return 3;
  const run = two ? 0 : RUN[one];
  if (flush && run) return run === 2 ? (w ? 2 : 0) : 4;
  if (most === 4) return 5;
  if (w ? w === 1 && (two & (two - 1)) !== 0 : three !== 0 && two !== three) return 6;
  if (flush) return 7;
  if (run) return 8;
  return most === 3 ? 9 : -1;
};
const JUDGES: Record<VariantId, Judge> = { jacks: plain('jacks'), bonus: plain('bonus'), deuces: wild };

/** What five cards are worth. */
export function worth(v: VariantId, hand: Card[]): Worth {
  let one = 0, two = 0, three = 0, four = 0, w = 0, suit = '', flush = true;
  for (const c of hand) {
    if (v === 'deuces' && c.rank === 2) { w++; continue; }
    const b = 1 << (c.rank - 2);
    four |= three & b; three |= two & b; two |= one & b; one |= b;
    if (!suit) suit = c.suit; else if (suit !== c.suit) flush = false;
  }
  const at = JUDGES[v](one, two, three, four, flush, w);
  if (at < 0) return { rank: null, pay: 0, made: [] };
  const [rank, pay] = TABLES[v][at], n = new Map<number, number>();
  for (const c of hand) n.set(c.rank, (n.get(c.rank) ?? 0) + 1);
  const isWild = (c: Card) => v === 'deuces' && c.rank === 2, top = Math.max(...hand.filter(c => !isWild(c)).map(c => n.get(c.rank)!), 0);
  // With wild cards the highest of the most frequent rank makes the hand.
  const chief = Math.max(...hand.filter(c => !isWild(c) && n.get(c.rank) === top).map(c => c.rank), 0);
  const all = [0, 1, 2, 3, 4];
  const made = rank === 'deuces4' ? all.filter(i => hand[i].rank === 2)
    : rank === 'four' || rank === 'aces' || rank === 'lows' || rank === 'three' ? all.filter(i => isWild(hand[i]) || hand[i].rank === chief)
    : rank === 'twoPair' ? all.filter(i => n.get(hand[i].rank) === 2)
    : rank === 'jacks' ? all.filter(i => n.get(hand[i].rank) === 2 && hand[i].rank > 10) : all;
  return { rank, pay, made };
}

export interface Advice { held: boolean[]; /** What the hand brings back on average, times the bet. */ value: number }

/**
 * Tries all 32 ways to hold and every card that could come. It yields now and then, so the screen can go on moving;
 * the whole of it takes about a tenth of a second.
 */
export function* studyHolds(v: VariantId, hand: Card[]): Generator<void, Advice> {
  const pays = Float64Array.from([0, ...TABLES[v].map(x => x[1])]), judge = JUDGES[v], deuces = v === 'deuces', SUIT = { S: 1, H: 2, D: 4, C: 8 };
  const bits: number[] = [], suits: number[] = [];
  for (const s of [1, 2, 4, 8]) for (let r = 0; r < 13; r++) if (!hand.some(c => c.rank - 2 === r && SUIT[c.suit] === s)) { bits.push(deuces && r === 0 ? 0 : 1 << r); suits.push(s); }
  let sum = 0;
  // `suit` holds the suits seen so far; one bit alone is still a flush. A wild card has the rank bits 0.
  const go = (from: number, left: number, one: number, two: number, three: number, four: number, suit: number, w: number) => {
    if (!left) { sum += pays[judge(one, two, three, four, (suit & (suit - 1)) === 0, w) + 1]; return; }
    for (let i = from; i <= 47 - left; i++) {
      const b = bits[i];
      if (b) go(i + 1, left - 1, one | b, two | (one & b), three | (two & b), four | (three & b), suit | suits[i], w);
      else go(i + 1, left - 1, one, two, three, four, suit, w + 1);
    }
  };
  let best: Advice = { held: [], value: -1 };
  for (let mask = 31; mask >= 0; mask--) {
    let one = 0, two = 0, three = 0, four = 0, suit = 0, w = 0, n = 0;
    hand.forEach((c, i) => {
      if (!(mask & (1 << i))) return;
      n++;
      if (deuces && c.rank === 2) { w++; return; }
      const b = 1 << (c.rank - 2);
      four |= three & b; three |= two & b; two |= one & b; one |= b; suit |= SUIT[c.suit];
    });
    // Nobody throws a wild card away.
    if (deuces && hand.some((c, i) => c.rank === 2 && !(mask & (1 << i)))) continue;
    sum = 0;
    const left = 5 - n;
    if (left < 4) go(0, left, one, two, three, four, suit, w);
    else for (let i = 0; i <= 47 - left; i++) {
      const b = bits[i];
      if (b) go(i + 1, left - 1, one | b, two | (one & b), three | (two & b), four | (three & b), suit | suits[i], w);
      else go(i + 1, left - 1, one, two, three, four, suit, w + 1);
      if (i % 3 === 0) yield;
    }
    let ways = 1;
    for (let k = 0; k < left; k++) ways = (ways * (47 - k)) / (k + 1);
    const value = sum / ways;
    if (value > best.value + 1e-9) best = { held: hand.map((_, i) => (mask & (1 << i)) !== 0), value };
    yield;
  }
  return best;
}
export function adviceFor(v: VariantId, hand: Card[]): Advice {
  const g = studyHolds(v, hand);
  for (;;) { const s = g.next(); if (s.done) return s.value; }
}

/** Double or nothing: 1 when the picked card beats the house, 0 when they are alike, -1 when it loses. */
export const duel = (house: Card, pick: Card) => Math.sign(pick.rank - house.rank);
/** How often in a row a win may be doubled. */
export const DUELS = 5;

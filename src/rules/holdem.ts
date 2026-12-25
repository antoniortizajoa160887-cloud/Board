/** Texas Hold'em: hand ranking for 7 cards, betting rounds, side pots, and players with a style of their own. */
import { shuffledDeck, type Card } from './cards';
import type { Rng } from './rng';

export type Category = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export const CATEGORY_EN = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
export const CATEGORY_ES = ['Carta alta', 'Pareja', 'Doble pareja', 'Trío', 'Escalera', 'Color', 'Full', 'Póker', 'Escalera de color'];

/** Score of exactly 5 cards; a bigger number is a better hand. */
export function score5(cs: Card[]): number {
  const ranks = cs.map(c => c.rank).sort((a, b) => b - a);
  const counts = new Map<number, number>();
  for (const r of ranks) counts.set(r, (counts.get(r) ?? 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const flush = cs.every(c => c.suit === cs[0].suit);
  let straightHigh = 0;
  if (counts.size === 5) {
    if (ranks[0] - ranks[4] === 4) straightHigh = ranks[0];
    else if (ranks.join() === '14,5,4,3,2') straightHigh = 5;
  }
  const pack = (cat: number, ks: number[]) => ks.reduce((a, k) => a * 15 + k, cat) * 15 ** (5 - ks.length);
  if (straightHigh && flush) return pack(8, [straightHigh]);
  if (groups[0][1] === 4) return pack(7, [groups[0][0], groups[1][0]]);
  if (groups[0][1] === 3 && groups[1][1] === 2) return pack(6, [groups[0][0], groups[1][0]]);
  if (flush) return pack(5, ranks);
  if (straightHigh) return pack(4, [straightHigh]);
  if (groups[0][1] === 3) return pack(3, groups.map(g => g[0]));
  if (groups[0][1] === 2 && groups[1][1] === 2) return pack(2, groups.map(g => g[0]));
  if (groups[0][1] === 2) return pack(1, groups.map(g => g[0]));
  return pack(0, ranks);
}

export const categoryOf = (score: number) => Math.floor(score / 15 ** 5) as Category;

/** Best 5 of up to 7 cards. */
export function best(cs: Card[]): { score: number; cards: Card[] } {
  if (cs.length < 5) {
    // Before the flop only pairs count; pad with zero ranks so the score stays comparable.
    const ranks = cs.map(c => c.rank).sort((a, b) => b - a);
    const pair = ranks.length === 2 && ranks[0] === ranks[1];
    return { score: (pair ? 1 : 0) * 15 ** 5 + ranks[0] * 15 ** 4 + (ranks[1] ?? 0) * 15 ** 3, cards: cs };
  }
  if (cs.length === 5) return { score: score5(cs), cards: cs };
  const drop = cs.length - 5;
  let top = -1, pick: Card[] = cs.slice(0, 5);
  const n = cs.length;
  for (let a = 0; a < n; a++) for (let b = drop === 2 ? a + 1 : n; b <= (drop === 2 ? n - 1 : n); b++) {
    const five = cs.filter((_, i) => i !== a && i !== b);
    const sc = score5(five);
    if (sc > top) { top = sc; pick = five; }
  }
  return { score: top, cards: pick };
}

const count = new Uint8Array(15), inSuit = new Uint8Array(4), suitMask = new Uint16Array(4);
const P1 = 15, P2 = 15 ** 2, P3 = 15 ** 3, P4 = 15 ** 4, P5 = 15 ** 5;
const straightIn = (m: number) => {
  if (m & (1 << 14)) m |= 2;
  for (let h = 14; h >= 5; h--) if (((m >> (h - 4)) & 31) === 31) return h;
  return 0;
};

/** The score of the best five out of 5 to 7 cards, without trying every five: for the thousands of deals of a simulation. */
export function quickScore(a: readonly Card[], b: readonly Card[] = []): number {
  count.fill(0); inSuit.fill(0); suitMask.fill(0);
  let mask = 0;
  for (const list of [a, b]) for (const c of list) {
    const s = c.suit === 'S' ? 0 : c.suit === 'H' ? 1 : c.suit === 'D' ? 2 : 3;
    count[c.rank]++; inSuit[s]++;
    mask |= 1 << c.rank; suitMask[s] |= 1 << c.rank;
  }
  let flush = 0;
  for (let s = 0; s < 4; s++) if (inSuit[s] >= 5) flush = suitMask[s];
  if (flush) { const h = straightIn(flush); if (h) return 8 * P5 + h * P4; }
  let four = 0, three = 0, two = 0, two2 = 0;
  for (let r = 14; r >= 2; r--) {
    const n = count[r];
    if (n === 4) four ||= r;
    else if (n === 3) { if (!three) three = r; else if (r > two) { two2 = two; two = r; } }
    else if (n === 2) { if (!two) two = r; else if (!two2) two2 = r; }
  }
  // The highest ranks that are left, packed behind each other.
  const rest = (m: number, not1: number, not2: number, n: number) => {
    let v = 0;
    for (let r = 14; r >= 2 && n > 0; r--) if (m & (1 << r) && r !== not1 && r !== not2) { v = v * 15 + r; n--; }
    return v;
  };
  if (four) return 7 * P5 + four * P4 + rest(mask, four, 0, 1) * P3;
  if (three && two) return 6 * P5 + three * P4 + two * P3;
  if (flush) return 5 * P5 + rest(flush, 0, 0, 5);
  const h = straightIn(mask);
  if (h) return 4 * P5 + h * P4;
  if (three) return 3 * P5 + three * P4 + rest(mask, three, 0, 2) * P2;
  if (two && two2) return 2 * P5 + two * P4 + two2 * P3 + rest(mask, two, two2, 1) * P2;
  if (two) return P5 + two * P4 + rest(mask, two, 0, 3) * P1;
  return rest(mask, 0, 0, 5);
}

export interface Seat { name: string; stack: number; hole: Card[]; bet: number; total: number; folded: boolean; allIn: boolean; acted: boolean; bot: boolean; out: boolean }
export type Street = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';
export interface Hand {
  seats: Seat[]; deck: Card[]; board: Card[]; dealer: number; bb: number;
  street: Street; toAct: number; currentBet: number; minRaise: number;
  /** How often somebody has bet or raised on this street. */
  raises: number;
  results: { seat: number; won: number; score: number }[] | null;
}
export type Action = { type: 'fold' } | { type: 'check' } | { type: 'call' } | { type: 'raise'; to: number };

const inHand = (s: Seat) => !s.out && !s.folded;
const canAct = (s: Seat) => inHand(s) && !s.allIn;

function nextSeat(h: Hand, from: number, ok: (s: Seat) => boolean): number {
  const n = h.seats.length;
  for (let k = 1; k <= n; k++) { const i = (from + k) % n; if (ok(h.seats[i])) return i; }
  return -1;
}

function post(h: Hand, i: number, amount: number) {
  const s = h.seats[i];
  const a = Math.min(amount, s.stack);
  s.stack -= a; s.bet += a; s.total += a;
  if (s.stack === 0) s.allIn = true;
}

/** Deals a new hand. Seats with no chips sit out. */
export function newHand(seats: Seat[], dealer: number, bb: number, rng: Rng): Hand {
  for (const s of seats) Object.assign(s, { hole: [], bet: 0, total: 0, folded: false, allIn: false, acted: false, out: s.stack <= 0 });
  const h: Hand = { seats, deck: shuffledDeck(rng), board: [], dealer, bb, street: 'preflop', toAct: -1, currentBet: bb, minRaise: bb, raises: 0, results: null };
  const live = seats.filter(s => !s.out).length;
  const sb = live === 2 ? dealer : nextSeat(h, dealer, s => !s.out);
  const big = nextSeat(h, sb, s => !s.out);
  post(h, sb, Math.floor(bb / 2));
  post(h, big, bb);
  for (let r = 0; r < 2; r++) for (let k = 1; k <= seats.length; k++) { const s = seats[(dealer + k) % seats.length]; if (!s.out) s.hole.push(h.deck.pop()!); }
  h.toAct = nextSeat(h, big, canAct);
  if (h.toAct < 0 || everyoneAllInOrDone(h)) runOut(h);
  return h;
}

export const pot = (h: Hand) => h.seats.reduce((a, s) => a + s.total, 0);
export const toCall = (h: Hand, i = h.toAct) => Math.max(0, h.currentBet - h.seats[i].bet);

/** Raise limits for the seat to act: the smallest and biggest "raise to" amounts. */
export function raiseRange(h: Hand, i = h.toAct): { min: number; max: number } | null {
  const s = h.seats[i];
  const max = s.bet + s.stack;
  if (max <= h.currentBet) return null;
  return { min: Math.min(max, h.currentBet + h.minRaise), max };
}

function everyoneAllInOrDone(h: Hand) {
  const live = h.seats.filter(inHand);
  if (live.length <= 1) return true;
  const actors = live.filter(s => !s.allIn);
  return actors.length === 0 || (actors.length === 1 && actors[0].bet >= h.currentBet);
}

export function act(h: Hand, a: Action) {
  const i = h.toAct, s = h.seats[i];
  if (i < 0 || h.street === 'showdown') return;
  const owe = toCall(h, i);
  if (a.type === 'fold') s.folded = true;
  else if (a.type === 'check' || (a.type === 'call' && owe === 0)) { /* nothing */ }
  else if (a.type === 'call') post(h, i, owe);
  else {
    const r = raiseRange(h, i);
    const to = r ? Math.max(r.min, Math.min(r.max, a.to)) : h.currentBet;
    const raiseBy = to - h.currentBet;
    post(h, i, to - s.bet);
    if (s.bet > h.currentBet) {
      if (raiseBy >= h.minRaise) h.minRaise = raiseBy;
      h.currentBet = s.bet;
      h.raises++;
      for (const o of h.seats) if (o !== s) o.acted = false;
    }
  }
  s.acted = true;
  advance(h);
}

function advance(h: Hand) {
  const live = h.seats.filter(inHand);
  if (live.length === 1) { award(h); return; }
  const roundDone = h.seats.every(s => !canAct(s) || (s.acted && s.bet === h.currentBet));
  if (!roundDone) { h.toAct = nextSeat(h, h.toAct, s => canAct(s) && (!s.acted || s.bet < h.currentBet)); return; }
  if (everyoneAllInOrDone(h)) { runOut(h); return; }
  nextStreet(h);
}

function nextStreet(h: Hand) {
  for (const s of h.seats) { s.bet = 0; s.acted = false; }
  h.currentBet = 0; h.minRaise = h.bb; h.raises = 0;
  if (h.street === 'preflop') { h.board.push(h.deck.pop()!, h.deck.pop()!, h.deck.pop()!); h.street = 'flop'; }
  else if (h.street === 'flop') { h.board.push(h.deck.pop()!); h.street = 'turn'; }
  else if (h.street === 'turn') { h.board.push(h.deck.pop()!); h.street = 'river'; }
  else { award(h); return; }
  h.toAct = nextSeat(h, h.dealer, canAct);
}

function runOut(h: Hand) {
  while (h.board.length < 5 && h.seats.filter(inHand).length > 1) h.board.push(h.deck.pop()!);
  award(h);
}

/** Splits the pot, side pots included, among the best hands still in. */
export function award(h: Hand) {
  h.street = 'showdown'; h.toAct = -1;
  const live = h.seats.map((s, i) => ({ s, i })).filter(x => inHand(x.s));
  const scores = new Map(live.map(x => [x.i, live.length > 1 ? best([...x.s.hole, ...h.board]).score : 0]));
  const won = new Map<number, number>();
  const levels = [...new Set(h.seats.map(s => s.total).filter(t => t > 0))].sort((a, b) => a - b);
  let prev = 0;
  for (const lv of levels) {
    const amount = h.seats.reduce((a, s) => a + Math.max(0, Math.min(s.total, lv) - prev), 0);
    const eligible = live.filter(x => x.s.total >= lv);
    prev = lv;
    if (!amount) continue;
    if (!eligible.length) {
      // Only folded money at this level: it goes back to whoever put it in (an uncalled bet).
      for (const [i, s] of h.seats.entries()) if (s.total >= lv) won.set(i, (won.get(i) ?? 0) + amount);
      continue;
    }
    const top = Math.max(...eligible.map(x => scores.get(x.i)!));
    const winners = eligible.filter(x => scores.get(x.i) === top).map(x => x.i);
    const share = Math.floor(amount / winners.length);
    let rest = amount - share * winners.length;
    for (let k = 1; k <= h.seats.length; k++) {
      const i = (h.dealer + k) % h.seats.length;
      if (!winners.includes(i)) continue;
      won.set(i, (won.get(i) ?? 0) + share + (rest > 0 ? 1 : 0));
      if (rest > 0) rest--;
    }
  }
  for (const [i, amt] of won) h.seats[i].stack += amt;
  h.results = [...won.entries()].map(([seat, w]) => ({ seat, won: w, score: scores.get(seat) ?? 0 }));
}

const DECK: Card[] = (['S', 'H', 'D', 'C'] as const).flatMap(suit => Array.from({ length: 13 }, (_, i) => ({ rank: i + 2, suit })));

/** Chance (0..1) that these hole cards win against that many players with any two cards, by dealing the rest many times. */
export function equity(hole: Card[], board: Card[], opponents: number, rng: Rng, trials = 160): number {
  const gone = (c: Card) => hole.some(x => x.rank === c.rank && x.suit === c.suit) || board.some(x => x.rank === c.rank && x.suit === c.suit);
  const d = DECK.filter(c => !gone(c)), open = 5 - board.length, need = open + opponents * 2, table = [...board, ...d.slice(0, open)], two = [d[0], d[1]];
  let score = 0;
  for (let t = 0; t < trials; t++) {
    for (let k = 0; k < need; k++) { const j = k + Math.floor(rng() * (d.length - k)), c = d[k]; d[k] = d[j]; d[j] = c; }
    for (let k = 0; k < open; k++) table[board.length + k] = d[k];
    const mine = quickScore(hole, table);
    let beaten = false, tie = 0;
    for (let o = 0; o < opponents && !beaten; o++) {
      two[0] = d[open + o * 2]; two[1] = d[open + o * 2 + 1];
      const theirs = quickScore(two, table);
      if (theirs > mine) beaten = true; else if (theirs === mine) tie++;
    }
    if (!beaten) score += 1 / (tie + 1);
  }
  return score / trials;
}

// ---- computer players ----------------------------------------------------------------------------

/** A well-known quick count for two starting cards (after Bill Chen). */
function points(a: Card, b: Card): number {
  const hi = Math.max(a.rank, b.rank), lo = Math.min(a.rank, b.rank), gap = hi - lo - 1;
  const top = hi === 14 ? 10 : hi === 13 ? 8 : hi === 12 ? 7 : hi === 11 ? 6 : hi / 2;
  if (hi === lo) return Math.max(5, top * 2);
  return top + (a.suit === b.suit ? 2 : 0) - (gap <= 0 ? 0 : gap === 1 ? 1 : gap === 2 ? 2 : gap === 3 ? 4 : 5) + (gap <= 1 && hi < 12 ? 1 : 0) + lo / 100;
}
let ladder: number[] | null = null;
/** How often each of these open hands wins when the cards still missing on the table come at random. A tie counts in parts. */
export function odds(hands: Card[][], board: Card[], rng: Rng, trials = 1600): number[] {
  const known = [...hands.flat(), ...board], d = DECK.filter(c => !known.some(x => x.rank === c.rank && x.suit === c.suit)), open = 5 - board.length;
  const table = [...board], won = hands.map(() => 0), score = hands.map(() => 0);
  let deals = 0;
  const count = () => {
    let top = -1, same = 0;
    hands.forEach((h, i) => { score[i] = quickScore(h, table); if (score[i] > top) { top = score[i]; same = 1; } else if (score[i] === top) same++; });
    score.forEach((v, i) => { if (v === top) won[i] += 1 / same; });
    deals++;
  };
  if (open === 0) count();
  else if (open === 1) for (const c of d) { table[4] = c; count(); }
  else if (open === 2) for (let i = 0; i < d.length; i++) for (let j = i + 1; j < d.length; j++) { table[3] = d[i]; table[4] = d[j]; count(); }
  else for (let t = 0; t < trials; t++) {
    for (let k = 0; k < open; k++) { const j = k + Math.floor(rng() * (d.length - k)), c = d[k]; d[k] = d[j]; d[j] = c; table[board.length + k] = d[k]; }
    count();
  }
  return won.map(w => w / deals);
}

/** How good two starting cards are: the part of all starting hands that is worse, 0 to 1. */
export function startingHand(hole: Card[]): number {
  ladder ??= DECK.flatMap((a, i) => DECK.slice(i + 1).map(b => points(a, b))).sort((a, b) => a - b);
  const v = points(hole[0], hole[1]);
  let lo = 0, hi = ladder.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (ladder[m] < v) lo = m + 1; else hi = m; }
  return lo / ladder.length;
}

/** How somebody plays, everything from 0 to 1. */
export interface Style {
  /** The part of all starting hands that is worth a look at the flop. */
  loose: number;
  /** Raises with a good hand rather than just calling. */
  bold: number;
  /** Bets with nothing at all. */
  bluff: number;
  /** Respects the bets of others; without it he pays to see. */
  wary: number;
}
export const STYLES = {
  /** Waits for the good ones, and then means it. */
  rock: { loose: 0.2, bold: 0.6, bluff: 0.02, wary: 0.85 },
  /** Plays by the book. */
  steady: { loose: 0.3, bold: 0.7, bluff: 0.1, wary: 0.55 },
  /** Raises first and thinks later. */
  daring: { loose: 0.46, bold: 0.9, bluff: 0.3, wary: 0.3 },
  /** Wants to see every card. */
  curious: { loose: 0.6, bold: 0.25, bluff: 0.03, wary: 0.12 },
} satisfies Record<string, Style>;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** What a player of this style does now. `mood` decides the close calls. */
export function decide(h: Hand, style: Style, rng: Rng, mood: Rng = rng, trials = 260): Action {
  const i = h.toAct, s = h.seats[i], owe = toCall(h, i), r = raiseRange(h, i), unit = Math.max(1, h.bb / 2);
  const others = h.seats.filter((o, k) => k !== i && inHand(o)), opp = Math.max(1, others.length), potNow = pot(h);
  /** The most that can still be won from anybody: more than that is never bet. */
  const reach = Math.max(...others.map(o => o.bet + o.stack), 0);
  const raiseTo = (to: number): Action => {
    if (!r || reach <= h.currentBet) return owe ? { type: 'call' } : { type: 'check' };
    let v = clamp(Math.round(to / unit) * unit, r.min, r.max);
    // With most of the chips in the middle the rest goes as well.
    if (v - s.bet > s.stack * 0.7) v = r.max;
    return { type: 'raise', to: Math.max(r.min, Math.min(v, Math.max(reach, r.min))) };
  };
  const pass: Action = owe ? { type: 'fold' } : { type: 'check' };

  if (h.street === 'preflop') {
    const good = startingHand(s.hole), live = h.seats.filter(o => !o.out).length;
    const late = (i - h.dealer + h.seats.length) % h.seats.length === 0 ? 0.08 : 0;
    const steps = Math.log2(Math.max(1, h.currentBet / h.bb));
    // Fewer players make every hand worth more; a raise makes it worth less, and an all-in much less.
    const table = clamp((6 - live) * 0.05, 0, 0.2);
    let play = clamp(style.loose + late + table + (s.bet > 0 ? 0.08 : 0), 0, 0.92);
    if (steps > 0) play *= clamp(0.9 - steps * (0.1 + style.wary * 0.1), 0.05, 1);
    const push = clamp(style.loose * style.bold * 0.62 + late * 0.6 + table * 0.7, 0.03, 0.6) * [1, 0.34, 0.12, 0.06][Math.min(3, h.raises)];
    const limpers = h.seats.filter((o, k) => k !== i && !o.folded && !o.out && o.bet === h.bb).length;
    const size = steps > 0 ? h.currentBet * (2.4 + mood() * 0.7) : h.bb * (2.4 + mood() * (0.6 + style.bold) + Math.max(0, limpers - 1) * 0.8);
    if (good >= 1 - push && mood() < 0.55 + style.bold * 0.45) return raiseTo(size);
    if (steps < 1.6 && mood() < style.bluff * 0.22) return raiseTo(size);
    if (!owe) return { type: 'check' };
    if (good >= 1 - play) return { type: 'call' };
    // A small extra to see the flop is fine for almost anything.
    if (owe <= h.bb / 2 && steps === 0 && good > 0.3 - style.loose * 0.3) return { type: 'call' };
    return pass;
  }

  let win = equity(s.hole, h.board, opp, rng, trials);
  // Whoever bets usually has something: the bigger the bet, the more so.
  if (owe) win = win ** (1 + style.wary * clamp(owe / Math.max(1, potNow - owe), 0, 1.4) + 0.12);
  const fair = 1 / (opp + 1), strong = win > clamp(0.52 + (opp - 1) * -0.03, 0.4, 0.6) && win > fair * 1.45, great = win > 0.8;
  if (!owe) {
    if (strong && mood() < (great ? 0.85 : 0.45 + style.bold * 0.5)) return raiseTo(potNow * (0.32 + style.bold * 0.24 + mood() * 0.26));
    const quiet = others.length <= 2 ? 1 : 0.3;
    if (mood() < style.bluff * quiet) return raiseTo(potNow * (0.36 + mood() * 0.24));
    return { type: 'check' };
  }
  const odds = owe / (potNow + owe);
  const worth = [0.72, 0.74, 0.86, 0.94][Math.min(3, h.raises)];
  if (win > worth && r && mood() < style.bold * (great ? 0.95 : 0.6)) return raiseTo(h.currentBet + (potNow + owe) * (0.45 + mood() * 0.35));
  if (h.raises === 1 && h.street !== 'river' && others.length === 1 && owe < potNow * 0.5 && mood() < style.bluff * 0.2) return raiseTo(h.currentBet + (potNow + owe) * 0.7);
  if (win >= odds + 0.05 - (1 - style.wary) * 0.09) return { type: 'call' };
  return pass;
}

/** A player without a style of his own. */
export const botAction = (h: Hand, rng: Rng, style: Style = STYLES.steady): Action => decide(h, style, rng);

export interface Tip { win: number; do: 'fold' | 'check' | 'call' | 'raise' }
/** For learners: how often this hand wins from here, and what a steady player would do with it. */
export function coach(h: Hand, i: number, rng: Rng): Tip {
  const s = h.seats[i], opp = Math.max(1, h.seats.filter((o, k) => k !== i && inHand(o)).length);
  const win = equity(s.hole, h.board, opp, rng, 700);
  const calm = { ...STYLES.steady, bluff: 0 };
  return { win, do: h.toAct === i ? decide(h, calm, rng, () => 0.5).type : 'check' };
}

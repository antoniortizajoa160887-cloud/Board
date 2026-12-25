import { describe, expect, it } from 'vitest';
import type { Card } from '../src/rules/cards';
import { act, award, best, botAction, categoryOf, decide, equity, newHand, odds, pot, quickScore, score5, startingHand, STYLES, type Hand, type Seat } from '../src/rules/holdem';
import { makeRng } from '../src/rules/rng';

const P = (s: string): Card[] => s.split(' ').map(t => ({ rank: '23456789TJQKA'.indexOf(t[0]) + 2, suit: t[1] as Card['suit'] }));
const seat = (name: string, stack: number, bot = true): Seat => ({ name, stack, hole: [], bet: 0, total: 0, folded: false, allIn: false, acted: false, bot, out: false });

describe("hold'em hand ranking", () => {
  it('orders the categories', () => {
    const hands = ['2S 3D 5H 9C KD', '2S 2D 5H 9C KD', '2S 2D 5H 5C KD', '2S 2D 2H 9C KD', 'AS 2D 3H 4C 5D', '2S 7S 5S 9S KS', '2S 2D 2H 9C 9D', '2S 2D 2H 2C KD', '5S 6S 7S 8S 9S']
      .map(x => score5(P(x)));
    for (let i = 1; i < hands.length; i++) expect(hands[i]).toBeGreaterThan(hands[i - 1]);
    expect(hands.map(categoryOf)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });
  it('uses kickers and the wheel', () => {
    expect(score5(P('AS AD KH 4C 3D'))).toBeGreaterThan(score5(P('AH AC QH JC TD')));
    expect(score5(P('6S 2D 3H 4C 5D'))).toBeGreaterThan(score5(P('AS 2D 3H 4C 5D')));
  });
  it('finds the best 5 of 7 and of 6', () => {
    expect(categoryOf(best(P('AS KS 2D 7S 9S 4H 3S')).score)).toBe(5);
    expect(categoryOf(best(P('AS AD 2D 7S 9S 4H')).score)).toBe(1);
  });
});

describe("hold'em betting", () => {
  it('posts blinds and pays the last player when everyone folds', () => {
    const seats = [seat('You', 1000, false), seat('A', 1000), seat('B', 1000)];
    const h = newHand(seats, 0, 20, makeRng(1));
    expect(pot(h)).toBe(30);
    act(h, { type: 'fold' });
    act(h, { type: 'fold' });
    expect(h.street).toBe('showdown');
    expect(seats.reduce((a, s) => a + s.stack, 0)).toBe(3000);
  });
  it('splits side pots: a short all-in can only win what it matched', () => {
    const seats = [seat('A', 100), seat('B', 500), seat('C', 500)];
    const h: Hand = { seats, deck: [], board: P('2S 7D 9C JH 3S'), dealer: 0, bb: 20, street: 'river', toAct: -1, currentBet: 0, minRaise: 20, raises: 0, results: null };
    seats[0].hole = P('AS AD'); seats[1].hole = P('KS KD'); seats[2].hole = P('4C 5C');
    seats[0].total = 100; seats[1].total = 400; seats[2].total = 400;
    seats.forEach(s => { s.stack -= s.total; });
    award(h);
    expect(seats[0].stack).toBe(300);
    expect(seats[1].stack).toBe(100 + 600);
    expect(seats[2].stack).toBe(100);
  });
  it('bots play many hands without losing or making chips', () => {
    const rng = makeRng(9);
    const seats = [seat('A', 1000), seat('B', 1000), seat('C', 1000), seat('D', 1000)];
    let dealer = 0;
    for (let n = 0; n < 150; n++) {
      if (seats.filter(s => s.stack > 0).length < 2) break;
      const h = newHand(seats, dealer, 20, rng);
      let guard = 0;
      while (h.street !== 'showdown' && guard++ < 200) act(h, botAction(h, rng));
      expect(h.street).toBe('showdown');
      expect(seats.reduce((a, s) => a + s.stack, 0)).toBe(4000);
      do dealer = (dealer + 1) % 4; while (seats[dealer].stack <= 0);
    }
  });
});

describe("hold'em players", () => {
  const all: Card[] = 'SHDC'.split('').flatMap(s => Array.from({ length: 13 }, (_, i) => ({ rank: i + 2, suit: s as Card['suit'] })));
  it('scores seven cards the quick way exactly like the slow way', () => {
    const rng = makeRng(4);
    for (let n = 0; n < 4000; n++) {
      const d = all.slice();
      const take = (k: number) => Array.from({ length: k }, () => d.splice(Math.floor(rng() * d.length), 1)[0]);
      const cs = take(5 + (n % 3));
      expect(quickScore(cs)).toBe(best(cs).score);
    }
    // Rare ones that random deals hardly ever bring.
    for (const x of ['AS AD AH KS KD KH 2C', 'AS AD KH KC QS QD 2C', '5S 4S 3S 2S AS AD AH', 'TS JS QS KS AS 9S 8S', '9S 9D 9H 9C 2S 2D 2H']) expect(quickScore(P(x))).toBe(best(P(x)).score);
  });
  it('knows good starting hands from bad ones', () => {
    const at = (x: string) => startingHand(P(x));
    expect(at('AS AD')).toBeGreaterThan(0.99);
    expect(at('AS KS')).toBeGreaterThan(at('AS KD'));
    expect(at('AS KD')).toBeGreaterThan(at('9S 8S'));
    expect(at('7S 2D')).toBeLessThan(0.12);
  });
  it('gives a pair of aces the chance it has', () => {
    expect(equity(P('AS AD'), [], 1, makeRng(2), 6000)).toBeCloseTo(0.85, 1);
    expect(equity(P('AS AD'), [], 4, makeRng(3), 6000)).toBeCloseTo(0.56, 1);
    expect(equity(P('AS KS'), P('QS JS TS'), 3, makeRng(3), 200)).toBe(1);
  });

  /** Plays hands between four styles and a guest, with everybody back to full stacks for each hand. */
  function table(hands: number, seed: number, guest: (h: Hand) => ReturnType<typeof decide>) {
    const rng = makeRng(seed), names = ['rock', 'steady', 'daring', 'curious'] as const;
    const seen = { rock: 0, steady: 0, daring: 0, curious: 0 }, raised = { ...seen }, gain = [0, 0, 0, 0, 0];
    for (let n = 0; n < hands; n++) {
      const seats = [seat('guest', 2000, false), ...names.map(x => seat(x, 2000))], h = newHand(seats, n % 5, 20, rng), inFor = new Set<number>(), up = new Set<number>();
      let guard = 0;
      while (h.street !== 'showdown' && guard++ < 300) {
        const i = h.toAct, a = i === 0 ? guest(h) : decide(h, STYLES[names[i - 1]], rng, rng, 60);
        if (h.street === 'preflop' && i > 0 && (a.type === 'call' || a.type === 'raise')) { inFor.add(i); if (a.type === 'raise') up.add(i); }
        act(h, a);
      }
      expect(seats.reduce((a, s) => a + s.stack, 0)).toBe(10_000);
      for (const i of inFor) seen[names[i - 1]]++;
      for (const i of up) raised[names[i - 1]]++;
      seats.forEach((s, i) => { gain[i] += s.stack - 2000; });
    }
    return { seen, raised, gain, hands };
  }
  it('gives every player a style of his own', () => {
    const r = table(500, 11, h => (h.currentBet > h.seats[0].bet ? { type: 'fold' } : { type: 'check' }));
    expect(r.seen.rock).toBeLessThan(r.seen.steady);
    expect(r.seen.steady).toBeLessThan(r.seen.daring);
    expect(r.seen.daring).toBeLessThan(r.seen.curious);
    expect(r.raised.daring).toBeGreaterThan(r.raised.steady);
    expect(r.raised.curious).toBeLessThan(r.raised.daring / 2);
  });
  it('is not beaten by somebody who always calls or always pushes everything in', () => {
    const calls = table(700, 21, () => ({ type: 'call' }));
    const shoves = table(700, 22, h => ({ type: 'raise', to: h.seats[0].bet + h.seats[0].stack }));
    expect(calls.gain[0]).toBeLessThan(0);
    expect(shoves.gain[0]).toBeLessThan(0);
  });
});

describe('odds with open cards', () => {
  it('knows the classic match-ups', () => {
    const rng = makeRng(5);
    const [aces, kings] = odds([P('AS AH'), P('KS KD')], [], rng, 6000);
    expect(aces).toBeGreaterThan(0.79);
    expect(aces).toBeLessThan(0.85);
    expect(aces + kings).toBeCloseTo(1, 6);
  });
  it('counts exactly once the flop is there', () => {
    // A flush draw against a pair of aces on the turn: nine cards out of 44 make the flush.
    const [draw, pair] = odds([P('8H 7H'), P('AS KD')], P('AH 2H 9C 3S'), makeRng(1));
    expect(draw).toBeCloseTo(9 / 44, 6);
    expect(pair).toBeCloseTo(35 / 44, 6);
    expect(odds([P('2S 3S'), P('2H 3H')], P('TC JC QC KC AC'), makeRng(1))).toEqual([0.5, 0.5]);
  });
});

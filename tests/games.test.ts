import { describe, expect, it } from 'vitest';
import type { Card } from '../src/rules/cards';
import { handTotal, settle } from '../src/rules/blackjack';
import { evaluate } from '../src/rules/poker';
import { colorOf, covers, parseKey, payout, ratio, WHEEL_ORDER } from '../src/rules/roulette';
import { betAt, spotOf } from '../src/games/roulette/layout';
import { BALLS_PER_GAME, drawOrder, makeCard, PRIZE_PAYS, prizes } from '../src/rules/bingo';
import { makeRng } from '../src/rules/rng';

const c = (s: string): Card => {
  const r = s.slice(0, -1);
  const rank = ({ J: 11, Q: 12, K: 13, A: 14 } as Record<string, number>)[r] ?? Number(r);
  return { rank, suit: s.slice(-1) as Card['suit'] };
};
const h = (s: string) => s.split(' ').map(c);

describe('blackjack', () => {
  it('counts aces as 1 or 11', () => {
    expect(handTotal(h('AS 6H'))).toEqual({ total: 17, soft: true });
    expect(handTotal(h('AS 6H 9D'))).toEqual({ total: 16, soft: false });
    expect(handTotal(h('AS AH KD'))).toEqual({ total: 12, soft: false });
  });
  it('pays blackjack 3 to 2, and not after a split', () => {
    expect(settle(h('AS KH'), h('10D 8C'), 10)).toEqual({ outcome: 'blackjack', payout: 25 });
    expect(settle(h('AS KH'), h('10D 8C'), 10, true)).toEqual({ outcome: 'win', payout: 20 });
    expect(settle(h('10S 8H'), h('10D 8C'), 10).outcome).toBe('push');
    expect(settle(h('10S 8H 5C'), h('10D 6C 9S'), 10).outcome).toBe('lose');
  });
});

describe('poker', () => {
  it('ranks hands', () => {
    expect(evaluate(h('10S JS QS KS AS'))).toBe('royal');
    expect(evaluate(h('AS 2D 3C 4H 5S'))).toBe('straight');
    expect(evaluate(h('JS JD 3C 4H 9S'))).toBe('jacks');
    expect(evaluate(h('10S 10D 3C 4H 9S'))).toBe('pair');
    expect(evaluate(h('9S 9D 9C 4H 4S'))).toBe('fullHouse');
  });
});

describe('roulette', () => {
  it('has 37 pockets, one green', () => {
    expect(new Set(WHEEL_ORDER).size).toBe(37);
    expect(WHEEL_ORDER.filter(n => colorOf(n) === 'green')).toEqual([0]);
  });
  it('pays straight up 35 to 1 and loses outside bets on zero', () => {
    expect(payout({ n17: 10, red: 10 }, 17)).toBe(360);
    expect(payout({ red: 10, d0: 10 }, 0)).toBe(0);
    expect(payout({ c0: 10 }, 34)).toBe(30);
  });
  it('pays bets on several numbers by how many they cover', () => {
    expect(payout({ 'i17.20': 10 }, 20)).toBe(180);
    expect(payout({ 'i16.17.18': 10 }, 16)).toBe(120);
    expect(payout({ 'i0.1.2.3': 10 }, 0)).toBe(90);
    expect(payout({ 'i13.14.15.16.17.18': 10 }, 18)).toBe(60);
    expect(payout({ 'i17.20': 10 }, 21)).toBe(0);
  });
  it('finds every bet where its chips lie, and the house keeps the same edge on all of them', () => {
    const keys = new Set<string>();
    for (let x = -1.65; x < 1.6; x += 0.02) for (let z = -2.7; z < 3; z += 0.02) { const k = betAt(x, z); if (k) keys.add(k); }
    // 37 numbers, 3 + 57 splits, 2 + 12 streets, 1 + 22 corners, 11 six-lines, 3 dozens, 3 columns, 6 even bets.
    expect(keys.size).toBe(37 + 60 + 14 + 23 + 11 + 12);
    for (const k of keys) {
      const s = spotOf(k), b = parseKey(k);
      expect(betAt(s.x, s.z)).toBe(k);
      expect(covers(b).length * (ratio(b) + 1)).toBe(36);
    }
  });
});

describe('bingo', () => {
  it('makes valid cards and pays back less than it costs on average', () => {
    const rng = makeRng(9);
    const card = makeCard(rng);
    expect(card[12]).toBe(0);
    expect(new Set(card).size).toBe(25);
    let paid = 0;
    const games = 20000;
    for (let g = 0; g < games; g++) {
      const k = makeCard(rng);
      const called = new Set(drawOrder(rng).slice(0, BALLS_PER_GAME));
      for (const p of prizes(k, called)) paid += PRIZE_PAYS[p];
    }
    const rtp = paid / games;
    console.log('bingo rtp', rtp);
    expect(rtp).toBeGreaterThan(0.8);
    expect(rtp).toBeLessThan(1);
  });
});

import { describe, expect, it } from 'vitest';
import { advice, dealerShouldHit, handTotal, settle } from '../src/rules/blackjack';
import type { Card, Suit } from '../src/rules/cards';
import { makeRng } from '../src/rules/rng';

const S: Suit[] = ['S', 'H', 'D', 'C'];
/** 'A', 'K', '9' … */
const hand = (t: string): Card[] => t.split(' ').map((r, i) => ({ rank: r === 'A' ? 14 : r === 'K' ? 13 : r === 'Q' ? 12 : r === 'J' ? 11 : Number(r), suit: S[i % 4] }));
const all = { double: true, split: true }, none = { double: false, split: false };
const best = (mine: string, up: string, can = all) => advice(hand(mine), hand(up)[0], can);

describe('blackjack: the best play', () => {
  it('stands and hits on hard hands', () => {
    expect(best('10 7', 'A')).toBe('stand');
    expect(best('10 6', '6')).toBe('stand');
    expect(best('10 6', '7')).toBe('hit');
    expect(best('10 2', '3')).toBe('hit');
    expect(best('10 2', '4')).toBe('stand');
    expect(best('5 3', '6')).toBe('hit');
  });
  it('doubles when the table allows it', () => {
    expect(best('6 5', '10')).toBe('double');
    expect(best('6 5', 'A')).toBe('hit');
    expect(best('6 4', '9')).toBe('double');
    expect(best('6 4', '10')).toBe('hit');
    expect(best('5 4', '3')).toBe('double');
    expect(best('6 5', '10', none)).toBe('hit');
  });
  it('knows soft hands', () => {
    expect(best('A 8', '6')).toBe('stand');
    expect(best('A 7', '9')).toBe('hit');
    expect(best('A 7', '8')).toBe('stand');
    expect(best('A 7', '4')).toBe('double');
    expect(best('A 7', '4', none)).toBe('stand');
    expect(best('A 6', '3')).toBe('double');
    expect(best('A 2', '4')).toBe('hit');
    expect(best('A 2', '5')).toBe('double');
  });
  it('splits what should be split', () => {
    for (const up of ['2', '7', '10', 'A']) { expect(best('A A', up)).toBe('split'); expect(best('8 8', up)).toBe('split'); }
    expect(best('K Q', '6')).toBe('stand');
    expect(best('9 9', '7')).toBe('stand');
    expect(best('9 9', '9')).toBe('split');
    expect(best('5 5', '6')).toBe('double');
    expect(best('8 8', '10', none)).toBe('hit');
  });
  it('beats copying the dealer over many hands', () => {
    // A quick sanity check of the whole strategy: played for real, it loses far less than hitting to 17.
    const rand = makeRng(7);
    const draw = (): Card => ({ rank: 2 + Math.floor(rand() * 13), suit: S[Math.floor(rand() * 4)] });
    const play = (smart: boolean) => {
      let net = 0;
      for (let i = 0; i < 100_000; i++) {
        const me = [draw(), draw()], ollie = [draw(), draw()];
        let bet = 2;
        for (;;) {
          if (handTotal(me).total >= 21) break;
          const a = smart ? advice(me, ollie[0], { double: me.length === 2, split: false }) : handTotal(me).total < 17 ? 'hit' : 'stand';
          if (a === 'stand') break;
          me.push(draw());
          if (a === 'double') { bet = 4; break; }
        }
        if (handTotal(me).total <= 21) while (dealerShouldHit(ollie)) ollie.push(draw());
        net += settle(me, ollie, bet).payout - bet;
      }
      return net / 200_000;
    };
    const smart = play(true), plain = play(false);
    expect(smart).toBeGreaterThan(-0.022);
    expect(smart).toBeGreaterThan(plain + 0.02);
  });
});

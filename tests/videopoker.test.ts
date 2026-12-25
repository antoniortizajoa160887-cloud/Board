import { describe, expect, it } from 'vitest';
import { shuffledDeck, type Card } from '../src/rules/cards';
import { evaluate } from '../src/rules/poker';
import { makeRng } from '../src/rules/rng';
import { adviceFor, duel, TABLES, worth, type VariantId } from '../src/rules/videoPoker';

const hand = (t: string): Card[] => t.split(' ').map(x => ({ rank: ({ T: 10, J: 11, Q: 12, K: 13, A: 14 } as Record<string, number>)[x[0]] ?? +x[0], suit: x[1] as Card['suit'] }));
const rank = (v: VariantId, t: string) => worth(v, hand(t)).rank;

describe('video poker', () => {
  it('names the same hands as the poker table', () => {
    const rng = makeRng(3);
    for (let i = 0; i < 4000; i++) {
      const h = shuffledDeck(rng).slice(0, 5), name = evaluate(h);
      expect(worth('jacks', h).rank).toBe(name === 'pair' || name === 'high' ? null : name);
    }
  });

  it('lets every deuce stand for the best card', () => {
    expect(rank('deuces', 'AS KS QS JS TS')).toBe('royal');
    expect(rank('deuces', '2S KS QS JS TS')).toBe('wildRoyal');
    expect(rank('deuces', '2S 2H 2D 2C 9S')).toBe('deuces4');
    expect(rank('deuces', '2S 9H 9D 9C 9S')).toBe('five');
    expect(rank('deuces', '2S 5H 6H 7H 8H')).toBe('straightFlush');
    expect(rank('deuces', '2S 5H 5D 7H 7D')).toBe('fullHouse');
    expect(rank('deuces', '2S 3H 8D 8H KD')).toBe('three');
    expect(rank('deuces', '3S 3H 8D 8H KD')).toBeNull();
  });

  it('pays more for four alike in Bonus Poker', () => {
    const pay = (t: string) => worth('bonus', hand(t)).pay;
    expect(pay('AS AD AH AC 9S')).toBe(80);
    expect(pay('3S 3D 3H 3C 9S')).toBe(40);
    expect(pay('9H 9D 9S 9C 2S')).toBe(25);
  });

  it('lists the best hand first and pays the bet back at the end', () => {
    for (const v of ['jacks', 'deuces', 'bonus'] as VariantId[]) { expect(TABLES[v][0]).toEqual(['royal', 800]); expect(TABLES[v].at(-1)![1]).toBe(1); }
  });

  it('knows what to hold', () => {
    const held = (v: VariantId, t: string) => adviceFor(v, hand(t)).held.map(Number).join('');
    expect(held('jacks', '4H 5H 6H 7H JD')).toBe('11110');
    expect(held('jacks', 'AS AD 5H 5C 9S')).toBe('11110');
    expect(held('jacks', 'KH KD KS 9C 9D')).toBe('11111');
    expect(held('deuces', '2S 2H 7D 9C KS').slice(0, 2)).toBe('11');
  }, 20000);

  it('doubles only for the higher card', () => {
    const [a, k, k2] = hand('AS KD KH');
    expect([duel(k, a), duel(a, k), duel(k, k2)]).toEqual([1, -1, 0]);
  });
});

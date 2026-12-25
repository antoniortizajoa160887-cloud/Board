import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/rules/rng';
import { BOXES, boxScore, botBox, botKeep, done, rollDie, score, total, type Sheet } from '../src/rules/dice';
import { rumScore, findMelds, fishAsk, fishBot, isRun, isSet, newFish, newRummy, bestMelds, rumDo, rumNext, handValue } from '../src/rules/rummy';

describe('Five Dice and Pearl Diver', () => {
  it('scores the boxes', () => {
    expect(boxScore('full', [2, 2, 3, 3, 3])).toBe(25);
    expect(boxScore('small', [1, 2, 3, 4, 6])).toBe(30);
    expect(boxScore('large', [2, 3, 4, 5, 6])).toBe(40);
    expect(boxScore('four', [5, 5, 5, 5, 2])).toBe(22);
    expect(boxScore('five', [6, 6, 6, 6, 6])).toBe(50);
    expect(boxScore('threes', [3, 3, 1, 3, 2])).toBe(9);
  });
  it('a bot fills a whole sheet', () => {
    const rng = makeRng(3);
    const s: Sheet = {};
    for (let t = 0; t < 13; t++) {
      let d = Array.from({ length: 5 }, () => rollDie(rng));
      for (let r = 0; r < 2; r++) { const k = botKeep(s, d); d = d.map((v, i) => (k[i] ? v : rollDie(rng))); }
      score(s, botBox(s, d), d);
    }
    expect(done(s)).toBe(true);
    expect(BOXES.every(b => s[b] !== undefined)).toBe(true);
    expect(total(s)).toBeGreaterThan(50);
  });
});

describe('Rummy and Go Fish', () => {
  it('knows sets and runs (aces low)', () => {
    expect(isSet([{ rank: 7, suit: 'S' }, { rank: 7, suit: 'H' }, { rank: 7, suit: 'D' }])).toBe(true);
    expect(isRun([{ rank: 14, suit: 'S' }, { rank: 2, suit: 'S' }, { rank: 3, suit: 'S' }])).toBe(true);
    expect(isRun([{ rank: 13, suit: 'S' }, { rank: 14, suit: 'S' }, { rank: 2, suit: 'S' }])).toBe(false);
    expect(findMelds([{ rank: 4, suit: 'H' }, { rank: 5, suit: 'H' }, { rank: 6, suit: 'H' }, { rank: 9, suit: 'C' }]).length).toBe(1);
  });
  it('finds the melds that use the most cards, never a card twice', () => {
    const c = (rank: number, suit: 'S' | 'H' | 'D' | 'C') => ({ rank, suit });
    const hand = [c(4, 'H'), c(5, 'H'), c(6, 'H'), c(7, 'H'), c(6, 'S'), c(6, 'D'), c(6, 'C'), c(13, 'S')];
    const best = bestMelds(hand), used = best.flat();
    expect(used.length).toBe(7);
    expect(new Set(used).size).toBe(7);
    expect(bestMelds([c(14, 'S'), c(2, 'S'), c(3, 'S'), c(4, 'S')])[0].length).toBe(4);
    expect(bestMelds([c(12, 'S'), c(13, 'S'), c(14, 'S')])).toEqual([]);
    expect(handValue([c(14, 'S'), c(13, 'S'), c(9, 'H')])).toBe(20);
  });

  it('bots play Rummy rounds to the end without losing cards', () => {
    const rng = makeRng(6);
    for (let n = 0; n < 60; n++) {
      const g = newRummy(rng, 2 + (n % 3));
      let guard = 0;
      while (g.winner === null && guard++ < 6000) rumDo(g, rumNext(g));
      expect(g.winner).not.toBeNull();
      const cards = g.hands.flat().length + g.stock.length + g.discard.length + g.melds.flat().length;
      expect(cards).toBe(52);
      expect(rumScore(g)).toBeGreaterThanOrEqual(0);
    }
  });
  it('bots play Go Fish until all 13 books are made', () => {
    const rng = makeRng(7);
    for (let n = 0; n < 60; n++) {
      const g = newFish(rng, 2 + (n % 3));
      let guard = 0;
      while (!g.over && guard++ < 2000) { const [t, r] = fishBot(g, rng); fishAsk(g, t, r); }
      expect(g.over).toBe(true);
      expect(g.books.flat().length).toBe(13);
    }
  });
});

describe('Memory match', () => {
  it('deals pairs and Ollie with a perfect memory clears the board', async () => {
    const { deal, olliePick, stars } = await import('../src/rules/memory');
    const rng = makeRng(3);
    const deck = deal(rng, 24, 36);
    expect(deck.length).toBe(24);
    expect(new Set(deck).size).toBe(12);
    const open = deck.map(() => false), seen = new Map<number, number>();
    let turns = 0;
    while (open.some(o => !o) && turns < 200) {
      turns++;
      const a = olliePick(deck, open, seen, rng); seen.set(a, deck[a]);
      const b = olliePick(deck, open, seen, rng, a); seen.set(b, deck[b]);
      if (deck[a] === deck[b]) { open[a] = open[b] = true; seen.delete(a); seen.delete(b); }
    }
    expect(open.every(Boolean)).toBe(true);
    expect(turns).toBeLessThan(40);
    expect(stars(6, 9)).toBe(3);
    expect(stars(6, 30)).toBe(1);
  });
});

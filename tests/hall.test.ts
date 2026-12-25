import { describe, expect, it } from 'vitest';
import { ALL_BALLS, columnOf, makeCard, numberOf, POTS } from '../src/rules/bingo';
import { callAll, deckOf, finished, lines, missing, payouts, type Board } from '../src/rules/hall';
import { newBoard, PIC_IDS, PIC_POTS, PICS } from '../src/rules/pictures';
import { BOARD_COUNT, CALLED_POTS, cardKey, cardOf, freeBoards, NUMBERED, orphans, playRound, pokerPayouts, POT_COUNT } from '../src/rules/pokerBingo';
import { newDeck } from '../src/rules/cards';
import { makeRng } from '../src/rules/rng';

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe('the calling', () => {
  it('knows rows, columns and both diagonals', () => {
    expect(lines(5).length).toBe(12);
    expect(lines(4).length).toBe(10);
    expect(lines(4)).toContainEqual([0, 5, 10, 15]);
    expect(lines(4)).toContainEqual([3, 6, 9, 12]);
    expect(lines(5)).toContainEqual([4, 8, 12, 16, 20]);
  });

  it('counts what is missing and treats an empty cell as covered', () => {
    const card = makeCard(makeRng(3));
    expect(missing(card, POTS[0], new Set())).toBe(4);
    expect(missing(card, POTS[1], new Set())).toBe(4);
    expect(missing(card, POTS[2], new Set())).toBe(24);
    const called = new Set([10, 11, 13].map(i => card[i]));
    expect(missing(card, POTS[0], called)).toBe(1);
    called.add(card[14]);
    expect(missing(card, POTS[0], called)).toBe(0);
    expect(finished(card, POTS[0], called)).toEqual([[10, 11, 12, 13, 14]]);
  });

  it('gives each pot to the first who has it, and stops at the last pot', () => {
    const rng = makeRng(8);
    for (let g = 0; g < 150; g++) {
      const seats: Board[][] = [[makeCard(rng), makeCard(rng)], [makeCard(rng)], [makeCard(rng), makeCard(rng), makeCard(rng)]];
      const round = callAll(deckOf(ALL_BALLS, rng), POTS, seats);
      const called = new Set<string>();
      const open = new Set(POTS.map(p => p.id));
      for (const [k, call] of round.calls.entries()) {
        for (const pot of POTS) if (open.has(pot.id)) for (const s of seats) for (const b of s) expect(missing(b, pot, called)).toBeGreaterThan(0);
        called.add(call.id);
        for (const pot of POTS) {
          const who = seats.flatMap((s, i) => (s.some(b => missing(b, pot, called) === 0) ? [i] : []));
          if (open.has(pot.id) && who.length) { expect(call.won[pot.id]).toEqual(who); open.delete(pot.id); }
        }
        expect(open.has('full')).toBe(k < round.calls.length - 1);
      }
      expect(sum(payouts(round.winners, 35, 3))).toBe(35 * POTS.length);
    }
  });

  it('splits a pot, odd chips to the first', () => {
    expect(payouts({ five: [1, 2], corners: [], full: [0] }, 25, 3)).toEqual([25, 13, 12]);
  });

  it('is fair: more cards win more, in step with what they cost', () => {
    const rng = makeRng(21);
    const won = [0, 0];
    const games = 1500;
    for (let g = 0; g < games; g++) {
      const seats: Board[][] = [[makeCard(rng), makeCard(rng), makeCard(rng)], [makeCard(rng)]];
      payouts(callAll(deckOf(ALL_BALLS, rng), POTS, seats).winners, 4, 2).forEach((v, i) => { won[i] += v; });
    }
    expect(won[0] / games).toBeGreaterThan(8.6);
    expect(won[0] / games).toBeLessThan(9.4);
    expect(sum(won)).toBe(games * 12);
  });
});

describe('Bingo', () => {
  it('prints five numbers of the right fifteen in every column', () => {
    const rng = makeRng(9);
    for (let g = 0; g < 100; g++) {
      const card = makeCard(rng);
      expect(card[12]).toBe('');
      expect(new Set(card).size).toBe(25);
      card.forEach((id, i) => { if (id) expect(columnOf(numberOf(id))).toBe(i % 5); });
    }
  });
});

describe('Picture Bingo', () => {
  it('has 36 pictures and boards of 16 different ones, and ends on a full board', () => {
    expect(PICS.length).toBe(36);
    expect(new Set(PIC_IDS).size).toBe(36);
    const rng = makeRng(4);
    for (let g = 0; g < 100; g++) {
      const seats = [[newBoard(rng), newBoard(rng)], [newBoard(rng)], [newBoard(rng)]];
      for (const b of seats.flat()) expect(new Set(b).size).toBe(16);
      const round = callAll(deckOf(PIC_IDS, rng), PIC_POTS, seats);
      expect(round.winners.five.length).toBeGreaterThan(0);
      expect(round.winners.full.length).toBeGreaterThan(0);
      expect(sum(payouts(round.winners, 20, 3))).toBe(40);
    }
  });
});

describe('Poker Bingo', () => {
  it('has 24 fixed boards of 25 different real cards', () => {
    expect(NUMBERED.length).toBe(BOARD_COUNT);
    const real = new Set(newDeck().map(cardKey));
    for (const b of NUMBERED) {
      expect(new Set(b).size).toBe(25);
      for (const id of b) { expect(real.has(id)).toBe(true); expect(cardKey(cardOf(id))).toBe(id); }
    }
    expect(new Set(NUMBERED.map(b => b.join())).size).toBe(BOARD_COUNT);
  });

  it('stops at five in a row and pays out every chip', () => {
    const rng = makeRng(7);
    for (let g = 0; g < 200; g++) {
      const free = freeBoards(rng, [1, 13]);
      expect(free).not.toContain(13);
      const seats = [[1, 13], [free[0]], [free[1], free[2]]].map(s => s.map(n => NUMBERED[n - 1]));
      const r = playRound(rng, seats);
      expect(r.winners.five.length).toBeGreaterThan(0);
      expect(r.calls[r.calls.length - 1].won.five).toEqual(r.winners.five);
      expect(r.winners.poker.length).toBeGreaterThan(0);
      expect(new Set(r.hands.flat().map(cardKey)).size).toBe(15);
      expect(sum(pokerPayouts(r, 25, 3))).toBe(25 * POT_COUNT);
    }
  });

  it('moves a pot nobody won to the poker pot', () => {
    const round = { calls: [], winners: { center: [0, 1], corners: [], five: [1], poker: [0] } };
    expect(CALLED_POTS.length).toBe(3);
    expect(orphans(round)).toBe(1);
    expect(pokerPayouts(round, 20, 2)).toEqual([50, 30]);
  });
});

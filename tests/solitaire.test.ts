import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/rules/rng';
import { advice, allowed, atHome, copy, drawCards, HOME, ideas, newSol, open, pack, playOut, shift, solved, target, unpack, WASTE, winnable, type Sol } from '../src/rules/solitaire';
import type { Card, Suit } from '../src/rules/cards';

const c = (t: string): Card => ({ rank: 'xx23456789TJQKA'.indexOf(t[0]), suit: t[1] as Suit });
const sol = (rows: string[], o: Partial<Record<'waste' | 'stock', string>> = {}): Sol => ({
  rows: Array.from({ length: 7 }, (_, i) => (rows[i] ?? '').split(' ').filter(Boolean).map(t => c(t.replace('*', '')))),
  down: Array.from({ length: 7 }, (_, i) => (rows[i] ?? '').split(' ').filter(t => t.endsWith('*')).length),
  homes: [[], [], [], []], waste: (o.waste ?? '').split(' ').filter(Boolean).map(c), stock: (o.stock ?? '').split(' ').filter(Boolean).map(c), draw: 1,
});

describe('solitaire', () => {
  it('deals seven rows with one open card each', () => {
    const s = newSol(makeRng(3), 1);
    expect(s.rows.map(r => r.length)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(s.down).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(s.stock.length).toBe(24);
  });
  it('builds rows down in changing colours and homes up by suit', () => {
    const s = sol(['8S', '7H', '7C', '9D 8C', '', 'AS'], { waste: 'KD' });
    expect(allowed(s, { from: 1, n: 1, to: 0 })).toBe(true);
    expect(allowed(s, { from: 2, n: 1, to: 0 })).toBe(false);
    expect(allowed(s, { from: 1, n: 1, to: 4 })).toBe(false);
    expect(allowed(s, { from: WASTE, n: 1, to: 4 })).toBe(true);
    expect(allowed(s, { from: 5, n: 1, to: HOME })).toBe(true);
    expect(allowed(s, { from: 5, n: 1, to: HOME + 1 })).toBe(false);
    expect(target(s, 5, 1)).toBe(HOME);
    expect(target(s, 1, 1)).toBe(0);
  });
  it('moves a run, turns the card below and keeps face-down cards where they are', () => {
    const s = sol(['4C* 9H 8S 7D', 'TS']);
    expect(allowed(s, { from: 0, n: 4, to: 1 })).toBe(false);
    expect(allowed(s, { from: 0, n: 3, to: 1 })).toBe(true);
    expect(shift(s, { from: 0, n: 3, to: 1 })).toBe(true);
    expect(s.down[0]).toBe(0);
    expect(s.rows[1].length).toBe(4);
  });
  it('goes through the stock in ones and threes and starts over', () => {
    for (const draw of [1, 3] as const) {
      const s = newSol(makeRng(9), draw), order = [...s.stock];
      for (let i = 0; i < 24 / draw; i++) expect(drawCards(s)).toBe('draw');
      expect(s.waste.length).toBe(24);
      expect(drawCards(s)).toBe('again');
      expect(s.stock).toEqual(order);
    }
  });
  it('gives only legal advice', () => {
    for (let k = 0; k < 40; k++) {
      const s = newSol(makeRng(k), k % 2 ? 3 : 1);
      for (let i = 0; i < 160; i++) {
        for (const m of ideas(s)) expect(allowed(s, m)).toBe(true);
        const a = advice(s);
        if (!a) break;
        if (a === 'draw') drawCards(s); else shift(s, a);
        expect(s.rows.flat().length + s.homes.flat().length + s.waste.length + s.stock.length).toBe(52);
      }
    }
  });
  it('finds deals that can be won, and shows how', () => {
    for (const draw of [1, 3] as const) for (let k = 0; k < 6; k++) {
      const rng = makeRng(100 + k), s = winnable(rng, draw);
      let way = null;
      for (let i = 0; i < 400 && !way; i++) way = playOut(s, rng);
      expect(way).not.toBeNull();
      const t = copy(s);
      for (const m of way!) if (m === 'draw') drawCards(t); else { expect(allowed(t, m)).toBe(true); shift(t, m); }
      expect(solved(t)).toBe(true);
    }
  });
  it('can always finish once everything lies open', () => {
    for (let k = 0; k < 30; k++) {
      const rng = makeRng(k), s = winnable(rng, 1);
      const way = (() => { for (;;) { const w = playOut(s, rng); if (w) return w; } })();
      for (const m of way) { if (open(s)) break; if (m === 'draw') drawCards(s); else shift(s, m); }
      if (solved(s)) continue;
      for (let i = 0; i < 400 && !solved(s); i++) {
        const from = [0, 1, 2, 3, 4, 5, 6, WASTE].find(p => { const t = target(s, p, 1); return t !== null && t >= HOME; });
        if (from === undefined) drawCards(s); else shift(s, { from, n: 1, to: target(s, from, 1)! });
      }
      expect(solved(s)).toBe(true);
    }
  });
  it('can be kept as text', () => {
    const s = newSol(makeRng(5), 3);
    for (let i = 0; i < 30; i++) { const a = advice(s); if (a === 'draw') drawCards(s); else if (a) shift(s, a); }
    expect(unpack(pack(s))).toEqual(s);
    expect(atHome(unpack(pack(s))!)).toBe(atHome(s));
    expect(unpack('nonsense')).toBeNull();
  });
});

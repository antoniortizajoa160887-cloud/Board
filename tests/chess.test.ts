import { describe, expect, it } from 'vitest';
import { Chess, spell } from '../src/rules/chess';
import { ponder, think } from '../src/rules/chessbot';
import { makeRng } from '../src/rules/rng';

function count(c: Chess, depth: number): number { const m = c.moves(); if (depth === 1) return m.length; let n = 0; for (const x of m) { c.play(x); n += count(c, depth - 1); c.back(); } return n; }
const go = (c: Chess, line: string) => { for (const w of line.split(' ')) { const m = c.moves().find(x => spell(x) === w); if (m === undefined) throw new Error(`${w} is not allowed`); c.play(m); } return c; };

describe('chess', () => {
  it('finds exactly the moves that exist', () => {
    expect(count(new Chess(), 3)).toBe(8902); expect(count(new Chess(), 4)).toBe(197281);
    // Known test positions with castling, taking in passing, pins and promotions.
    expect(count(new Chess('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), 3)).toBe(97862);
    expect(count(new Chess('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), 4)).toBe(43238);
    expect(count(new Chess('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1'), 3)).toBe(9467);
    expect(count(new Chess('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8'), 3)).toBe(62379);
  });
  it('puts everything back', () => {
    const c = new Chess('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), b = c.b.join(), h = [c.h1, c.h2]; count(c, 2);
    expect(c.b.join()).toBe(b); expect([c.h1, c.h2]).toEqual(h);
  });
  it('knows how a game ends', () => {
    expect(go(new Chess(), 'f2f3 e7e5 g2g4 d8h4').end()).toBe('mate');
    expect(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').end()).toBe('stuck');
    expect(new Chess('7k/8/6K1/8/8/8/8/6N1 b - - 0 1').end()).toBe('bare');
    expect(new Chess('7k/8/6K1/8/8/8/8/6R1 b - - 100 80').end()).toBe('quiet');
    const c = go(new Chess(), 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1'); expect(c.end()).toBe(null); expect(go(c, 'f6g8').end()).toBe('three');
  });
});

const finish = <R,>(it: Generator<void, R>) => { let r = it.next(); while (!r.done) r = it.next(); return r.value; };
describe('chess friends', () => {
  it('see a mate and a hanging queen', () => {
    // Mate in two: a queen gives herself up for a smothered king.
    const a = new Chess('r6k/6pp/7N/8/8/1Q6/6PP/6K1 w - - 0 1'); expect(spell(finish(think(a, { depth: 5, ms: 4000 }))!.move)).toBe('b3g8');
    const b = new Chess('rnb1kbnr/pppp1ppp/8/4p1q1/3PP3/8/PPP2PPP/RNBQKBNR w KQkq - 1 3'); expect(spell(finish(ponder(b, 2, makeRng(3))))).toBe('c1g5');
  });
  it('the one who thinks longer wins', () => {
    let won = 0, lost = 0;
    for (let g = 0; g < 4; g++) {
      const rng = makeRng(g + 5), c = new Chess(), strong = g % 2 ? 1 : -1; let e = c.end();
      while (!e && c.n < 160) { const m = finish(ponder(c, c.side === strong ? 2 : 1, rng)); expect(c.moves()).toContain(m); c.play(m); e = c.end(); }
      if (e === 'mate') { if (c.side === strong) lost++; else won++; }
    }
    expect(won).toBeGreaterThanOrEqual(2); expect(lost).toBe(0);
  }, 40000);
});

import { describe, expect, it } from 'vitest';
import { Arch, around, CANNON, holds, inside, LINE, places, ROW, SWING, W, xOf, yOf, type Outcome } from '../src/rules/bubbles';
import { makeRng } from '../src/rules/rng';

const empty = (patience = 5) => new Arch(1, patience, makeRng(3), false);
const best = (a: Arch, n = 70) => {
  let top = { turn: 0, v: -1e9 };
  for (let i = 0; i <= n; i++) {
    const turn = -SWING + (2 * SWING * i) / n, p = a.aim(turn), same = around(p.r, p.c).map(([r, c]) => a.get(r, c)).filter(b => b?.kind === 'glass' && b.hue === a.now.hue), size = same.length ? a.group(same[0]!).length + same.length - 1 : 0;
    const turtle = around(p.r, p.c).some(([r, c]) => a.get(r, c)?.kind === 'turtle') ? 2 : 0, v = (a.now.kind !== 'glass' ? 6 + turtle * 3 : size >= 2 ? 10 + size + turtle * 4 + same.flatMap(s => a.group(s!)).filter(g => around(g.r, g.c).some(([r, c]) => a.get(r, c)?.kind === 'turtle')).length * 6 : size) - yOf(p.r) * 0.25;
    if (v > top.v) top = { turn, v };
  }
  return a.aim(top.turn);
};

describe('the arch', () => {
  it('has one place at the top, six below, and full rows from the fifth on', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(r => [...Array(places(r)).keys()].filter(c => inside(r, c)).length)).toEqual([1, 6, 7, 8, 9, 8, 9]);
    expect(holds(0, 4)).toBe(true); expect(holds(1, 1)).toBe(true); expect(holds(2, 4)).toBe(false); expect(holds(6, 0)).toBe(false);
  });
  it('neighbours are one bubble apart', () => { for (const r of [3, 4]) for (const [u, v] of around(r, 3)) expect(Math.hypot(xOf(u, v) - xOf(r, 3), yOf(u) - yOf(r))).toBeCloseTo(1, 5); });
});

describe('a shot', () => {
  it('goes straight up to the arch', () => { const p = empty().aim(0); expect([p.r, p.c]).toEqual([0, 4]); expect(p.pts[0]).toEqual([W / 2, CANNON]); });
  it('bounces off the sides and never leaves the frame', () => {
    const a = empty();
    for (let t = -SWING; t <= SWING; t += 0.05) { const p = a.aim(t); for (const [x] of p.pts) { expect(x).toBeGreaterThan(0.4); expect(x).toBeLessThan(W - 0.4); } expect(inside(p.r, p.c)).toBe(true); expect(holds(p.r, p.c)).toBe(true); }
    expect(a.aim(1.2).pts.length).toBeGreaterThan(2);
  });
  it('stays beside the bubble it touches', () => { const a = empty(); a.put(0, 4, 'glass', 1); const p = a.aim(0); expect(p.r).toBe(1); expect([3, 4]).toContain(p.c); });
});

describe('bursting', () => {
  it('needs three of a colour and lets loose ones fall', () => {
    const a = empty(); a.put(0, 4, 'glass', 1); a.put(1, 3, 'glass', 1); a.put(2, 3, 'glass', 2); a.put(2, 4, 'stone', 0); a.put(1, 1, 'glass', 3);
    a.now = { kind: 'glass', hue: 1 }; const o = a.land(1, 4);
    expect(o.popped.length).toBe(3); expect(o.fell.map(b => b.kind).sort()).toEqual(['glass', 'stone']); expect(o.stuck).toBeNull(); expect(a.cells.size).toBe(1);
  });
  it('two are not enough, and every miss brings the arch closer', () => {
    const a = empty(2); a.put(0, 4, 'glass', 1); a.now = { kind: 'glass', hue: 1 }; a.next = { kind: 'glass', hue: 2 };
    let o = a.land(1, 3); expect(o.stuck).not.toBeNull(); expect(o.lower).toBe(false); a.now = { kind: 'glass', hue: 4 }; o = a.land(1, 4); expect(o.lower).toBe(true); expect(a.down).toBe(1);
  });
  it('frees the turtles beside a burst and those that fall', () => {
    const a = empty(); a.put(0, 4, 'glass', 1); a.put(1, 3, 'glass', 1); a.put(2, 3, 'turtle', 0); a.put(3, 3, 'turtle', 0);
    a.now = { kind: 'glass', hue: 1 }; const o = a.land(1, 4); expect(o.freed.length).toBe(2); expect(o.clear).toBe(true); expect(o.points).toBeGreaterThan(500);
  });
  it('a spark takes its row along, a bolt too, a blast the neighbourhood', () => {
    const a = empty(); for (let c = 0; c < 9; c++) a.put(4, c, c === 4 ? 'spark' : c % 2 ? 'stone' : 'glass', c % 3); a.put(3, 3, 'glass', 5); a.put(3, 4, 'glass', 5); a.put(2, 4, 'glass', 5); a.put(1, 3, 'stone', 0); a.put(0, 4, 'stone', 0);
    a.now = { kind: 'glass', hue: 5 }; const o = a.land(2, 3); expect(o.popped.length).toBe(13);
    const b = empty(); for (let c = 0; c < 9; c++) b.put(4, c, 'stone', 0); b.now = { kind: 'bolt', hue: 0 }; b.cells.delete(4 * 16 + 4); expect(b.land(4, 4).popped.length).toBe(9);
    const d = empty(); d.put(0, 4, 'stone', 0); d.put(1, 3, 'stone', 0); d.now = { kind: 'blast', hue: 0 }; expect(d.land(1, 4).popped.length).toBe(3);
  });
  it('a rainbow bubble bursts every colour it touches with two or more', () => {
    const a = empty(); a.put(0, 4, 'glass', 1); a.put(1, 3, 'glass', 1); a.put(1, 5, 'glass', 2); a.put(1, 6, 'glass', 2); a.now = { kind: 'rainbow', hue: 0 };
    expect(a.land(1, 4).popped.length).toBe(5);
  });
  it('the wave takes the lowest rows and lifts the arch', () => { const a = empty(); a.down = 6; a.put(0, 4, 'glass', 1); for (let r = 1; r < 9; r++) a.put(r, 3, 'glass', r % 3); expect(a.lowest).toBeGreaterThan(LINE); const out = a.wave(); expect(out.length).toBeGreaterThan(2); expect(a.down).toBe(4); expect(a.lowest).toBeLessThan(LINE - 3 * ROW); });
});

describe('the levels', () => {
  it('hang from the arch, hold turtles and stay above the line', () => {
    for (let l = 1; l <= 24; l++) { const a = new Arch(l, 5, makeRng(l * 7)); expect(a.loose().length).toBe(0); expect(a.turtles).toBeGreaterThanOrEqual(4); expect(a.lowest).toBeLessThan(LINE - 2); expect(a.cells.size).toBeGreaterThan(28); }
  });
  it('can be won by a simple player', () => {
    const shots: number[] = [], waves: number[] = [];
    for (let l = 1; l <= 16; l++) {
      const a = new Arch(l, 5, makeRng(l * 13)); let n = 0, w = 0, o: Outcome | null = null;
      while (n < 160 && !o?.clear) { const p = best(a); o = a.land(p.r, p.c); n++; if (o.crossed && !o.clear) { a.wave(); w++; if (!a.turtles) break; } }
      shots.push(n); waves.push(w); expect(n).toBeLessThan(160);
    }
    console.log('shots', shots.join(' '), '| waves', waves.join(' '));
  });
});

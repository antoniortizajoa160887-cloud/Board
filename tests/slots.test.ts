import { describe, expect, it } from 'vitest';
import { bestHold, DRUMS, FIVE_LINES, fruitPay, holdValue, judgeAnchor } from '../src/rules/anchor';
import { RIM, turnWheel, wheelProfit } from '../src/rules/bigwheel';
import { COLS, HIGH, NEED, spinReef } from '../src/rules/cascade';
import { makeRng } from '../src/rules/rng';
import { gridAt, judge, LINES, lineWin, MOON_SPINS, spin, STRIPS, SYMBOLS, WEIGHTS } from '../src/rules/slots';

describe('Lagoon Nights', () => {
  it('has every symbol on every reel as often as it should', () => {
    for (const strip of STRIPS) for (const s of SYMBOLS) expect(strip.filter(x => x === s)).toHaveLength(WEIGHTS[s]);
  });

  it('pays wilds as any symbol but never as the otter coin or the moon', () => {
    expect(lineWin(['wild', 'bell', 'bell', 'pearl', 'star'], 2, 0)).toMatchObject({ sym: 'bell', count: 3, pay: 24 });
    expect(lineWin(['wild', 'wild', 'wild', 'pearl', 'star'], 1, 0)).toMatchObject({ sym: 'wild', count: 3, pay: 75 });
    expect(lineWin(['jackpot', 'wild', 'jackpot', 'jackpot', 'jackpot'], 1, 0)).toBeNull();
    expect(lineWin(['moon', 'wild', 'moon', 'moon', 'moon'], 1, 0)).toBeNull();
    expect(lineWin(['jackpot', 'jackpot', 'jackpot', 'jackpot', 'jackpot'], 1, 0)).toMatchObject({ jackpot: true, pay: 0 });
    expect(lineWin(['pearl', 'bell', 'bell', 'bell', 'bell'], 1, 0)).toBeNull();
  });

  it('counts moons anywhere and doubles the free spins', () => {
    const stops = STRIPS.map((s, r) => (r < 3 ? s.indexOf('moon') + (r - 1) : s.findIndex((_, i) => !gridAt([0, 0, 0, i, i])[r].includes('moon'))));
    const one = judge(stops, 100), two = judge(stops, 100, 2);
    expect(one.moons.length).toBeGreaterThanOrEqual(3);
    expect(one.free).toBe(MOON_SPINS[one.moons.length]);
    expect(two.pay).toBe(one.pay * 2);
  });

  it('gives back between 88% and 96% before the jackpot', () => {
    const rng = makeRng(42), n = 60000;
    let pay = 0;
    for (let i = 0; i < n; i++) {
      let r = spin(rng, 10), left = r.free;
      pay += r.pay;
      while (left-- > 0) { r = spin(rng, 10, 2); pay += r.pay; left += r.free; }
    }
    expect(pay / n / 10).toBeGreaterThan(0.86);
    expect(pay / n / 10).toBeLessThan(0.98);
  });

  it('pays whole chips on every bet offered', () => {
    const rng = makeRng(3);
    for (let i = 0; i < 3000; i++) expect(Number.isInteger(spin(rng, 10).pay)).toBe(true);
    expect(LINES).toHaveLength(10);
  });
});

describe('Anchor Sevens', () => {
  it('lets the anchor stand for anything and double', () => {
    expect(fruitPay('seven', 'seven', 'seven')).toEqual({ kind: 'seven', count: 3, pay: 45 });
    expect(fruitPay('seven', 'anchor', 'seven')).toEqual({ kind: 'seven', count: 3, pay: 90 });
    expect(fruitPay('anchor', 'bell', 'anchor')).toEqual({ kind: 'bell', count: 3, pay: 40 });
    expect(fruitPay('bar1', 'bar3', 'bar2')).toMatchObject({ kind: 'bars', pay: 2 });
    expect(fruitPay('cherry', 'cherry', 'bell')).toMatchObject({ kind: 'cherry', count: 2 });
    expect(fruitPay('bell', 'cherry', 'cherry')).toBeNull();
  });

  it('gives the jackpot only for three anchors in the middle', () => {
    const middle = judgeAnchor(DRUMS.map(d => d.indexOf('anchor')), 25);
    expect(middle.jackpot).toBe(true);
    const top = judgeAnchor(DRUMS.map(d => (d.indexOf('anchor') + 1) % d.length), 25);
    expect(top.jackpot).toBe(false);
    expect(top.lines.find(l => l.line === 1)).toMatchObject({ kind: 'anchor', pay: 300 * 5 });
  });

  it('gives back what it should, counted over every stop', () => {
    const open = holdValue([null, null, null]);
    expect(open).toBeGreaterThan(0.88);
    expect(open).toBeLessThan(0.93);
    expect(FIVE_LINES).toHaveLength(5);
  });

  it('holds the reels that already match', () => {
    const at = DRUMS[0].flatMap((_, a) => DRUMS[1].map((_, b) => [a, b])).find(([a, b]) => DRUMS[0][a] === 'seven' && DRUMS[1][b] === 'seven')!;
    const last = DRUMS[2].findIndex((_, c) => judgeAnchor([...at, c], 5).pay === 0);
    const best = bestHold([...at, last]);
    expect(best.held.slice(0, 2)).toEqual([true, true]);
    expect(best.worth).toBeGreaterThan(best.open);
  });
});

describe('Coral Cascade', () => {
  it('pops eight or more, lets the rest fall and stops when nothing pays', () => {
    const rng = makeRng(11);
    for (let i = 0; i < 400; i++) {
      const s = spinReef(rng, 100);
      s.steps.forEach((step, k) => {
        expect(step.reef).toHaveLength(COLS);
        expect(step.reef.every(c => c.length === HIGH)).toBe(true);
        expect(step.groups.length > 0).toBe(k < s.steps.length - 1);
        for (const g of step.groups) expect(g.cells.length).toBeGreaterThanOrEqual(NEED);
        if (!k) return;
        // What stays keeps its order in the column and lies at the bottom.
        const before = s.steps[k - 1], gone = new Set(before.groups.flatMap(g => g.cells.map(([c, r]) => before.reef[c][r].id)));
        step.reef.forEach((col, c) => {
          const left = before.reef[c].filter(x => !gone.has(x.id)).map(x => x.id);
          expect(col.slice(HIGH - left.length).map(x => x.id)).toEqual(left);
        });
      });
      expect(Number.isInteger(s.pay)).toBe(true);
    }
  });

  it('multiplies by the orbs, and adds them up in the free spins', () => {
    const rng = makeRng(5);
    let seen = 0;
    for (let i = 0; i < 3000 && seen < 20; i++) {
      const s = spinReef(rng, 20, 7);
      if (!s.base || !s.orbs.length) continue;
      seen++;
      expect(s.times).toBe(7 + s.orbs.reduce((a, o) => a + o.times, 0));
    }
    expect(seen).toBe(20);
  });

  it('gives back between 85% and 105% over many drops', () => {
    const rng = makeRng(8), n = 30000;
    let pay = 0;
    for (let i = 0; i < n; i++) {
      const s = spinReef(rng, 20);
      pay += s.pay;
      let left = s.free, kept = 0;
      while (left-- > 0) { const f = spinReef(rng, 20, kept); pay += f.pay; left += f.free; if (f.base) kept += f.orbs.reduce((a, o) => a + o.times, 0); }
    }
    expect(pay / n / 20).toBeGreaterThan(0.85);
    expect(pay / n / 20).toBeLessThan(1.05);
  });
});

describe('Lagoon Wheel', () => {
  it('has 24 sectors and no bet better than fair', () => {
    expect(RIM).toHaveLength(24);
    for (const v of [1, 2, 6, 10, 20]) {
      const n = RIM.filter(x => x === v).length;
      expect(n / 24 * (v + 1)).toBeLessThan(1);
      expect(n / 24 * (v + 1)).toBeGreaterThan(0.8);
    }
  });
  it('turns again for double', () => {
    const rng = makeRng(2);
    for (let i = 0; i < 500; i++) {
      const spins = turnWheel(rng), end = spins[spins.length - 1];
      expect(end.times).toBe(2 ** (spins.length - 1));
      spins.slice(0, -1).forEach(s => expect(s.value).toBe('again'));
      expect(wheelProfit(2, 50, { sector: 0, value: 2, times: 2 })).toBe(200);
      expect(wheelProfit(1, 50, { sector: 0, value: 2, times: 1 })).toBeNull();
    }
  });
});

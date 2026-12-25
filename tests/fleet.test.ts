import { describe, expect, it } from 'vitest';
import { afloat, aimAt, CARRIER, fire, fits, heat, isSunk, lost, N, nearest, newSea, open, placeFleet, reach, shipAt, SHIPS, sonar, squares, torpedo, whole, wish } from '../src/rules/fleet';
import { makeRng } from '../src/rules/rng';

const touch = (a: number[], b: number[]) => a.some(i => b.some(j => Math.abs(Math.floor(i / N) - Math.floor(j / N)) <= 1 && Math.abs((i % N) - (j % N)) <= 1));

describe('sea fleet', () => {
  it('places ships straight, inside, and never touching', () => {
    const rng = makeRng(5);
    for (let n = 0; n < 300; n++) {
      const boats = placeFleet(rng), all = boats.map((b, k) => squares(k, b));
      expect(all.flat()).toHaveLength(17); expect(new Set(all.flat()).size).toBe(17);
      for (let i = 0; i < 5; i++) { expect(fits(boats, i, boats[i])).toBe(true); for (let j = 0; j < i; j++) expect(touch(all[i], all[j])).toBe(false); }
    }
  });
  it('finds the closest free place for a ship that is moved or turned', () => {
    const rng = makeRng(6);
    for (let n = 0; n < 300; n++) {
      const boats = placeFleet(rng), k = n % 5, want = { r: Math.floor(rng() * 10), c: Math.floor(rng() * 10), across: rng() < 0.5 }, b = nearest(boats, k, want);
      expect(fits(boats, k, b)).toBe(true);
      if (fits(boats, k, want)) expect(b).toEqual(want);
    }
  });
  it('tells water, hits and sunk ships, and marks the water around a wreck', () => {
    const s = newSea(placeFleet(makeRng(7))), cells = squares(4, s.boats[4]), water = s.marks.findIndex((_, i) => shipAt(s, i) < 0);
    expect(fire(s, water)).toBe('miss'); expect(open(s, water)).toBe(false);
    expect(fire(s, cells[0])).toBe('hit'); expect(isSunk(s, 4)).toBe(false); expect(whole(s)).toBe(16);
    expect(fire(s, cells[1])).toBe('sunk'); expect(afloat(s)).toBe(4);
    s.marks.forEach((m, i) => { if (m === 'dry') { expect(shipAt(s, i)).toBe(-1); expect(touch([i], cells)).toBe(true); } });
    s.boats.forEach((b, k) => squares(k, b).forEach(i => fire(s, i)));
    expect(lost(s)).toBe(true);
  });
  it('the special shots tell the truth', () => {
    const rng = makeRng(8);
    for (let n = 0; n < 200; n++) {
      const s = newSea(placeFleet(rng)), at = Math.floor(rng() * 100), real = reach('sonar', at).filter(i => shipAt(s, i) >= 0).length;
      expect(sonar(s, at)).toBe(real);
      const r = Math.floor(rng() * 10), t = torpedo(s, r * N + 4), first = reach('torpedo', r * N).findIndex(i => shipAt(s, i) >= 0);
      expect(t.hit).toBe(first < 0 ? -1 : r * N + first); expect(t.path).toHaveLength(first < 0 ? N : first);
      s.marks.forEach((m, i) => { if (m === 'dry') expect(shipAt(s, i)).toBe(-1); });
    }
    expect(reach('barrage', 55).sort((a, b) => a - b)).toEqual([45, 54, 55, 56, 65]); expect(reach('barrage', 0)).toHaveLength(3); expect(SHIPS[CARRIER.barrage]).toBe(4);
  });
  it('friends never waste a shot and get better from easy to strong', () => {
    const rng = makeRng(9), mean = [1, 2, 3].map(level => {
      let shots = 0;
      for (let g = 0; g < 60; g++) { const s = newSea(placeFleet(rng)); while (!lost(s)) { const i = aimAt(s, level as 1 | 2 | 3, rng); expect(open(s, i)).toBe(true); fire(s, i); shots++; } }
      return shots / 60;
    });
    console.log('shots to sink all:', mean.map(v => v.toFixed(1)).join(' · '));
    expect(mean[0]).toBeGreaterThan(mean[1] + 5); expect(mean[1]).toBeGreaterThan(mean[2] + 3); expect(mean[2]).toBeLessThan(48);
  });
  it('friends keep special shots for the right moment', () => {
    const rng = makeRng(10), s = newSea(placeFleet(rng)); fire(s, squares(0, s.boats[0])[2]);
    expect(wish(s, ['barrage', 'sonar'], 1, 9, rng)).toBeNull();
    const w = Array.from({ length: 40 }, () => wish(s, ['barrage', 'sonar'], 3, 9, rng)).find(Boolean)!;
    expect(w.kind).toBe('barrage'); expect(s.marks[w.at]).toBe('hit'); expect(heat(s).some(v => v > 0)).toBe(true);
  });
});

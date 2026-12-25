import { describe, expect, it } from 'vitest';
import { isOpen, makeGarden, planOf, SPEED, steps, Swim, WAYS } from '../src/rules/garden';
import { makeRng } from '../src/rules/rng';

const gardens = Array.from({ length: 60 }, (_, i) => { const p = planOf(1 + (i % 10), i % 2 === 0); return { p, g: makeGarden(p, makeRng(100 + i)), i }; });
describe('the garden', () => {
  it('is one piece, has no dead ends and looks the same on both sides', () => {
    for (const { g } of gardens) {
      expect(steps(g, ...g.start).every(s => s >= 0)).toBe(true);
      for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
        expect([0, 1, 2, 3].filter(d => isOpen(g, x, y, d)).length).toBeGreaterThan(1);
        expect(isOpen(g, x, y, 1)).toBe(isOpen(g, g.w - 1 - x, y, 3)); expect(isOpen(g, x, y, 0)).toBe(isOpen(g, g.w - 1 - x, y, 0));
        for (let d = 0; d < 4; d++) if (isOpen(g, x, y, d)) expect(isOpen(g, x + WAYS[d][0], y + WAYS[d][1], (d + 2) % 4)).toBe(true);
      }
    }
  });
  it('grows with the level', () => {
    expect(planOf(1, true).jellies).toHaveLength(2); expect(planOf(9, true).jellies).toHaveLength(6); expect(planOf(9, true).w * planOf(9, true).h).toBeGreaterThan(planOf(1, true).w * planOf(1, true).h);
    expect(planOf(5, false).w).toBeGreaterThan(planOf(5, false).h);
  });
  it('stays in one piece while either set of doors is shut', () => {
    const some = gardens.filter(k => k.g.doors.length); expect(some.length).toBeGreaterThan(20);
    for (const { g, p } of some) { const s = new Swim(g, p, makeRng(1)); for (const t of [0, 1]) { s.turn = t; expect(steps(g, ...g.start, (x, y, d) => s.shut(x, y, d)).every(k => k >= 0)).toBe(true); } }
  });
});
/** Swims to the nearest pearl, away from jellyfish when they come close. */
function pilot(s: Swim) {
  const { g, hero } = s, x = Math.max(0, Math.min(g.w - 1, Math.round(hero.x))), y = Math.round(hero.y);
  let best = -1, value = Infinity;
  for (const d of [0, 1, 2, 3]) if (isOpen(g, x, y, d) && !s.shut(x, y, d)) {
    const u = x + WAYS[d][0], v = y + WAYS[d][1], f = steps(g, u, v, (a, b, e) => s.shut(a, b, e)); let near = s.pearls.has((y * 2 + WAYS[d][1]) * 1000 + x * 2 + WAYS[d][0]) ? -1 : 999;
    if (s.open) near = f[g.gate[1] * g.w + g.gate[0]]; else for (const k of s.pearls) { const a = (k % 1000) / 2, b = Math.floor(k / 1000) / 2; const q = Math.min(f[Math.floor(b) * g.w + Math.floor(a)], f[Math.ceil(b) * g.w + Math.ceil(a)]); near = Math.min(near, q + (Number.isInteger(a) && Number.isInteger(b) ? 0 : 0.4)); }
    for (const j of s.jellies) if (j.state !== 'dizzy') { const q = f[Math.round(j.y) * g.w + Math.round(j.x)]; if (q < 4) near += (4 - q) * 9; }
    if (near < value) { value = near; best = d; }
  }
  return best;
}
const centred = (s: Swim) => Math.abs(s.hero.x - Math.round(s.hero.x)) + Math.abs(s.hero.y - Math.round(s.hero.y)) < 0.06;
describe('a swim', () => {
  it('turns only where a lane leads and turns back at once', () => {
    const { g, p } = gardens[0], s = new Swim(g, p, makeRng(3)); s.jellies = [];
    const d = [0, 1, 2, 3].find(k => isOpen(g, ...g.start, k))!; s.want = d; s.step(0.1);
    expect(Math.hypot(s.hero.x - g.start[0], s.hero.y - g.start[1])).toBeCloseTo(SPEED * 0.1, 5);
    s.want = (d + 2) % 4; s.step(0.05); expect(Math.hypot(s.hero.x - g.start[0], s.hero.y - g.start[1])).toBeCloseTo(SPEED * 0.05, 5);
    for (let i = 0; i < 400; i++) { s.want = i % 4; s.step(1 / 60); expect(Math.min(Math.abs(s.hero.x - Math.round(s.hero.x)), Math.abs(s.hero.y - Math.round(s.hero.y)))).toBeLessThan(1e-4); }
  });
  it('comes out of the other whirlpool', () => {
    const k = gardens.find(q => q.g.whirls)!, s = new Swim(k.g, k.p, makeRng(4)), [a, b] = k.g.whirls!; s.jellies = []; s.hero.x = 0; s.hero.y = a; s.want = 3;
    for (let i = 0; i < 40; i++) s.step(1 / 60);
    expect(s.hero.y).toBe(b); expect(s.hero.x).toBeGreaterThan(k.g.w - 2.2); expect(s.events.filter(e => e.k === 'whirl')).toHaveLength(1);
  });
  it('opens the gate with the last pearl and ends there', () => {
    let won = 0;
    for (const { g, p, i } of gardens.slice(0, 16)) {
      const s = new Swim(g, p, makeRng(i)); s.jellies = [];
      for (let t = 0; t < 60 * 240 && !s.done; t++) { if (centred(s)) s.want = pilot(s); s.step(1 / 60); }
      if (s.done) won++; expect(s.pearls.size).toBe(0);
    }
    expect(won).toBe(16);
  });
  it('hurts without air and sends jellyfish home with it', () => {
    const { g, p } = gardens[0], s = new Swim(g, p, makeRng(5)), j = s.jellies[0]; s.safe = 0; s.jellies = [j];
    [j.x, j.y] = [s.hero.x, s.hero.y]; s.step(0.001); expect(s.events.some(e => e.k === 'hurt')).toBe(true);
    s.events = []; s.puff(true); [j.x, j.y] = [s.hero.x, s.hero.y]; j.dir = -1; s.step(0.001); expect(s.events.some(e => e.k === 'bump')).toBe(true); expect(j.state).toBe('dizzy');
    for (let t = 0; t < 60 * 4; t++) s.step(1 / 60); expect(s.puffed).toBe(false);
  });
  it('can be won by a careful swimmer in the first gardens', () => {
    let hurts = 0, done = 0;
    for (let i = 0; i < 12; i++) { const p = planOf(1 + (i % 3), true), g = makeGarden(p, makeRng(900 + i)), s = new Swim(g, p, makeRng(i)); for (let t = 0; t < 60 * 150 && !s.done; t++) { if (centred(s)) { s.want = pilot(s); s.puff(s.jellies.some(j => j.state !== 'dizzy' && Math.hypot(j.x - s.hero.x, j.y - s.hero.y) < 1.1)); } s.step(1 / 60); if (s.events.some(e => e.k === 'hurt')) { hurts++; s.home(); } s.events = []; } if (s.done) done++; }
    expect(done).toBeGreaterThan(9); expect(hurts).toBeLessThan(40);
  });
});

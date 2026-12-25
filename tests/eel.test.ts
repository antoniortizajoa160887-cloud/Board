import { describe, expect, it } from 'vitest';
import { GAP, inside, lengthOf, planOf, Reef, START, Worm, type Happening } from '../src/rules/eel';
import { makeRng } from '../src/rules/rng';
import { think } from './eel-bot';

const quiet = (level = 1, size = 40) => { const r = new Reef(level, makeRng(3), size); r.foes = []; r.pearls = []; r.morays = []; r.rocks.length = 0; r.lamps.length = 0; return r; };
/** Swims for a while; `steer` gives the way to go. */
const run = (r: Reef, s: number, steer: (t: number) => number | null) => { const out: Happening[] = []; for (let t = 0; t < s; t += 1 / 120) { r.want = steer(t); r.step(1 / 120); out.push(...r.events.splice(0)); } return out; };

describe('Electric Eel', () => {
  it('has a body that follows the head and keeps its length', () => {
    const w = new Worm(0, 0, 0, 10); for (let i = 0; i < 600; i++) { w.turn(Math.sin(i / 60) * 2, 0.03); w.move(1 / 120, 4, false); }
    for (let i = 1; i < w.pts.length; i++) expect(Math.hypot(w.pts[i].x - w.pts[i - 1].x, w.pts[i].y - w.pts[i - 1].y)).toBeLessThan(GAP + 0.001);
    expect(w.count * GAP).toBeGreaterThan(lengthOf(10) - 0.4); const a = w.at(0), b = w.at(3); expect([a.x, a.y]).toEqual([w.x, w.y]); expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThanOrEqual(3.001);
  });
  it('closes a ring around a lamp and lights it', () => {
    const r = quiet(); r.lamps.push({ x: 0, y: -2, r: 0.7, lit: false, pair: 0 }, { x: 8, y: 0, r: 0.7, lit: false, pair: 1 }); r.pearls.push({ id: 900, x: 1, y: -2, t: 1, big: false });
    r.hero.x = 1.5; r.hero.y = -2; r.hero.dir = Math.PI / 2; r.hero.pts = new Worm(1.5, -2, Math.PI / 2, 40).pts; const size = r.hero.size;
    const got = run(r, 3, () => { const a = Math.atan2(r.hero.y + 2, r.hero.x); return a + Math.PI / 2 + (Math.hypot(r.hero.x, r.hero.y + 2) - 1.5); }), rings = got.filter(e => e.what === 'ring');
    expect(rings.length).toBeGreaterThan(0); expect(r.lamps[0].lit).toBe(true); expect(r.lamps[1].lit).toBe(false); expect(r.treats.length + got.filter(e => e.what === 'treat').length).toBe(1); expect(r.hero.size).toBeGreaterThanOrEqual(size + 1);
  });
  it('lights twin lamps only together', () => {
    const r = quiet(4); r.lamps.push({ x: -1, y: 0, r: 0.6, lit: false, pair: 0 }, { x: 1, y: 0, r: 0.6, lit: false, pair: 0 }); const ring = (x: number, w: number, size: number) => { r.spark = 0; const { hero } = r; hero.size = size; hero.pts = []; for (let i = 0; i < 90; i++) { const a = (i / 89) * 6.1; hero.pts.push({ x: x + Math.cos(a) * w, y: Math.sin(a) * 1.4, h: 0.3 }); } hero.long = 90 * GAP; hero.x = x + w; hero.y = -0.02; r.step(1 / 120); return r.events.splice(0).find(e => e.what === 'ring') as Extract<Happening, { what: 'ring' }>; };
    const one = ring(-1, 1.2, 40); expect(one.lamps).toEqual([]); expect(one.half).toEqual([0]); expect(r.lit).toBe(0);
    const both = ring(0, 2.6, 40); expect(both.lamps.sort()).toEqual([0, 1]); expect(r.lit).toBe(2); expect(r.bright).toBeGreaterThan(0);
  });
  it('turns creatures inside the ring into pearls, and pearls into length', () => {
    expect(inside([{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }], 1, 1)).toBe(true); expect(inside([{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }], 0.2, 1.5)).toBe(false);
    const r = quiet(); r.lamps.push({ x: 9, y: 0, r: 0.5, lit: false, pair: 0 }); r.foes.push({ id: 5, kind: 'urchin', x: 0, y: -2, hx: 0, hy: 0, gx: 0, gy: 0, t: 0, full: 0, dir: 0 }); r.hero.x = 1.6; r.hero.y = -2; r.hero.dir = Math.PI / 2; r.hero.pts = new Worm(1.6, -2, Math.PI / 2, 40).pts;
    const got = run(r, 3, () => Math.atan2(r.hero.y + 2, r.hero.x) + Math.PI / 2 + (Math.hypot(r.hero.x, r.hero.y + 2) - 1.6)); expect(r.foes).toHaveLength(0); expect(got.some(e => e.what === 'ring' && e.foes.length === 1 && e.points >= 100)).toBe(true);
  });
  it('costs a part of the tail to bump into something, and then leaves a moment of peace', () => {
    const r = quiet(); const put = () => r.foes.push({ id: 5, kind: 'urchin', x: r.hero.x + Math.cos(r.hero.dir) * 1.2, y: r.hero.y + Math.sin(r.hero.dir) * 1.2, hx: 0, hy: 0, gx: 0, gy: 0, t: 0, full: 0, dir: 0 });
    put(); expect(run(r, 0.5, () => null).filter(e => e.what === 'hurt')).toHaveLength(1); expect(r.hero.size).toBe(28); expect(r.pearls.length).toBeGreaterThan(5); expect(r.safe).toBeGreaterThan(1); put(); expect(run(r, 0.4, () => null).filter(e => e.what === 'hurt')).toHaveLength(0);
    const s = quiet(); s.shield = true; s.foes.push({ id: 5, kind: 'jelly', x: 0, y: -0.6, hx: -1.3, hy: -0.6, gx: 0, gy: 0, t: 0, full: 0, dir: 0 }); expect(run(s, 0.3, () => null).map(e => e.what)).toContain('saved'); expect(s.hero.size).toBe(40);
  });
  it('lets a puffer bite the tail off, but only behind the neck', () => {
    const r = quiet(3, 40); const p = r.hero.at(9); r.foes.push({ id: 5, kind: 'puffer', x: p.x + 0.7, y: p.y, hx: 0, hy: 0, gx: 0, gy: 0, t: 0, full: 0, dir: Math.PI });
    const cut = run(r, 1.5, () => null).find(e => e.what === 'cut') as Extract<Happening, { what: 'cut' }>; expect(cut.lost).toBeGreaterThan(10); expect(r.hero.size + cut.lost).toBe(40); expect(r.foes[0].full).toBeGreaterThan(3);
  });
  it('shocks a moray that swims into the body', () => {
    const r = quiet(5, 40), p = r.hero.at(6), m = Object.assign(new Worm(p.x + 1.4, p.y, Math.PI, 8), { id: 9, want: Math.PI, think: 9, hue: 0 }); r.morays.push(m); const got = run(r, 0.9, () => null); expect(got.some(e => e.what === 'shock')).toBe(true); expect(r.morays).toHaveLength(0);
  });
  it('makes room: lamps can be circled, nothing dangerous near the start', () => {
    for (let l = 1; l <= 16; l++) for (let s = 0; s < 6; s++) {
      const r = new Reef(l, makeRng(l * 50 + s)), plan = planOf(l); expect(r.lamps).toHaveLength(plan.lamps); expect(r.pearls.length).toBeGreaterThanOrEqual(plan.pearls);
      for (const o of r.lamps) { expect(Math.hypot(o.x, o.y) + o.r).toBeLessThan(r.radius - 1.2); for (const q of r.lamps) if (q !== o && q.pair !== o.pair) expect(Math.hypot(o.x - q.x, o.y - q.y) - o.r - q.r).toBeGreaterThan(0.9); }
      for (const f of r.foes) expect(Math.hypot(f.x, f.y - 0.6)).toBeGreaterThan(2);
    }
  });
  it('can be played: a simple player lights whole reefs', () => {
    let size = START; const out: string[] = [];
    for (let l = 1; l <= 9; l++) { const r = new Reef(l, makeRng(77 + l), size); let t = 0, hurt = 0; while (t < 260 && !r.bright) { r.want = think(r); r.step(1 / 60); t += 1 / 60; for (const e of r.events.splice(0)) if (e.what === 'hurt') hurt++; } out.push(`${l}:${t.toFixed(0)}s hurt ${hurt} size ${r.hero.size}`); expect(r.bright, out.join(' | ')).toBeGreaterThan(0); size = r.hero.size; }
    if ((globalThis as unknown as { process: { env: Record<string, string> } }).process.env.SHOW) console.log(out.join(' | '));
  });
});

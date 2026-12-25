import { describe, expect, it } from 'vitest';
import { H, Hall, PAD_W, R, rowsOf, W, WALLS, type Happening } from '../src/rules/breaker';
import { makeRng } from '../src/rules/rng';

/** Plays with a paddle that follows the lowest ball; says how long the wall took. */
function play(level: number, seed: number, most = 400, aimless = 0.35) {
  const rng = makeRng(seed), h = new Hall(level, 11, rng), dt = 1 / 120, seen: Record<string, number> = {};
  let t = 0, lost = 0, off = 0;
  for (; t < most; t += dt) {
    if (h.waiting) h.launch();
    const low = h.balls.filter(b => b.vy < 0).sort((a, b) => a.y - b.y)[0];
    if (low && low.y < 5 && low.y > 4.8) off = (rng() - 0.5) * 2 * aimless;
    h.aim = low ? low.x + off * h.pad.w : W / 2;
    h.step(dt);
    for (const e of h.events as Happening[]) seen[e.kind] = (seen[e.kind] ?? 0) + 1;
    const clear = h.events.some(e => e.kind === 'clear'), gone = h.events.some(e => e.kind === 'lost');
    h.events = [];
    for (const b of h.balls) { if (!(b.x >= R - 1e-6 && b.x <= W - R + 1e-6 && b.y <= H)) throw new Error(`ball outside at ${b.x}, ${b.y}`); if (Math.abs(Math.hypot(b.vx, b.vy) - 1) > 0.01) throw new Error('speed'); }
    if (clear) return { t, lost, seen, h };
    if (gone) { lost++; h.serve(); }
  }
  return { t: Infinity, lost, seen, h };
}

describe('Glass Breaker', () => {
  it('has walls that are ten tiles wide and leave room for the ball', () => {
    for (const w of WALLS) {
      const rows = rowsOf(w); expect(rows.length).toBeLessThanOrEqual(9);
      for (const r of rows) { expect(r.cells).toHaveLength(W); expect(r.cells).toMatch(/^[pavgobPAVGOB#*.]+$/); if (r.slides) { expect(r.cells).not.toContain('#'); expect(r.cells[0] + r.cells[W - 1]).toBe('..'); } }
    }
  });
  it('lets a steady player clear every wall', () => {
    const times = WALLS.map((_, i) => play(i + 1, 40 + i).t);
    expect(Math.max(...times)).toBeLessThan(330);
    expect(times.reduce((a, b) => a + b) / times.length).toBeLessThan(150);
  });
  it('lets a steady player clear the thicker walls of the second and third round', () => {
    for (const l of [19, 27, 40]) expect(play(l, l).t).toBeLessThan(400);
  });
  it('counts tiles in a row and starts again at the paddle', () => {
    const h = new Hall(1, 11, makeRng(3)); h.launch(); let best = 0, after = -1;
    for (let i = 0; i < 6000 && after < 0; i++) { h.aim = h.balls[0]?.x ?? 5; h.step(1 / 120); for (const e of h.events) { if (e.kind === 'smash') best = Math.max(best, e.chain); if (e.kind === 'paddle' && best) after = h.chain; } h.events = []; }
    expect(best).toBeGreaterThan(0); expect(after).toBe(0);
  });
  it('takes two hits for thick glass and never breaks steel', () => {
    const h = new Hall(9, 11, makeRng(1)), steel = h.rows[0].find(t => t?.kind === 'steel')!, thick = new Hall(5, 11, makeRng(1)).rows[2].find(t => t?.full === 2)!;
    expect(steel).toBeTruthy(); expect(thick.hits).toBe(2);
    const r = play(9, 5); expect(r.h.rows[0].filter(t => t?.kind === 'steel')).toHaveLength(2);
  });
  it('gives powers: wide, small, three balls, a net that saves once', () => {
    const h = new Hall(4, 11, makeRng(2)); h.launch();
    h.take('wide'); for (let i = 0; i < 90; i++) h.step(1 / 120); expect(h.pad.w).toBeGreaterThan(PAD_W * 1.4);
    h.take('small'); expect(h.has('wide')).toBe(false); for (let i = 0; i < 90; i++) h.step(1 / 120); expect(h.pad.w).toBeLessThan(PAD_W * 0.8);
    h.take('three'); expect(h.balls).toHaveLength(3); h.take('three'); expect(h.balls).toHaveLength(9);
    h.balls = [{ id: 99, x: 1, y: 0.8, vx: 0, vy: -1, stuck: null, dry: 0 }]; h.aim = 9; h.take('net'); h.events = [];
    for (let i = 0; i < 30; i++) h.step(1 / 120);
    expect(h.net).toBe(false); expect(h.balls[0].vy).toBeGreaterThan(0);
  });
  it('catches the ball and throws it again', () => {
    const h = new Hall(1, 11, makeRng(2)); h.take('catch'); h.balls = [{ id: 9, x: 5, y: 2, vx: 0, vy: -1, stuck: null, dry: 0 }]; h.aim = 5;
    for (let i = 0; i < 40; i++) h.step(1 / 120);
    expect(h.waiting).toBe(true); expect(h.launch()).toBe(true); expect(h.waiting).toBe(false);
  });
  it('burns through glass with the fire power and sets off bombs', () => {
    const h = new Hall(4, 11, makeRng(2)), n = h.todo; h.take('fire'); h.balls = [{ id: 9, x: 3.5, y: 8, vx: 0, vy: 1, stuck: null, dry: 0 }];
    for (let i = 0; i < 100; i++) h.step(1 / 120);
    expect(n - h.todo).toBeGreaterThanOrEqual(8); expect(h.events.some(e => e.kind === 'boom')).toBe(true);
  });
  it('sends jellyfish and lets the ball bounce off them', () => {
    let guests = 0; for (let s = 1; s < 6; s++) guests += play(7, s).seen.guest ?? 0;
    expect(guests).toBeGreaterThan(0);
  });
});

import { describe, expect, it } from 'vitest';
import { AIR, BONUS, CRATE, LOOSE, PLANK, ROCK, SPENT } from '../src/rules/tiles';
import { Run, ropeY, type Level } from '../src/rules/zip';
import { LEVELS, PIECES, WORLDS, build, loadLevel } from '../src/rules/zipLevels';

const T = 1 / 120;
/** A flat place, 60 wide: ground up to row 4. `draw` puts things into it. */
function flat(draw: (l: Level) => void = () => {}): Run {
  const l = build('start hills goal'), g = l.grid;
  for (let x = 0; x < g.w; x++) for (let y = 0; y < g.h; y++) g.set(x, y, y < 5 ? ROCK : AIR);
  Object.assign(l, { items: [], props: [], foes: [], lifts: [], ropes: [], start: { x: 5.5, y: 5 } }); l.deep.fill(-3);
  draw(l); return new Run(l);
}
const go = (r: Run, seconds: number, keys: Partial<Run['keys']> = {}, look?: (r: Run) => void) => { Object.assign(r.keys, { dir: 0, jump: false, turbo: false, down: false }, keys); for (let t = 0; t < seconds; t += T) { r.step(T); look?.(r); } };
const runs = (r: Run) => r.state === 'run';
const heard = (r: Run, what: string) => r.events.filter(e => e.what === what).length;

describe('Zip, running and jumping', () => {
  it('runs to full speed and stops on the ground', () => {
    const r = flat(); go(r, 1.5, { dir: 1 });
    expect(r.hero.vx).toBeCloseTo(7.4, 1); expect(r.hero.y).toBeCloseTo(5, 3); expect(r.hero.ground).toBe(true);
    go(r, 0.4); expect(r.hero.vx).toBe(0);
  });
  it('jumps low on a tap, higher when held, highest with the jet shoes', () => {
    const top = (keys: [number, boolean][]) => { const r = flat(); let high = 0; for (const [s, jump] of keys) go(r, s, { jump }, q => { high = Math.max(high, q.hero.y - 5); }); expect(r.hero.ground).toBe(true); return high; };
    const tap = top([[0.05, true], [1.5, false]]), held = top([[0.5, true], [1.5, false]]), jet = top([[0.34, true], [0.05, false], [0.5, true], [2, false]]);
    expect(tap).toBeGreaterThan(0.9); expect(tap).toBeLessThan(1.9); expect(held).toBeGreaterThan(2.5); expect(held).toBeLessThan(3); expect(jet).toBeGreaterThan(4.7); expect(jet).toBeLessThan(5.3);
  });
  it('keeps a press shortly before landing and allows a jump just after an edge', () => {
    const r = flat(l => { for (let x = 9; x < 14; x++) for (let y = 0; y < 5; y++) l.grid.set(x, y, AIR); });
    while (r.hero.x < 9.36) go(r, T, { dir: 1 });
    expect(r.hero.ground).toBe(false); go(r, 0.1, { dir: 1, jump: true }); expect(heard(r, 'jump')).toBe(1); expect(r.hero.vy).toBeGreaterThan(8);
  });
  it('glides down slowly while the button is held in the air', () => {
    const r = flat(l => { l.start.y = 13; }); r.hero.ground = false; r.hero.jets = 0; go(r, 0.35); go(r, 0.4, { jump: true });
    expect(r.hero.hover).toBe(true); expect(r.hero.vy).toBeCloseTo(-4.5, 1);
  });
  it('walks up and down slopes without leaving the ground', () => {
    const r = new Run(build('start hills goal')); let off = 0;
    go(r, 0.6, { dir: 1 }); const y = r.hero.y; let high = y; go(r, 3, { dir: 1 }, q => { if (!q.hero.ground) off++; high = Math.max(high, q.hero.y); });
    expect(high).toBeGreaterThan(y + 0.6); expect(off).toBeLessThan(90);
  });
  it('dashes level through the air once, and again only after landing', () => {
    const r = flat(l => { l.start.y = 13; }); r.hero.ground = false; const x = r.hero.x; go(r, 0.25, { turbo: true });
    expect(r.hero.y).toBeGreaterThan(12.8); expect(r.hero.x - x).toBeGreaterThan(3); go(r, 0.45); const y = r.hero.y; go(r, 0.1, { turbo: true });
    expect(heard(r, 'turbo')).toBe(1); expect(r.hero.y).toBeLessThan(y); go(r, 1.2); go(r, 0.1, { turbo: true }); expect(heard(r, 'turbo')).toBe(2);
  });
});

describe('Zip, things in the world', () => {
  it('breaks crates with the turbo or the head and gets five pearls out of a bonus block once', () => {
    const r = flat(l => { l.grid.set(9, 5, CRATE); l.grid.set(5, 7, BONUS); });
    go(r, 0.4, { jump: true }); go(r, 0.6); expect(r.pearls).toBe(5); expect(r.grid.at(5, 7)).toBe(SPENT); go(r, 0.4, { jump: true }); go(r, 0.6); expect(r.pearls).toBe(5);
    go(r, 0.7, { dir: 1 }); expect(r.hero.x).toBeLessThan(9); go(r, 0.3, { dir: 1, turbo: true }); expect(r.grid.at(9, 5)).toBe(AIR); expect(r.hero.x).toBeGreaterThan(9.5); expect(r.level.grid.at(9, 5)).toBe(CRATE);
  });
  it('jumps up through planks, stands on them and drops through when asked', () => {
    const r = flat(l => { for (let x = 3; x < 9; x++) l.grid.set(x, 6, PLANK); });
    go(r, 0.5, { jump: true }); go(r, 0.6); expect(r.hero.y).toBeCloseTo(7, 2); go(r, 0.5, { down: true }); expect(r.hero.y).toBeCloseTo(5, 2);
  });
  it('lets loose planks fall and brings them back', () => {
    const r = flat(l => { for (let y = 0; y < 5; y++) { l.grid.set(8, y, AIR); l.grid.set(9, y, AIR); } l.grid.set(8, 4, LOOSE); l.grid.set(9, 4, LOOSE); });
    while (r.hero.x < 8.8) go(r, T, { dir: 1 }); go(r, 0.7); expect(r.grid.at(8, 4)).toBe(AIR); expect(heard(r, 'drop')).toBeGreaterThan(0);
    while (!runs(r) || r.hero.y < 4.9) go(r, T); go(r, 3.6, {}); expect(r.grid.at(8, 4)).toBe(LOOSE);
  });
  it('rides a zip line and jumps off it', () => {
    const r = flat(l => { l.ropes.push({ x0: 6, y0: 11, x1: 26, y1: 8 }); l.start.x = 7; l.start.y = 10; }); r.hero.ground = false;
    go(r, 0.6); expect(r.hero.rope).toBe(0); expect(r.hero.y + r.hero.tall + 0.12).toBeCloseTo(ropeY(r.level.ropes[0], r.hero.x), 3);
    go(r, 0.7); expect(r.hero.vx).toBeGreaterThan(6); go(r, 0.1, { jump: true }); expect(r.hero.rope).toBe(-1); expect(r.hero.vy).toBeGreaterThan(5);
  });
  it('jumps on crabs, knocks out jellies with the turbo and is hurt by a swollen puffer', () => {
    const foe = (kind: 'crab' | 'jelly' | 'puffer', x: number, y: number, t = 0) => ({ kind, x, y, vx: 0, vy: 0, dir: 1, t, state: 0, home: x, base: y });
    const a = flat(l => { l.foes.push(foe('crab', 4.9, 5)); l.start.y = 9; }); a.hero.ground = false; go(a, 0.6); expect(a.foes[0].state).toBe(3); expect(a.hearts).toBe(3); expect(a.hero.vy).toBeGreaterThan(-6);
    const b = flat(l => { l.foes.push(foe('jelly', 8, 5.5)); }); go(b, 0.3, { dir: 1, turbo: true }); expect(b.knocked).toBe(1); expect(b.hearts).toBe(3);
    const c = flat(l => { l.foes.push(foe('puffer', 4.1, 6, 2.6)); }); go(c, 0.1); expect(c.hearts).toBe(2); expect(c.clean).toBe(false); go(c, 0.6); expect(c.hearts).toBe(2);
  });
  it('takes the shield before a heart', () => {
    const r = flat(l => { l.items.push({ kind: 'shield', x: 6, y: 5.6 }); l.props.push({ kind: 'spike', x: 9, y: 5 }); });
    go(r, 0.2, { dir: 1 }); expect(r.hero.shield).toBe(true); go(r, 0.5, { dir: 1 }); expect(r.hero.shield).toBe(false); expect(r.hearts).toBe(3); expect(r.clean).toBe(true); expect(heard(r, 'pop')).toBe(1);
  });
  it('carries him back after a fall and starts again at the lantern without hearts', () => {
    const r = flat(l => { l.props.push({ kind: 'lantern', x: 9.5, y: 5 }); for (let x = 14; x < 60; x++) for (let y = 0; y < 5; y++) l.grid.set(x, y, AIR); });
    const fall = () => { while (runs(r)) go(r, T, { dir: 1 }); while (!runs(r)) go(r, T); };
    fall(); expect(r.hearts).toBe(2); expect(r.hero.x).toBeGreaterThan(10); expect(r.hero.x).toBeLessThan(13.5); fall(); expect(r.hearts).toBe(1); fall();
    expect(heard(r, 'lost')).toBe(1); expect(r.hearts).toBe(3); expect(r.hero.x).toBeCloseTo(9.5, 1); expect(heard(r, 'lantern')).toBe(1);
  });
  it('wins at the golden shell; stars for the way, the three sun shells and all hearts', () => {
    const r = flat(l => { for (const x of [7, 8, 9]) l.items.push({ kind: 'shell', x, y: 5.6 }); l.props.push({ kind: 'goal', x: 12, y: 5 }); });
    go(r, 1.4, { dir: 1 }); expect(r.state).toBe('won'); expect(r.shells).toEqual([true, true, true]); expect(r.stars).toBe(3); expect(r.points).toBeGreaterThan(2000);
  });
  it('is bitten by the giant puffer when he waits, and leaves it behind with the turbo', () => {
    const r = flat(l => { l.chase = 6; }); go(r, 3.4); expect(r.hearts).toBeLessThan(3); expect(heard(r, 'bite')).toBeGreaterThan(0); expect(r.hero.x - r.chase!.x).toBeGreaterThan(2.2);
  });
});

describe('Zip, levels', () => {
  it('has four worlds with four levels, each with three sun shells, a lantern, a goal and names in both languages', () => {
    expect(WORLDS).toHaveLength(4); expect(LEVELS).toHaveLength(16);
    LEVELS.forEach((l, i) => {
      const level = loadLevel(i); expect(level.items.filter(x => x.kind === 'shell'), l.name[0]).toHaveLength(3); expect(level.props.filter(p => p.kind === 'goal')).toHaveLength(1);
      expect(level.props.some(p => p.kind === 'lantern'), l.name[0]).toBe(true); expect(level.items.filter(x => x.kind === 'pearl').length).toBeGreaterThan(25); expect(l.name[1].length).toBeGreaterThan(2);
      expect(level.chase > 0).toBe(l.n === 3);
    });
    expect(Object.keys(PIECES).length).toBeGreaterThan(40);
  });
  it('uses every landscape somewhere', () => {
    const used = new Set(WORLDS.flatMap(w => w.levels.flatMap(l => l.plan.split(/\s+/).map(p => p.replace(/[*+~]/g, '')))));
    expect(Object.keys(PIECES).filter(p => !used.has(p))).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import { FULL, LOW, Siege, WORTH, type Fort } from '../src/rules/storm';
import { MISSIONS, loadMission } from '../src/rules/stormLevels';
import { makeRng } from '../src/rules/rng';
import { GATE } from '../src/rules/tiles';

const DT = 1 / 120;
/** The first mission without its toys: a quiet meadow to try things on. */
const quiet = (): Siege => { const f = loadMission(0); return new Siege({ ...f, foes: [], troops: [] } as Fort, makeRng(5)); };
const run = (g: Siege, seconds: number, each?: (g: Siege) => void) => { const all: string[] = []; for (let t = 0; t < seconds; t += DT) { each?.(g); g.step(DT); for (const e of g.events) all.push(e.what); g.events.length = 0; } return all; };

describe('Storm Fort, the missions', () => {
  it('each has three turtles, lanterns, a captain, and a lock for every gate', () => {
    MISSIONS.forEach((m, i) => {
      const f = loadMission(i), cages = f.foes.filter(q => q.kind === 'cage'), at = m.name[0];
      expect(cages.map(c => c.n).sort(), at).toEqual([0, 1, 2]);
      expect(f.props.filter(p => p.kind === 'lantern').length, at).toBeGreaterThan(1);
      expect(f.boss?.kind, at).toBe(m.boss);
      expect(f.boss!.x1 - f.boss!.x0, at).toBeGreaterThan(14);
      expect(f.bolts.every(z => z[1] > z[0]), at).toBe(true);
      const gates: number[] = []; for (let y = 0; y < f.grid.h; y++) for (let x = 0; x < f.grid.w; x++) if (f.grid.at(x, y) === GATE) gates.push(x);
      const lock = f.foes.find(q => q.kind === 'lock')!;
      expect(gates.length, at).toBeGreaterThan(0);
      expect(gates.every(x => Math.abs(x - lock.x) < 26), at).toBe(true);
    });
  });
});

describe('Storm Fort, Zip', () => {
  it('aims in eight directions', () => {
    const g = quiet(); g.help = false; run(g, 0.3);
    for (const [x, y] of [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]]) {
      g.shots = []; Object.assign(g.keys, { x, y, fire: true }); run(g, 0.2);
      const s = g.shots[g.shots.length - 1]; expect(Math.sign(Math.round(s.vx))).toBe(x); expect(Math.sign(Math.round(s.vy))).toBe(y);
      Object.assign(g.keys, { x: 0, y: 0, fire: false }); run(g, 0.3);
    }
  });
  it('fires by himself at what he sees, but only with help on', () => {
    for (const help of [true, false]) {
      const g = quiet(); g.help = help; g.add(g.make('bot', g.hero.x + 5, g.hero.y));
      const said = run(g, 1.6); expect(said.includes('fire')).toBe(help); expect(g.popped).toBe(help ? 1 : 0);
    }
  });
  it('ducks below a ball that would hit him standing', () => {
    for (const duck of [false, true]) {
      const g = quiet(); run(g, 0.2); g.keys.y = duck ? -1 : 0; run(g, 0.1); expect(g.hero.tall).toBe(duck ? LOW : 1);
      g.throwBall('ball', g.hero.x + 3, g.hero.y + 0.85, -6, 0); run(g, 1); expect(g.hearts).toBe(duck ? FULL : FULL - 1);
    }
  });
  it('jumps higher with the shoes: a second jump in the air, not a third', () => {
    const g = quiet(); run(g, 0.2); const from = g.hero.y; let top = 0;
    const said = run(g, 0.8, q => { top = Math.max(top, q.hero.y - from); q.keys.jump = Math.floor(q.time / 0.13) % 2 === 1; });
    expect(said.filter(s => s === 'jump').length).toBe(1); expect(said.filter(s => s === 'jet').length).toBe(1); expect(top).toBeGreaterThan(2.6);
  });
  it('makes a blaster stronger with the same gift, and loses a step when hurt', () => {
    const g = quiet(), drop = (gift: 'fan' | 'big') => { g.drops.push({ gift, x: g.hero.x, y: g.hero.y + 0.6, vy: 0, t: 1 }); run(g, 0.1); };
    drop('fan'); expect([g.hero.weapon, g.hero.power]).toEqual(['fan', 1]); drop('fan'); drop('fan'); expect(g.hero.power).toBe(3);
    drop('big'); expect([g.hero.weapon, g.hero.power]).toEqual(['big', 3]);
    g.hurt(g.hero.x + 1); expect([g.hero.weapon, g.hero.power, g.hearts]).toEqual(['big', 2, FULL - 1]);
    run(g, 2); g.hurt(0); run(g, 2); g.hurt(0); expect(g.hero.weapon).toBe('bubble');
  });
  it('loses the shield instead of a heart, and is safe for a moment', () => {
    const g = quiet(); g.hero.shield = true; g.hurt(0); expect([g.hearts, g.hero.shield]).toEqual([FULL, false]);
    g.hurt(0); expect(g.hearts).toBe(FULL); run(g, 1.8); g.hurt(0); expect(g.hearts).toBe(FULL - 1);
  });
  it('gets up at the last lantern with all hearts when he has none left', () => {
    const g = quiet(), lamp = g.level.props.find(p => p.kind === 'lantern')!; g.help = false;
    Object.assign(g.hero, { x: lamp.x, y: lamp.y }); run(g, 0.1); expect(g.home.x).toBe(lamp.x);
    for (let i = 0; i < FULL; i++) { g.hero.safe = 0; g.hurt(0); if (g.state === 'run') run(g, 0.4); }
    expect(g.state).toBe('out'); run(g, 1.8); expect([g.state, g.hearts, g.faints]).toEqual(['run', FULL, 1]); expect(Math.abs(g.hero.x - lamp.x)).toBeLessThan(0.1);
  });
});

describe('Storm Fort, toys', () => {
  it('washes everything near away with the big wave', () => {
    const g = quiet(); g.help = false; for (const dx of [-6, 4, 9]) g.add(g.make('bot', g.hero.x + dx, g.hero.y)); g.throwBall('nut', g.hero.x + 2, g.hero.y + 3, 0, 0);
    g.keys.wave = true; run(g, 0.05); expect(g.foes.every(f => f.state === 9)).toBe(true); expect(g.balls.length).toBe(0); expect(g.hero.waves).toBe(0);
    g.keys.wave = false; run(g, 0.05); g.keys.wave = true; expect(run(g, 0.05)).not.toContain('flood');
  });
  it('counts points more often in a row, up to five times', () => {
    const g = quiet(); g.help = false; const pop = () => { const f = g.add(g.make('crab', g.hero.x + 5, g.hero.y)), was = g.points; g.wound(f, 9); return (g.points - was) / WORTH.crab; };
    const got = Array.from({ length: 20 }, pop); expect(got[0]).toBe(1); expect(got[4]).toBe(2); expect(got[19]).toBe(5); run(g, 3.4); expect(pop()).toBe(1);
  });
  it('opens the gate when the lock is gone', () => {
    const f = loadMission(0), g = new Siege(f, makeRng(5)), lock = g.foes.find(q => q.kind === 'lock')!, gates = () => g.grid.cells.filter(c => c === GATE).length;
    expect(gates()).toBeGreaterThan(0); lock.awake = true; g.wound(lock, 99); expect(gates()).toBe(0);
  });
  it('gives a dizzy captain double, keeps him inside, and gives him strength when Zip faints', () => {
    const f = loadMission(0), g = new Siege({ ...f, foes: [], troops: [] } as Fort, makeRng(5)), b = f.boss!; g.help = false;
    Object.assign(g.hero, { x: b.x0 + 3, y: b.y, ground: true }); run(g, 0.2); const c = g.boss!; expect(c).toBeTruthy(); expect(g.pen).toBeTruthy();
    c.state = 0; const full = c.hp; g.wound(c, 10); expect(full - c.hp).toBe(10); c.state = 5; g.wound(c, 10); expect(full - c.hp).toBe(30);
    c.state = 0; g.wound(c, 60); const low = c.hp; for (let i = 0; i < 40 && g.state === 'run'; i++) { g.hero.safe = 0; g.hurt(0); } run(g, 1.9); expect(c.hp).toBeGreaterThan(low + 20);
  });
  it('gives one star for the mission, one for all turtles, one for never fainting', () => {
    const g = quiet(); expect(g.stars).toBe(0); g.state = 'won'; expect(g.stars).toBe(2); g.freed = [true, true, true]; expect(g.stars).toBe(3); g.faints = 1; expect(g.stars).toBe(2);
  });
});

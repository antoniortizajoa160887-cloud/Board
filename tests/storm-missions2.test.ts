import { expect, it } from 'vitest';
import { FULL, Siege } from '../src/rules/storm';
import { MISSIONS, loadMission } from '../src/rules/stormLevels';
import { makeRng } from '../src/rules/rng';
import { Fighter, explore } from './storm-bot';

for (const i of [2, 3]) it(`${MISSIONS[i].name[0]}: every place can be reached and left, and the captain can be beaten`, () => {
  const level = loadMission(i), spots = explore(level), near = (x: number, y: number, dx: number, low: number, high: number) => spots.some(s => Math.abs(s.x - x) < dx && y - s.y > low && y - s.y < high);
  // Nowhere to get stuck, and the way to the captain is open.
  expect(spots[0].left).toBeLessThan(90);
  expect(spots.filter(s => s.left === Infinity).map(s => [s.x, s.y])).toEqual([]);
  // Turtles, gifts and lanterns lie where he can hit, take or light them.
  for (const f of level.foes) if (f.kind === 'cage' || f.kind === 'crate' || f.kind === 'lock') expect([f.kind, f.x, f.y, near(f.x, f.y, 7, -1.2, 4)]).toEqual([f.kind, f.x, f.y, true]);
  for (const p of level.props) if (p.kind === 'lantern') expect([p.x, p.y, near(p.x, p.y, 0.8, -1.5, 1.5)]).toEqual([p.x, p.y, true]);
  // A good player gets through without losing all hearts, one who often slips gets through as well.
  for (const slip of [0, 0.25]) {
    const run = new Siege(level, makeRng(7)), bot = new Fighter(run, slip, 0.15, spots);
    while (run.time < 240 && run.state !== 'won') { bot.step(1 / 60); run.events.length = 0; }
    expect(run.state).toBe('won'); expect(run.faints).toBeLessThan(slip ? 4 : 1); expect(run.hearts).toBeLessThanOrEqual(FULL);
  }
}, 40000);

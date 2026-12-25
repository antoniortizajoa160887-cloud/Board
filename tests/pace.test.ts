import { describe, expect, it } from 'vitest';
import { Pace } from '../src/engine/pace';

/** Feeds frames whose length depends on how coarse the picture is. */
const run = (p: Pace, frames: number, length: (step: number, i: number) => number) => {
  for (let i = 0; i < frames; i++) p.feed(length(p.step, i));
  return p.step;
};

describe('picture sharpness', () => {
  it('stays sharp on a quick phone, also with a hiccup now and then', () => {
    expect(run(new Pace(), 2000, () => 16.7)).toBe(0);
    expect(run(new Pace(), 2000, (_, i) => (i % 9 ? 16.7 : 90))).toBe(0);
    expect(run(new Pace(), 2000, () => 8.3)).toBe(0);
  });
  it('gets coarser step by step until the frames are quick enough', () => {
    expect(run(new Pace(), 2000, s => [40, 28, 17, 17][s])).toBe(2);
    expect(run(new Pace(), 2000, s => [90, 70, 52, 40][s])).toBe(3);
  });
  it('goes back when a coarser picture is not faster', () => {
    expect(run(new Pace(), 2000, () => 33.3)).toBe(0);
    expect(run(new Pace(), 2000, s => [60, 34, 33.3, 33.3][s])).toBe(1);
  });
  it('does not judge while something loads', () => {
    const p = new Pace();
    for (let k = 0; k < 40; k++) { p.pause(); run(p, 20, () => 60); }
    expect(p.step).toBe(0);
  });
});

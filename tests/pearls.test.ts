import { describe, expect, it } from 'vitest';
import { comesUp, comeUp, dive, enough, newDive, throwDice, type Style } from '../src/rules/pearls';
import { makeRng } from '../src/rules/rng';

const match = (seed: number, a: Style, b: Style, dice: number) => {
  const rng = makeRng(seed), g = newDive(2), styles = [a, b]; g.turn = seed % 2;
  while (g.winner === null) {
    const who = g.turn, nerve = rng();
    for (;;) { if (dive(g, throwDice(rng, dice)).kind === 'puffer') break; if (comesUp(g, styles[who], nerve, dice)) { comeUp(g); break; } }
  }
  return g.winner;
};

describe('pearl diver', () => {
  it('fills the net, opens gold clams, and loses the net on a 1', () => {
    const g = newDive(2);
    expect(dive(g, [6])).toEqual({ kind: 'pearls', n: 6, double: false, clams: [] });
    dive(g, [6]); dive(g, [6]);
    expect(dive(g, [4])).toEqual({ kind: 'pearls', n: 4, double: false, clams: [20] });
    expect(g.net).toBe(27);
    comeUp(g);
    expect(g).toMatchObject({ banked: [27, 0], net: 0, turn: 1, dives: [1, 0] });
    dive(g, [5]);
    expect(dive(g, [1])).toEqual({ kind: 'puffer', all: false });
    expect(g).toMatchObject({ banked: [27, 0], net: 0, turn: 0, dives: [1, 1] });
  });
  it('plays with two dice: doubles count twice, two 1s empty the chest', () => {
    const g = newDive(1);
    expect(dive(g, [5, 5])).toEqual({ kind: 'pearls', n: 20, double: true, clams: [20] });
    comeUp(g);
    expect(g.banked[0]).toBe(25);
    expect(dive(g, [1, 4])).toEqual({ kind: 'puffer', all: false });
    expect(g.banked[0]).toBe(25);
    expect(dive(g, [1, 1])).toEqual({ kind: 'puffer', all: true });
    expect(g.banked[0]).toBe(0);
  });
  it('ends when a diver brings home 100', () => {
    const g = newDive(2);
    g.banked = [90, 95]; g.net = 9; expect(enough(g)).toBe(false);
    dive(g, [2]); expect(enough(g)).toBe(true);
    comeUp(g); expect(g.winner).toBe(0);
  });
  it('gives friends of different strength', () => {
    for (const dice of [1, 2]) {
      const wins = (a: Style, b: Style) => { let n = 0; for (let i = 0; i < 4000; i++) if (match(i + 1, a, b, dice) === 0) n++; return n / 4000; };
      expect(wins('pip', 'coral')).toBeGreaterThan(0.54);
      expect(wins('pip', 'ollie')).toBeGreaterThan(0.5);
      expect(wins('ollie', 'coral')).toBeGreaterThan(0.5);
    }
  });
});

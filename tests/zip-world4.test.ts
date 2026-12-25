import { describe, expect, it } from 'vitest';
import { WORLDS, loadLevel } from '../src/rules/zipLevels';
import { perfect } from './zip-bot';

describe(`Zip, ${WORLDS[3].name[0]}`, () => {
  WORLDS[3].levels.forEach((l, i) => it(`${l.name[0]} can be finished with three stars`, () => {
    const end = perfect(loadLevel(12 + i));
    expect(end?.stars).toBe(3); expect(end!.hearts).toBe(3); expect(end!.time).toBeGreaterThan(25); expect(end!.time).toBeLessThan(100);
  }, 30000));
});

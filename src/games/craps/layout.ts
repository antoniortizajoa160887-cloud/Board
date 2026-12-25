/** Where everything lies on the craps table: one plan for phones, one for wide screens. */
import type { Spot } from '../../kit/bets';
import type { Area } from '../../kit/dice';
import { box, type P2 } from '../../kit/shapes';
import { rect, type Zone } from '../../kit/zones';
import { POINTS, type DiceBet } from '../../rules/craps';

export interface Field { x0: number; x1: number; z0: number; z1: number }
export interface Plan {
  wide: boolean;
  shape: P2[];
  walls: Area;
  /** Where the dice may come to rest. */
  lane: Area;
  fields: Record<DiceBet, Field>;
  zones: Zone[];
  /** Where the puck lies while there is no point. */
  off: Spot;
}
const GAP = 0.055;

export function plan(wide: boolean): Plan {
  const X0 = wide ? -3.3 : -1.6, X1 = wide ? 0.5 : 1.6, high = wide ? [0.72, 0.56, 0.54, 0.52, 0.6] : [0.62, 0.5, 0.46, 0.46, 0.52];
  const fields = {} as Record<DiceBet, Field>;
  let z = wide ? -0.98 : 0.02;
  const row = (h: number, ids: readonly DiceBet[]) => {
    const w = (X1 - X0 + GAP) / ids.length;
    ids.forEach((id, i) => { fields[id] = { x0: X0 + i * w, x1: X0 + (i + 1) * w - GAP, z0: z, z1: z + h }; });
    z += h + GAP;
  };
  row(high[0], POINTS.map(n => `place${n}` as DiceBet));
  row(high[1], ['any7', 'anyCraps', 'hard4', 'hard6', 'hard8', 'hard10']);
  row(high[2], ['field']);
  row(high[3], ['dontPass', 'odds']);
  row(high[4], ['pass']);
  const walls = wide ? { x0: -3.7, x1: 3.7, z0: -1.5, z1: 2.5 } : { x0: -2.12, x1: 2.12, z0: -1.72, z1: 3.3 };
  return {
    wide, fields, walls,
    shape: box(walls.x1 - walls.x0, walls.z1 - walls.z0, wide ? 0.6 : 0.5, 8, (walls.x0 + walls.x1) / 2, (walls.z0 + walls.z1) / 2),
    lane: wide ? { x0: 0.9, x1: 3.7, z0: -1.5, z1: 2.3 } : { x0: -1.62, x1: 1.62, z0: -1.72, z1: -0.26 },
    zones: (Object.entries(fields) as [DiceBet, Field][]).map(([id, f]) => ({ id, path: rect(f.x0, f.z0, f.x1, f.z1) })),
    off: { x: X0 + 0.16, z: fields.place4.z0 - 0.17 },
  };
}

/** The chips of a bet lie in the lower half of its box, below the words. */
export function spotOf(p: Plan, id: DiceBet): Spot {
  const f = p.fields[id], w = f.x1 - f.x0, d = f.z1 - f.z0;
  if (w > 1) return { x: f.x1 - 0.3, z: f.z0 + d * 0.46 };
  return { x: (f.x0 + f.x1) / 2, z: f.z0 + d * (id.startsWith('place') ? 0.74 : 0.7) };
}

/** Harbor Tycoon: where everything stands on the harbor board, upright for phones and lying down for computers. */
import type { P2 } from '../../kit/shapes';

/** Length of a corner and of a place along the quay; depth of the land, and the line where the boats sail. */
export const CORNER = 0.82, CELL = 0.48, LAND = 0.44, LANE = 0.64, QUAY = 0.1;
export type Side = 'left' | 'back' | 'right' | 'front';
export interface Plot {
  side: Side; corner: boolean;
  /** Middle of the land. */
  x: number; z: number;
  /** Where boats stop, and the ways along the quay and out to the open water from there. */
  boat: P2; along: P2; open: P2;
}
export interface Plan { wide: boolean; /** Half the width and the depth. */ hw: number; hd: number; plots: Plot[]; raft: { x: number; z: number; w: number; d: number }; light: P2 }

const RUN: Record<Side, { from: P2; way: P2; out: P2 }> = {
  left: { from: [-1, 1], way: [0, -1], out: [-1, 0] }, back: { from: [-1, -1], way: [1, 0], out: [0, -1] },
  right: { from: [1, -1], way: [0, 1], out: [1, 0] }, front: { from: [1, 1], way: [-1, 0], out: [0, 1] },
};

export function plan(wide: boolean): Plan {
  const long = CORNER + 4 * CELL, short = CORNER + 2 * CELL, hw = wide ? long : short, hd = wide ? short : long, plots: Plot[] = [];
  for (const side of (wide ? ['front', 'left', 'back', 'right'] : ['left', 'back', 'right', 'front']) as Side[]) {
    const { from, way, out } = RUN[side], n = (way[0] ? hw : hd) === long ? 8 : 4, [cx, cz] = [from[0] * hw, from[1] * hd];
    // The corner where this side begins, then its places one after the other.
    plots.push({ side, corner: true, x: from[0] * (hw - LAND * 0.55), z: from[1] * (hd - LAND * 0.55), boat: [from[0] * (hw - LANE), from[1] * (hd - LANE)], along: [from[1] * 0.71, -from[0] * 0.71], open: [-from[0] * 0.71, -from[1] * 0.71] });
    for (let k = 0; k < n; k++) {
      const a = CORNER + CELL * (k + 0.5), at = (deep: number): P2 => [cx + way[0] * a - out[0] * deep, cz + way[1] * a - out[1] * deep], [x, z] = at(LAND / 2);
      plots.push({ side, corner: false, x, z, boat: at(LANE), along: way, open: [-out[0], -out[1]] });
    }
  }
  return wide ? { wide, hw, hd, plots, raft: { x: 1.02, z: 0.1, w: 1.35, d: 0.82 }, light: [-0.62, -0.02] } : { wide, hw, hd, plots, raft: { x: 0, z: 1.12, w: 1.35, d: 0.82 }, light: [0, -0.55] };
}
/** The place of boat `k` of `n` at one stop: two side by side, the others behind them. */
export function mooring(p: Plot, k: number, n: number): P2 {
  const row = Math.floor(k / 2), inRow = row === Math.floor((n - 1) / 2) && n % 2 ? 1 : 2, a = inRow === 1 ? 0 : (k % 2 ? 1 : -1) * 0.135, o = row * 0.24;
  return [p.boat[0] + p.along[0] * a + p.open[0] * o, p.boat[1] + p.along[1] * a + p.open[1] * o];
}

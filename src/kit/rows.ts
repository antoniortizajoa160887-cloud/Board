/** Rows of overlapping cards on the table (melds, books): as big as the free part of the table allows. */
import type { Stage } from '../engine/stage';
import { CARD_H, CARD_W } from './cards';

export interface Field { x0: number; x1: number; z0: number; z1: number }

/** The part of the table that is free on the screen: below `z0`, above whatever covers `under` pixels at the bottom. */
export function freeField(stage: Stage, z0: number, under: number, side = 12, most = 9): Field {
  const { x, y, w, h } = stage.safe, low = stage.onPlane(x + w / 2, y + h - under), z1 = low?.z ?? z0 + 1.5;
  const l = stage.onPlane(x + side, y + h - under), r = stage.onPlane(x + w - side, y + h - under);
  return { x0: Math.max(-most, l?.x ?? -1.6), x1: Math.min(most, r?.x ?? 1.6), z0, z1 };
}

export interface Rows { scale: number; at: [x: number, z: number][][] }

/** Finds the biggest size at which groups of `counts` cards fit, and where every card lies. */
export function rowsOf(counts: readonly number[], f: Field, big = 1, step = 0.32, small = 0.4): Rows {
  for (let s = big; ; s -= 0.03) {
    const wide = (n: number) => (CARD_W + (n - 1) * step) * s, gap = 0.17 * s, high = CARD_H * s, line = high + 0.1;
    const rows: number[][] = [];
    let x = 0;
    counts.forEach((n, i) => {
      const w = wide(n);
      if (!rows.length || x + gap + w > f.x1 - f.x0) { rows.push([i]); x = w; } else { rows[rows.length - 1].push(i); x += gap + w; }
    });
    const all = rows.length * line - 0.1, most = Math.max(0, ...rows.map(r => r.reduce((a, i) => a + wide(counts[i]) + gap, -gap)));
    if ((all > f.z1 - f.z0 || most > f.x1 - f.x0) && s > small) continue;
    const at: [number, number][][] = counts.map(() => []), top = f.z0 + Math.max(0, Math.min(0.3, (f.z1 - f.z0 - all) / 2)) + high / 2;
    rows.forEach((r, k) => {
      let px = (f.x0 + f.x1) / 2 - r.reduce((a, i) => a + wide(counts[i]) + gap, -gap) / 2;
      for (const i of r) {
        for (let c = 0; c < counts[i]; c++) at[i].push([px + (CARD_W / 2 + c * step) * s, top + k * line]);
        px += wide(counts[i]) + gap;
      }
    });
    return { scale: s, at };
  }
}

/** Where the tiles of the line lie. Everything is measured in tile widths: a tile is 1 wide and 2 long. */
import { isDouble, type Tile } from '../../rules/dominoes';

/** The middle of a tile and the direction from its first number to its second one. */
export interface Lie { x: number; z: number; dx: number; dz: number }

export const GAP = 0.05;
/** From one row to the next: a tile standing in the bend reaches from the one to the other. */
export const ROW = 2 + GAP;

/**
 * The line runs through `x0` and stays between -half and half. The part after the first tile bends
 * towards the player at the edge, the part before it bends away. Doubles lie across.
 */
export function lineUp(line: readonly Tile[], start: number, half: number, x0 = 0): Lie[] {
  const out: Lie[] = new Array(line.length), first = line[start];
  if (!first) return out;
  const across = isDouble(first);
  out[start] = { x: x0, z: 0, dx: across ? 0 : 1, dz: across ? 1 : 0 };
  for (const side of [1, -1]) {
    let d = side, x = x0 + side * ((across ? 0.5 : 1) + GAP), z = 0, fresh = false;
    for (let i = start + side; line[i]; i += side) {
      const twin = isDouble(line[i]), room = half - d * x;
      if (!fresh && twin && room >= 2 + GAP) { out[i] = { x: x + d * 0.5, z, dx: 0, dz: 1 }; x += d * (1 + GAP); }
      else if (fresh || (!twin && room >= 3 + GAP)) { out[i] = { x: x + d, z, dx: d * side, dz: 0 }; x += d * ROW; fresh = false; }
      else {
        // The corner: it stands across the end of the row, and the next row starts right behind it.
        out[i] = { x: x + d * 0.5, z: z + side * 0.5, dx: 0, dz: 1 };
        x += d; d = -d; z += side * ROW; fresh = true;
      }
    }
  }
  return out;
}

export interface Bounds { x0: number; x1: number; z0: number; z1: number }
export function reach(lies: readonly Lie[]): Bounds {
  const b = { x0: 0, x1: 0, z0: 0, z1: 0 };
  lies.forEach((l, i) => {
    const w = l.dx ? 1 : 0.5, h = l.dx ? 0.5 : 1;
    if (!i) Object.assign(b, { x0: l.x - w, x1: l.x + w, z0: l.z - h, z1: l.z + h });
    b.x0 = Math.min(b.x0, l.x - w); b.x1 = Math.max(b.x1, l.x + w); b.z0 = Math.min(b.z0, l.z - h); b.z1 = Math.max(b.z1, l.z + h);
  });
  return b;
}

/** How long a stretch of tiles is when it lies straight. */
const straight = (tiles: readonly Tile[]) => tiles.reduce((s, t) => s + (isDouble(t) ? 1 : 2) + GAP, 0);

/**
 * Keeps the line inside a field of the table. It lies straight and in the middle as long as it can, then it
 * bends, and when there are too many rows all tiles get a little smaller. Bends stay where they are once made.
 */
export class Course {
  private x0 = 0;
  private step = 0;
  constructor(private readonly sizes: readonly number[], private readonly room: () => { w: number; h: number }) {}
  get size() { return this.sizes[this.step]; }
  clear() { this.x0 = 0; this.step = 0; }

  /** What `plan` would say, without deciding anything yet. */
  peek(line: readonly Tile[], start: number) { const { x0, step } = this, p = this.plan(line, start); this.x0 = x0; this.step = step; return p; }

  /** Middle and direction of every tile, in table units around the middle of the field. */
  plan(line: readonly Tile[], start: number): { size: number; lies: Lie[] } {
    const { w, h } = this.room();
    for (;; this.step++) {
      const u = this.size, half = w / 2 / u;
      const before = straight(line.slice(0, start)), after = straight(line.slice(start + 1)), mid = line[start] && isDouble(line[start]) ? 1 : 2;
      if (before + after + mid <= half * 2) this.x0 = (before - after) / 2;
      this.x0 = Math.max(-half + 3.2, Math.min(half - 3.2, this.x0));
      const lies = lineUp(line, start, half, this.x0), b = reach(lies);
      if ((b.z1 - b.z0) * u > h && this.step < this.sizes.length - 1) { this.x0 *= u / this.sizes[this.step + 1]; continue; }
      const cz = (b.z0 + b.z1) / 2, cx = b.z1 - b.z0 > 2.5 ? 0 : (b.x0 + b.x1) / 2;
      return { size: u, lies: lies.map(l => ({ x: (l.x - cx) * u, z: (l.z - cz) * u, dx: l.dx, dz: l.dz })) };
    }
  }
}

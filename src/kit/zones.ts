/** Areas printed on a cloth that can be bet on: which one a finger is on, and the light that shows it. */
import * as THREE from 'three';
import type { G } from './paint';
import { sheet, type P2 } from './shapes';
import type { Print } from './table';

export interface Zone { id: string; path: P2[] }

const RAD = Math.PI / 180;

/** A piece of a ring around (cx, cz). Angles in degrees: 0 points towards the player, more goes to the right. */
export function sector(cx: number, cz: number, r0: number, r1: number, a0: number, a1: number, n = 16): P2[] {
  const at = (r: number, a: number): P2 => [cx + Math.sin(a * RAD) * r, cz + Math.cos(a * RAD) * r], out: P2[] = [];
  for (let i = 0; i <= n; i++) out.push(at(r1, a0 + ((a1 - a0) * i) / n));
  for (let i = n; i >= 0; i--) out.push(at(r0, a0 + ((a1 - a0) * i) / n));
  return out;
}

export const rect = (x0: number, z0: number, x1: number, z1: number): P2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

const inside = (path: P2[], x: number, z: number) => {
  let hit = false;
  for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const [xi, zi] = path[i], [xj, zj] = path[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
};
const away = (path: P2[], x: number, z: number) => {
  let best = Infinity;
  for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const [ax, az] = path[j], [bx, bz] = path[i], dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
};

export class Zones extends THREE.Group {
  private readonly lamps = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>();

  constructor(readonly list: Zone[], color = '#ffdf86') {
    super();
    for (const z of list) {
      const m = new THREE.Mesh(sheet(z.path, 0.005), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.visible = false;
      this.lamps.set(z.id, m);
      this.add(m);
    }
  }

  /** The area at a place; a near miss counts too. */
  find(x: number, z: number, reach = 0.07): string | null {
    const hit = this.list.find(a => inside(a.path, x, z));
    if (hit) return hit.id;
    let best: string | null = null, d = reach;
    for (const a of this.list) { const q = away(a.path, x, z); if (q < d) { d = q; best = a.id; } }
    return best;
  }

  /** Lights up these areas and puts the others out. */
  light(ids: readonly string[], power = 0.34) {
    for (const [id, m] of this.lamps) { m.visible = ids.includes(id); m.material.opacity = power; }
  }
}

export function trace(g: G, at: Print, path: P2[]) {
  g.beginPath();
  path.forEach(([x, z], i) => (i ? g.lineTo(at.x(x), at.y(z)) : g.moveTo(at.x(x), at.y(z))));
  g.closePath();
}
/** Prints an area: a wash of colour with a gold line around it. */
export function printZone(g: G, at: Print, path: P2[], fill: string, line = at.felt.line, width = 0.014) {
  trace(g, at, path);
  g.fillStyle = fill; g.fill();
  g.lineJoin = 'round'; g.lineWidth = width * at.s; g.strokeStyle = line; g.stroke();
}

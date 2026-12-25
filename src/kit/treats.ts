/** The small solid signs of what one can pick up: heart, bolt, shield, magnet and star. Each is about half a unit tall and faces +z. */
import * as THREE from 'three';
import { Forge } from './forge';

type P = [number, number];
export const flat = (path: P[], h: number, color: string, glow = 0.5, f = new Forge()) => f.add(new THREE.ExtrudeGeometry(new THREE.Shape(path.map(([x, y]) => new THREE.Vector2(x, y))), { depth: h, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.03, bevelSegments: 2 }), color, 0, 0, -h / 2, { glow });

export type Treat = 'heart' | 'volt' | 'shield' | 'magnet' | 'star';
const HEART: P[] = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * Math.PI * 2; return [0.0155 * 16 * Math.sin(a) ** 3, 0.0155 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) + 0.03]; });
const BADGE: P[] = [[-0.22, 0.2], [0, 0.27], [0.22, 0.2], [0.21, -0.04], [0.12, -0.19], [0, -0.28], [-0.12, -0.19], [-0.21, -0.04]];
/** A star with soft points. */
export const starPath = (r: number, inner = 0.5, points = 5): P[] => Array.from({ length: points * 2 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / points, q = i % 2 ? r * inner : r; return [Math.cos(a) * q, Math.sin(a) * q]; });

export const TREATS: Record<Treat, () => THREE.BufferGeometry> = {
  heart: () => flat(HEART, 0.1, '#ff3f74').build(),
  volt: () => flat([[0.05, 0.29], [-0.17, -0.04], [-0.02, -0.04], [-0.07, -0.29], [0.17, 0.07], [0.02, 0.07]], 0.1, '#ffd83a', 0.7).build(),
  shield: () => flat(BADGE.map(([x, y]) => [x * 0.68, y * 0.68]), 0.16, '#dff8ff', 0.3, flat(BADGE, 0.1, '#1f8fe0')).build(),
  star: () => flat(starPath(0.29), 0.1, '#ffcf3a', 0.65).build(),
  magnet() {
    const f = new Forge().add(new THREE.TorusGeometry(0.17, 0.065, 10, 20, Math.PI), '#e8303f', 0, 0.02, 0, { glow: 0.45 });
    for (const s of [-1, 1]) f.rod(0.065, 0.065, 0.1, '#e8303f', s * 0.17, -0.08, 0, { glow: 0.45 }).rod(0.066, 0.066, 0.1, '#eef4ff', s * 0.17, -0.18, 0, { glow: 0.3 });
    return f.build();
  },
};

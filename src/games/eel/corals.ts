/** What grows and stands on the reef: corals, rocks, sea grass, and the lanterns that open like flowers. All built from simple shapes. */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Forge, glowing } from '../../kit/forge';
import { satin, type P2 } from '../../kit/shapes';
import { dusk } from './dusk';

const TAU = Math.PI * 2;
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
/** Even spread of directions over the upper half of a ball. */
const over = (n: number, i: number, low = 0): THREE.Vector3 => { const y = low + (1 - low) * (1 - (i + 0.5) / n), a = i * 2.39996, r = Math.sqrt(1 - y * y); return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); };
const UP = new THREE.Vector3(0, 1, 0), turned = (d: THREE.Vector3) => { const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d), 'YXZ'); return { rx: e.x, ry: e.y, rz: e.z }; };

/** A ball pushed in and out by `push`, painted by `dye` (which gets the direction and the push). */
function lump(detail: number, push: (d: THREE.Vector3) => number, dye: (d: THREE.Vector3, k: number, n: THREE.Vector3) => string, flat = 1): THREE.BufferGeometry {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail); for (const k of ['normal', 'uv']) g.deleteAttribute(k); g = mergeVertices(g, 1e-4); const p = g.attributes.position, d = new THREE.Vector3(), all: number[] = [], c = new THREE.Color(), rgb = new Float32Array(p.count * 3), n = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i).normalize(); const k = push(d); all.push(k); p.setXYZ(i, d.x * k, d.y * k * flat, d.z * k); } g.computeVertexNormals();
  for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i).normalize(); n.fromBufferAttribute(g.attributes.normal as THREE.BufferAttribute, i); c.set(dye(d, all[i], n)).toArray(rgb, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(rgb, 3)); g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(p.count), 1)); return g;
}
const hills = (d: THREE.Vector3, s: number, seed: number) => Math.sin(d.x * s + seed) * Math.sin(d.y * s * 1.1 + seed * 2) * Math.sin(d.z * s * 0.9 + seed * 3) + 0.5 * Math.sin(d.x * s * 2.1 - seed) * Math.sin(d.z * s * 2.3 + seed);

/** Corals are pale, and get their colour from each single plant. */
export const PLANTS = {
  rock: () => lump(3, d => 1 + 0.13 * hills(d, 3.1, 1.7) + 0.05 * hills(d, 7, 4), (_, k, n) => (n.y > 0.72 ? '#c9cbe6' : k < 0.94 ? '#6f6f9c' : '#9a9bc6'), 0.68),
  brain: () => lump(4, d => { const a = Math.atan2(d.z, d.x); return 1 - 0.09 * Math.pow(Math.abs(Math.sin(d.y * 9 + Math.sin(a * 5 + d.y * 4) * 1.6)), 0.5) + 0.03; }, (_, k) => (k < 0.965 ? '#8f7f8b' : k < 0.995 ? '#d9cbd2' : '#ffffff'), 0.72),
  fingers: () => { const f = new Forge(); for (let i = 0; i < 13; i++) { const d = over(13, i, 0.22), l = 0.5 + hash(i) * 0.4, t = turned(d); f.add(new THREE.CapsuleGeometry(0.11, l, 3, 8), '#e2d4da', d.x * (0.18 + l / 2), d.y * (0.12 + l / 2), d.z * (0.18 + l / 2), t).ball(0.115, '#ffffff', d.x * (0.2 + l), d.y * (0.14 + l), d.z * (0.2 + l), { glow: 0.12 }); } return f.build(); },
  tubes: () => { const f = new Forge(); for (let i = 0; i < 8; i++) { const a = i * 2.4, r = i ? 0.24 + 0.09 * Math.sqrt(i) : 0, h = 0.85 - r * 0.55 + hash(i + 3) * 0.3, w = 0.13 + hash(i + 8) * 0.05, x = Math.cos(a) * r, z = Math.sin(a) * r; f.rod(w, w * 0.8, h, '#dfd2d8', x, 0, z, {}, 11).add(new THREE.TorusGeometry(w * 0.86, w * 0.3, 6, 14).rotateX(Math.PI / 2), '#ffffff', x, h, z).add(new THREE.CircleGeometry(w * 0.7, 12).rotateX(-Math.PI / 2), '#4a2a44', x, h + 0.008, z); } return f.build(); },
  pompon: () => { const f = new Forge(); f.ball(0.52, '#c9b6c0', 0, 0.3, 0, { sy: 0.9 }); for (let i = 0; i < 54; i++) { const d = over(54, i, -0.12); f.add(new THREE.CapsuleGeometry(0.055, 0.2, 2, 6), i % 3 ? '#efe4e8' : '#ffffff', d.x * 0.62, 0.3 + d.y * 0.56, d.z * 0.62, turned(d)); } return f.build(); },
  table: () => { const f = new Forge(); for (const [y, r, x, z, c] of [[0.16, 0.95, 0, 0, '#cdbfc8'], [0.36, 0.68, 0.16, -0.1, '#e9dfe4'], [0.54, 0.4, -0.08, 0.06, '#ffffff']] as const) { const path: P2[] = Array.from({ length: 34 }, (_, i) => { const a = (i / 34) * TAU, k = r * (1 + 0.09 * Math.sin(a * 5 + y * 9) + 0.05 * Math.sin(a * 9)); return [x + Math.cos(a) * k, z + Math.sin(a) * k]; }); f.slab(path, 0.1, c, y, 0.04); } f.rod(0.2, 0.34, 0.5, '#b5a6b0'); return f.build(); },
  star: () => { const path: P2[] = Array.from({ length: 50 }, (_, i) => { const a = (i / 50) * TAU, k = 0.36 + 0.6 * Math.pow(0.5 + 0.5 * Math.cos(a * 5), 1.6); return [Math.cos(a) * k, Math.sin(a) * k]; }); const f = new Forge().slab(path, 0.2, '#ffffff', 0, 0.09); for (let i = 0; i < 5; i++) for (const r of [0.2, 0.42, 0.62]) { const a = (i / 5) * TAU; f.ball(0.055 - r * 0.03, '#fff3c8', Math.cos(a) * r, 0.2, Math.sin(a) * r); } return f.build(); },
  anemone: () => { const f = new Forge(); f.rod(0.2, 0.26, 0.2, '#cfc0cc'); for (let i = 0; i < 20; i++) { const d = over(20, i, 0.3), l = 0.42 + 0.1 * hash(i); for (let k = 0; k < 3; k++) { const q = d.clone().lerp(UP, k * 0.12).normalize(), a = 0.16 + (l * (k + 0.5)) / 3; f.add(new THREE.CylinderGeometry(0.036 - k * 0.006, 0.044 - k * 0.006, l / 2.7, 6), k ? '#ffffff' : '#dccfda', q.x * a, 0.12 + q.y * a, q.z * a, turned(q)); } const t = d.clone().lerp(UP, 0.3).normalize(); f.ball(0.056, '#ffffff', t.x * (0.17 + l), 0.12 + t.y * (0.17 + l), t.z * (0.17 + l), { glow: 1.1 }); } return f.build(); },
  grass: () => { const f = new Forge(); for (let i = 0; i < 11; i++) { const a = i * 2.4, lean = 0.18 + hash(i) * 0.5, h = 0.8 + hash(i + 5) * 0.7; for (let k = 0; k < 4; k++) { const t = (k + 0.5) / 4, out = 0.05 + lean * t * t * h, w = 0.075 * (1 - t * 0.75); f.add(new THREE.CylinderGeometry(w * 0.8, w, h / 3.7, 5), k > 1 ? '#ffffff' : '#c8d8c8', Math.cos(a) * out, h * t, Math.sin(a) * out, { ry: -a + Math.PI / 2, rx: lean * t * 1.4, sz: 0.35 }); } } return f.build(); },
};
export type Plant = keyof typeof PLANTS;
export const PLANT_IDS = Object.keys(PLANTS) as Plant[];
const clay = (sway: number) => dusk(glowing(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, envMapIntensity: 0.8 })), { sway });

/** All plants of one reef, one kind drawn in one go. */
export class Beds extends THREE.Group {
  private readonly kinds = new Map<Plant, THREE.InstancedMesh>(); private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly c = new THREE.Color();
  constructor(most: Partial<Record<Plant, number>>) {
    super(); const stiff = clay(0), soft = clay(0.16);
    for (const id of PLANT_IDS) { const n = most[id]; if (!n) continue; const o = new THREE.InstancedMesh(PLANTS[id](), id === 'grass' || id === 'anemone' ? soft : stiff, n); o.count = 0; o.frustumCulled = false; o.receiveShadow = true; o.castShadow = id === 'rock'; o.setColorAt(0, this.c.set('#fff')); this.kinds.set(id, o); this.add(o); }
  }
  clearAll() { for (const o of this.kinds.values()) o.count = 0; }
  plant(id: Plant, x: number, z: number, s: number, color: string, turn = Math.random() * TAU, tall = 1) {
    const o = this.kinds.get(id); if (!o || o.count >= o.instanceMatrix.count) return; const i = o.count++; this.q.setFromAxisAngle(UP, turn); o.setMatrixAt(i, this.m.compose(new THREE.Vector3(x, -0.05 * s, z), this.q, new THREE.Vector3(s, s * tall, s))); o.setColorAt(i, this.c.set(color));
  }
  done() { for (const o of this.kinds.values()) { o.instanceMatrix.needsUpdate = true; o.instanceColor!.needsUpdate = true; } }
}

/** The parts of a lantern: its golden foot, one of its petals (bent outwards, standing on its lower end), and its globe. */
export const lanternGold = () => { const m = satin('#d49a3c'); return dusk(m.clone() as THREE.MeshStandardMaterial); };
export function lanternFoot() {
  const f = new Forge(), G = '#ffffff'; f.rod(0.44, 0.5, 0.09, G, 0, 0, 0, {}, 28).rod(0.34, 0.4, 0.09, G, 0, 0.09, 0, {}, 28).rod(0.17, 0.25, 0.16, G, 0, 0.18, 0, {}, 16).rod(0.3, 0.16, 0.09, G, 0, 0.32, 0, {}, 24);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; f.ball(0.035, G, Math.cos(a) * 0.45, 0.1, Math.sin(a) * 0.45); } return f.build();
}
export function petal() {
  const g = new THREE.PlaneGeometry(1, 1, 6, 9), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, v = p.getY(i) + 0.5, w = 0.155 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + v * 0.84)), 0.8); p.setXYZ(i, u * w, v * 0.62, 0.1 * Math.sin(v * 2.6) - 0.075 * u * u * (1 - v * 0.4) + 0.12 * v * v); } g.computeVertexNormals(); return g;
}

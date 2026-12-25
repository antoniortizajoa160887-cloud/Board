/** The buildings of the harbor town: four sizes for every street, the lighthouse and the gate. */
import * as THREE from 'three';
import { shared } from '../../engine/stage';
import { clay, Forge } from '../../kit/forge';

const mix = (a: string, b: string, k: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()}`;
const CREAM = '#f1dfc4', GOLD = '#e0a84a', NIGHT = '#20306e', LAMP = '#ffd98a';

/** A roof with its ridge from left to right, so that its slope faces the viewer. */
function gable(w: number, h: number, d: number) {
  const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]);
  return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2);
}
/** A gabled roof with rows of tiles and a light ridge. */
function roofed(f: Forge, w: number, h: number, d: number, color: string, x: number, y: number, z: number) {
  const a = Math.atan2(h, d / 2), l = Math.hypot(h, d / 2); f.add(gable(w, h, d), color, x, y, z).pipe(0.008, w + 0.012, mix(color, '#fff2d8', 0.55), x, y + h, z);
  for (const s of [1, -1]) for (const t of [0.12, 0.42, 0.72]) f.add(new THREE.BoxGeometry(w + 0.004, 0.006, 0.012), mix(color, '#1a0f2e', 0.3), x, y + h - Math.sin(a) * l * (1 - t) + 0.001, z + s * Math.cos(a) * l * (1 - t), { rx: s * a });
  return f;
}
const window4 = (f: Forge, x: number, y: number, z: number, w = 0.036, h = 0.05) => f.box(w + 0.014, h + 0.014, 0.006, '#fff6e2', x, y - 0.007, z).box(w, h, 0.008, LAMP, x, y, z + 0.002, 0, { glow: 0.55 });
const tree = (f: Forge, x: number, z: number, s = 1) => f.rod(0.008 * s, 0.011 * s, 0.05 * s, '#6b4426', x, 0, z, {}, 6).ball(0.044 * s, '#3f8f4e', x, 0.075 * s, z, { sy: 1.15 }).ball(0.028 * s, '#57aa5c', x + 0.014 * s, 0.105 * s, z + 0.012 * s);

const drawn = new Map<string, THREE.BufferGeometry>();
function once(key: string, make: (f: Forge) => void) {
  let g = drawn.get(key); if (!g) { const f = new Forge(); make(f); g = shared(f.build()); drawn.set(key, g); }
  const m = new THREE.Mesh(g, clay()); m.castShadow = m.receiveShadow = true; return m;
}

/** Level 1 … 4 of a street in its colour; `kind` changes little things from house to house. */
export function house(level: number, color: string, kind: number): THREE.Mesh {
  const roof = mix(color, '#000000', 0.1), dark = mix(color, '#1a0f2e', 0.45), wall = mix(CREAM, color, 0.1), k = kind % 3;
  return once(`h${level}${color}${k}`, f => {
    if (level === 1) {
      f.box(0.25, 0.015, 0.23, '#b98a56', 0, 0, 0.01).box(0.21, 0.12, 0.16, wall, 0, 0.012, 0);
      roofed(f, 0.27, 0.095, 0.23, roof, 0, 0.125, 0);
      f.box(0.05, 0.08, 0.01, '#7a4a28', k === 1 ? 0.05 : -0.05, 0.014, 0.082); window4(f, k === 1 ? -0.045 : 0.045, 0.05, 0.081);
      for (let i = 0; i < 5; i++) f.box(0.042, 0.006, 0.055, i % 2 ? '#fff3dd' : color, -0.084 + i * 0.042, 0.108, 0.105, 0, { rx: 0.45 });
      tree(f, k === 2 ? -0.16 : 0.16, -0.02, 0.9);
    } else if (level === 2) {
      f.box(0.29, 0.015, 0.24, '#b98a56', 0, 0, 0.01).box(0.23, 0.2, 0.17, wall, 0, 0.012, 0).box(0.245, 0.012, 0.185, GOLD, 0, 0.108, 0);
      roofed(f, 0.29, 0.11, 0.25, roof, 0, 0.21, 0);
      f.box(0.035, 0.09, 0.035, '#a4553c', k === 1 ? -0.08 : 0.08, 0.25, -0.03); f.box(0.052, 0.078, 0.01, '#7a4a28', 0, 0.014, 0.087);
      for (const x of [-0.075, 0.075]) { window4(f, x, 0.045, 0.086); window4(f, x, 0.14, 0.086); } window4(f, 0, 0.14, 0.086);
      f.box(0.085, 0.008, 0.045, color, 0, 0.1, 0.105, 0, { rx: 0.3 }); tree(f, -0.17, 0.05, 0.8);
    } else if (level === 3) {
      f.box(0.36, 0.018, 0.27, '#d9b98a', 0, 0, 0.01).box(0.3, 0.27, 0.19, wall, 0, 0.015, 0, 0.012);
      for (const x of [-0.14, -0.048, 0.048, 0.14]) f.box(0.018, 0.265, 0.02, color, x, 0.017, 0.092);
      for (let r = 0; r < 3; r++) for (const x of [-0.094, 0, 0.094]) if (r || x) window4(f, x, 0.045 + r * 0.082, 0.096, 0.04, 0.046);
      f.box(0.055, 0.07, 0.012, dark, 0, 0.018, 0.098).box(0.33, 0.022, 0.22, GOLD, 0, 0.283, 0, 0.006).box(0.305, 0.012, 0.195, roof, 0, 0.3, 0).box(0.27, 0.05, 0.16, roof, 0, 0.303, 0, 0.01);
      f.box(0.13, 0.06, 0.1, wall, 0, 0.35, 0, 0.008).add(gable(0.15, 0.06, 0.13), roof, 0, 0.408, 0).box(0.1, 0.01, 0.06, color, 0, 0.1, 0.115, 0, { rx: 0.25 });
      window4(f, 0, 0.362, 0.051, 0.05, 0.03); tree(f, -0.19, 0.1, 0.7); tree(f, 0.19, 0.1, 0.7);
    } else {
      f.box(0.38, 0.02, 0.3, '#d9b98a', 0, 0, 0.01, 0.006).box(0.33, 0.17, 0.23, mix(color, '#ffffff', 0.08), 0, 0.018, 0, 0.012).box(0.35, 0.016, 0.25, GOLD, 0, 0.186, 0, 0.004).box(0.325, 0.012, 0.225, roof, 0, 0.195, 0);
      f.box(0.24, 0.19, 0.18, wall, 0, 0.2, 0, 0.012).box(0.26, 0.014, 0.2, GOLD, 0, 0.388, 0, 0.004).box(0.235, 0.012, 0.175, roof, 0, 0.396, 0).box(0.155, 0.13, 0.13, mix(color, '#ffffff', 0.08), 0, 0.4, 0, 0.01).box(0.175, 0.012, 0.15, GOLD, 0, 0.528, 0, 0.004).box(0.15, 0.012, 0.125, roof, 0, 0.534, 0);
      for (const x of [-0.165, 0.165]) f.box(0.016, 0.2, 0.02, GOLD, x, 0.018, 0.112);
      for (const x of [-0.12, 0.12]) f.box(0.014, 0.21, 0.018, GOLD, x, 0.2, 0.088);
      for (const x of [-0.115, -0.058, 0.058, 0.115]) for (const y of [0.05, 0.115]) window4(f, x, y, 0.116, 0.03, 0.038);
      for (const x of [-0.06, 0, 0.06]) for (const y of [0.225, 0.305]) window4(f, x, y, 0.092, 0.026, 0.055);
      for (const x of [-0.03, 0.03]) window4(f, x, 0.43, 0.066, 0.026, 0.065);
      f.box(0.06, 0.095, 0.012, dark, 0, 0.02, 0.118).rod(0.002, 0.045, 0.07, GOLD, 0, 0.54, 0, {}, 8).rod(0.004, 0.006, 0.09, GOLD, 0, 0.6, 0, {}, 6).ball(k === 2 ? 0.03 : 0.018, k === 2 ? '#fff6ee' : GOLD, 0, 0.69, 0, { glow: k === 2 ? 0.4 : 0.2 });
    }
  });
}
/** Bushes and flowers on a place without a building. */
export const garden = (color: string, kind: number) => once(`g${color}${kind % 3}`, f => {
  const k = kind % 3; tree(f, k === 1 ? 0.12 : -0.13, -0.03, 1.5); tree(f, k === 2 ? 0.12 : 0.03 + k * 0.03, -0.06, 1.15); tree(f, k === 0 ? 0.14 : -0.02, 0.01, 0.8);
  for (let i = 0; i < 5; i++) { const x = -0.13 + ((i * 0.61 + k * 0.23) % 1) * 0.26, z = 0.02 + ((i * 0.37 + k * 0.4) % 1) * 0.07; f.ball(0.016, '#4b9c55', x, 0.01, z).ball(0.011, i % 2 ? '#fff0f4' : mix(color, '#ffffff', 0.25), x, 0.026, z, { glow: 0.15 }); }
});
/** The posts of a sign that stands leaning back; its board is 0.3 × 0.18. */
export const signPost = () => once('sign', f => {
  for (const x of [-0.1, 0.1]) f.box(0.02, 0.17, 0.02, '#6b4426', x, 0, -0.012);
  f.box(0.31, 0.19, 0.018, '#8a5a30', 0, 0.075, 0, 0.008);
});
/** The foot of an owner's badge. */
export const stand = () => once('stand', f => { f.rod(0.05, 0.062, 0.016, GOLD, 0, 0, 0, {}, 18).rod(0.012, 0.016, 0.07, GOLD, 0, 0.012, 0, {}, 8); });
export const terminal = () => once('terminal', f => {
  f.box(0.34, 0.018, 0.2, '#b98a56', 0, 0, 0).box(0.24, 0.13, 0.12, '#f1dfc4', 0, 0.015, -0.02).add(gable(0.3, 0.07, 0.18), NIGHT, 0, 0.143, -0.02); window4(f, -0.07, 0.055, 0.042); window4(f, 0.07, 0.055, 0.042);
  f.box(0.05, 0.085, 0.01, '#7a4a28', 0, 0.016, 0.042); for (const x of [-0.15, 0.15]) f.rod(0.01, 0.012, 0.11, '#6b4426', x, 0.01, 0.08, {}, 6).ball(0.018, LAMP, x, 0.13, 0.08, { glow: 1 });
});
/** The gate at the start: two towers and an arch with lamps. */
export const gate = () => once('gate', f => {
  for (const s of [-1, 1]) {
    f.box(0.15, 0.04, 0.15, GOLD, s * 0.25, 0, 0, 0.008).box(0.115, 0.36, 0.115, NIGHT, s * 0.25, 0.035, 0, 0.008);
    for (const x of [-0.04, 0, 0.04]) f.box(0.012, 0.3, 0.01, GOLD, s * 0.25 + x, 0.06, 0.06);
    f.box(0.145, 0.03, 0.145, GOLD, s * 0.25, 0.39, 0, 0.006).rod(0.003, 0.06, 0.09, '#0fae9e', s * 0.25, 0.42, 0, {}, 8).ball(0.022, LAMP, s * 0.25, 0.52, 0, { glow: 1 });
  }
  const arch = new THREE.Shape(); arch.absarc(0, 0, 0.24, 0, Math.PI, false); arch.absarc(0, 0, 0.15, Math.PI, 0, true);
  f.add(new THREE.ExtrudeGeometry(arch, { depth: 0.07, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -0.035), NIGHT, 0, 0.27, 0);
  f.add(new THREE.TorusGeometry(0.24, 0.012, 6, 30, Math.PI), GOLD, 0, 0.27, 0.036).add(new THREE.TorusGeometry(0.15, 0.01, 6, 26, Math.PI), GOLD, 0, 0.27, 0.036);
  for (let i = 0; i < 7; i++) { const a = Math.PI * (i + 0.5) / 7; f.ball(0.013, LAMP, Math.cos(a) * 0.195, 0.27 + Math.sin(a) * 0.195, 0.04, { glow: 1 }); }
});
/** Rocks, tower, gallery and lamp room; the lamp is at `LAMP_Y`. */
export const LAMP_Y = 0.98;
export const lighthouse = () => once('light', f => {
  for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.2 + (i % 4) * 0.075; f.add(new THREE.DodecahedronGeometry(0.12 + (i % 3) * 0.035, 0), i % 2 ? '#8d8296' : '#766c86', Math.cos(a) * r, 0.0, Math.sin(a) * r * 0.9, { ry: i, sy: 0.62 }); }
  const at = (y: number) => 0.185 - (y - 0.1) * 0.095;
  for (let i = 0; i < 5; i++) { const y = 0.1 + i * 0.145; f.rod(at(y + 0.145), at(y), 0.146, i % 2 ? '#e2473c' : '#fbeedb', 0, y, 0, {}, 26); }
  f.box(0.075, 0.12, 0.02, '#5a3620', 0, 0.09, 0.178, 0, { rx: -0.09 }); for (const y of [0.34, 0.63]) f.box(0.04, 0.06, 0.02, LAMP, 0, y, at(y + 0.03) - 0.002, 0, { glow: 0.8, rx: -0.09 });
  f.rod(0.175, 0.13, 0.045, GOLD, 0, 0.815, 0, {}, 26).rod(0.175, 0.175, 0.012, NIGHT, 0, 0.86, 0, {}, 26);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; f.rod(0.006, 0.006, 0.06, GOLD, Math.cos(a) * 0.163, 0.87, Math.sin(a) * 0.163, {}, 5); }
  f.add(new THREE.TorusGeometry(0.163, 0.007, 6, 30).rotateX(Math.PI / 2), GOLD, 0, 0.932, 0);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.52; f.rod(0.008, 0.008, 0.17, NIGHT, Math.cos(a) * 0.092, 0.87, Math.sin(a) * 0.092, {}, 5); }
  f.ball(0.06, '#fff2c4', 0, LAMP_Y - 0.02, 0, { glow: 2.2 }).rod(0.115, 0.125, 0.02, GOLD, 0, 1.035, 0, {}, 24).add(new THREE.SphereGeometry(0.11, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#0fae9e', 0, 1.052, 0, { sy: 0.95 }).ball(0.02, GOLD, 0, 1.17, 0).rod(0.003, 0.006, 0.06, GOLD, 0, 1.18, 0, {}, 5);
});

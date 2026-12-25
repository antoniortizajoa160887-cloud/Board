/** The solid things on Zip's way: blocks, boards, thorns, springs, arrows, fire nozzles, hanging stones, lanterns, floors that move and the golden shell at the end. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { scallop } from '../../kit/beach';
import { Forge, glowing } from '../../kit/forge';
import { gold, mix, paint, type G } from '../../kit/paint';
import { satin } from '../../kit/shapes';
import { Swarm } from '../../kit/swarm';
import { starPath } from '../../kit/treats';
import { ropeY, type Rope } from '../../rules/zip';
import type { WorldLook } from './worlds';

const cells = (cols: number, rows: number, size: number, draws: ((g: G, s: number) => void)[]) => paint(cols * size, rows * size, g => draws.forEach((draw, i) => { g.save(); g.translate((i % cols) * size, Math.floor(i / cols) * size); g.beginPath(); g.rect(0, 0, size, size); g.clip(); draw(g, size); g.restore(); }), { mip: true });

/** A board with light edge, dark edge and grain; `up` = standing. */
const board = (g: G, x: number, y: number, w: number, h: number, [light, dark]: [string, string], seed: number) => {
  const up = h > w, q = up ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, mix(light, '#ffffff', 0.35)); q.addColorStop(0.16, light); q.addColorStop(0.82, mix(light, dark, 0.35)); q.addColorStop(1, mix(dark, '#000000', 0.25)); g.fillStyle = q; g.fillRect(x, y, w, h);
  g.strokeStyle = mix(dark, light, 0.35); g.globalAlpha = 0.5; g.lineWidth = 1.6; const thick = up ? w : h, long = up ? h : w;
  for (let i = 1; i < 4; i++) { g.beginPath(); for (let k = 0; k <= 8; k++) { const a = (k / 8) * long, b = (i / 4) * thick + Math.sin(k * 0.9 + seed * 7 + i * 2) * thick * 0.07; if (up) g.lineTo(x + b, y + a); else g.lineTo(x + a, y + b); } g.stroke(); } g.globalAlpha = 1;
};
const rivet = (g: G, x: number, y: number, r: number) => { g.fillStyle = 'rgba(40,16,4,.5)'; g.beginPath(); g.arc(x + r * 0.2, y + r * 0.35, r * 1.15, 0, 7); g.fill(); const q = g.createRadialGradient(x - r * 0.3, y - r * 0.4, 0, x, y, r); q.addColorStop(0, '#fff6cf'); q.addColorStop(0.5, '#f0bb4a'); q.addColorStop(1, '#94591c'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const star = (g: G, x: number, y: number, r: number) => { g.beginPath(); starPath(r, 0.52).forEach(([a, b], i) => (i ? g.lineTo(x + a, y - b) : g.moveTo(x + a, y - b))); g.closePath(); };

const crate = (wood: [string, string]) => (g: G, s: number) => {
  g.fillStyle = mix(wood[1], '#000000', 0.45); g.fillRect(0, 0, s, s); const b = s * 0.16;
  for (let i = 0; i < 4; i++) board(g, b + (i * (s - 2 * b)) / 4 + 1, 0, (s - 2 * b) / 4 - 3, s, [mix(wood[0], wood[1], 0.3), mix(wood[1], '#000000', 0.15)], i);
  g.save(); g.shadowColor = 'rgba(30,10,0,.6)'; g.shadowBlur = s * 0.04; g.shadowOffsetY = s * 0.012;
  g.save(); g.translate(s / 2, s / 2); g.rotate(-Math.PI / 4); board(g, -s * 0.52, -b * 0.42, s * 1.04, b * 0.84, wood, 5); g.restore();
  board(g, 0, 0, b, s, wood, 1); board(g, s - b, 0, b, s, wood, 2); board(g, 0, 0, s, b, wood, 3); board(g, 0, s - b, s, b, wood, 4); g.restore();
  for (const x of [0, 1]) for (const y of [0, 1]) { g.save(); g.translate(x * s, y * s); g.scale(x ? -1 : 1, y ? -1 : 1); g.fillStyle = gold(g, 0, 0, b * 1.7, b * 1.7); g.beginPath(); g.moveTo(0, 0); g.lineTo(b * 1.9, 0); g.lineTo(b * 1.3, b * 0.9); g.lineTo(b * 0.9, b * 1.3); g.lineTo(0, b * 1.9); g.fill(); g.strokeStyle = '#7a4513'; g.lineWidth = 2; g.stroke(); g.restore(); rivet(g, x ? s - b * 0.62 : b * 0.62, y ? s - b * 0.62 : b * 0.62, s * 0.026); }
};
const bonus = (spent: boolean) => (g: G, s: number) => {
  const q = g.createRadialGradient(s * 0.4, s * 0.3, 0, s / 2, s / 2, s * 0.8); q.addColorStop(0, spent ? '#8c7a6a' : '#3f5fe0'); q.addColorStop(0.6, spent ? '#655546' : '#1c2f96'); q.addColorStop(1, spent ? '#43372d' : '#0d1656'); g.fillStyle = q; g.fillRect(0, 0, s, s);
  g.lineWidth = s * 0.1; g.strokeStyle = spent ? '#a08a6c' : gold(g, 0, 0, s, s); g.strokeRect(s * 0.05, s * 0.05, s * 0.9, s * 0.9); g.lineWidth = s * 0.018; g.strokeStyle = spent ? '#5b4a38' : '#7a4513'; g.strokeRect(s * 0.108, s * 0.108, s * 0.784, s * 0.784);
  for (const x of [0.055, 0.945]) for (const y of [0.055, 0.945]) rivet(g, x * s, y * s, s * 0.028);
  if (!spent) { g.strokeStyle = 'rgba(150,190,255,.35)'; g.lineWidth = s * 0.012; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.moveTo(s / 2 + Math.cos(a) * s * 0.24, s / 2 + Math.sin(a) * s * 0.24); g.lineTo(s / 2 + Math.cos(a) * s * 0.36, s / 2 + Math.sin(a) * s * 0.36); g.stroke(); } }
  g.save(); g.shadowColor = spent ? 'rgba(0,0,0,.4)' : 'rgba(255,214,90,.9)'; g.shadowBlur = s * 0.07; g.fillStyle = spent ? '#7d6b57' : gold(g, s * 0.3, s * 0.25, s * 0.7, s * 0.75); star(g, s / 2, s * 0.52, s * 0.25); g.fill(); g.restore(); g.lineWidth = s * 0.014; g.strokeStyle = spent ? '#4b3d30' : '#fff3c4'; star(g, s / 2, s * 0.52, s * 0.25); g.stroke();
};
const plank = (wood: [string, string], old: boolean) => (g: G, s: number) => {
  board(g, 0, 0, s, s, old ? [mix(wood[0], '#5a4a44', 0.35), mix(wood[1], '#2a1c18', 0.35)] : wood, old ? 9 : 6); for (const x of [0.1, 0.9]) rivet(g, x * s, s * 0.45, s * 0.05);
  if (!old) return;
  g.strokeStyle = 'rgba(20,6,2,.9)'; for (const [x, k] of [[0.3, 1], [0.52, -1], [0.74, 1]]) { g.lineWidth = s * 0.03; g.beginPath(); g.moveTo(x * s, 0); g.lineTo((x + 0.05 * k) * s, s * 0.3); g.lineTo((x - 0.03 * k) * s, s * 0.55); g.lineTo((x + 0.04 * k) * s, s); g.stroke(); }
};

export const BLOCK = { crate: 0, bonus: 1, spent: 2 } as const;
export const blockSwarm = (look: WorldLook, max = 90) => { const m = new Swarm(new RoundedBoxGeometry(0.98, 0.98, 1.24, 3, 0.07), new THREE.MeshStandardMaterial({ map: cells(2, 2, 256, [crate(look.board), bonus(false), bonus(true)]), roughness: 0.48, metalness: 0.08 }), max, 2, 2); m.castShadow = m.receiveShadow = true; return m; };
/** Boards one can jump through from below; their top lies at the group's place. */
export const boardSwarm = (look: WorldLook, max = 90) => { const m = new Swarm(new RoundedBoxGeometry(1.01, 0.24, 1.7, 2, 0.05).translate(0, -0.12, 0), new THREE.MeshStandardMaterial({ map: cells(2, 1, 128, [plank(look.board, false), plank(look.board, true)]), roughness: 0.6 }), max, 2, 1); m.castShadow = m.receiveShadow = true; return m; };

const solid = (rough = 0.42) => glowing(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0.12 }));
/** A tile full of thorns. */
export const thornSwarm = (look: WorldLook, max = 60) => {
  const f = new Forge().box(0.98, 0.1, 1, look.thorn[0], 0, 0, 0, 0.04), tall = [0.5, 0.62, 0.56, 0.48];
  tall.forEach((h, i) => { for (const [z, k] of [[0.24, 1], [-0.28, 0.86]]) { const x = -0.37 + i * 0.245 + (z < 0 ? 0.11 : 0), a = (i - 1.5) * -0.05, t = h * k; f.rod(0.052, 0.125, t * 0.58, look.thorn[0], x, 0.06, z, { rz: a }, 9).rod(0.004, 0.052, t * 0.46, look.thorn[1], x - Math.sin(a) * t * 0.5, 0.06 + t * 0.56, z, { rz: a, glow: 0.55 }, 9); } });
  const m = new Swarm(f.build(), solid(), max); m.castShadow = true; return m;
};
/** One arrow of a boost pad. */
export const arrowSwarm = (max = 40) => {
  const s = new THREE.Shape([[-0.2, 0.34], [0.0, 0.34], [0.2, 0], [0, -0.34], [-0.2, -0.34], [0, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
  return new Swarm(new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 }), max);
};

class Coil extends THREE.Curve<THREE.Vector3> { getPoint(t: number, out = new THREE.Vector3()) { const a = t * Math.PI * 7; return out.set(Math.cos(a) * 0.3, t * 0.4, Math.sin(a) * 0.3); } }
export class Spring extends THREE.Group {
  private readonly coil = new THREE.Mesh(new THREE.TubeGeometry(new Coil(), 90, 0.045, 7), satin('#e9b95a')); private readonly cap: THREE.Mesh;
  constructor(look: WorldLook) {
    super(); this.coil.castShadow = true; this.coil.position.y = 0.12;
    const foot = new Forge().rod(0.48, 0.54, 0.13, '#17256e').add(new THREE.TorusGeometry(0.49, 0.035, 8, 28).rotateX(Math.PI / 2), '#f0c060', 0, 0.12, 0).mesh();
    this.cap = new Forge().rod(0.56, 0.5, 0.12, '#f0c060', 0, 0, 0, {}, 26).ball(0.54, look.thorn[1], 0, 0.1, 0, { sy: 0.34, glow: 0.12 }).ball(0.2, '#fff3d6', 0, 0.21, 0, { sy: 0.4, glow: 0.3 }).mesh();
    this.add(foot, this.coil, this.cap); this.press(0);
  }
  /** -1 = pressed flat, 0 = at rest, 1 = shot up. */
  press(k: number) { const h = 0.4 * (1 + k * (k < 0 ? 0.8 : 1.1)); this.coil.scale.y = h / 0.4; this.cap.position.y = 0.12 + h; }
}

export const nozzle = () => new Forge().box(0.86, 0.1, 0.86, '#4a2a1c', 0, 0, 0, 0.04).rod(0.2, 0.34, 0.26, '#e2a94a', 0, 0.1, 0, {}, 20).add(new THREE.TorusGeometry(0.22, 0.05, 8, 24).rotateX(Math.PI / 2), '#ffd982', 0, 0.36, 0).rod(0.16, 0.16, 0.02, '#ff7a2a', 0, 0.35, 0, { glow: 1.2 }, 16).mesh();

/** A pointed stone; its flat end is at the group's place, the tip hangs down. */
export function hangingStone(map: THREE.Texture, tint: string) {
  const g = new THREE.ConeGeometry(0.46, 1.12, 9, 5); g.rotateX(Math.PI).translate(0, -0.52, 0); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.12 * Math.sin(a * 3 + y * 5) + 0.07 * Math.sin(y * 11); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, color: tint, roughness: 0.8 })); m.castShadow = true; return m;
}

/** A post with a lamp: it lights up when he passes, and from here he starts again. */
export class Lantern extends THREE.Group {
  readonly lamp = new THREE.Vector3(0.42, 1.98, -0.5); private readonly pane: THREE.MeshStandardMaterial; private readonly hang = new THREE.Group();
  constructor(look: WorldLook) {
    super(); const G1 = '#f0c060', post = new Forge().box(0.5, 0.16, 0.5, look.post, 0, 0, -0.5, 0.05).rod(0.07, 0.1, 2.5, look.post, 0, 0.14, -0.5).ball(0.12, G1, 0, 2.68, -0.5).add(new THREE.TorusGeometry(0.11, 0.03, 8, 20).rotateX(Math.PI / 2), G1, 0, 0.5, -0.5).pipe(0.045, 0.6, look.post, 0.26, 2.46, -0.5).ball(0.06, G1, 0.56, 2.46, -0.5).mesh();
    this.pane = new THREE.MeshStandardMaterial({ color: '#5a6a9a', roughness: 0.2, emissive: '#ffb640', emissiveIntensity: 0 });
    const cage = new Forge().rod(0.03, 0.03, 0.16, G1, 0, -0.16, 0).rod(0.05, 0.24, 0.14, G1, 0, -0.28, 0, {}, 8).rod(0.24, 0.19, 0.07, G1, 0, -0.76, 0, {}, 8); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; cage.rod(0.018, 0.018, 0.44, G1, Math.cos(a) * 0.19, -0.7, Math.sin(a) * 0.19); }
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.42, 14).translate(0, -0.49, 0), this.pane); this.hang.position.set(0.42, 2.46, -0.5); this.hang.add(cage.mesh(), glass); this.add(post, this.hang);
  }
  tick(t: number, lit: number) { this.hang.rotation.z = Math.sin(t * 1.7 + this.position.x) * 0.06; this.pane.emissiveIntensity = lit * (2.1 + Math.sin(t * 7) * 0.15); this.pane.color.set(lit > 0.5 ? '#ffe0a0' : '#5a6a9a'); }
}

/** The great golden shell; it opens when he arrives and shows its pearl. */
export class Shell extends THREE.Group {
  private readonly lid = new THREE.Group(); readonly pearl: THREE.Mesh;
  constructor(pearl: THREE.Material) {
    super(); const metal = new THREE.MeshStandardMaterial({ color: '#ffc648', roughness: 0.3, metalness: 0.45, emissive: '#6a3400', emissiveIntensity: 0.35, side: THREE.DoubleSide }), inner = new THREE.MeshStandardMaterial({ color: '#ffe3ea', roughness: 0.25, emissive: '#7a3050', emissiveIntensity: 0.25, side: THREE.DoubleSide });
    const half = (m: THREE.Material) => { const s = scallop(1.45, 11); s.traverse(o => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = m; }); s.rotation.x = -Math.PI / 2; return s; };
    const back = half(inner); back.position.set(0, 0.32, -0.42); back.rotation.x = -Math.PI / 2 - 0.16; const front = half(metal); front.scale.z = 1; front.rotation.set(-Math.PI / 2, 0, 0); front.scale.y = -1; this.lid.add(front); this.lid.position.set(0, 0.32, 0.12);
    this.pearl = new THREE.Mesh(new THREE.SphereGeometry(0.42, 28, 20), pearl); this.pearl.position.set(0, 0.85, -0.12); this.pearl.castShadow = true;
    const foot = new Forge().rod(1.1, 1.24, 0.16, '#17256e', 0, 0, 0, { sz: 0.62 }, 36).add(new THREE.TorusGeometry(1.12, 0.05, 8, 40).rotateX(Math.PI / 2), '#f0c060', 0, 0.16, 0, { sz: 0.62 }).rod(0.86, 1, 0.16, '#24379a', 0, 0.15, 0, { sz: 0.62 }, 36).mesh();
    this.add(foot, back, this.lid, this.pearl); this.open(0);
  }
  /** 0 = shut … 1 = wide open. */
  open(k: number) { this.lid.rotation.x = 0.12 + k * 1.42; this.pearl.position.y = 0.85 + k * 0.5; this.pearl.scale.setScalar(0.9 + k * 0.35); }
}

/** A wire between two posts, for sliding along. */
export function wire(r: Rope, floor: (x: number, y: number) => number, look: WorldLook) {
  const g = new THREE.Group(), n = 26, at = Array.from({ length: n + 1 }, (_, i) => { const x = r.x0 + ((r.x1 - r.x0) * i) / n; return new THREE.Vector3(x, ropeY(r, x), 0); });
  const line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at), 60, 0.045, 7), satin('#ffd27a')); line.castShadow = true; g.add(line);
  for (const [x, y] of [[r.x0, r.y0], [r.x1, r.y1]]) { const f = floor(x, y), h = Math.min(7, y - f) + 0.45; g.add(new Forge().rod(0.09, 0.13, h, look.post, x, y - h + 0.4, -0.28).ball(0.15, '#f0c060', x, y + 0.42, -0.28).add(new THREE.TorusGeometry(0.13, 0.035, 8, 18), '#f0c060', x, y, -0.05).pipe(0.035, 0.03, '#f0c060', x, y, -0.16, { ry: Math.PI / 2 }).mesh()); }
  return g;
}

/** Floors that move, without the turtle: their upper side is at y = 0. */
export function floater(look: WorldLook, ground: THREE.Texture) {
  if (look.lift === 'crystal') {
    const f = new Forge().rod(1.3, 1.16, 0.24, '#8f86ff', 0, -0.24, 0, { sz: 0.7, glow: 0.12 }, 8), spikes: [number, number, number][] = [[0, 1.1, 0.5], [-0.62, 0.72, 0.36], [0.62, 0.8, 0.36], [-1, 0.36, 0.2], [1, 0.42, 0.22]];
    for (const [x, h, r] of spikes) f.rod(r, 0.02, h, x ? '#4fd6ff' : '#b06bff', x, -0.22 - h, 0, { glow: 0.45, sz: 0.8 }, 6); return f.mesh();
  }
  if (look.lift === 'disc') return new Forge().rod(1.28, 1.2, 0.12, '#efe6ff', 0, -0.12, 0, { sz: 0.7 }, 40).rod(1.22, 0.86, 0.2, '#2a2f86', 0, -0.32, 0, { sz: 0.7 }, 40).add(new THREE.TorusGeometry(1.05, 0.05, 8, 48).rotateX(Math.PI / 2), '#39f0ff', 0, -0.27, 0, { sz: 0.7, glow: 1.4 }).ball(0.4, '#ff4fc4', 0, -0.34, 0, { sy: 0.5, glow: 0.9 }).mesh();
  const g = new THREE.Group(), map = ground.clone(); map.repeat.set(0.4, 0.2); map.needsUpdate = true;
  const stone = new THREE.Mesh(new RoundedBoxGeometry(2.5, 0.5, 1.7, 3, 0.07), new THREE.MeshStandardMaterial({ map, color: look.land.tint, roughness: 0.7 })); stone.position.y = -0.27; stone.castShadow = stone.receiveShadow = true;
  g.add(stone, new Forge().box(2.62, 0.12, 1.8, '#f0c060', 0, -0.12, 0, 0.04).box(2.56, 0.07, 1.76, '#f0c060', 0, -0.52, 0, 0.03).ball(0.26, '#ff7f50', 0, -0.56, 0, { sy: 0.7, glow: 0.9 }).mesh()); return g;
}

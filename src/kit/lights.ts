/** Soft lights that add up: dots, flames, rings and stars, all drawn in one go. Filled anew for every picture, like a Swarm. */
import * as THREE from 'three';
import { paint } from './paint';
import { Swarm } from './swarm';

const picture = () => paint(256, 256, (g, w) => {
  const h = w / 2; g.fillStyle = '#000'; g.fillRect(0, 0, w, w); g.globalCompositeOperation = 'lighter';
  // A dot: bright heart, wide soft edge.
  let q = g.createRadialGradient(h / 2, h / 2, 0, h / 2, h / 2, h / 2); q.addColorStop(0, '#fff'); q.addColorStop(0.16, 'rgba(255,255,255,.72)'); q.addColorStop(0.45, 'rgba(255,255,255,.2)'); q.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = q; g.fillRect(0, 0, h, h);
  // A flame that points upwards.
  for (const [s, a] of [[1, 0.3], [0.72, 0.4], [0.42, 0.6]] as const) {
    const x = h * 1.5, y = h * 0.66; q = g.createRadialGradient(x, y, 0, x, y - h * 0.1, h * 0.42 * s); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q;
    g.beginPath(); g.moveTo(x, h * 0.02 + (1 - s) * h * 0.4); g.bezierCurveTo(x + h * 0.12 * s, y - h * 0.3 * s, x + h * 0.4 * s, y - h * 0.1 * s, x + h * 0.33 * s, y + h * 0.12 * s); g.arc(x, y + h * 0.02, h * 0.33 * s, 0.25, Math.PI - 0.25); g.bezierCurveTo(x - h * 0.4 * s, y - h * 0.1 * s, x - h * 0.12 * s, y - h * 0.3 * s, x, h * 0.02 + (1 - s) * h * 0.4); g.fill();
  }
  // A ring.
  q = g.createRadialGradient(h / 2, h * 1.5, h * 0.3, h / 2, h * 1.5, h * 0.49); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.62, 'rgba(255,255,255,.95)'); q.addColorStop(0.76, 'rgba(255,255,255,.5)'); q.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = q; g.fillRect(0, h, h, h);
  // A star with four long rays.
  const x = h * 1.5, y = h * 1.5;
  for (const a of [0, Math.PI / 2]) { g.save(); g.translate(x, y); g.rotate(a); g.scale(1, 0.09); q = g.createRadialGradient(0, 0, 0, 0, 0, h * 0.49); q.addColorStop(0, '#fff'); q.addColorStop(0.3, 'rgba(255,255,255,.55)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, h * 0.49, 0, 7); g.fill(); g.restore(); }
  q = g.createRadialGradient(x, y, 0, x, y, h * 0.2); q.addColorStop(0, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, h * 0.2, 0, 7); g.fill();
}, { mip: true });

const C = new THREE.Color(), map = new Map<string, THREE.Color>();
const tint = (c: string, k: number) => { let q = map.get(c); if (!q) map.set(c, q = new THREE.Color(c)); return C.copy(q).multiplyScalar(k); };

/** Light that is only added: it never covers the page behind an empty part of the canvas. */
export const ADD = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;

export class Lights extends Swarm {
  constructor(max: number, order = 6) {
    super(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: picture(), transparent: true, depthWrite: false, ...ADD, toneMapped: false }), max, 2, 2);
    this.renderOrder = order;
  }
  /** `k` is the brightness, 1 is full. */
  dot(x: number, y: number, z: number, size: number, color: string, k = 1) { this.put(0, x, y, z, { s: size, color: tint(color, k) }); }
  /** A flame that streams towards `turn` (0 is up), `long` times as long as it is wide. */
  flame(x: number, y: number, z: number, size: number, turn: number, color: string, k = 1, long = 1.5) { this.put(1, x, y, z, { s: size, sy: long, rz: turn, color: tint(color, k) }); }
  ring(x: number, y: number, z: number, size: number, color: string, k = 1) { this.put(2, x, y, z, { s: size, color: tint(color, k) }); }
  star(x: number, y: number, z: number, size: number, color: string, k = 1, turn = 0) { this.put(3, x, y, z, { s: size, rz: turn, color: tint(color, k) }); }
}

interface Spark { x: number; y: number; vx: number; vy: number; t: number; life: number; s: number; color: string; kind: 'dot' | 'star' | 'ring' }
/** Sparks, stars and rings that fly apart in the plane of a standing game. */
export class Sparks {
  private readonly list: Spark[] = [];
  constructor(private readonly z = 0.32, private readonly most = 160) {}
  get busy() { return this.list.length > 0; }
  spray(x: number, y: number, color: string, n: number, speed = 2.6, size = 1) {
    for (let i = 0; i < n && this.list.length < this.most; i++) { const a = Math.random() * 6.3, v = speed * (0.3 + Math.random() * 0.8); this.list.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.35 + Math.random() * 0.3, s: (0.1 + Math.random() * 0.08) * size, color, kind: i % 3 ? 'dot' : 'star' }); }
  }
  ring(x: number, y: number, color: string, size = 1) { this.list.push({ x, y, vx: 0, vy: 0, t: 0, life: 0.38, s: size, color, kind: 'ring' }); }
  clear() { this.list.length = 0; }
  draw(lights: Lights, dt: number) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]; p.t += dt; const k = p.t / p.life; if (k >= 1) { this.list.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 2.4 * dt; p.vy *= 1 - 2.4 * dt;
      if (p.kind === 'ring') lights.ring(p.x, p.y, this.z, p.s * (0.25 + 0.75 * (1 - (1 - k) ** 2)), p.color, (1 - k) * 0.9);
      else if (p.kind === 'star') lights.star(p.x, p.y, this.z, p.s * 3.2 * (1 - k * 0.5), p.color, 1 - k, p.t * 5); else lights.dot(p.x, p.y, this.z, p.s * 2, p.color, 1 - k);
    }
  }
}

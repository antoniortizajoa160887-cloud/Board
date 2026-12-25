/** Soft points of fire, smoke, spray and light that fly, grow and fade: one draw for all of them. */
import * as THREE from 'three';

export interface Puff { at: THREE.Vector3; go?: THREE.Vector3; color: string; size: number; /** Size at the end, compared with the start. */ grow?: number; ms: number; alpha?: number; /** Falls (or rises when negative). */ fall?: number; drag?: number }
interface Live { x: number; y: number; z: number; vx: number; vy: number; vz: number; c: THREE.Color; size: number; grow: number; ms: number; t: number; alpha: number; fall: number; drag: number }

const tints = new Map<string, THREE.Color>();
const tint = (v: string) => { let c = tints.get(v); if (!c) { c = new THREE.Color(v).convertLinearToSRGB(); tints.set(v, c); } return c; };

export class Burst extends THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  private readonly live: Live[] = [];
  constructor(private readonly most: number, glow = false) {
    const g = new THREE.BufferGeometry();
    for (const [k, n] of [['position', 3], ['aColor', 4], ['aSize', 1]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(most * n), n).setUsage(THREE.DynamicDrawUsage));
    super(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uPx: { value: 500 } },
      vertexShader: 'attribute vec4 aColor; attribute float aSize; varying vec4 vC; uniform float uPx; void main() { vC = aColor; vec4 p = modelViewMatrix * vec4(position, 1.); gl_PointSize = aSize * uPx / -p.z; gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying vec4 vC; void main() { float d = length(gl_PointCoord - .5) * 2.; float a = ${glow ? 'pow(max(0., 1. - d), 1.6)' : 'smoothstep(1., .35, d)'}; gl_FragColor = vec4(vC.rgb, vC.a * a); }`,
    }));
    this.frustumCulled = false; this.renderOrder = 6; this.userData.plain = true;
    const v = new THREE.Vector2();
    this.onBeforeRender = (r, _s, cam) => { this.material.uniforms.uPx.value = r.getDrawingBufferSize(v).y * 0.5 * (cam as THREE.PerspectiveCamera).projectionMatrix.elements[5]; };
    g.setDrawRange(0, 0);
  }
  get busy() { return this.live.length > 0; }

  puff(p: Puff) {
    if (this.live.length >= this.most) this.live.shift();
    this.live.push({ x: p.at.x, y: p.at.y, z: p.at.z, vx: p.go?.x ?? 0, vy: p.go?.y ?? 0, vz: p.go?.z ?? 0, c: tint(p.color), size: p.size, grow: p.grow ?? 1, ms: p.ms, t: 0, alpha: p.alpha ?? 1, fall: p.fall ?? 0, drag: p.drag ?? 0 });
  }
  /** `n` points fly away from `at`, mostly along `up`. */
  spray(n: number, at: THREE.Vector3, up: THREE.Vector3, speed: number, wide: number, p: Omit<Puff, 'at' | 'go'>) {
    const go = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      go.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(2 * wide).addScaledVector(up, 1).multiplyScalar(speed * (0.45 + Math.random() * 0.75));
      this.puff({ ...p, at, go, size: p.size * (0.6 + Math.random() * 0.8), ms: p.ms * (0.7 + Math.random() * 0.6) });
    }
  }
  empty() { this.live.length = 0; this.geometry.setDrawRange(0, 0); }

  tick(ms: number) {
    const { position, aColor, aSize } = this.geometry.attributes as Record<string, THREE.BufferAttribute>, s = ms / 1000;
    let n = 0;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const p = this.live[i]; p.t += ms;
      if (p.t >= p.ms) { this.live.splice(i, 1); continue; }
      const k = p.t / p.ms, slow = Math.max(0, 1 - p.drag * s);
      p.vx *= slow; p.vy = p.vy * slow - p.fall * s; p.vz *= slow; p.x += p.vx * s; p.y += p.vy * s; p.z += p.vz * s;
      position.setXYZ(n, p.x, p.y, p.z); aSize.setX(n, p.size * (1 + (p.grow - 1) * k)); aColor.setXYZW(n, p.c.r, p.c.g, p.c.b, p.alpha * Math.min(1, k * 12) * (1 - k * k)); n++;
    }
    this.geometry.setDrawRange(0, n);
    position.needsUpdate = aColor.needsUpdate = aSize.needsUpdate = true;
  }
}

const UP = new THREE.Vector3(0, 1, 0);
/** A column of water. */
export function splash(b: Burst, at: THREE.Vector3, size = 1, up = UP, tint2 = '#dffbff') {
  b.spray(16, at, up, 1.5 * size, 0.24, { color: tint2, size: 0.1 * size, grow: 0.5, ms: 620, alpha: 0.95, fall: up.y > 0.7 ? 4.2 : 0 });
  b.spray(8, at, up, 0.7 * size, 0.7, { color: '#ffffff', size: 0.16 * size, grow: 1.8, ms: 460, alpha: 0.5, fall: up.y > 0.7 ? 2 : 0 });
}
/** Fire and smoke at once. `glow` is the burst with light, `b` the one for smoke. */
export function blast(b: Burst, glow: Burst, at: THREE.Vector3, size = 1, up = UP) {
  glow.puff({ at, color: '#ffd27a', size: 1.3 * size, grow: 1.6, ms: 260, alpha: 0.95 });
  glow.spray(22, at, up, 1.7 * size, 0.75, { color: '#ff8a3a', size: 0.17 * size, grow: 0.3, ms: 560, fall: 2.2, drag: 1.2 });
  glow.spray(12, at, up, 0.7 * size, 0.6, { color: '#ffb84a', size: 0.42 * size, grow: 1.7, ms: 420, alpha: 0.75 });
  b.spray(12, at, up, 0.55 * size, 0.7, { color: '#2a2530', size: 0.36 * size, grow: 2.3, ms: 1100, alpha: 0.55, fall: -0.35 });
}

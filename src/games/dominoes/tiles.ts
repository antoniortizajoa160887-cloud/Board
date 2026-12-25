/** The 28 tiles: ivory with jewel coloured dots on top, navy lacquer with a gold fan below, and a gold seam between. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { easeInOut, easeOut, type Scope } from '../../engine/clock';
import { shared } from '../../engine/stage';
import { DOTS } from '../../kit/dice';
import { Nest, type Slot } from '../../kit/nest';
import { paint, rounded, type G } from '../../kit/paint';
import { darkGold, wood } from '../../kit/shapes';
import { fullSet, type Tile } from '../../rules/dominoes';

/** Thickness of a tile that is 1 wide and 2 long. */
export const THICK = 0.36;
const SEAM = -0.05, CELL = 150, SET = fullSet();
/** Every number has its own colour, which makes it quick to find what fits. */
export const DOT_COLORS = ['#000', '#b01c30', '#0b7758', '#1d4aa6', '#75308e', '#b85f0a', '#1a1b2b'];

/** One half of a tile, `s` wide, with carved dots. */
export function drawHalf(g: G, x: number, y: number, s: number, n: number) {
  for (const [a, b] of n ? DOTS[n] : []) {
    // Dots of a die are spread for a square with round corners; a tile has more room.
    const cx = x + s * (0.5 + (a - 0.5) * 1.02), cy = y + s * (0.5 + (b - 0.5) * 1.02), r = s * (n === 1 ? 0.135 : 0.1);
    g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(cx + r * 0.1, cy + r * 0.16, r * 1.06, 0, 7); g.fill();
    g.fillStyle = DOT_COLORS[n]; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
    const q = g.createRadialGradient(cx + r * 0.3, cy + r * 0.45, r * 0.1, cx, cy, r);
    q.addColorStop(0, 'rgba(255,255,255,.3)'); q.addColorStop(0.55, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(0,0,0,.45)');
    g.fillStyle = q; g.fill();
  }
}
/** The whole face, `w` wide and twice as high, without its ivory. */
export function drawFace(g: G, x: number, y: number, w: number, [a, b]: Tile) {
  drawHalf(g, x + w * 0.05, y + w * 0.05, w * 0.9, a); drawHalf(g, x + w * 0.05, y + w * 1.05, w * 0.9, b);
  const gold = g.createLinearGradient(x, y, x + w, y); gold.addColorStop(0, '#a8742a'); gold.addColorStop(0.5, '#f2cf82'); gold.addColorStop(1, '#a8742a');
  g.fillStyle = 'rgba(60,34,8,.4)'; g.fillRect(x + w * 0.13, y + w * 1.012, w * 0.74, w * 0.02);
  g.fillStyle = gold; g.fillRect(x + w * 0.13, y + w * 0.985, w * 0.74, w * 0.03);
  const pin = g.createRadialGradient(x + w * 0.47, y + w * 0.97, w * 0.01, x + w / 2, y + w, w * 0.075);
  pin.addColorStop(0, '#fff2c4'); pin.addColorStop(0.5, '#dba64a'); pin.addColorStop(1, '#7d5218');
  g.fillStyle = pin; g.beginPath(); g.arc(x + w / 2, y + w, w * 0.07, 0, 7); g.fill();
}
/** A tile for the how-to page. */
export const tileUrl = (tiles: Tile[], gap = 8) => {
  const key = JSON.stringify(tiles), old = urls.get(key); if (old) return old;
  const c = document.createElement('canvas'), w = 60; c.width = tiles.length * (w * 2 + gap) + gap; c.height = w * 2 + gap * 2;
  const g = c.getContext('2d')!;
  tiles.forEach((t, i) => {
    const cx = gap + w + i * (w * 2 + gap), twin = t[0] === t[1];
    g.save(); g.translate(cx, c.height / 2); if (!twin) g.rotate(-Math.PI / 2);
    g.fillStyle = '#1c2a63'; rounded(g, -w / 2, -w + 4, w, w * 2, 9); g.fill();
    g.fillStyle = '#f6ecd4'; rounded(g, -w / 2, -w, w, w * 2, 9); g.fill();
    drawFace(g, -w / 2, -w, w, t); g.restore();
  });
  const url = c.toDataURL(); urls.set(key, url); return url;
};
const urls = new Map<string, string>();

let kit: { shape: THREE.BufferGeometry; faces: THREE.Texture; back: THREE.Texture; halo: THREE.BufferGeometry; glow: THREE.Texture } | null = null;
const parts = () => (kit ??= {
  shape: shared(new RoundedBoxGeometry(1, THICK, 2, 3, 0.085)),
  faces: paint(CELL * 7, CELL * 8, g => SET.forEach((t, i) => drawFace(g, (i % 7) * CELL, Math.floor(i / 7) * CELL * 2, CELL, t)), { mip: true, keep: true }),
  back: paint(150, 300, (g, w, h) => {
    g.strokeStyle = '#d9a84e'; g.lineWidth = 4; rounded(g, 13, 13, w - 26, h - 26, 13); g.stroke();
    g.lineWidth = 1.6; rounded(g, 20, 20, w - 40, h - 40, 9); g.stroke();
    for (const s of [1, -1]) {
      g.save(); g.translate(w / 2, h / 2); g.scale(1, s);
      for (let r = 5; r > 0; r--) { g.fillStyle = r % 2 ? '#d9a84e' : '#1b2860'; g.beginPath(); g.arc(0, -96, r * 8.4, 0, Math.PI); g.fill(); }
      g.lineWidth = 2; for (let k = 1; k < 8; k++) { const a = (k / 8) * Math.PI; g.beginPath(); g.moveTo(Math.cos(a) * 45, -96 + Math.sin(a) * 45); g.lineTo(Math.cos(a) * 58, -96 + Math.sin(a) * 58); g.stroke(); }
      g.restore();
    }
    g.fillStyle = '#d9a84e'; g.save(); g.translate(w / 2, h / 2); g.rotate(Math.PI / 4); g.fillRect(-12, -12, 24, 24); g.fillStyle = '#1b2860'; g.fillRect(-6.5, -6.5, 13, 13); g.restore();
  }, { mip: true, keep: true }),
  halo: shared(new THREE.PlaneGeometry(1.62, 2.62).rotateX(-Math.PI / 2)),
  glow: paint(118, 190, (g, w, h) => {
    g.shadowColor = '#fff'; g.shadowBlur = 16; g.fillStyle = 'rgba(255,255,255,.95)';
    for (let k = 0; k < 2; k++) { rounded(g, 20, 20, w - 40, h - 40, 9); g.fill(); }
  }, { keep: true }),
});

const patch = (cell: THREE.Vector2, dim: { value: number }) => (shader: { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string }) => {
  const { faces, back } = parts();
  Object.assign(shader.uniforms, { uFaces: { value: faces }, uBack: { value: back }, uCell: { value: cell }, uDim: dim });
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying float vUp;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vUp = normal.y;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 vAt; varying float vUp; uniform sampler2D uFaces, uBack; uniform vec2 uCell; uniform float uDim;`)
    .replace('#include <color_fragment>', `
    vec2 at = vec2(vAt.x + .5, .5 - vAt.z * .5);
    vec4 dots = texture2D(uFaces, (clamp(at, .01, .99) + uCell) / vec2(7., 4.)), fan = texture2D(uBack, at);
    vec3 ivory = mix(vec3(.93, .84, .66), dots.rgb, dots.a * smoothstep(.5, .8, vUp)), navy = mix(vec3(.018, .034, .16), fan.rgb, fan.a * smoothstep(.5, .8, -vUp));
    float seam = 1. - smoothstep(.013, .022, abs(vAt.y - (${SEAM.toFixed(3)})));
    diffuseColor.rgb = mix(vAt.y > ${SEAM.toFixed(3)} ? ivory : navy, vec3(.62, .36, .09), seam) * uDim;`);
};

export class Domino extends THREE.Group {
  readonly body: THREE.Mesh;
  private halo: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  private readonly dim = { value: 1 };

  constructor(readonly tile: Tile) {
    super();
    const i = SET.findIndex(t => t[0] === tile[0] && t[1] === tile[1]), m = new THREE.MeshStandardMaterial({ roughness: 0.24, metalness: 0, envMapIntensity: 0.9 });
    m.onBeforeCompile = patch(new THREE.Vector2(i % 7, 3 - Math.floor(i / 7)), this.dim) as unknown as typeof m.onBeforeCompile;
    m.customProgramCacheKey = () => 'domino';
    this.body = new THREE.Mesh(parts().shape, m);
    this.body.castShadow = this.body.receiveShadow = true;
    this.add(this.body);
  }
  /** Darkens a tile that cannot be played now. */
  set shade(on: boolean) { this.dim.value = on ? 0.42 : 1; }
  /** A glow around the tile; 0 turns it off. */
  light(power: number, color = '#ffd76a') {
    if (!this.halo && power > 0) {
      this.halo = new THREE.Mesh(parts().halo, new THREE.MeshBasicMaterial({ map: parts().glow, transparent: true, depthWrite: false, toneMapped: false }));
      this.halo.position.y = -THICK / 2 + 0.004; this.halo.raycast = () => {}; this.halo.userData.plain = true;
      this.add(this.halo);
    }
    if (!this.halo) return;
    this.halo.visible = power > 0; this.halo.material.opacity = power; this.halo.material.color.set(color);
  }
}

const UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0), LONG = new THREE.Vector3(0, 0, 1);
const spin = (axis: THREE.Vector3, a: number) => new THREE.Quaternion().setFromAxisAngle(axis, a);

export interface Put { x: number; z: number; y?: number; turn?: number; size: number; closed?: boolean }
export const pose = (to: Put) => { const q = spin(UP, to.turn ?? 0); return to.closed ? q.multiply(spin(LONG, Math.PI)) : q; };
export const height = (to: Put) => to.y ?? (THICK / 2) * to.size;
export function put(d: Domino, to: Put) { d.position.set(to.x, height(to), to.z); d.quaternion.copy(pose(to)); d.scale.setScalar(to.size); }

/** Moves a tile through the air to a place on the table; `round` bends its way around a point. */
export async function send(scope: Scope, d: Domino, to: Put, ms: number, o: { lift?: number; delay?: number; round?: { x: number; z: number; by: number } } = {}) {
  const p0 = d.position.clone(), q0 = d.quaternion.clone(), s0 = d.scale.x, q1 = pose(to), y1 = height(to), lift = o.lift ?? 0.25, way = o.round;
  await scope.tween(ms, k => {
    const e = easeOut(k), m = easeInOut(k);
    let x = p0.x + (to.x - p0.x) * e, z = p0.z + (to.z - p0.z) * e;
    if (way) { const a = (1 - m) * way.by, c = Math.cos(a), s = Math.sin(a), dx = x - way.x, dz = z - way.z; x = way.x + dx * c - dz * s; z = way.z + dx * s + dz * c; }
    d.position.set(x, p0.y + (y1 - p0.y) * m + lift * Math.sin(Math.PI * k), z);
    d.quaternion.slerpQuaternions(q0, q1, m);
    d.scale.setScalar(s0 + (to.size - s0) * e);
  }, k => k, o.delay ?? 0);
  put(d, to);
}

/** A friend's tiles, standing on a little wooden rack with their backs to the player. */
export class Stand extends Nest<Domino> {
  private readonly bar: THREE.Group;
  constructor(scope: Scope, private at: { x: number; z: number; turn: number; size: number; most: number }) {
    super(scope);
    this.pace = 0.13; this.open = false;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(1, 0.3, 0.92), wood('#7a4a26', '#3a1d0c')), lip = new THREE.Mesh(new THREE.BoxGeometry(1.01, 0.07, 0.94), darkGold());
    plank.castShadow = plank.receiveShadow = true; lip.position.y = 0.13;
    this.bar = new THREE.Group(); this.bar.add(plank, lip); this.add(this.bar);
    this.shift(at);
  }
  shift(at: { x: number; z: number; turn: number; size: number; most: number }) { this.at = at; this.position.set(at.x, 0, at.z); this.rotation.y = at.turn; this.updateMatrixWorld(); this.fit(); this.lay(true); }
  private get gap() { const n = this.items.length, s = this.at.size; return Math.min(s * 1.05, (this.at.most - s) / Math.max(1, n - 1)); }
  private fit() { const s = this.at.size, w = Math.max(5, this.items.length - 1) * Math.min(s * 1.05, Math.max(this.gap, s * 0.5)) + s; this.bar.scale.set(Math.min(w, this.at.most) + s * 0.5, s, s); this.bar.position.y = s * 0.15; }
  override join(d: Domino, at?: number) { super.join(d, at); this.fit(); return d; }
  override leave(d: Domino, to: THREE.Object3D) { super.leave(d, to); this.fit(); return d; }
  /** Turns the tiles around at the end of a round. */
  show(on: boolean) { if (this.open !== on) { this.open = on; this.lay(); } }
  protected slots(): Slot[] {
    const n = this.items.length, s = this.at.size, step = this.gap, lean = 0.42, q = spin(RIGHT, this.open ? 0.5 : -Math.PI / 2 - lean);
    if (this.open) return this.items.map((_, i) => ({ p: new THREE.Vector3((i - (n - 1) / 2) * step, s * 0.85 + i * 0.0006, 0), q: q.clone(), s }));
    return this.items.map((_, i) => ({ p: new THREE.Vector3((i - (n - 1) / 2) * step, s * (0.22 + Math.cos(lean)), -s * 0.18 - i * 0.0004), q: q.clone(), s }));
  }
}

/** A ring of standing tiles: one push and they all go over, each one resting on the next. */
export class Ring {
  private front = 0;
  private readonly step: number; private readonly touch: number; private readonly h: number; private readonly t: number;
  constructor(readonly tiles: Domino[], private readonly o: { x: number; z: number; r: number; size: number }) {
    this.h = 2 * o.size; this.t = THICK * o.size;
    this.step = 2 * o.r * Math.sin(this.arc / 2);
    this.touch = Math.asin(Math.min(1, (this.step - this.t) / this.h));
  }
  private get arc() { return (Math.PI * 2) / (this.tiles.length + 1.6); }
  /** Where a tile stands when it leans over by `a` (0 upright, 90° flat on its back). */
  place(i: number, a: number) {
    const d = this.tiles[i], { x, z, r, size } = this.o, w = -Math.PI / 2 - this.arc * (i + 0.8), f = new THREE.Vector3(Math.sin(w), 0, -Math.cos(w));
    const foot = new THREE.Vector3(x + r * Math.cos(w), 0, z + r * Math.sin(w)), top = new THREE.Vector3(0, Math.cos(a), 0).addScaledVector(f, Math.sin(a)), face = new THREE.Vector3(0, Math.sin(a), 0).addScaledVector(f, -Math.cos(a));
    const long = top.clone().negate(), side = new THREE.Vector3().crossVectors(face, long);
    d.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, face, long));
    d.position.copy(foot).addScaledVector(top, this.h / 2).addScaledVector(face, this.t / 2);
    d.scale.setScalar(size);
  }
  stand() { this.front = 0; this.tiles.forEach((_, i) => this.place(i, 0)); }
  /** Lets them fall; `hit` is told whenever the next one is touched. */
  async fall(scope: Scope, hit: (i: number) => void) {
    const n = this.tiles.length, beat = 46;
    await scope.tween(n * beat + 420, k => {
      const at = Math.pow(k, 1.12) * (n + 420 / beat), was = Math.floor(this.front);
      this.front = at;
      const lead = Math.min(n - 1, Math.floor(at)), rest = at - lead;
      let a = lead < n - 1 ? this.touch * rest * rest : Math.min(Math.PI / 2, this.touch * Math.pow(rest, 1.7));
      for (let i = was + 1; i <= lead; i++) hit(i);
      this.place(lead, a);
      for (let i = lead - 1; i >= 0; i--) { a += Math.asin(Math.max(-1, Math.min(1, (this.step * Math.cos(a) - this.t) / this.h))); this.place(i, a); }
    }, k => k);
  }
}

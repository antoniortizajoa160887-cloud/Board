/**
 * Dice that are really thrown: a small physics world works out how they fly, hit the walls and come to rest,
 * and the dice are painted so that the wanted numbers end on top.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Body, Box, ContactMaterial, Material, Plane, Vec3, World } from 'cannon-es';
import { easeInOut, linear, type Ease, type Scope } from '../engine/clock';
import { sfx } from '../engine/audio';
import { shared } from '../engine/stage';
import type { Rng } from '../rules/rng';
import { paint, rounded, type G } from './paint';

export interface DieLook { body: string; edge: string; pip: string; glow?: string }
export const RUBY: DieLook = { body: '#8c0519', edge: '#5e0310', pip: '#fff6ea', glow: '#52000c' };
export const IVORY: DieLook = { body: '#fff8e8', edge: '#e6d3a8', pip: '#1b2050' };
export const NAVY: DieLook = { body: '#26348f', edge: '#121a55', pip: '#ffd987', glow: '#0a1040' };

const A = 0.255, B = 0.745, C = 0.5;
/** Places of the dots on a face. */
export const DOTS: Record<number, [number, number][]> = {
  1: [[C, C]], 2: [[A, A], [B, B]], 3: [[A, A], [C, C], [B, B]], 4: [[A, A], [B, A], [A, B], [B, B]],
  5: [[A, A], [B, A], [C, C], [A, B], [B, B]], 6: [[A, A], [B, A], [A, C], [B, C], [A, B], [B, B]],
};
/** A flat die for prints and buttons. */
export function drawDie(g: G, x: number, y: number, size: number, n: number, look: DieLook = RUBY) {
  g.save();
  g.translate(x - size / 2, y - size / 2);
  g.fillStyle = look.edge; rounded(g, 0, 0, size, size, size * 0.2); g.fill();
  g.fillStyle = look.body; rounded(g, size * 0.035, size * 0.03, size * 0.93, size * 0.9, size * 0.18); g.fill();
  g.fillStyle = look.pip;
  for (const [a, b] of DOTS[n]) { g.beginPath(); g.arc(a * size, b * size * 0.97, size * 0.088, 0, 7); g.fill(); }
  g.restore();
}

const face = (n: number, look: DieLook) => paint(256, 256, (g, w) => {
  const q = g.createRadialGradient(w * 0.42, w * 0.36, w * 0.05, w / 2, w / 2, w * 0.78);
  q.addColorStop(0, look.body); q.addColorStop(0.62, look.body); q.addColorStop(1, look.edge);
  g.fillStyle = q; g.fillRect(0, 0, w, w);
  for (const [a, b] of DOTS[n]) {
    const r = n === 1 ? w * 0.13 : w * 0.092;
    g.fillStyle = look.pip; g.beginPath(); g.arc(a * w, b * w, r, 0, 7); g.fill();
    const s = g.createRadialGradient(a * w + r * 0.25, b * w + r * 0.35, r * 0.2, a * w, b * w, r);
    s.addColorStop(0, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(60,20,20,.32)');
    g.fillStyle = s; g.fill();
  }
});
const dents = (n: number) => paint(128, 128, (g, w) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, w);
  for (const [a, b] of DOTS[n]) {
    const r = n === 1 ? w * 0.135 : w * 0.098, s = g.createRadialGradient(a * w, b * w, r * 0.3, a * w, b * w, r);
    s.addColorStop(0, '#444'); s.addColorStop(1, '#fff');
    g.fillStyle = s; g.beginPath(); g.arc(a * w, b * w, r, 0, 7); g.fill();
  }
}, { color: false });

/** Which number each side shows (+x, -x, +y, -y, +z, -z). Opposite sides make seven. */
const SIDES = [3, 4, 1, 6, 2, 5];
const NORMAL: Record<number, THREE.Vector3> = { 3: new THREE.Vector3(1, 0, 0), 4: new THREE.Vector3(-1, 0, 0), 1: new THREE.Vector3(0, 1, 0), 6: new THREE.Vector3(0, -1, 0), 2: new THREE.Vector3(0, 0, 1), 5: new THREE.Vector3(0, 0, -1) };
const UP = new THREE.Vector3(0, 1, 0);
const skins = new Map<string, THREE.Material[]>();
let cube: THREE.BufferGeometry | null = null;

function skin(look: DieLook) {
  const key = look.body + look.pip;
  if (!skins.has(key)) skins.set(key, SIDES.map(n => shared(new THREE.MeshPhysicalMaterial({ map: shared(face(n, look)), bumpMap: shared(dents(n)), bumpScale: 1.6, roughness: 0.3, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.12, envMapIntensity: 0.55, emissive: look.glow ?? '#000', emissiveIntensity: look.glow ? 0.55 : 0 }))));
  return skins.get(key)!;
}

export class Die extends THREE.Mesh<THREE.BufferGeometry, THREE.Material[]> {
  value = 1;
  constructor(readonly size = 0.26, look: DieLook = RUBY) {
    cube ??= shared(new RoundedBoxGeometry(1, 1, 1, 4, 0.13));
    super(cube, skin(look));
    this.scale.setScalar(size);
    this.castShadow = this.receiveShadow = true;
  }
  /** The turn that puts a number on top. */
  static pose(n: number, yaw = 0) { return new THREE.Quaternion().setFromAxisAngle(UP, yaw).multiply(new THREE.Quaternion().setFromUnitVectors(NORMAL[n], UP)); }
  show(n: number, yaw = 0) { this.value = n; this.quaternion.copy(Die.pose(n, yaw)); }
}

/** Moves a die to a place, with its number on top at the end. */
export function moveDie(scope: Scope, d: Die, to: { x: number; z: number; y?: number; yaw?: number; size?: number }, ms = 320, { lift = 0.4, delay = 0, ease = easeInOut as Ease, sound = true } = {}) {
  let a: THREE.Vector3, q: THREE.Quaternion, s = 0;
  const end = new THREE.Vector3(to.x, (to.y ?? 0) + (to.size ?? d.size) / 2, to.z), turn = Die.pose(d.value, to.yaw ?? 0);
  return scope.tween(ms, k => {
    a ??= d.position.clone(); q ??= d.quaternion.clone(); s ||= d.scale.x;
    d.position.lerpVectors(a, end, k);
    d.position.y += Math.sin(Math.PI * k) * lift;
    d.quaternion.slerpQuaternions(q, turn, k);
    d.scale.setScalar(s + ((to.size ?? d.size) - s) * k);
  }, ease, delay).then(() => { if (sound) sfx('knock', { vol: 0.4, rate: 1.25 }); });
}

export interface Area { x0: number; x1: number; z0: number; z1: number }
export interface TossOptions {
  count: number;
  size?: number;
  /** The walls around the cloth. The dice may fly in over one of them. */
  walls: Area;
  /** Where the dice have to come to rest; the whole cloth when left out. */
  rest?: Area;
  /** The hand that throws. */
  from: { x: number; y: number; z: number };
  /** Where the dice first touch the ground, roughly. */
  aim: { x: number; z: number };
  /** Seconds in the air. */
  flight?: number;
  spin?: number;
  /** Dice that lie there already, as places. They do not move. */
  lying?: { x: number; z: number }[];
}
const DT = 1 / 90, STEPS = 420, KEEP = 7;

/** One throw, worked out before it is shown. */
export class Toss {
  rest: { x: number; z: number }[] = [];
  /** How long it takes, in milliseconds. */
  ms = 0;
  tries = 0;
  private frames = new Float32Array(0);
  private hits: { t: number; v: number; wall: boolean }[] = [];
  private readonly size: number;

  constructor(private readonly o: TossOptions, private readonly rng: Rng) {
    this.size = o.size ?? 0.26;
    // Most throws are fine; one where a die leans on something is thrown again.
    for (let i = 0; i < 60; i++) if (this.attempt(i > 48)) { this.tries = i + 1; break; }
  }

  private attempt(lenient: boolean): boolean {
    const { o, rng, size } = this, { walls: arena } = o, lie = o.rest ?? arena, h = size / 2, r = (k: number) => (rng() - 0.5) * 2 * k;
    const world = new World({ gravity: new Vec3(0, -30, 0), allowSleep: true });
    const stone = new Material('die'), felt = new Material('felt'), rail = new Material('rail');
    world.addContactMaterial(new ContactMaterial(stone, felt, { friction: 0.24, restitution: 0.36 }));
    world.addContactMaterial(new ContactMaterial(stone, rail, { friction: 0.05, restitution: 0.55 }));
    world.addContactMaterial(new ContactMaterial(stone, stone, { friction: 0.05, restitution: 0.45 }));
    const plane = (x: number, z: number, nx: number, nz: number) => {
      const b = new Body({ mass: 0, material: rail, shape: new Plane() });
      b.position.set(x, 0, z);
      b.quaternion.setFromVectors(new Vec3(0, 0, 1), new Vec3(nx, 0, nz));
      return b;
    };
    const ground = new Body({ mass: 0, material: felt, shape: new Plane() });
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    world.addBody(ground);
    const cx = (arena.x0 + arena.x1) / 2, cz = (arena.z0 + arena.z1) / 2;
    const walls = [plane(arena.x0, cz, 1, 0), plane(arena.x1, cz, -1, 0), plane(cx, arena.z0, 0, 1), plane(cx, arena.z1, 0, -1)];
    const inside = [(b: Body) => b.position.x > arena.x0 + size * 0.8, (b: Body) => b.position.x < arena.x1 - size * 0.8, (b: Body) => b.position.z > arena.z0 + size * 0.8, (b: Body) => b.position.z < arena.z1 - size * 0.8];
    const standing = [false, false, false, false];
    for (const l of o.lying ?? []) { const b = new Body({ mass: 0, material: rail, shape: new Box(new Vec3(h, h, h)) }); b.position.set(l.x, h, l.z); world.addBody(b); }

    const T = (o.flight ?? 0.42) * (1 + r(0.08)), n = o.count, side = Math.ceil(Math.sqrt(n));
    const dice = Array.from({ length: n }, (_, i) => {
      const b = new Body({ mass: 1, material: stone, shape: new Box(new Vec3(h, h, h)), linearDamping: 0.08, angularDamping: 0.1, allowSleep: true, sleepSpeedLimit: 0.12, sleepTimeLimit: 0.12 });
      const gap = size * 1.5, px = o.from.x + ((i % side) - (side - 1) / 2) * gap, pz = o.from.z + (Math.floor(i / side) - (side - 1) / 2) * gap, py = o.from.y + r(size * 0.3);
      b.position.set(px, py, pz);
      b.velocity.set((o.aim.x + ((i % side) - (side - 1) / 2) * gap * 1.3 + r(size) - px) / T, (h - py) / T + 15 * T, (o.aim.z + r(size) - pz) / T);
      const w = o.spin ?? 17;
      b.angularVelocity.set(r(w), r(w), r(w));
      b.quaternion.set(r(1), r(1), r(1), r(1)); b.quaternion.normalize();
      world.addBody(b);
      return b;
    });
    this.hits = [];
    let now = 0;
    for (const b of dice) b.addEventListener('collide', (e: { contact: { getImpactVelocityAlongNormal(): number }; body: Body }) => {
      const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (v > 0.9) this.hits.push({ t: now, v, wall: e.body !== ground });
    });
    const out = new Float32Array((STEPS + 1) * n * KEEP);
    let k = 0, still = 0;
    const keep = () => dice.forEach((b, i) => out.set([b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w], (k * n + i) * KEEP));
    keep();
    while (k < STEPS && still < 6) {
      walls.forEach((w, i) => { if (!standing[i] && dice.every(inside[i])) { world.addBody(w); standing[i] = true; } });
      world.step(DT);
      now += DT * 1000;
      k++;
      keep();
      still = dice.every(b => b.velocity.lengthSquared() < 0.004 && b.angularVelocity.lengthSquared() < 0.02) ? still + 1 : 0;
    }
    const up = new Vec3();
    for (const b of dice) {
      b.quaternion.inverse().vmult(new Vec3(0, 1, 0), up);
      const flat = Math.max(Math.abs(up.x), Math.abs(up.y), Math.abs(up.z));
      if (flat < (lenient ? 0.8 : 0.996)) return false;
      if (!lenient && (Math.abs(b.position.y - h) > size * 0.12 || b.position.x < lie.x0 + h || b.position.x > lie.x1 - h || b.position.z < lie.z0 + h || b.position.z > lie.z1 - h)) return false;
    }
    if (!lenient && still < 6) return false;
    this.frames = out.slice(0, (k + 1) * n * KEEP);
    this.ms = k * DT * 1000;
    this.rest = dice.map(b => ({ x: b.position.x, z: b.position.z }));
    return true;
  }

  /** Shows the throw. The dice end with these numbers on top. */
  async play(scope: Scope, dice: Die[], values: readonly number[], each?: (k: number) => void) {
    const { frames, size } = this, n = dice.length, last = frames.length / (n * KEEP) - 1;
    const at = (k: number, i: number, p: THREE.Vector3, q: THREE.Quaternion) => { const o = (k * n + i) * KEEP; p.set(frames[o], frames[o + 1], frames[o + 2]); q.set(frames[o + 3], frames[o + 4], frames[o + 5], frames[o + 6]); };
    const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();
    // How each die has to be painted: its number must look up when it lies still.
    const paintOf = dice.map((d, i) => {
      at(last, i, p0, q0);
      const u = UP.clone().applyQuaternion(q0.clone().invert());
      const m = [u.x, u.y, u.z].map(Math.abs), a = m.indexOf(Math.max(...m)), axis = new THREE.Vector3(...([0, 1, 2].map(j => (j === a ? Math.sign(u.getComponent(a)) : 0)) as [number, number, number]));
      d.value = values[i];
      const lie = q0.clone(), flat = new THREE.Quaternion().setFromUnitVectors(axis.clone().applyQuaternion(q0), UP).multiply(q0);
      return { fix: new THREE.Quaternion().setFromAxisAngle(axis, (Math.floor(this.rng() * 4) * Math.PI) / 2).multiply(new THREE.Quaternion().setFromUnitVectors(NORMAL[values[i]], axis)), lie, flat };
    });
    let hit = 0, heard = -99;
    this.hits.sort((a, b) => a.t - b.t);
    for (const d of dice) { d.visible = true; d.scale.setScalar(size); }
    await scope.tween(this.ms, k => {
      const t = k * last, f = Math.min(last - 1, Math.floor(t)), w = t - f;
      for (let i = 0; i < n; i++) {
        at(f, i, p0, q0); at(f + 1, i, p1, q1);
        dice[i].position.lerpVectors(p0, p1, w);
        dice[i].quaternion.slerpQuaternions(q0, q1, w).multiply(paintOf[i].fix);
      }
      for (; hit < this.hits.length && this.hits[hit].t <= k * this.ms; hit++) {
        const { t: when, v, wall } = this.hits[hit];
        if (when - heard < 45) continue;
        heard = when;
        sfx(wall ? 'wood' : 'knock', { vol: Math.min(0.85, 0.12 + v * 0.075), rate: 1.12 + Math.random() * 0.3 });
      }
      each?.(k);
    }, linear);
    // The last hair's breadth: they lie quite flat.
    await scope.tween(90, k => dice.forEach((d, i) => {
      d.quaternion.slerpQuaternions(paintOf[i].lie, paintOf[i].flat, k).multiply(paintOf[i].fix);
      d.position.y = frames[(last * n + i) * KEEP + 1] * (1 - k) + (size / 2) * k;
    }), linear);
  }
}

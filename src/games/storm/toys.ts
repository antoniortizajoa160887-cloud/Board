/** The wind-up toys of the captains, and what they guard. The rules say where each one is and what it does; here it gets its body. */
import * as THREE from 'three';
import { shared } from '../../engine/stage';
import { Creature } from '../../kit/creature';
import { clay, Forge, glowing } from '../../kit/forge';
import { glass } from '../../kit/globe';
import type { Lights } from '../../kit/lights';
import { ZAP, type Foe, type FoeKind, type Gift } from '../../rules/storm';
import { SIGNS, TINT } from './signs';

export const BRASS = '#e2a24a', GILT = '#ffdf96', DARK = '#8a5524', INK = '#101830', WOOD = '#b57a45', STEEL = '#9fb4c6';
const torus = (r: number, tube: number, n = 26) => new THREE.TorusGeometry(r, tube, 9, n);
export const damp = (dt: number, k: number) => 1 - Math.exp(-dt * k);

/** A wind-up key: it sticks out backwards and turns round its own shaft. */
export const windKey = (s = 1, color = BRASS) => new Forge().add(new THREE.CylinderGeometry(0.045 * s, 0.06 * s, 0.36 * s, 10).rotateX(Math.PI / 2), DARK, 0, 0, -0.18 * s)
  .add(torus(0.12 * s, 0.045 * s), color, -0.14 * s, 0, -0.38 * s).add(torus(0.12 * s, 0.045 * s), color, 0.14 * s, 0, -0.38 * s).ball(0.07 * s, GILT, 0, 0, -0.38 * s).mesh();

/** Lightning from one point to another: a crooked line of light that looks different every moment. */
export function flash(lights: Lights, x0: number, y0: number, x1: number, y1: number, z: number, color: string, k: number, wide = 0.42) {
  const long = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(long / 0.62)), nx = -(y1 - y0) / long, ny = (x1 - x0) / long; let ax = x0, ay = y0;
  for (let i = 1; i <= n; i++) {
    const f = i / n, off = i === n ? 0 : (Math.random() - 0.5) * 0.62, bx = x0 + (x1 - x0) * f + nx * off, by = y0 + (y1 - y0) * f + ny * off, l = Math.hypot(bx - ax, by - ay), turn = Math.atan2(by - ay, bx - ax) - Math.PI / 2;
    lights.flame((ax + bx) / 2, (ay + by) / 2, z, wide, turn, color, 0.8 * k, (l / wide) * 1.9); lights.flame((ax + bx) / 2, (ay + by) / 2, z + 0.02, wide * 0.42, turn, '#ffffff', 0.95 * k, (l / wide) * 4.2); ax = bx; ay = by;
  }
}

/** Anything that is one foe of the rules. */
export abstract class Toy extends THREE.Group {
  /** Which foe it is now (−1 = none), and since when that one is beaten. */
  foe = -1; gone = -1;
  protected yaw = 0; private spinX = 0; private spinZ = 0; private vx = 0; private vy = 0;
  constructor() { super(); this.visible = false; }
  /** A new foe takes this body. */
  wear(f: Foe) { this.foe = f.id; this.gone = -1; this.visible = true; this.rotation.set(0, 0, 0); this.scale.setScalar(1); this.position.set(f.x, f.y, 0); this.yaw = f.dir * 0.8; }
  drop() { this.foe = -1; this.gone = -1; this.visible = false; }
  abstract pose(f: Foe, t: number, dt: number, lights: Lights): void;
  /** Turns to a side, and gives way a little when hit. */
  protected face(dt: number, yaw: number, hit: number) { this.yaw += (yaw - this.yaw) * damp(dt, 12); this.rotation.y = this.yaw; this.scale.set(1 + hit * 0.14, 1 - hit * 0.12, 1 + hit * 0.14); }
  /** Beaten: it flies off. */
  fling(dir: number) { this.gone = 0; this.vx = dir * (3 + Math.random() * 2); this.vy = 8; this.spinX = (Math.random() - 0.5) * 9; this.spinZ = -dir * (7 + Math.random() * 5); }
  fly(dt: number) { this.gone += dt; this.vy -= 26 * dt; this.position.x += this.vx * dt; this.position.y += this.vy * dt; this.position.z += dt * 2.4; this.rotation.x += this.spinX * dt; this.rotation.z += this.spinZ * dt; const s = Math.max(0.01, 1 - Math.max(0, this.gone - 0.45) * 2.6); this.scale.setScalar(s); if (this.gone > 0.8) this.drop(); }
}

/** A creature with something on: the crab with its key, the gunner with its cannon, the puffer with a propeller, the jellyfish full of lightning. */
class Beast extends Toy {
  private extra: THREE.Object3D | null = null; private readonly low: number;
  constructor(private readonly c: Creature, private readonly kind: 'crab' | 'bot' | 'puffer' | 'jelly') {
    super(); const box = new THREE.Box3().setFromObject(c); this.low = kind === 'crab' || kind === 'bot' ? -box.min.y : 0; this.add(c);
    if (kind === 'crab') { this.extra = windKey(1.1); this.extra.position.set(0, 0.3, -0.28); this.extra.rotation.x = 0.55; c.shine(0.2); }
    if (kind === 'bot') { this.extra = new Forge().ball(0.15, BRASS).pipe(0.1, 0.44, '#c2362f', 0.24).pipe(0.135, 0.08, BRASS, 0.14).pipe(0.14, 0.1, GILT, 0.46).pipe(0.09, 0.02, INK, 0.515).mesh(); this.extra.position.set(0, 0, 0.44); c.shine(0.3); }
    if (kind === 'puffer') { this.extra = new Forge().rod(0.035, 0.05, 0.2, DARK).ball(0.06, '#e2463c', 0, 0.2, 0).box(0.86, 0.03, 0.15, GILT, 0, 0.15, 0, 0.01, { rx: 0.2 }).mesh(); this.extra.position.set(0, 0.42, 0); c.shine(0.3); }
    if (kind === 'jelly') c.tint('#a24dff', 0.34);
    if (this.extra) this.add(this.extra);
  }
  pose(f: Foe, t: number, dt: number, lights: Lights) {
    const { c, extra, kind } = this; c.flash(f.hit * 0.5);
    if (kind === 'crab') {
      const still = f.t % 4.2 > 3.3; this.face(dt, f.dir * 0.72, f.hit); this.position.set(f.x, f.y + this.low + (still ? 0 : Math.abs(Math.sin(f.t * 11)) * 0.045), 0); this.rotation.z = still ? 0 : Math.sin(f.t * 11) * 0.05; c.tick(dt, still ? 0.05 : 1.5); if (!still) extra!.rotation.z -= dt * 6;
    } else if (kind === 'bot') {
      const ready = f.state === 1; this.face(dt, f.dir * 0.62, f.hit); this.position.set(f.x, f.y + this.low, 0); c.tick(dt, 0.7);
      // The cannon stays in the picture's plane, whichever way the robot is turned.
      extra!.position.set(Math.sin(-this.yaw) * 0.45, 0.04, Math.cos(this.yaw) * 0.5); extra!.rotation.set(0, -this.yaw, f.aim); extra!.scale.setScalar(ready ? 1.12 : 1);
      if (ready) lights.dot(f.x + Math.cos(f.aim) * 0.62, f.y + 0.7 + Math.sin(f.aim) * 0.62, 0.7, 0.9 + Math.sin(t * 40) * 0.15, '#ff5a3a', 0.8);
    } else {
      this.face(dt, f.dir * (kind === 'jelly' ? 0.35 : 0.85), f.hit); this.position.set(f.x, f.y + f.tall / 2 + (kind === 'puffer' ? 0 : 0.06), 0); c.tick(dt, 1.2);
      if (kind === 'puffer') { extra!.rotation.y += dt * 24; this.rotation.z = -f.dir * 0.1 + Math.sin(t * 5 + f.id) * 0.06; }
      else {
        const soon = f.state === 1, on = f.state === 2; lights.dot(f.x, f.y + 0.6, -0.4, 2.3, '#a45aff', on ? 0.8 : 0.42); c.shine(on ? 0.9 : soon ? 0.4 + 0.4 * Math.max(0, Math.sin(t * 34)) : 0.3);
        if (soon && Math.sin(t * 34) > 0) flash(lights, f.x + (Math.random() - 0.5) * 0.4, f.y, f.x + (Math.random() - 0.5) * 0.7, f.y - 0.8, 0.5, '#c79bff', 0.55, 0.24);
        if (on) { const k = Math.min(1, ((f.t % ZAP.all) - ZAP.on) * 9 + 0.4); flash(lights, f.x, f.y + 0.1, f.x, f.n, 0.5, '#b07bff', k); flash(lights, f.x, f.y + 0.1, f.x, f.n, 0.45, '#7f5bff', k * 0.6, 0.6); lights.dot(f.x, f.n + 0.1, 0.5, 2.6, '#c79bff', 0.8 * k); lights.dot(f.x, f.n + 0.1, 0.55, 1, '#ffffff', 0.7 * k); }
      }
    }
  }
}

/** A brass diver's helmet that has learnt to run. */
class Runner extends Toy {
  private readonly body: THREE.Mesh; private readonly boots: THREE.Mesh[]; private readonly key = windKey(0.8);
  constructor(n: number) {
    super(); const band = ['#1fa79a', '#d04a40', '#8558d8'][n % 3], f = new Forge().ball(0.36, BRASS, 0, 0.66, 0, { sy: 0.97 }).rod(0.28, 0.34, 0.1, DARK, 0, 0.27, 0, {}, 22).rod(0.355, 0.355, 0.06, band, 0, 0.35, 0, {}, 22);
    f.add(torus(0.215, 0.055, 30), GILT, 0, 0.67, 0.27).ball(0.205, INK, 0, 0.67, 0.22, { sz: 0.62 }).rod(0.05, 0.075, 0.1, DARK, 0, 0.98, 0).ball(0.075, band, 0, 1.12, 0);
    for (const s of [-1, 1]) f.add(torus(0.1, 0.035, 18), GILT, s * 0.345, 0.68, 0.02, { ry: Math.PI / 2 }).ball(0.095, INK, s * 0.335, 0.68, 0.02, { sx: 0.4 }).ball(0.052, '#ffe27a', s * 0.082, 0.66, 0.335, { glow: 1.6 }).box(0.13, 0.036, 0.04, GILT, s * 0.088, 0.725, 0.345, 0, { rz: s * 0.42 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3; f.ball(0.022, DARK, Math.cos(a) * 0.215, 0.67 + Math.sin(a) * 0.215, 0.325); }
    this.body = f.mesh(); const boot = new Forge().rod(0.075, 0.085, 0.2, DARK, 0, -0.22, 0).box(0.2, 0.14, 0.34, '#33233a', 0, -0.32, 0.06, 0.05).box(0.215, 0.05, 0.36, band, 0, -0.33, 0.06, 0.02).build();
    this.boots = [-1, 1].map(s => { const m = new THREE.Mesh(boot, clay()); m.castShadow = true; m.position.set(s * 0.15, 0.33, 0); return m; }); this.key.position.set(0, 0.66, -0.32); this.body.add(this.key); this.add(this.body, ...this.boots);
  }
  pose(f: Foe, t: number, dt: number) {
    const a = t * 15 + f.id, air = !f.ground && Math.abs(f.vy) > 1; this.face(dt, f.dir * 1.05, f.hit); this.position.set(f.x, f.y, 0); this.body.position.y = air ? 0.05 : Math.abs(Math.sin(a)) * 0.07; this.body.rotation.x = air ? -0.15 : 0.14; this.key.rotation.z -= dt * 13;
    this.boots.forEach((b, i) => { const p = a + i * Math.PI; b.rotation.x = air ? (i ? 0.7 : -0.7) : Math.sin(p) * 0.95; b.position.y = 0.33 + (air ? 0.06 : Math.max(0, Math.cos(p)) * 0.13); b.position.z = air ? 0 : Math.sin(p) * -0.13; });
  }
}

/** A small brass cannon on a round foot. */
class Turret extends Toy {
  private readonly gun = new THREE.Group();
  constructor() {
    super(); const foot = new Forge().rod(0.47, 0.5, 0.13, '#5d3a22', 0, 0, 0, {}, 24).rod(0.37, 0.43, 0.1, BRASS, 0, 0.13, 0, {}, 24).ball(0.33, BRASS, 0, 0.42, 0, { sy: 0.9 }).add(torus(0.335, 0.035), DARK, 0, 0.42, 0, { rx: Math.PI / 2 });
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; foot.ball(0.035, GILT, Math.cos(a) * 0.45, 0.14, Math.sin(a) * 0.45); }
    this.gun.add(new Forge().pipe(0.2, 0.36, BRASS, 0.12).pipe(0.15, 0.42, '#c2362f', 0.44).pipe(0.2, 0.08, GILT, 0.3).pipe(0.195, 0.13, BRASS, 0.69).pipe(0.215, 0.04, GILT, 0.75).pipe(0.13, 0.02, INK, 0.772).ball(0.2, BRASS, -0.06, 0, 0).ball(0.07, GILT, -0.28, 0, 0).add(torus(0.13, 0.035), DARK, 0, 0, 0.2).ball(0.06, GILT, 0, 0, 0.23).mesh());
    this.gun.position.set(0, 0.55, 0.06); this.add(foot.mesh(), this.gun);
  }
  pose(f: Foe, t: number, _dt: number, lights: Lights) {
    this.position.set(f.x, f.y, 0); this.scale.set(1 + f.hit * 0.1, 1 - f.hit * 0.1, 1); const push = f.state === 1 ? Math.sin(t * 60) * 0.02 : 0; this.gun.rotation.z = f.aim; this.gun.position.x = push;
    if (f.state === 1) { const x = f.x + Math.cos(f.aim) * 0.8, y = f.y + 0.55 + Math.sin(f.aim) * 0.8; lights.dot(x, y, 0.4, 1.2, '#ff5a3a', 0.75); lights.dot(x, y, 0.42, 0.5, '#ffe0a0', 0.8); }
  }
}

/** Somebody lives in this barrel, and throws coconuts out of it. */
class Barrel extends Toy {
  private readonly lid: THREE.Mesh; private readonly head: THREE.Mesh; private open = 0;
  constructor() {
    super(); const f = new Forge().rod(0.4, 0.35, 0.26, WOOD, 0, 0.06, 0, {}, 18).rod(0.41, 0.4, 0.22, '#a56a38', 0, 0.32, 0, {}, 18).rod(0.35, 0.41, 0.26, WOOD, 0, 0.54, 0, {}, 18).rod(0.4, 0.385, 0.07, BRASS, 0, 0.17, 0, {}, 22).rod(0.385, 0.405, 0.07, BRASS, 0, 0.62, 0, {}, 22).rod(0.31, 0.31, 0.02, INK, 0, 0.79, 0, {}, 18);
    for (const s of [-1, 1]) f.ball(0.1, BRASS, s * 0.2, 0.06, 0.18, { sy: 0.75 }).ball(0.048, '#ffb52e', s * 0.12, 0.475, 0.385, { glow: 1.2 }).box(0.14, 0.035, 0.04, DARK, s * 0.125, 0.53, 0.39, 0, { rz: s * 0.4 });
    this.lid = new Forge().rod(0.36, 0.38, 0.07, '#8f5a2f', 0, 0, 0, {}, 20).add(torus(0.36, 0.028), BRASS, 0, 0.035, 0, { rx: Math.PI / 2 }).ball(0.07, GILT, 0, 0.1, 0).mesh();
    this.head = new Forge().ball(0.25, '#5b2f86').ball(0.075, '#ffffff', -0.09, 0.06, 0.2, { glow: 0.5 }).ball(0.075, '#ffffff', 0.09, 0.06, 0.2, { glow: 0.5 }).ball(0.035, INK, -0.08, 0.05, 0.262).ball(0.035, INK, 0.08, 0.05, 0.262).mesh(); this.add(f.mesh(), this.lid, this.head);
  }
  pose(f: Foe, t: number, dt: number) {
    const on = f.state === 1; this.open += ((on ? 1 : 0) - this.open) * damp(dt, on ? 20 : 9); const u = this.open; this.face(dt, f.dir * 0.36, f.hit); this.position.set(f.x, f.y, 0); this.rotation.z = on ? Math.sin(t * 40) * 0.03 : Math.sin(t * 2 + f.id) * 0.02;
    this.lid.position.set(0, 0.8 + u * 0.4, -u * 0.12); this.lid.rotation.x = -u * 0.5; this.head.position.y = 0.5 + u * 0.42; this.head.visible = u > 0.05;
  }
}

/** Wooden chest with a round window that shows what is inside. */
class Crate extends Toy {
  private readonly signs = new Map<Gift, THREE.Mesh>();
  constructor() {
    super(); const f = new Forge().box(0.86, 0.86, 0.86, WOOD, 0, 0.05, 0, 0.03).add(torus(0.3, 0.06, 32), GILT, 0, 0.48, 0.44).ball(0.29, '#142a5a', 0, 0.48, 0.38, { sz: 0.35, glow: 0.25 });
    for (const y of [0, 0.85]) f.box(0.96, 0.12, 0.96, DARK, 0, y, 0, 0.03); for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box(0.12, 0.8, 0.12, DARK, sx * 0.42, 0.08, sz * 0.42, 0.02);
    for (const sx of [-1, 1]) for (const y of [0.06, 0.91]) f.ball(0.045, BRASS, sx * 0.4, y, 0.48); this.add(f.mesh());
  }
  override wear(f: Foe) { super.wear(f); if (!f.gift) return; let s = this.signs.get(f.gift); if (!s) { s = new THREE.Mesh(SIGNS[f.gift](), glowing(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.1 }))); s.position.set(0, 0.48, 0.54); s.scale.setScalar(0.82); this.signs.set(f.gift, s); this.add(s); } for (const [k, m] of this.signs) m.visible = k === f.gift; }
  pose(f: Foe, t: number, _dt: number, lights: Lights) { const w = Math.sin(t * 3 + f.id) * 0.02; this.position.set(f.x, f.y, 0); this.scale.set(1 + w * 0.5, 1 - w, 1); if (f.gift) lights.dot(f.x, f.y + 0.48, 0.7, 1.7, TINT[f.gift][1], 0.26 + 0.08 * Math.sin(t * 4)); }
}

/** A brass cage with a young turtle; when it is open, a bubble takes the turtle home. */
class Cage extends Toy {
  private readonly bars: THREE.Mesh; private readonly bubble: THREE.Mesh; private free = -1;
  constructor(private readonly turtle: Creature) {
    super(); const foot = new Forge().rod(0.47, 0.5, 0.1, DARK, 0, 0, 0, {}, 26).rod(0.44, 0.47, 0.05, BRASS, 0, 0.1, 0, {}, 26).mesh(), bars = new Forge().add(torus(0.43, 0.03), BRASS, 0, 0.82, 0, { rx: Math.PI / 2 }).ball(0.07, GILT, 0, 1.16, 0).add(torus(0.08, 0.025, 16), GILT, 0, 1.28, 0);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; bars.rod(0.02, 0.02, 0.7, BRASS, Math.cos(a) * 0.43, 0.12, Math.sin(a) * 0.43, {}, 6); }
    for (let i = 0; i < 6; i++) bars.add(new THREE.TorusGeometry(0.43, 0.02, 6, 18, Math.PI), BRASS, 0, 0.82, 0, { ry: (i / 6) * Math.PI, sy: 0.75 });
    this.bars = bars.mesh(); this.bubble = new THREE.Mesh(new THREE.SphereGeometry(0.62, 26, 18), glass('#1d5f9c', 1.2)); this.bubble.visible = false; turtle.shine(0.3); this.add(foot, this.bars, turtle, this.bubble);
  }
  override wear(f: Foe) { super.wear(f); this.free = f.state === 9 ? 9 : -1; this.turtle.visible = this.free < 0; this.bars.visible = this.free < 0; this.bubble.visible = false; this.turtle.rotation.set(0.3, 0, 0); }
  pose(f: Foe, t: number, dt: number, lights: Lights) {
    this.position.set(f.x, f.y, 0); const { turtle, bubble, bars } = this; turtle.tick(dt, 1.3);
    if (f.state !== 9) { const shake = f.hit * Math.sin(t * 70) * 0.05; bars.rotation.z = shake; turtle.position.set(shake, 0.5 + Math.sin(t * 2.4) * 0.04, 0); turtle.rotation.y = Math.sin(t * 0.9) * 0.7; lights.dot(f.x, f.y + 0.6, -0.5, 2.2, '#8fe6c8', 0.26); return; }
    if (this.free < 0) { this.free = 0; bars.visible = false; bubble.visible = turtle.visible = true; } if (this.free >= 4) { bubble.visible = turtle.visible = false; return; }
    this.free += dt; const u = this.free, rise = u * u * 0.9 + u * 0.7, x = Math.sin(u * 2.2) * 0.4; turtle.position.set(x, 0.5 + rise, 0.3); turtle.rotation.set(0.2, u * 1.6, Math.sin(u * 5) * 0.2); bubble.position.set(x, 0.55 + rise, 0.3); bubble.scale.setScalar(Math.min(1, u * 5) * (1 + Math.sin(u * 9) * 0.03)); lights.dot(f.x + x, f.y + 0.55 + rise, -0.2, 2.6, '#8fe6ff', 0.3);
  }
}

/** The big padlock on a gate. */
class Lock extends Toy {
  constructor() {
    super(); this.add(new Forge().add(new THREE.TorusGeometry(0.27, 0.075, 12, 24, Math.PI), STEEL, 0, 0.72, 0).rod(0.075, 0.075, 0.2, STEEL, -0.27, 0.54, 0).rod(0.075, 0.075, 0.2, STEEL, 0.27, 0.54, 0).box(0.92, 0.66, 0.4, BRASS, 0, 0, 0, 0.1).box(0.98, 0.09, 0.44, DARK, 0, 0.05, 0, 0.04).box(0.98, 0.09, 0.44, DARK, 0, 0.52, 0, 0.04)
      .add(torus(0.17, 0.035, 26), GILT, 0, 0.35, 0.2).ball(0.15, INK, 0, 0.35, 0.18, { sz: 0.3 }).ball(0.06, '#ff7ac0', 0, 0.38, 0.215, { sz: 0.5, glow: 1.5 }).box(0.055, 0.12, 0.03, '#ff7ac0', 0, 0.25, 0.215, 0, { glow: 1.5 }).mesh());
  }
  pose(f: Foe, t: number, _dt: number, lights: Lights) { this.position.set(f.x + f.hit * Math.sin(t * 80) * 0.06, f.y, 0.5); this.rotation.z = f.hit * Math.sin(t * 60) * 0.08; lights.dot(f.x, f.y + 0.36, 0.95, 1.6 + Math.sin(t * 4) * 0.15, '#ff7ac0', 0.4 + (1 - f.hp / f.full) * 0.4); }
}

export type Small = Exclude<FoeKind, 'arm' | 'boss'>;
/** How many of a kind may be in the picture at once. */
const MANY: Record<Small, number> = { crab: 6, runner: 8, bot: 5, turret: 5, thrower: 4, puffer: 7, jelly: 5, crate: 5, cage: 2, lock: 1 };
const SIZE = { crab: 1.16, bot: 1.26, puffer: 1.1, jelly: 1.12 };
export async function makeToys(kind: Small): Promise<Toy[]> {
  const n = Array.from({ length: MANY[kind] }, (_, i) => i);
  if (kind === 'crab' || kind === 'bot' || kind === 'puffer' || kind === 'jelly') return Promise.all(n.map(async () => new Beast(await Creature.make(kind, SIZE[kind]), kind)));
  if (kind === 'cage') return Promise.all(n.map(async () => new Cage(await Creature.make('turtle', 0.78))));
  return n.map(i => (kind === 'runner' ? new Runner(i) : kind === 'turret' ? new Turret() : kind === 'thrower' ? new Barrel() : kind === 'crate' ? new Crate() : new Lock()));
}

/** Zip's bubble blaster: teal, with a glass tank and a wide horn. It points along +x; its grip is at the origin. */
export function blaster() {
  const g = new THREE.Group(), body = new Forge().box(0.42, 0.2, 0.17, '#1fa9b0', 0.12, 0.02, 0, 0.06).box(0.13, 0.24, 0.12, '#f07a34', -0.03, -0.2, 0, 0.04, { rz: 0.2 }).pipe(0.075, 0.2, BRASS, 0.4, 0.13, 0).add(new THREE.CylinderGeometry(0.15, 0.07, 0.16, 18, 1, true).rotateZ(-Math.PI / 2), '#f07a34', 0.56, 0.13, 0).add(torus(0.15, 0.022, 22), GILT, 0.64, 0.13, 0, { ry: Math.PI / 2 }).ball(0.07, INK, 0.53, 0.13, 0, { sx: 0.4 }).pipe(0.095, 0.05, BRASS, 0.32, 0.13, 0).ball(0.035, GILT, 0.02, 0.12, 0.09).ball(0.035, GILT, 0.22, 0.12, 0.09).rod(0.05, 0.05, 0.05, BRASS, 0.12, 0.2, 0).mesh();
  const tank = new THREE.Mesh(shared(new THREE.SphereGeometry(0.13, 18, 12)), glass('#1a7fa8', 1.3)); tank.position.set(0.12, 0.33, 0); tank.scale.set(1.2, 0.9, 0.9); g.add(body, tank); return g;
}

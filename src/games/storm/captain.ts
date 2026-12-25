/** The four captains at the end of the missions, and the arms of the last one. Each one shows beforehand what it is about to do. */
import * as THREE from 'three';
import { Creature } from '../../kit/creature';
import { clay, Forge } from '../../kit/forge';
import { glass } from '../../kit/globe';
import type { Lights } from '../../kit/lights';
import { Swarm } from '../../kit/swarm';
import type { Foe } from '../../rules/storm';
import { ARM, BLOW, CALL, CAPTAIN, HOP, RUSH, SLAM, TOSS, type BossKind } from '../../rules/stormBoss';
import { BRASS, DARK, damp, flash, GILT, Toy, windKey } from './toys';

const BODY = { crab: 'crab', puffer: 'puffer', robot: 'bot', octo: 'octo' } as const;
const SIZE: Record<BossKind, number> = { crab: 3.5, puffer: 2.5, robot: 3.05, octo: 3.3 }, TURN: Record<BossKind, number> = { crab: 0.4, puffer: 0.7, robot: 0.6, octo: 0.42 }, AURA: Record<BossKind, string> = { crab: '#ff6a4a', puffer: '#ffc35a', robot: '#5affd0', octo: '#c07bff' };
/** What a blow leaves: flat at first, then round again. */
const dent = (t: number) => (t < 0 ? 0 : Math.exp(-t * 6) * Math.cos(t * 13));

export class Captain extends Toy {
  private readonly low: number; private readonly extra: THREE.Object3D | null; private readonly bubble: THREE.Mesh; private lean = 0; private tall = 1; private wide = 1;
  private constructor(readonly kind: BossKind, private readonly c: Creature) {
    super(); const box = new THREE.Box3().setFromObject(c); this.low = -box.min.y; c.shine(0.24); this.add(c);
    if (kind === 'crab') { this.extra = windKey(3.1, GILT); this.extra.position.set(0, 0.62, -0.95); this.extra.rotation.x = 0.5; }
    else if (kind === 'puffer') { this.extra = new Forge().rod(0.09, 0.14, 0.4, DARK).ball(0.16, '#e2463c', 0, 0.42, 0).box(2.3, 0.07, 0.36, GILT, 0, 0.3, 0, 0.03, { rx: 0.22 }).rod(0.5, 0.62, 0.16, BRASS, 0, -0.14, 0, {}, 26).mesh(); this.extra.position.set(0, box.max.y - 0.1, 0); }
    else this.extra = null;
    if (this.extra) this.add(this.extra);
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 26), glass('#1d5f9c', 1.2)); this.bubble.visible = false; this.add(this.bubble);
  }
  static async make(kind: BossKind) { return new Captain(kind, await Creature.make(BODY[kind], SIZE[kind])); }
  override wear(f: Foe) { super.wear(f); this.bubble.visible = false; this.lean = 0; this.tall = this.wide = 1; }

  pose(f: Foe, t: number, dt: number, lights: Lights) {
    const { c, kind, extra } = this, u = f.t, s = f.state, d = f.dir, weak = 1 - f.hp / f.full, high = CAPTAIN[kind].tall; let tall = 1, wide = 1, lift = 0, lean = 0, shake = 0, glow = 0, life = 1.3 + weak, wind = 5, turn = d * TURN[kind];
    const ready = (time: number) => Math.min(1, u / time);
    if (s === 8) { const up = Math.max(0, u - 1.1); shake = up ? 0 : 0.09; glow = up ? 0 : 0.35 + 0.35 * Math.sin(t * 40); lean = up ? Math.sin(t * 1.8) * 0.22 : 0; life = 0.4; wind = 0; turn = 0.2; tall = 1 - 0.1 * Math.min(1, u); this.bubble.visible = up > 0; this.bubble.scale.setScalar(Math.max(0.01, Math.min(1, up * 3.5)) * (high * 0.78) * (1 + Math.sin(t * 4) * 0.015)); this.bubble.position.y = high * 0.5; }
    else if (s === 5) { tall = kind === 'puffer' ? 0.82 : 0.92 + Math.sin(t * 5) * 0.03; wide = kind === 'puffer' ? 1.1 : 1.02; lean = Math.sin(t * 3.2) * 0.13; life = 0.3; wind = 0.6; for (let i = 0; i < 5; i++) { const a = t * 3 + (i / 5) * Math.PI * 2; lights.star(f.x + Math.cos(a) * high * 0.42, f.y + high * 1.06 + Math.sin(a) * 0.16, Math.sin(a) * 0.9 + 0.5, 0.75, '#ffe07a', 0.95, a * 2); } }
    else if (kind === 'crab') {
      if (s === 0) { lift = Math.abs(Math.sin(u * 7)) * 0.5 * Math.max(0, 1 - u / 1.1); wind = 16; }
      else if (s === 1) { lift = Math.abs(Math.sin(t * 9)) * 0.11; lean = Math.sin(t * 9) * 0.045; }
      else if (s === 2) { const v = u < SLAM.up ? u / SLAM.up : weak > 0.7 && u < SLAM.up + 0.55 ? (u - SLAM.up) / 0.55 : -1; if (v >= 0) { lift = v * v * (u < SLAM.up ? 1 : 0.7); lean = -d * 0.2 * v; glow = v * 0.3; } tall = 1 + (v >= 0 ? 0.1 * v : 0) - 0.3 * dent(u - SLAM.up); wide = 2 - tall; wind = 12; }
      else if (s === 3) { tall = u < TOSS.up ? 1 - 0.14 * ready(TOSS.up) : 1 + 0.12 * Math.abs(Math.sin((u - TOSS.up) * 14)); shake = 0.03; wind = 14; }
      else { const go = u >= RUSH.up; shake = go ? 0 : 0.05; lean = go ? -d * 0.16 : d * 0.16; glow = go ? 0.12 : 0.25 + 0.25 * Math.sin(t * 34); wind = 34; life = 3; lift = go ? Math.abs(Math.sin(t * 22)) * 0.12 : 0; turn = d * (go ? 0.85 : 0.55); }
    } else if (kind === 'puffer') {
      wind = 26; lift = 0;
      if (s === 2) { const v = ready(BLOW.up), after = u - BLOW.up; wide = tall = after < 0 ? 1 + 0.42 * v * v : 1 + 0.42 * Math.max(0, 1 - Math.max(0, u - BLOW.all + 0.35) / 0.35) - 0.12 * Math.abs(dent((after % 0.5) + 0.02)); shake = after < 0 ? 0.06 * v : 0; glow = after < 0 ? 0.4 * v : 0.1; turn = 0; }
      else if (s === 4) { shake = u < 0.7 ? 0.05 : 0; glow = u < 0.7 ? 0.3 : 0.08; lean = u < 0.7 ? 0 : -f.aim * 0.35; turn = f.aim * 1.1; }
      else { turn = f.aim * 0.7; lean = -f.aim * 0.1 + Math.sin(t * 3) * 0.05; }
    } else if (kind === 'robot') {
      if (s === 0) { tall = 1.06 - 0.26 * dent(u - 0.8); wide = 2 - tall; }
      else if (s === 1) { lift = Math.abs(Math.sin(t * 7)) * 0.08; lean = Math.sin(t * 7) * 0.055; }
      else if (s === 2) { const land = HOP.up + HOP.air; tall = u < HOP.up ? 1 - 0.2 * ready(HOP.up) : u < land ? 1.08 : 1 - 0.26 * dent(u - land); wide = 1.5 - tall * 0.5; }
      else if (s === 3) { shake = u > TOSS.up ? 0.04 : 0.02; tall = 1 - 0.06 * Math.abs(Math.sin(Math.max(0, u - TOSS.up) * 9.8)); glow = u < TOSS.up ? 0.2 : 0; }
      else { tall = 1 + 0.05 * Math.sin(t * 30); glow = 0.14 + 0.12 * Math.sin(t * 38); turn = 0; const x = f.x, y = f.y + high + 0.25; lights.dot(x, y, 0.4, 2 + Math.sin(t * 40) * 0.4, '#a9c8ff', 0.8); if (u > CALL.up * 0.6 && Math.sin(t * 47) > -0.2) flash(lights, x, y, x + (Math.random() - 0.5) * 1.6, y + 3 + Math.random() * 2, 0.4, '#8fb8ff', 0.8); }
    } else {
      if (s === 0) { const v = Math.max(0, 1 - u / 0.9); lift = -high * v * v; tall = 1 + 0.12 * Math.sin(Math.max(0, u - 0.9) * 14) * Math.max(0, 1 - (u - 0.9) * 2); }
      else if (s === 7) { lift = f.tall - high; wide = 0.94; }
      else if (s === 2 || s === 6) { const step = s === 2 ? 0.2 : 0.35, after = u - TOSS.up; tall = after < 0 ? 1 - 0.12 * ready(TOSS.up) : 1 + 0.1 * dent(after % step); lean = after < 0 ? d * 0.12 : -d * 0.06; glow = after < 0 ? 0.16 : 0; }
      else if (s === 3) { lift = u < 0.35 ? 0.4 * Math.sin((u / 0.35) * Math.PI) : 0; tall = 1 - 0.22 * dent(u - 0.35); }
      else if (s === 4) { const v = ready(BLOW.up); wide = tall = 1 + 0.16 * v; shake = u < BLOW.up ? 0.05 * v : 0.02; glow = 0.3 * v; turn = 0; }
      else lift = Math.sin(t * 2.6) * 0.05;
    }
    this.lean += (lean - this.lean) * damp(dt, 14); this.tall += (tall - this.tall) * damp(dt, 28); this.wide += (wide - this.wide) * damp(dt, 28); this.yaw += (turn - this.yaw) * damp(dt, 9);
    const hit = f.hit * 0.06; this.position.set(f.x + (shake ? Math.sin(t * 71) * shake : 0) + Math.sin(t * 90) * f.hit * 0.04, f.y + this.low * this.tall + lift, -0.15); this.rotation.set(0, this.yaw, this.lean); this.scale.set(this.wide + hit, this.tall - hit, this.wide + hit); if (this.bubble.visible) this.bubble.position.y -= this.low;
    c.flash(Math.max(f.hit * f.hit * 0.2, glow * 0.4)); c.tick(dt, kind === 'octo' ? Math.min(0.75, life) : life); if (extra) { if (kind === 'puffer') extra.rotation.y += dt * wind; else extra.children.length ? (extra.children[0].rotation.z -= dt * wind) : extra.rotateZ(-dt * wind); }
    if (s !== 8 && f.tall > 0.4) lights.dot(f.x, f.y + high * 0.5, -1.4, high * 2.7, AURA[kind], 0.2 + weak * 0.14 + glow * 0.4);
  }
}

/** Arms that come up through the floor: a row of round pieces that gets thinner, with suckers on the front. */
export class Arms extends Swarm {
  constructor() { super(new Forge().ball(1, '#8a4fb5').ball(0.5, '#4fd6c0', 0, 0.05, 0.72, { sz: 0.5 }).ball(0.22, '#2a8f86', 0, 0.05, 0.94, { sz: 0.4 }).build(), clay(), 170); this.castShadow = true; }
  show(list: readonly Foe[], t: number, lights: Lights) {
    this.begin();
    for (const f of list) {
      if (f.state === 0) { const k = Math.min(1, f.t / ARM.warn); lights.ring(f.x, f.y + 0.15, 0.9, 0.7 + k * 1.1, '#c79bff', 0.35 + 0.4 * k); lights.dot(f.x, f.y + 0.1, 0.8, 1.8, '#8f5bff', 0.35 + 0.35 * Math.sin(t * 26) * k); for (let i = 0; i < 4; i++) { const v = (t * 1.9 + i * 0.27 + f.id * 0.13) % 1; lights.ring(f.x + Math.sin(i * 2.4 + f.id) * 0.42, f.y + v * 0.95, 0.9, 0.22 + 0.12 * (i % 2), '#d9c2ff', 0.9 * (1 - v)); } continue; }
      const n = 24, high = f.tall + 0.35, wave = f.state === 2 ? 1 : 0.4; let px = f.x, py = f.y - 0.35;
      for (let i = 0; i < n; i++) { const u = i / (n - 1), r = 0.36 * (1 - u) ** 0.75 + 0.1, x = f.x + Math.sin(u * 2.7 + t * 3.4 + f.id) * 0.62 * u * u * wave + Math.sin(t * 60) * f.hit * 0.05, y = f.y - 0.35 + high * (u - 0.1 * u * u * u) * 1.05; this.put(0, x, y, 0.05, { s: r, rz: -Math.atan2(x - px, Math.max(0.01, y - py)), glow: 0.12 + f.hit * 0.9 }); px = x; py = y; }
    }
    this.done();
  }
}

/** The picture of Zip's run: the hero and his moves, creatures, treasures, sparks and the camera that follows. */
import * as THREE from 'three';
import type { Scope } from '../../engine/clock';
import { dispose, type Stage } from '../../engine/stage';
import { Actor } from '../../kit/actor';
import { scallop } from '../../kit/beach';
import { Burst, splash } from '../../kit/burst';
import { Creature } from '../../kit/creature';
import { glowing } from '../../kit/forge';
import { glass } from '../../kit/globe';
import { Iris } from '../../kit/iris';
import { Lights, Sparks } from '../../kit/lights';
import { satin } from '../../kit/shapes';
import { Swarm } from '../../kit/swarm';
import { TREATS, type Treat } from '../../kit/treats';
import { puffed, ropeY, RUN, type Event, type Foe, type FoeKind, type Level, type Run } from '../../rules/zip';
import { Place } from './place';

const F = 26, TAN = Math.tan((F / 2) * (Math.PI / 180)), SIZE = 1.56;
/** The creatures: how big, whether they stand on the ground, and how much their own colours shine. */
const POOL: Record<FoeKind, { kind: 'crab' | 'jelly' | 'puffer' | 'bot'; size: number; sit: boolean; shine: number }> = { crab: { kind: 'crab', size: 1.14, sit: true, shine: 0.16 }, jelly: { kind: 'jelly', size: 1.12, sit: false, shine: 0 }, puffer: { kind: 'puffer', size: 1.12, sit: false, shine: 0.3 }, robot: { kind: 'bot', size: 1.24, sit: true, shine: 0.4 } };
/** Jellyfish wear another colour in every world. */
const JELLIES = ['#ff4fb4', '#2be0c0', '#9d5cff', '#ffb02a'];
const TINT: Record<Treat, string> = { heart: '#c2264f', volt: '#1d7d9f', shield: '#1d5f9c', magnet: '#8c2440', star: '#9a6a10' }, GLOW: Record<Treat, string> = { heart: '#ff6f91', volt: '#6fe8ff', shield: '#6fc4ff', magnet: '#ff7a8a', star: '#ffd35c' };
const damp = (dt: number, k: number) => 1 - Math.exp(-dt * k);
const clamp = THREE.MathUtils.clamp;
interface Beast { c: Creature; foe: number; half: number; base: number; flat: number }
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; a: number; b: number; t: number; s: number }

export class ZipView extends THREE.Group {
  place!: Place; shut = 1; run!: Run;
  readonly sparks = new Sparks(0.75, 280);
  /** Where the camera looks. */
  readonly look = { x: 0, y: 0 };
  private readonly body = new THREE.Group(); private readonly lights = new Lights(520); private readonly dust = new Burst(200); private readonly iris = new Iris();
  private readonly pearls: Swarm; private readonly bits: Swarm; private readonly chips: Bit[] = []; private treasures: (THREE.Object3D | null)[] = []; private readonly flying: { x: number; y: number; t: number }[] = [];
  private readonly herd = new Map<FoeKind, Beast[]>(); private giant: Creature | null = null; private readonly shell: THREE.Mesh; private readonly grip: THREE.Group;
  private readonly feet: THREE.Object3D[]; private readonly rest: number;
  private time = 0; private yaw = 1.2; private tall = 1; private stretch = 0; private spin = 0; private lead = 1; private base = 0; private fast = 0; private still = 0; private drop = 0; private lean = 0; private bubble = 0; private roar = 0;
  private readonly at = new THREE.Vector3(); private readonly to = new THREE.Vector3(); private readonly p = new THREE.Vector3(); private readonly hold = new THREE.Vector3();

  private constructor(readonly hero: Actor) {
    super(); hero.scale.setScalar(SIZE / 1.3); this.body.add(hero);
    // He is dark, and the worlds are bright: his own colours shine a little by themselves.
    hero.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (!m?.map) return; const own = m.clone(); own.emissive.set('#ffffff'); own.emissiveMap = m.map; own.emissiveIntensity = 0.28; (o as THREE.Mesh).material = own; });
    this.feet = ['LeftFoot', 'RightFoot'].map(n => hero.getObjectByName(n)!); hero.updateMatrixWorld(true); this.rest = Math.min(...this.feet.map(f => f.getWorldPosition(this.p).y));
    this.pearls = new Swarm(new THREE.SphereGeometry(0.25, 22, 16), new THREE.MeshStandardMaterial({ color: '#ffdf86', roughness: 0.16, metalness: 0.12, emissive: '#c87a10', emissiveIntensity: 0.42 }), 90); this.pearls.castShadow = true;
    this.bits = new Swarm(new THREE.BoxGeometry(0.42, 0.13, 0.16), new THREE.MeshStandardMaterial({ color: '#b9783f', roughness: 0.6 }), 60); this.bits.castShadow = true;
    this.shell = new THREE.Mesh(new THREE.SphereGeometry(0.92, 32, 24), glass('#1d5f9c', 1.3)); this.shell.visible = false;
    // The hook he holds on a wire.
    this.grip = new THREE.Group(); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.035, 8, 22).translate(0, 0.02, 0), satin('#ffc94a')), bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.34, 4, 8).rotateX(Math.PI / 2).translate(0, -0.16, 0), satin('#e2563c')); this.grip.add(ring, bar); this.grip.visible = false;
    this.add(this.body, this.pearls, this.bits, this.shell, this.grip, this.dust, this.lights, this.iris);
  }
  static async make(scope: Scope) { return new ZipView(await Actor.make(scope, 'zip')); }

  /** Builds another level; the picture should be shut meanwhile. */
  async lay(level: Level, world: number, n: number, stage: Stage) {
    const kinds = [...new Set(level.foes.map(f => f.kind))].filter(k => !this.herd.has(k)), place = await Place.make(level, world, n);
    await Promise.all(kinds.map(async k => { const { kind, size, sit, shine } = POOL[k], list = await Promise.all([0, 1, 2, 3, 4].map(() => Creature.make(kind, size))); this.herd.set(k, list.map(c => { const box = new THREE.Box3().setFromObject(c); c.visible = false; if (shine) c.shine(shine); this.add(c); return { c, foe: -1, half: sit ? -box.min.y : 0, base: c.scale.x, flat: 0 }; })); }));
    for (const b of this.herd.get('jelly') ?? []) b.c.tint(JELLIES[world], 0.3);
    if (level.chase && !this.giant) { this.giant = await Creature.make('puffer', 6); this.add(this.giant); } if (this.giant) this.giant.visible = level.chase > 0;
    if (this.place) { this.remove(this.place); dispose(this.place); } this.place = place; this.add(place);
    for (const t of this.treasures) if (t) { this.remove(t); dispose(t); }
    this.treasures = level.items.map(i => { if (i.kind === 'pearl') return null; const o = i.kind === 'shell' ? this.sun() : this.treat(i.kind); o.position.set(i.x, i.y, 0.1); this.add(o); return o; });
    const { sun } = place.look; stage.keyFrom.set(...sun.from); stage.key.color.set(sun.color); stage.key.intensity = sun.power; stage.rim.color.set(sun.rim); stage.rim.intensity = sun.back; stage.rim.position.set(4, 6, -7); stage.fill.color.set(sun.sky); stage.fill.groundColor.set(sun.under); stage.fill.intensity = sun.fill;
    (this.bits.material as THREE.MeshStandardMaterial).color.set(place.look.board[0]);
  }
  private sun() { const g = new THREE.Group(), s = scallop(0.52, 9), m = new THREE.MeshStandardMaterial({ color: '#ffc02e', roughness: 0.25, metalness: 0.4, emissive: '#a85200', emissiveIntensity: 0.55, side: THREE.DoubleSide }); s.traverse(o => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = m; }); s.rotation.x = -Math.PI / 2; s.position.y = -0.28; g.add(s); return g; }
  private treat(kind: Treat) { const g = new THREE.Group(), sign = new THREE.Mesh(TREATS[kind](), glowing(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.1 }))), ball = new THREE.Mesh(new THREE.SphereGeometry(0.5, 26, 18), glass(TINT[kind], 1.1)); sign.scale.setScalar(1.12); g.add(sign, ball); g.userData.kind = kind; return g; }

  /** A new run on the same or another level. */
  start(run: Run) {
    this.run = run; const h = run.hero; this.look.x = h.x + 2; this.base = h.y; this.look.y = h.y + 2; this.yaw = 0.5; this.lead = 1; this.still = 0; this.fast = 0; this.chips.length = 0; this.flying.length = 0; this.sparks.clear(); this.dust.empty(); this.hero.settle('idle');
    for (const list of this.herd.values()) for (const b of list) { b.foe = -1; b.c.visible = false; }
    this.treasures.forEach(t => { if (t) t.visible = true; });
  }

  // ---- camera ------------------------------------------------------------------------------------
  camera(stage: Stage, dt: number) {
    const { w, h } = stage.safe, { run, look } = this, z = run.hero, upright = w < h, far = Math.max((upright ? 4.6 : 5.2) / (TAN * (w / h)), (upright ? 4.4 : 4.8) / TAN) * (1 + this.fast * 0.13) * (upright && run.chase ? 1.14 : 1), halfTall = far * TAN, halfWide = halfTall * (w / h), wide = this.place.level.grid.w;
    const speed = Math.abs(z.vx); this.fast += ((run.state === 'run' ? clamp((speed - RUN) / 6, 0, 1) : 0) - this.fast) * damp(dt, 1.6);
    this.lead += ((run.state === 'run' ? z.dir : 0) - this.lead) * damp(dt, 2.6);
    look.x = clamp(z.x + this.lead * halfWide * (!upright ? 0.26 : run.chase ? 0.2 : 0.34), halfWide - 2.2, wide - halfWide + 2.2);
    // Up and down it only goes along when he stands somewhere else, or leaves the middle of the picture.
    const top = this.base + halfTall * 0.42, low = this.base - 0.8, goal = run.state !== 'run' || z.ground || z.rope >= 0 ? z.y : z.y > top ? z.y - halfTall * 0.42 : z.y < low ? z.y + 0.4 : this.base;
    this.base += (goal - this.base) * damp(dt, z.y < low ? 9 : 4.5); look.y = this.base + halfTall * (upright ? 0.2 : 0.3);
    this.to.set(look.x, look.y, 0); this.at.set(look.x, look.y + Math.sin(0.085) * far, Math.cos(0.085) * far); stage.aim(this.at, this.to, F);
    const q = 0.5; stage.shadowBox(Math.min(14, Math.max(8, halfWide * 1.25)), Math.round(look.x / q) * q, 0, Math.round(look.y / q) * q);
    this.place.vista.follow(stage, look.x, look.y); this.iris.shut = this.shut; this.iris.at(stage, z.x, z.y + 0.6);
    return { halfWide, halfTall };
  }

  // ---- what happens ------------------------------------------------------------------------------
  happen(e: Event, stage: Stage) {
    const { sparks, dust, p, place } = this, { look } = place, smoke = (n: number, wide = 0.7, up = 0.5, x = e.x, y = e.y) => dust.spray(n, p.set(x, y + 0.08, 0.4), new THREE.Vector3(0, up, 0), 1.3, wide, { color: look.dust, size: 0.34, grow: 1.9, ms: 420, alpha: 0.55 });
    switch (e.what) {
      case 'jump': this.stretch = 0.24; smoke(5); break;
      case 'jet': this.stretch = 0.3; sparks.spray(e.x, e.y, '#ffb45a', 14, 3.2, 1.2); sparks.ring(e.x, e.y, '#ffd38a', 1.9); smoke(4); this.spin = Math.PI * 2; break;
      case 'land': this.stretch = -Math.min(0.34, 0.06 + e.n * 0.016); if (e.n > 9) smoke(Math.min(12, e.n * 0.7), 0.9, 0.35); break;
      case 'turbo': this.stretch = 0.14; sparks.ring(e.x, e.y + 0.5, '#7df3ff', 2.4); sparks.spray(e.x - e.n * 0.3, e.y + 0.5, '#7df3ff', 12, 3, 1); break;
      case 'bonk': sparks.spray(e.x, e.y, '#fff3d0', 6, 2.4); place.nudge(e.x, e.y); break;
      case 'crate': this.split(e.x, e.y); smoke(6, 0.9); break;
      case 'bonus': place.nudge(e.x, e.y); sparks.spray(e.x, e.y + 0.7, '#ffd35c', 16, 3.4, 1.3); for (let i = 0; i < 5; i++) this.flying.push({ x: e.x + (i - 2) * 0.35, y: e.y + 0.9 + Math.abs(Math.sin(i * 2)) * 0.5, t: -i * 0.05 }); break;
      case 'crumble': smoke(4, 0.5, -0.2); break;
      case 'spring': place.hop(e.n); this.stretch = 0.36; sparks.ring(e.x, e.y + 0.6, look.thorn[1], 2.2); smoke(5); break;
      case 'boost': this.stretch = 0.16; sparks.ring(e.x, e.y + 0.5, look.accent, 2.6); break;
      case 'lantern': sparks.spray(e.x + 0.42, e.y + 2, '#ffcf6a', 26, 3.6, 1.5); sparks.ring(e.x + 0.42, e.y + 2, '#fff0c0', 4); break;
      case 'goal': sparks.ring(e.x, e.y + 1.1, '#fff0c0', 6); for (const c of ['#ffd35c', '#ff8ac0', '#7df3ff']) sparks.spray(e.x, e.y + 1.2, c, 16, 5, 1.6); break;
      case 'shake': smoke(5, 0.5, -0.4, e.x, e.y - 0.3); break;
      case 'crack': smoke(12, 0.9, 0.5); sparks.spray(e.x, e.y, '#ffffff', 5, 2); break;
      case 'pearl': { const far = Math.hypot(e.x - this.run.hero.x, e.y - this.run.hero.y - 0.5); if (far > 1.3) this.flying.push({ x: e.x, y: e.y, t: 0 }); else { sparks.spray(e.x, e.y, '#ffe08a', 5, 1.8); sparks.ring(e.x, e.y, '#fff0b0', 0.9); } break; }
      case 'shell': sparks.spray(e.x, e.y, '#ffc94a', 24, 4, 1.5); sparks.ring(e.x, e.y, '#fff0c0', 3.6); break;
      case 'magnet': case 'shield': case 'star': case 'heart': sparks.spray(e.x, e.y, GLOW[e.what], 18, 3.4, 1.3); sparks.ring(e.x, e.y, GLOW[e.what], 2.8); break;
      case 'out': sparks.spray(e.x, e.y + 0.4, '#fff3d0', 14, 3.4, 1.3); sparks.ring(e.x, e.y + 0.4, '#ffd98a', 2); smoke(6, 1); break;
      case 'pop': sparks.ring(e.x, e.y + 0.5, '#9fe0ff', 2.8); sparks.spray(e.x, e.y + 0.5, '#bfeaff', 18, 4, 1.2); break;
      case 'hurt': case 'bite': this.stretch = -0.2; this.spin = -Math.PI * 2; sparks.spray(e.x, e.y + 0.6, '#ff8a8a', 14, 3.6, 1.3); stage.shake(e.what === 'bite' ? 0.3 : 0.16, 300); break;
      case 'fall': splash(dust, p.set(e.x, place.sea(e.x), 1.2), 2.4); break;
      case 'back': this.stretch = -0.15; sparks.ring(e.x, e.y + 0.6, '#bfeaff', 2.6); sparks.spray(e.x, e.y + 0.6, '#dff6ff', 14, 3, 1); break;
      case 'wind': sparks.ring(e.x, e.y + 0.5, '#ff8a5a', 1.4); break;
    }
  }
  private split(x: number, y: number) { for (let i = 0; i < 9 && this.chips.length < 58; i++) { const a = Math.random() * 6.3; this.chips.push({ x: x + Math.cos(a) * 0.3, y: y + Math.sin(a) * 0.3, z: Math.random() * 0.8 - 0.2, vx: Math.cos(a) * 3 + this.run.hero.vx * 0.3, vy: 3.5 + Math.random() * 4, vz: Math.random() * 3 - 0.6, a, b: Math.random() * 6, t: 0, s: 0.7 + Math.random() * 0.7 }); } }
  /** Where something over his head should appear. */
  above(up = 1.7) { const h = this.run.hero; return new THREE.Vector3(h.x, h.y + up, 0); }

  // ---- every picture -----------------------------------------------------------------------------
  draw(stage: Stage, dt: number) {
    const { run, lights, place } = this, { halfWide, halfTall } = this.camera(stage, dt), { x: cx, y: cy } = this.look, x0 = cx - halfWide * 1.15 - 1.5, x1 = cx + halfWide * 1.15 + 1.5, below = stage.height / Math.max(1, stage.safe.h), t = (this.time += dt);
    lights.begin(); place.tick(run, dt, x0, x1, cy - halfTall * (2 * below - 1) - 2, cy + halfTall * (2 * below - 1) + 2, lights);
    this.items(run, dt, x0, x1); this.beasts(run, dt, x0, x1); this.zip(run, dt);
    // Splinters.
    const { bits, chips } = this; bits.begin(); for (let i = chips.length - 1; i >= 0; i--) { const c = chips[i]; c.t += dt; if (c.t > 1.1) { chips.splice(i, 1); continue; } c.vy -= 24 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.a += dt * 9; c.b += dt * 7; bits.put(0, c.x, c.y, c.z, { s: c.s * Math.min(1, (1.1 - c.t) * 4), rx: c.b, rz: c.a }); } bits.done();
    if (this.giant && run.chase) this.monster(this.giant, run.chase, stage, dt, t, cx - halfWide);
    this.sparks.draw(lights, dt); lights.done(); this.dust.tick(dt * 1000);
  }

  private items(run: Run, dt: number, x0: number, x1: number) {
    const { pearls, lights, level } = { pearls: this.pearls, lights: this.lights, level: run.level }, t = this.time, h = run.hero; pearls.begin();
    level.items.forEach((o, i) => {
      const show = this.treasures[i]; if (o.x < x0 || o.x > x1 || run.got[i]) { if (show) show.visible = false; return; }
      const up = Math.sin(t * 2.4 + o.x * 0.7) * 0.07;
      if (o.kind === 'pearl') { pearls.put(0, o.x, o.y + up, 0); lights.dot(o.x - 0.07, o.y + up + 0.09, 0.27, 0.2, '#fffbe8', 0.95); lights.dot(o.x, o.y + up, -0.3, 1.15, '#ffc64a', 0.2); if (Math.sin(t * 1.7 + o.x * 2.1 + o.y) > 0.93) lights.star(o.x + 0.09, o.y + up + 0.1, 0.5, 0.7, '#fff6d8', 0.9); return; }
      show!.visible = true; show!.position.y = o.y + up; const k = o.kind;
      if (k === 'shell') { show!.rotation.y = Math.sin(t * 1.3 + i) * 0.7; lights.dot(o.x, o.y + up, -0.3, 2.8, '#ffb52e', 0.5); lights.star(o.x + 0.2, o.y + up + 0.2, 0.6, 0.9 + Math.sin(t * 5) * 0.2, '#fff6d8', 0.6, t); }
      else { show!.children[0].rotation.y = Math.sin(t * 1.8 + i) * 0.55; lights.dot(o.x, o.y + up, -0.4, 2, GLOW[k], 0.36); }
    });
    // Pearls on their way to him.
    for (let i = this.flying.length - 1; i >= 0; i--) { const f = this.flying[i]; f.t += dt * 3.4; if (f.t >= 1) { this.flying.splice(i, 1); this.sparks.spray(h.x, h.y + 0.6, '#ffe08a', 3, 1.6); continue; } const k = Math.max(0, f.t) ** 2; pearls.put(0, f.x + (h.x - f.x) * k, f.y + (h.y + 0.6 - f.y) * k + Math.sin(Math.max(0, f.t) * Math.PI) * 0.5, 0.3, { s: 1 - k * 0.5 }); }
    pearls.done();
  }

  private beasts(run: Run, dt: number, x0: number, x1: number) {
    const { lights } = this, t = this.time;
    for (const list of this.herd.values()) for (const b of list) if (b.foe >= 0) { const f = run.foes[b.foe]; if (f.x < x0 - 2 || f.x > x1 + 2 || b.flat > 0.7) { b.foe = -1; b.c.visible = false; } }
    run.foes.forEach((f, i) => {
      if (f.x < x0 - 1 || f.x > x1 + 1) return; const list = this.herd.get(f.kind); if (!list) return; let b = list.find(q => q.foe === i);
      if (!b) { if (f.state === 3) return; b = list.find(q => q.foe < 0); if (!b) return; b.foe = i; b.flat = 0; b.c.visible = true; b.c.rotation.set(0, 0, 0); b.c.flash(0); }
      this.beast(b, f, dt, t);
      if (f.kind === 'jelly' && f.state < 3) lights.dot(f.x, f.y, -0.2, 2.4, '#ff8af0', 0.3);
      else if (f.state === 1) lights.star(f.x, f.y + 1.25, 0.6, 0.8 + 0.2 * Math.sin(t * 30), '#ff9a5a', 1, t * 6);
    });
  }
  private beast(b: Beast, f: Foe, dt: number, t: number) {
    const { c } = b, near = this.run.hero; let size = 1, y = f.y + b.half;
    if (f.state === 3) { b.flat += dt; const k = b.flat; c.position.set(f.x + f.dir * -k * 1.5, y + k * 5 - k * k * 16, 0.3 + k * 2); c.rotation.z += dt * 9; c.flash(Math.max(0, 1 - k * 6)); c.scale.setScalar(b.base * (1 - Math.max(0, k - 0.45) * 3)); return; }
    const life = f.state === 2 ? 2.4 : f.state === 1 ? 3 : 1;
    if (f.kind === 'crab') { c.rotation.y = Math.sin(t * 1.3 + f.home) * 0.25; c.rotation.z = f.state === 1 ? Math.sin(t * 40) * 0.08 : 0; if (f.state === 1) y += Math.abs(Math.sin(t * 16)) * 0.1; }
    else if (f.kind === 'jelly') { const k = 0.5 + 0.5 * Math.sin(t * 3.4 + f.home); c.scale.set(b.base * (1.06 - k * 0.12), b.base * (0.94 + k * 0.12), b.base * (1.06 - k * 0.12)); c.rotation.z = -f.vx * 0.05; }
    else if (f.kind === 'puffer') { size = puffed(f) ? 1.5 : 1; const now = c.scale.x / b.base; size = now + (size - now) * damp(dt, 10); c.rotation.y += ((near.x > f.x ? 1 : -1) * 1.05 - c.rotation.y) * damp(dt, 4); c.rotation.z = Math.sin(t * 2 + f.home) * 0.08; }
    else { c.rotation.y += (f.dir * 1.0 - c.rotation.y) * damp(dt, 9); c.rotation.z = f.state === 1 ? Math.sin(t * 44) * 0.06 : f.state === 2 ? -f.dir * 0.22 : 0; }
    if (f.kind !== 'jelly') c.scale.setScalar(b.base * size); c.flash(f.state === 1 ? 0.18 + 0.18 * Math.sin(t * 26) : 0); c.position.set(f.x, y, 0); c.tick(dt, life);
  }
  /** The great puffer that hunts him. */
  /** However far behind it is, its nose looks into the picture (`left` = its edge); only close to Zip it stands where it really is. */
  private monster(c: Creature, real: { x: number; y: number }, stage: Stage, dt: number, t: number, left: number) {
    const hx = this.run.hero.x, gap = hx - real.x, free = 1.2, most = Math.max(2.2, hx - left - 0.6) - free, at = { x: hx - (gap < free ? gap : free + most * (1 - Math.exp((free - gap) / most))), y: real.y };
    const near = clamp(1 - (gap - 2.5) / 7, 0, 1), snap = Math.sin(t * (3 + near * 5)); c.position.set(at.x - 1.6, at.y + 0.6 + Math.sin(t * 2.2) * 0.3, -0.2); c.rotation.set(0, 1.15 + snap * 0.05, -0.04 + snap * 0.05); c.scale.setScalar((6 / 0.95) * (1 + snap * 0.03)); c.tick(dt, 1.6); c.flash(near * 0.06 * (1 + snap));
    this.lights.dot(at.x + 0.5, at.y + 0.6, 1.2, 9, '#ff5a3a', 0.12 + near * 0.16); this.roar -= dt; if (this.run.state === 'run' && near > 0.35 && this.roar < 0) { this.roar = 0.5; stage.shake(0.05 + near * 0.08, 380); }
    if (Math.random() < dt * 24) this.dust.puff({ at: this.p.set(at.x - 2 + Math.random() * 3, at.y - 1.6, 0.8), go: new THREE.Vector3(-1.5, 0.8, 0), color: this.place.look.dust, size: 0.7, grow: 2.2, ms: 700, alpha: 0.4 });
  }

  // ---- Zip himself -------------------------------------------------------------------------------
  private zip(run: Run, dt: number) {
    const h = run.hero, { hero, body, lights, p, sparks, place } = this, t = this.time, speed = Math.abs(h.vx), rope = h.rope >= 0, high = run.state === 'carry' ? Math.max(h.y, place.sea(h.x) - 0.25) : h.y, air = run.state === 'run' && !h.ground && !rope; let yaw = h.dir * 1.25, lean = 0, look = false;
    if (run.state === 'won') { yaw = 0.15; hero.settle('victory'); }
    else if (run.state === 'out') { yaw = 0.2; hero.settle('shrug'); }
    else if (run.state === 'carry') { hero.freeze('jump', 0.64); yaw = h.dir * 0.7; lean = Math.sin(t * 5) * 0.2; }
    else if (rope) { hero.freeze('jump', 0.86); yaw = h.dir * 1.1; lean = -h.dir * 0.32 + Math.sin(t * 5) * 0.06; }
    else if (h.stun > 0) hero.freeze('jump', 0.62);
    else if (air) { if (h.hover) { hero.freeze('jump', 0.64 + Math.sin(t * 18) * 0.015); yaw = h.dir * 0.95; } else if (h.vy > 1 && speed > 3) hero.freeze('run', 0.27); else if (h.vy > 1) hero.freeze('jump', 0.84); else hero.freeze('jump', 0.7); lean = -h.dir * clamp(speed * 0.012 + h.vy * 0.006, -0.1, 0.2); }
    else if (speed > 0.8) { hero.settle('run'); hero.pace(clamp(speed / RUN, 0.45, 1.9) * 1.55); lean = -h.dir * clamp((speed - RUN) * 0.03, 0, 0.2); }
    else { look = true; yaw = h.dir * 0.75; this.still += dt; if (this.still > 7 && this.still < 7.1) { hero.play(Math.random() < 0.5 ? 'wave' : 'dance', { times: 1 }); this.still = 7.2; } else if (this.still < 7) hero.settle('idle'); else { yaw = 0.2; if (this.still > 16) this.still = 0; } }
    if (!look) this.still = 0; if (h.turbo > 0 || h.boost > 0 || h.star > 0) lean -= h.dir * 0.08;
    // Turning, leaning, stretching.
    this.yaw += (yaw - this.yaw) * damp(dt, 15); this.lean += (lean - this.lean) * damp(dt, 14); if (this.spin) { const step = Math.sign(this.spin) * Math.min(Math.abs(this.spin), dt * 17); this.spin -= step; }
    this.stretch += (0 - this.stretch) * damp(dt, 9); this.tall += (1 + this.stretch - this.tall) * damp(dt, 26); const s = this.tall, thin = 1 / Math.sqrt(s);
    const slope = h.ground ? clamp(h.tilt, -1, 1) * 0.32 : 0, flick = h.safe > 0 && run.state === 'run' && Math.sin(t * 34) < -0.25;
    body.position.set(h.x, high + place.skin * (h.ground ? 1 : 0.6), 0); body.scale.set(thin, s, thin); body.rotation.set(0, 0, this.lean + slope + h.dir * -this.spin); body.visible = !flick;
    if (this.spin) { const a = h.dir * -this.spin; body.position.x += Math.sin(a) * 0.62; body.position.y += 0.62 * (1 - Math.cos(a)); }
    hero.rotation.y = this.yaw; hero.updateMatrixWorld(true);
    // The jump lifts its own feet; the rules decide how high he is.
    const frozen = air || rope || run.state === 'carry', low = Math.min(...this.feet.map(f => hero.worldToLocal(f.getWorldPosition(p)).y)) - this.rest / hero.scale.y; this.drop += ((frozen ? low * hero.scale.y : 0) - this.drop) * damp(dt, 24); hero.position.y = -this.drop;
    // Hands on the wire.
    this.grip.visible = rope; if (rope) { const r = run.level.ropes[h.rope], x = h.x + h.dir * 0.12, y = ropeY(r, x); this.grip.position.set(x, y, 0.02); this.hold.set(x, y - 0.18, 0.1); hero.reach(this.hold); if (Math.random() < dt * 50) sparks.spray(x, y, '#ffe9a0', 1, 2.4, 0.8); } else hero.reach(null);
    if (place.look.halo) lights.dot(h.x, high + 0.66, -0.5, 3, '#8fdcff', place.look.halo);
    // Fire under the shoes.
    const jets = h.hover ? 1 : air && h.jets === 0 && h.vy > 0 ? 0.9 : h.turbo > 0 || h.boost > 0 ? 0.7 : 0, away = h.turbo > 0 || h.boost > 0 ? h.dir * Math.PI / 2 : Math.PI + this.lean;
    if (jets) for (const f of this.feet) { f.getWorldPosition(p); const j = 0.85 + Math.random() * 0.3, dx = away === Math.PI + this.lean ? 0 : -h.dir * 0.32; lights.flame(p.x + dx, p.y - (dx ? 0 : 0.36), p.z + 0.12, 0.6 * jets * j, away, '#ff9a3a', 0.95, 1.7); lights.flame(p.x + dx * 0.6, p.y - (dx ? 0 : 0.2), p.z + 0.14, 0.34 * jets, away, '#fff0b8', 0.95, 1.5); lights.dot(p.x, p.y - 0.1, p.z, 1.3 * jets, '#ff7a2a', 0.4); }
    if (h.hover && Math.random() < dt * 26) this.dust.puff({ at: p.set(h.x + (Math.random() - 0.5) * 0.4, h.y - 0.3, 0.2), go: new THREE.Vector3(0, -1.6, 0), color: '#ffffff', size: 0.24, grow: 2, ms: 380, alpha: 0.35 });
    if (h.turbo > 0 || h.boost > 0) for (let i = 1; i < 4; i++) lights.dot(h.x - h.dir * i * 0.34, h.y + 0.62, -0.1, 1.5 - i * 0.24, '#4fdcff', 0.34 - i * 0.07);
    if (h.ground && speed > 6 && Math.random() < dt * 14) this.dust.puff({ at: p.set(h.x - h.dir * 0.3, h.y + 0.1, 0.35), go: new THREE.Vector3(-h.dir * 0.7, 0.5, 0), color: place.look.dust, size: 0.26, grow: 2, ms: 380, alpha: 0.42 });
    if (h.star > 0) { const c = ['#ffd35c', '#ff8ac0', '#7df3ff', '#b6ff8a'][Math.floor(t * 12) % 4]; lights.dot(h.x, h.y + 0.62, -0.2, 2.9, c, h.star < 1.5 && Math.sin(t * 20) < 0 ? 0.15 : 0.55); if (Math.random() < dt * 40) sparks.spray(h.x - h.dir * 0.3, h.y + Math.random() * 1.2, c, 1, 1.4, 1.2); }
    if (h.magnet > 0) for (let i = 0; i < 2; i++) { const k = 1 - ((t * 0.9 + i / 2) % 1); lights.ring(h.x, h.y + 0.6, 0.3, 0.8 + k * 5, '#ff8a9a', (1 - k) * (h.magnet < 2 && Math.sin(t * 20) < 0 ? 0.1 : 0.4)); }
    // The bubble: his shield, or what brings him back.
    const round = run.state === 'carry' ? 1 : h.shield ? 0.92 : 0; this.bubble += (round - this.bubble) * damp(dt, 14); this.shell.visible = this.bubble > 0.03; if (this.shell.visible) { const w = 1 + Math.sin(t * 5) * 0.02; this.shell.position.set(h.x, high + 0.64, 0); this.shell.scale.set(this.bubble * w, this.bubble / w, this.bubble); lights.dot(h.x, high + 0.64, -0.6, 2.6, '#5fc4ff', 0.18 * this.bubble); }
  }
}

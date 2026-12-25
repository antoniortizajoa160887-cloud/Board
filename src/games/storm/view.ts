/** The picture of a mission: Zip with his blaster, the toys, everything that flies, the storm, and the camera that follows. */
import * as THREE from 'three';
import type { Scope } from '../../engine/clock';
import { dispose, type Stage } from '../../engine/stage';
import { Burst, splash } from '../../kit/burst';
import { Forge } from '../../kit/forge';
import { Iris } from '../../kit/iris';
import { Lights, Sparks } from '../../kit/lights';
import { Splinters, sunlight } from '../../kit/side/bits';
import { Otter } from '../../kit/side/otter';
import { Place } from '../../kit/side/place';
import { RUN, type Event, type Foe, type Fort, type Siege, type Weapon } from '../../rules/storm';
import type { BossKind } from '../../rules/stormBoss';
import { Arms, Captain } from './captain';
import { backWall, Gates, Weather } from './fort';
import { LOOKS, type LookName } from './looks';
import { RAISE, Shots } from './shots';
import { TINT } from './signs';
import { blaster, BRASS, GILT, makeToys, type Small, type Toy } from './toys';

const F = 26, TAN = Math.tan((F / 2) * (Math.PI / 180)), clamp = THREE.MathUtils.clamp;
const damp = (dt: number, k: number) => 1 - Math.exp(-dt * k);
/** How hard it rains. */
const RAIN: Record<LookName, number> = { jungle: 0.55, fort: 1, rig: 1, cabin: 0.75 };

export class StormView extends THREE.Group {
  place!: Place; shut = 1; run!: Siege; weather!: Weather; fort!: Fort;
  readonly sparks = new Sparks(0.75, 320); readonly look = { x: 0, y: 0 };
  private readonly lights = new Lights(900); private readonly dust = new Burst(240); private readonly iris = new Iris(); private readonly bits = new Splinters(); private readonly shots = new Shots(); private readonly arms = new Arms(); private readonly gun = blaster();
  private readonly pools = new Map<Small, Toy[]>(); private readonly captains = new Map<BossKind, Captain>(); private readonly worn = new Map<Foe, Toy>(); private gates: Gates | null = null; private wall: { mesh: THREE.Mesh; torches: [number, number][] } | null = null; private inside = { x0: 0, x1: 0, top: 0 };
  private time = 0; private lead = 1; private base = 0; private far = 0; private kick = 0; private still = 0; private turn = 0; private away = 0; private popped = 0;
  private readonly at = new THREE.Vector3(); private readonly to = new THREE.Vector3(); private readonly p = new THREE.Vector3(); private readonly q = new THREE.Vector3();

  private constructor(readonly zip: Otter) {
    super(); this.add(zip, this.gun, this.shots, this.arms, this.bits, this.dust, this.lights, this.iris);
    const head = zip.hero.getObjectByName('Head'); if (head) { const g = goggles(); head.updateWorldMatrix(true, false); g.scale.setScalar(1 / head.getWorldScale(new THREE.Vector3()).x); g.scale.multiplyScalar(1.3); g.position.set(0, 30.5, 15); g.rotation.x = -0.92; head.add(g); }
  }
  static async make(scope: Scope) { return new StormView(await Otter.make(scope)); }

  /** Builds a mission; the picture should be shut meanwhile. */
  async lay(level: Fort, name: LookName, n: number, stage: Stage) {
    this.fort = level; const look = LOOKS[name], kinds = new Set<Small>(); for (const f of [...level.foes, ...level.troops]) if (f.kind !== 'boss' && f.kind !== 'arm') kinds.add(f.kind); if (level.boss?.kind === 'puffer') kinds.add('puffer');
    const boss = level.boss?.kind, wall = level.tall && level.boss ? backWall(level.grid, level.boss.y, '#8c92c0') : null;
    const [place, inner, captain] = await Promise.all([Place.make(level, look, n * 13 + 5), wall, boss && !this.captains.has(boss) ? Captain.make(boss) : null, ...[...kinds].filter(k => !this.pools.has(k)).map(async k => { const list = await makeToys(k); this.pools.set(k, list); this.add(...list); })]);
    if (captain) { this.captains.set(captain.kind, captain); this.add(captain); }
    if (this.place) { this.remove(this.place); dispose(this.place); } this.place = place; this.add(place);
    for (const o of [this.gates, this.wall?.mesh, this.weather]) if (o) { this.remove(o); dispose(o); }
    this.gates = new Gates(level.grid); this.weather = new Weather(RAIN[name]); this.wall = inner; this.add(this.gates, this.weather); if (inner) { this.add(inner.mesh); inner.mesh.geometry.computeBoundingBox(); const b = inner.mesh.geometry.boundingBox!; this.inside = { x0: b.min.x, x1: b.max.x, top: b.max.y }; } else this.inside = { x0: 0, x1: 0, top: 0 };
    sunlight(stage, look); this.bits.dye(look.board[0]);
  }

  start(run: Siege) {
    this.run = run; const h = run.hero; this.look.x = h.x + 2; this.base = h.y; this.look.y = h.y + 2; this.lead = 1; this.far = 0; this.still = this.kick = this.away = 0; this.turn = 0; this.bits.sweep(); this.sparks.clear(); this.dust.empty(); this.zip.calm(); this.shots.clearDrops(); this.gates?.shut();
    for (const toy of this.worn.values()) toy.drop(); this.worn.clear(); for (const list of this.pools.values()) for (const toy of list) toy.drop(); for (const c of this.captains.values()) c.drop();
  }

  // ---- camera ------------------------------------------------------------------------------------
  camera(stage: Stage, dt: number) {
    const { w, h } = stage.safe, { run, look } = this, z = run.hero, upright = w < h, ratio = w / h, boss = run.pen && run.boss, wide = this.place.level.grid.w;
    // In a captain's place the picture gets as wide as it takes to see both of them.
    const apart = boss ? Math.abs(run.boss!.x - z.x) / 2 + 2.6 : 0, half = upright ? clamp(apart, 5.7, 7.6) : clamp(apart, 8.6, 11.5), far = Math.max(half / (TAN * ratio), (upright ? 5 : 5.6) / TAN); this.far = this.far ? this.far + (far - this.far) * damp(dt, 1.8) : far;
    const halfTall = this.far * TAN, halfWide = halfTall * ratio; this.lead += ((run.state === 'run' ? (z.ax || z.dir) : 0) - this.lead) * damp(dt, 2.2);
    let x = z.x + this.lead * halfWide * (upright ? 0.24 : 0.2); if (boss) { x = z.x + clamp((run.boss!.x - z.x) / 2, -(halfWide - 1.8), halfWide - 1.8); }
    x = clamp(x, halfWide - 2.2, wide - halfWide + 2.2); if (this.inside.x1 && z.y < this.inside.top && z.y > 12 && halfWide < 14) { const { x0, x1 } = this.inside, a = x0 + halfWide - 1.5, b = x1 - halfWide + 1.5; x = a < b ? clamp(x, a, b) : (x0 + x1) / 2; }
    look.x = boss || this.inside.x1 ? look.x + (x - look.x) * damp(dt, 7) : x; const top = this.base + halfTall * 0.36, low = this.base - 0.8, goal = run.state !== 'run' || z.ground ? z.y : z.y > top ? z.y - halfTall * 0.36 : z.y < low ? z.y + 0.4 : this.base;
    this.base += (goal - this.base) * damp(dt, z.y < low ? 9 : 4.5); look.y = this.base + halfTall * (upright ? 0.16 : 0.28);
    this.to.set(look.x, look.y, 0); this.at.set(look.x, look.y + Math.sin(0.085) * this.far, Math.cos(0.085) * this.far); stage.aim(this.at, this.to, F);
    const q = 0.5; stage.shadowBox(clamp(halfWide * 1.25, 8, 15), Math.round(look.x / q) * q, 0, Math.round(look.y / q) * q); this.place.vista.follow(stage, look.x, look.y); this.iris.shut = this.shut; this.iris.at(stage, z.x, z.y + 0.6); return { halfWide, halfTall };
  }

  // ---- what happens ------------------------------------------------------------------------------
  private smoke(x: number, y: number, n: number, wide = 0.7, up = 0.5, size = 0.34) { this.dust.spray(n, this.p.set(x, y + 0.08, 0.4), this.q.set(0, up, 0), 1.3, wide, { color: this.place.look.dust, size, grow: 1.9, ms: 420, alpha: 0.55 }); }
  private boom(x: number, y: number, size: number) { const { sparks } = this; sparks.ring(x, y, '#ffd98a', 2.4 * size); sparks.spray(x, y, '#ffcf6a', Math.round(9 * size), 3.4 * size, 1.4); sparks.spray(x, y, '#ff7a4a', Math.round(6 * size), 2.6 * size, 1.2); this.smoke(x, y - 0.3, Math.round(6 * size), 1.1, 0.8, 0.5 * size); }
  happen(e: Event, stage: Stage) {
    const { sparks, zip, place, run } = this, { x, y, n } = e;
    switch (e.what) {
      case 'jump': zip.stretch = 0.2; this.smoke(x, y, 5); break;
      case 'jet': zip.stretch = 0.26; zip.spin = Math.PI * 2; sparks.spray(x, y, '#ffb45a', 14, 3.2, 1.2); sparks.ring(x, y, '#ffd38a', 1.9); this.smoke(x, y, 4); break;
      case 'land': zip.stretch = -Math.min(0.3, 0.05 + n * 0.015); if (n > 9) this.smoke(x, y, Math.min(11, n * 0.6), 0.9, 0.35); break;
      case 'bonk': sparks.spray(x, y, '#fff3d0', 6, 2.4); break;
      case 'crumble': this.smoke(x, y, 4, 0.5, -0.2); break;
      case 'spring': place.hop(n); zip.stretch = 0.34; sparks.ring(x, y + 0.6, place.look.thorn[1], 2.2); this.smoke(x, y, 5); break;
      case 'fire': this.kick = 1; if (e.kind !== 'jet') sparks.spray(x, y, TINT[(e.kind ?? 'bubble') as 'bubble'][1], 2, 2, 0.8); break;
      case 'pop': zip.stretch = -0.15; sparks.ring(x, y + 0.6, '#cdf3ff', 3); sparks.spray(x, y + 0.6, '#dff8ff', 16, 3.6, 1.1); break;
      case 'fizz': sparks.spray(x, y, '#ffd0a0', 4, 2.2, 0.8); break;
      case 'puff': this.smoke(x, y, 3, 0.5, 0.3, 0.26); break;
      case 'flood': sparks.ring(x, y + 0.6, '#5ff5dc', 9); sparks.ring(x, y + 0.6, '#ffffff', 5); sparks.spray(x, y + 0.6, '#8ff6e6', 34, 9, 1.7); splash(this.dust, this.p.set(x, y, 0.8), 2.6); stage.shake(0.2, 420); break;
      case 'hurt': zip.stretch = -0.2; zip.spin = -Math.PI * 2; sparks.spray(x, y + 0.6, '#ff8a8a', 16, 3.8, 1.3); sparks.ring(x, y + 0.6, '#ff6a6a', 2.4); stage.shake(0.18, 300); break;
      case 'fall': splash(this.dust, this.p.set(x, place.sea(x), 1.2), 2.4); break;
      case 'back': case 'again': zip.stretch = -0.15; sparks.ring(x, y + 0.6, '#bfeaff', 2.6); sparks.spray(x, y + 0.6, '#dff6ff', 14, 3, 1); break;
      case 'lantern': sparks.spray(x + 0.42, y + 2, '#ffcf6a', 26, 3.6, 1.5); sparks.ring(x + 0.42, y + 2, '#fff0c0', 4); break;
      case 'take': { const c = TINT[(e.kind ?? 'heart') as 'heart'][1]; sparks.spray(x, y + 0.4, c, 20, 3.8, 1.4); sparks.ring(x, y + 0.4, c, 3); break; }
      case 'shake': this.smoke(x, y - 0.3, 5, 0.5, -0.4); break;
      case 'crack': this.smoke(x, y, 12, 0.9); break;
      case 'hit': sparks.spray(x, y, '#fff2c8', 3, 2.6, 0.9); break;
      case 'stomp': zip.stretch = 0.2; sparks.ring(x, y, '#fff3d0', 1.6); break;
      case 'crate': this.bits.split(x, y + 0.45, run.hero.vx, 10); this.smoke(x, y + 0.3, 6, 0.9); break;
      case 'free': sparks.ring(x, y + 0.5, '#8ff6d8', 4); for (const c of ['#8ff6d8', '#ffe07a']) sparks.spray(x, y + 0.6, c, 16, 4, 1.5); break;
      case 'gate': sparks.spray(x, y, '#ffcf6a', 18, 4, 1.4); stage.shake(0.1, 500); this.smoke(x, y - 1, 8, 0.9); break;
      case 'out': this.boom(x, y + 0.4, 0.8); break;
      case 'throw': sparks.spray(x, y, '#ffb08a', 3, 2, 0.8); break;
      case 'burst': { // His own bubbles pop softly in their own colour, the toys' balls in red.
        const mine = e.kind && e.kind in TINT, c = mine ? TINT[e.kind as Weapon][1] : e.kind === 'ink' ? '#b98aff' : '#ff9a6a'; sparks.spray(x, y, c, mine ? 3 : 7, 2.4, mine ? 0.7 : 1);
        if (!mine || this.time - this.popped > 0.09) { sparks.ring(x, y, c, mine ? 0.7 : 1.2); if (mine) this.popped = this.time; } break;
      }
      case 'hatch': this.smoke(x, y + 0.2, 8, 0.8, 0.6, 0.42); break;
      case 'strike': sparks.spray(x, y + 0.2, '#cfdcff', 14, 4.4, 1.3); sparks.ring(x, y + 0.2, '#b8ccff', 3); stage.shake(0.12, 240); break;
      case 'zap': sparks.spray(x, y, '#c79bff', 6, 2.8, 1); break;
      case 'slam': sparks.ring(x, y + 0.2, '#ffd98a', 5); this.smoke(x - 1, y, 9, 1, 0.5, 0.5); this.smoke(x + 1, y, 9, 1, 0.5, 0.5); stage.shake(0.26, 420); break;
      case 'ring': sparks.ring(x, y, '#ff9a8a', 4.6); break;
      case 'bubbling': sparks.ring(x, y + 0.2, '#c79bff', 2.6); break;
      case 'splash': splash(this.dust, this.p.set(x, y, 0.9), 1.6, undefined, '#e6d8ff'); sparks.spray(x, y + 0.3, '#c9a6ff', 10, 3.4, 1.2); break;
      case 'phase': sparks.ring(x, y, '#ffffff', 5); break;
      case 'boom': this.boom(x, y, 1.3); stage.shake(0.12, 200); break;
      case 'beaten': sparks.ring(x, y + 1.2, '#fff0c0', 9); for (const c of ['#ffd35c', '#ff8ac0', '#7df3ff']) sparks.spray(x, y + 1.2, c, 24, 7, 1.8); stage.shake(0.34, 700); break;
      case 'won': sparks.ring(x, y + 0.8, '#fff0c0', 5); break;
    }
  }
  above(up = 1.7) { const h = this.run.hero; return new THREE.Vector3(h.x, h.y + up, 0); }

  // ---- every picture -----------------------------------------------------------------------------
  draw(stage: Stage, dt: number) {
    const { run, lights, place } = this, { halfWide, halfTall } = this.camera(stage, dt), { x: cx, y: cy } = this.look, x0 = cx - halfWide * 1.15 - 1.5, x1 = cx + halfWide * 1.15 + 1.5, below = stage.height / Math.max(1, stage.safe.h), y0 = cy - halfTall * (2 * below - 1) - 2, y1 = cy + halfTall * (2 * below - 1) + 2, t = (this.time += dt);
    lights.begin(); place.tick(run, dt, x0, x1, y0, y1, lights); this.gates?.tick(run.grid, dt, x0, x1, lights); const { inside } = this, within = inside.x1 > 0 && run.hero.x > inside.x0 && run.hero.x < inside.x1 && run.hero.y < inside.top - 1;
    if (this.wall) for (const [x, y] of this.wall.torches) if (x > x0 && x < x1 && y > y0 && y < y1) { const w = Math.sin(t * 13 + x * 3 + y) * 0.08; lights.flame(x + w * 0.4, y + 0.42, -1.9, 0.95, w, '#ff9a3a', 0.85, 1.6); lights.flame(x, y + 0.3, -1.88, 0.45, 0, '#ffe9a8', 0.9, 1.5); lights.dot(x, y + 0.4, -1.95, 5.4, '#ff9a4a', 0.26 + w * 0.3); }
    this.weather.tick(dt, stage, cx, cy, within, place.look.sun.back); this.toys(run, dt, x0, x1, y0, y1); this.shots.show(run, t, x0, x1, lights); this.otter(run, dt); this.bits.tick(dt); this.sparks.draw(lights, dt); lights.done(); this.dust.tick(dt * 1000);
  }

  private toys(run: Siege, dt: number, x0: number, x1: number, y0: number, y1: number) {
    const { worn, lights } = this, t = this.time, arms: Foe[] = [];
    for (const [f, toy] of worn) {
      if (toy.gone >= 0) { toy.fly(dt); if (!toy.visible) worn.delete(f); continue; }
      if (f.state === 9 && f.kind !== 'cage') { if (f.kind === 'crate' || f.kind === 'lock' || f.kind === 'boss') { toy.drop(); worn.delete(f); } else toy.fling(Math.sign(f.x - run.hero.x) || 1); }
      else if (f.kind !== 'boss' && (f.x < x0 - 2 || f.x > x1 + 2 || f.y < y0 - 3 || f.y > y1 + 3)) { toy.drop(); worn.delete(f); }
    }
    for (const f of run.foes) {
      if (f.kind === 'arm') { if (f.state !== 9) arms.push(f); continue; } if (f.state === 9 && f.kind !== 'cage') continue;
      let toy = worn.get(f); if (!toy) { if (f.kind !== 'boss' && (f.x < x0 - 1 || f.x > x1 + 1 || f.y < y0 - 2 || f.y > y1 + 2)) continue; toy = f.kind === 'boss' ? this.captains.get(this.fort.boss!.kind) : this.pools.get(f.kind)?.find(q => q.foe < 0); if (!toy) continue; toy.wear(f); worn.set(f, toy); }
      if (toy.gone < 0) toy.pose(f, t, dt, lights);
    }
    this.arms.show(arms, t, lights);
  }

  // ---- Zip and his blaster -----------------------------------------------------------------------
  private otter(run: Siege, dt: number) {
    const h = run.hero, { lights, p, sparks, place, zip, gun } = this, { hero } = zip, t = this.time, speed = Math.abs(h.vx), high = run.state === 'carry' ? Math.max(h.y, place.sea(h.x) - 0.25) : h.y, air = run.state === 'run' && !h.ground; let yaw = h.dir * 1.15, lean = 0, armed = run.state === 'run' && h.stun <= 0, look = false;
    if (run.state === 'won') { yaw = 0.15; hero.settle('victory'); }
    else if (run.state === 'out') { yaw = 0.2; hero.settle('shrug'); }
    else if (run.state === 'carry') { hero.freeze('jump', 0.64); yaw = h.dir * 0.7; lean = Math.sin(t * 5) * 0.2; }
    else if (h.stun > 0) hero.freeze('jump', 0.62);
    else if (air) { if (h.vy > 1 && speed > 3) hero.freeze('run', 0.27); else if (h.vy > 1) hero.freeze('jump', 0.84); else hero.freeze('jump', 0.7); lean = -h.dir * clamp(speed * 0.01 + h.vy * 0.005, -0.1, 0.16); }
    else if (h.duck) { hero.freeze('jump', 0.3); lean = -h.dir * 0.12; }
    else if (speed > 0.8) { hero.settle('run'); hero.pace(clamp(speed / RUN, 0.45, 1.5) * 1.5); }
    else { look = h.firing <= 0; yaw = h.dir * 0.85; if (look) this.still += dt; hero.settle('idle'); }
    if (!look) this.still = 0; this.away += ((h.duck && h.ground ? 1 : 0) - this.away) * damp(dt, 18);
    zip.stand(dt, { x: h.x, y: high + place.skin * (h.ground ? 1 : 0.6), dir: h.dir, yaw, lean, slope: h.ground ? clamp(h.tilt, -1, 1) * 0.28 : 0, frozen: air || run.state === 'carry', show: !(h.safe > 0 && run.state === 'run' && Math.sin(t * 34) < -0.25), bubble: run.state === 'carry' ? 1 : h.shield ? 0.92 : 0 });
    // The blaster points where the rules say; his hand goes along with it.
    const l = Math.hypot(h.ax, h.ay) || 1, ax = (h.ax || (h.ay ? 0 : h.dir)) / l, ay = h.ay / l, want = Math.atan2(ay, Math.abs(ax)); this.turn += (want - this.turn) * damp(dt, 26); this.kick = Math.max(0, this.kick - dt * 9); const right = h.dir > 0, up = 0.62 - this.away * 0.3 + Math.max(0, Math.sin(this.turn)) * RAISE, back = this.kick * 0.1;
    gun.visible = armed && zip.visible && !(h.safe > 0 && Math.sin(t * 34) < -0.25); gun.position.set(h.x + h.dir * 0.12 * (1 - Math.abs(ay)) - ax * back, high + place.skin * (h.ground ? 1 : 0.6) + up - 0.13 - ay * back, right ? 0.36 : 0.3); gun.rotation.set(0, right ? 0 : Math.PI, this.turn);
    if (armed && right) { p.set(gun.position.x - 0.02, gun.position.y - 0.06, gun.position.z); hero.reach(p, 0.9); } else hero.reach(null);
    if (h.firing > 0) { const k = clamp(h.firing / 0.22, 0, 1), c = TINT[h.weapon][1], mx = h.x + ax * 0.76, my = h.y + (h.duck ? 0.3 : 0.62) + ay * (ay > 0 ? 0.66 + RAISE : 0.66); lights.dot(mx, my, 0.5, 1.1 * k, c, 0.8 * k); lights.star(mx, my, 0.52, 0.8 * k, '#ffffff', 0.7 * k, t * 9); }
    if (air && h.vy > 6 && h.jets > 0) zip.jets(lights, 1); if (run.state === 'won' && Math.random() < dt * 7) sparks.spray(h.x + (Math.random() - 0.5) * 1.6, h.y + 1.6, ['#ffd35c', '#ff8ac0', '#7df3ff'][Math.floor(Math.random() * 3)], 3, 2, 1.2);
    lights.dot(h.x, high + 0.66, -0.5, 3.2, h.shield ? '#5fc4ff' : '#8fdcff', place.look.halo * (h.shield ? 1.5 : 1));
  }
}

/** Brass goggles pushed up on his forehead. */
function goggles() {
  const f = new Forge(), ring = () => new THREE.TorusGeometry(0.075, 0.022, 8, 20); for (const s of [-1, 1]) f.add(ring(), GILT, s * 0.085, 0, 0).ball(0.07, '#2f8fb0', s * 0.085, 0, -0.01, { sz: 0.4, glow: 0.4 }); f.box(0.05, 0.03, 0.03, BRASS, 0, -0.015, 0).add(new THREE.TorusGeometry(0.185, 0.02, 6, 40).scale(1, 1, 1.7), '#5a3018', 0, 0, -0.208, { rx: Math.PI / 2 });
  const g = new THREE.Group(), m = f.mesh(); g.add(m); g.name = 'goggles'; return g;
}

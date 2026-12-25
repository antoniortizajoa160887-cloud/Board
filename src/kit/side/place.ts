/** A level seen from the side as a place: land, far hills, water, plants, and everything that stands, hangs, swings or burns there. */
import * as THREE from 'three';
import { texture } from '../../engine/assets';
import { Creature } from '../creature';
import { Land, type Lamp } from '../land';
import type { Lights } from '../lights';
import type { Swarm } from '../swarm';
import { pickThing, Things, Vista, wind } from '../vista';
import { makeRng } from '../../rules/rng';
import { AIR, BONUS, CRATE, liftX, liftY, LOOSE, PLANK, ROCK, SPENT, type Grid } from '../../rules/tiles';
import { JET_ALL, JET_ON, JET_TALL, jetPhase, type Level } from '../../rules/zip';
import { pearlSkin } from '../../games/pearl-diver/sea';
import { arrowSwarm, BLOCK, blockSwarm, boardSwarm, floater, hangingStone, Lantern, nozzle, Shell, Spring, thornSwarm, wire } from './things';
import { SHINE, type WorldLook } from './look';
import { Forge } from '../forge';

/** What a place is built from, and what it needs to know of the run on it. */
export type Site = Pick<Level, 'grid' | 'props' | 'ropes' | 'lifts' | 'deep'>;
export interface Ride { grid: Grid; level: Site; crumbs: readonly { x: number; y: number; t: number }[]; props: Float32Array; hero: { x: number }; state: string; time: number }

/** Ground that runs flat for a while: from tile x0 to x1, its surface at y. */
interface Flat { x0: number; x1: number; y: number }
function flats(grid: Grid): Flat[] {
  const out: Flat[] = [], ok = (x: number, y: number) => grid.at(x, y - 1) === ROCK && grid.at(x, y) === AIR;
  for (let y = 1; y < grid.h; y++) for (let x = 0; x < grid.w; x++) { if (!ok(x, y)) continue; const x0 = x; while (x < grid.w && ok(x, y)) x++; out.push({ x0, x1: x, y }); }
  return out;
}
/** Free height over a piece of ground. */
const room = (grid: Grid, x: number, y: number, half: number) => { let r = 0; const a = Math.floor(x - half), b = Math.floor(x + half); for (; r < 7; r++) for (let c = a; c <= b; c++) if (y + r < grid.h && grid.at(c, y + r) !== AIR) return r; return 99; };
const smooth = (list: ArrayLike<number>, r: number) => { const n = list.length, out = new Float32Array(n); let s = 0, c = 0; for (let i = 0; i < Math.min(r, n); i++) { s += list[i]; c++; } for (let i = 0; i < n; i++) { if (i + r < n) { s += list[i + r]; c++; } if (i - r - 1 >= 0) { s -= list[i - r - 1]; c--; } out[i] = s / c; } return out; };

export class Place extends THREE.Group {
  readonly vista: Vista; readonly land: Land; readonly lifts: { o: THREE.Object3D; turtle: Creature | null }[] = [];
  /** Height of the ground's skin over the physical surface. */
  readonly skin: number;
  private readonly blocks: Swarm; private readonly boards: Swarm; private readonly arrows: Swarm; private readonly props: (Spring | Lantern | Shell | THREE.Mesh | null)[] = []; private readonly hops = new Map<number, number>();
  /** Blocks that were hit a moment ago. */
  private readonly nudged: { x: number; y: number; t: number }[] = [];
  private time = 0; private readonly tint = new THREE.Color();

  private constructor(readonly level: Site, readonly look: WorldLook, land: Land, vista: Vista, plants: THREE.Object3D[], ground: THREE.Texture, turtles: Creature[]) {
    super(); this.land = land; this.vista = vista; this.skin = (look.land.trim.thick ?? 0.07) * 0.8; this.add(vista, land, ...plants);
    this.add(this.blocks = blockSwarm(look), this.boards = boardSwarm(look), this.arrows = arrowSwarm());
    const spikes = level.props.filter(p => p.kind === 'spike'); if (spikes.length) { const s = thornSwarm(look, spikes.length); s.begin(); for (const p of spikes) s.put(0, p.x, p.y + this.skin * 0.5, 0.1); s.done(); this.add(s); }
    const pearl = pearlSkin();
    for (const p of level.props) {
      let o: Spring | Lantern | Shell | THREE.Mesh | null = null;
      if (p.kind === 'spring') o = new Spring(look); else if (p.kind === 'lantern') o = new Lantern(look); else if (p.kind === 'goal') o = new Shell(pearl); else if (p.kind === 'jet') o = nozzle(); else if (p.kind === 'stone') o = hangingStone(ground, look.land.tint);
      else if (p.kind === 'boost') o = new Forge().box(1.5, 0.1, 1.5, '#17256e', 0, 0, 0, 0.05).box(1.4, 0.05, 1.36, look.accent, 0, 0.08, 0, 0.03, { glow: 0.5 }).box(1.26, 0.05, 1.22, '#0f1a55', 0, 0.1, 0, 0.03).mesh();
      if (o) { o.position.set(p.x, p.y + (p.kind === 'stone' ? 0.25 : this.skin), p.kind === 'goal' ? -0.55 : 0); this.add(o); } this.props.push(o);
    }
    for (const r of level.ropes) this.add(wire(r, (x, y) => { let q = Math.floor(y); while (q > 0 && level.grid.at(Math.floor(x), q - 1) !== ROCK) q--; return q; }, look));
    level.lifts.forEach((_, i) => { const turtle = turtles[i] ?? null, o = turtle ?? floater(look, ground); this.lifts.push({ o, turtle }); this.add(o); });
  }

  /** `seed` decides where the plants stand. */
  static async make(level: Site, look: WorldLook, seed: number) {
    const { grid } = level, rng = makeRng(seed), things = new Things();
    const [ground, , turtles] = await Promise.all([texture(`${look.ground}.webp`, { repeat: true }), things.load([...look.behind, ...look.before, ...look.vista.ridges.flatMap(r => r.things)].map(t => t[0])), look.lift === 'turtle' ? Promise.all(level.lifts.map(() => Creature.make('turtle', 2.9))) : Promise.resolve([])]);
    // Plants and ruins behind the path, tufts before it. What shines there lights the ground around.
    const plants: THREE.Object3D[] = [], lamps: Lamp[] = [], up = look.land.trim.thick ?? 0.07, taken = level.props.filter(p => p.kind !== 'stone'), { behind, before, every } = look;
    const free = (x: number, y: number, d: number) => !taken.some(p => Math.abs(p.x - x) < d && Math.abs(p.y - y) < 2);
    for (const f of flats(grid)) {
      const long = f.x1 - f.x0;
      for (let x = f.x0 + 0.4 + rng() * every * 0.8; x < f.x1 - 0.4; x += every * (0.55 + rng() * 0.9)) {
        const [name, tall, , sink = 0.05, sway = 0] = pickThing(behind, rng), h = tall * (0.86 + rng() * 0.3), w = things.wide(name, h);
        if (w > long * 1.4 || room(grid, x, f.y, w * 0.3) < h * 0.8 || !free(x, f.y, name in SHINE ? 0.8 : 1.5)) continue;
        const m = things.mesh(name, h, { sway, mirror: rng() < 0.5 && name !== 'neon-arrow' }); m.position.set(x, f.y + up - sink * h, -1.15 - rng() * 0.7); plants.push(m);
        if (name in SHINE) lamps.push({ x, y: f.y + h * 0.4, color: SHINE[name][0], r: SHINE[name][1], k: 0.55 });
      }
      if (before.length) for (let x = f.x0 + 0.5 + rng() * 3; x < f.x1 - 0.5; x += 2.6 + rng() * 5) {
        const [name, tall, , sink = 0.1, sway = 0] = pickThing(before, rng), h = tall * (0.85 + rng() * 0.4); if (!free(x, f.y, 1.3)) continue;
        const m = things.mesh(name, h, { sway, mirror: rng() < 0.5 }); m.position.set(x, f.y + up - sink * h, 1.14); m.renderOrder = 3; plants.push(m);
      }
    }
    for (const p of level.props) if (p.kind === 'jet') lamps.push({ x: p.x, y: p.y, color: '#ff8a3a', r: 2.4, k: 0.4 }); else if (p.kind === 'goal') lamps.push({ x: p.x, y: p.y + 1, color: '#ffd27a', r: 4, k: 0.5 });
    const land = new Land(grid, { ...look.land, ground }, lamps), low = smooth(level.deep, 10), at = (x: number) => low[Math.max(0, Math.min(grid.w - 1, Math.round(x)))];
    const vista = await Vista.make(look.vista, ground, things, rng, { wide: grid.w, level: x => at(x) + 1.1, ground: x => at(x) + 3.2 }, land.shade);
    return new Place(level, look, land, vista, plants, ground, turtles);
  }

  /** Height of the water at x. */
  sea(x: number) { return this.level.deep[Math.max(0, Math.min(this.level.grid.w - 1, Math.round(x)))] + 1.1; }
  nudge(x: number, y: number) { this.nudged.push({ x: Math.floor(x), y: Math.floor(y), t: 0 }); }
  hop(i: number) { this.hops.set(i, 0); }

  /** `x0`–`x1` = what the picture shows. */
  tick(run: Ride, dt: number, x0: number, x1: number, y0: number, y1: number, lights: Lights) {
    const t = (this.time += dt), { grid, level } = run, { blocks, boards, arrows, look } = this; wind.value += dt;
    for (let i = this.nudged.length - 1; i >= 0; i--) if ((this.nudged[i].t += dt) > 0.25) this.nudged.splice(i, 1);
    const a = Math.max(0, Math.floor(x0)), b = Math.min(grid.w - 1, Math.ceil(x1)), c = Math.max(0, Math.floor(y0)), d = Math.min(grid.h - 1, Math.ceil(y1)), pulse = 0.12 + 0.1 * Math.sin(t * 4);
    blocks.begin(); boards.begin();
    for (let y = c; y <= d; y++) for (let x = a; x <= b; x++) {
      const k = grid.at(x, y); if (k !== CRATE && k !== BONUS && k !== SPENT && k !== PLANK && k !== LOOSE) continue;
      if (k === PLANK || k === LOOSE) { const w = k === LOOSE ? run.crumbs.find(q => q.x === x && q.y === y) : undefined; boards.put(k === LOOSE ? 1 : 0, x + 0.5 + (w ? Math.sin(t * 60 + x) * 0.03 : 0), y + 1 + (w ? Math.sin(t * 47 + x * 2) * 0.03 - 0.03 : 0), -0.1, { rz: w ? Math.sin(t * 40 + x) * 0.03 : 0 }); continue; }
      const hit = this.nudged.find(q => q.x === x && q.y === y), up = hit ? Math.sin((hit.t / 0.25) * Math.PI) * 0.28 : 0; blocks.put(k === CRATE ? BLOCK.crate : k === BONUS ? BLOCK.bonus : BLOCK.spent, x + 0.5, y + 0.5 + up, -0.12, { glow: k === BONUS ? pulse : 0 });
      if (k === BONUS) lights.dot(x + 0.5, y + 0.5 + up, 0.6, 1.9, '#ffcf5a', 0.16 + pulse * 0.5);
    }
    // Loose boards on their way down.
    for (const w of run.crumbs) if (w.t >= 0.5 && w.t < 1.5) { const f = w.t - 0.5; boards.put(1, w.x + 0.5, w.y + 0.97 - f * f * 22, -0.1, { rz: f * (w.x % 2 ? 2 : -2.4), rx: f * 1.6 }); }
    blocks.done(); boards.done(); arrows.begin();
    level.props.forEach((p, i) => {
      const o = this.props[i]; if (!o || p.x < x0 - 3 || p.x > x1 + 3) { if (o) o.visible = false; return; } o.visible = true; const v = run.props[i];
      if (o instanceof Spring) { const h = this.hops.get(i); if (h === undefined) return; const n = h + dt; this.hops.set(i, n); o.press(n > 0.9 ? 0 : Math.exp(-n * 5.5) * Math.cos(n * 26 - 0.9) * 1.4); if (n > 0.9) this.hops.delete(i); }
      else if (o instanceof Lantern) { o.tick(t, v); if (v) { lights.dot(p.x + o.lamp.x, p.y + o.lamp.y, 0.1, 3.4, '#ffb347', 0.5 + 0.05 * Math.sin(t * 9)); lights.dot(p.x + o.lamp.x, p.y + o.lamp.y, 0.12, 1, '#fff2c8', 0.8); } }
      else if (o instanceof Shell) { const near = Math.max(0, 1 - Math.max(0, p.x - run.hero.x - 1.5) / 3.5), k = run.state === 'won' ? 1 : near * 0.45; o.open(k); lights.dot(p.x, p.y + 1.3, -1.1, 4 + k * 3.4, '#ffbf52', 0.34 + k * 0.3); lights.dot(p.x, p.y + 0.95 + k * 0.5, 0.3, 1.5, '#ffe6b0', 0.16 + k * 0.2); if (k > 0.1) for (let r = 0; r < 6; r++) lights.flame(p.x + Math.cos(t * 0.5 + r * 1.05) * 1.3, p.y + 1.5 + Math.sin(t * 0.5 + r * 1.05) * 1.3, -0.3, 1.2 * k, t * 0.5 + r * 1.05 - Math.PI / 2, '#ffe6a0', 0.5 * k, 2.6); }
      else if (p.kind === 'stone') { o.visible = v >= 0 && v < 40; const f = v >= 1 ? v - 1 : 0, shake = v > 0 && v < 1 ? 0.05 : 0; o.position.set(p.x + Math.sin(t * 60) * shake, p.y + 0.25 - f, 0); }
      else if (p.kind === 'jet') {
        const at = jetPhase(p, run.time), on = at < JET_ON, soon = at > JET_ALL - 0.45, z = 0.3, y = p.y + 0.4 + this.skin;
        if (on) { const k = Math.min(1, at / 0.12, (JET_ON - at) / 0.12), tall = JET_TALL * k; for (let q = 0; q < 7; q++) { const f = q / 6, w = Math.sin(t * 31 + q * 1.9) * 0.06 * (0.4 + f); lights.flame(p.x + w, y + f * tall * 0.74, z, 0.95 - f * 0.42, w * 2, q < 2 ? '#ffd873' : q < 5 ? '#ff9130' : '#ff4a24', 0.85, 1.5); } lights.dot(p.x, y + tall * 0.4, z, 3.6, '#ff7a2a', 0.34 * k); }
        else { lights.flame(p.x, y + 0.1, z, soon ? 0.5 : 0.24, 0, soon ? '#ffb04a' : '#5fb8ff', soon ? 0.9 : 0.6, 1.4); }
      } else if (p.kind === 'boost') { this.tint.set(look.accent); for (let q = 0; q < 3; q++) { const s = (t * 2.2 + q) % 3, f = s / 3; arrows.put(0, p.x - 0.72 + f * 1.5, p.y + 0.55 + this.skin, 0.1, { s: 0.75 * Math.sin(Math.PI * f) + 0.02, color: this.tint, glow: 0.5 }); } lights.dot(p.x, p.y + 0.4, 0.4, 2.4, look.accent, 0.3); }
    });
    arrows.done();
    level.lifts.forEach((l, i) => {
      const { o, turtle } = this.lifts[i], x = liftX(l, run.time), y = liftY(l, run.time); o.visible = x > x0 - 3 && x < x1 + 3; if (!o.visible) return;
      o.position.set(x, y - (turtle ? 0.45 : 0), -0.15);
      if (turtle) { const back = liftX(l, run.time + 0.05) - x; turtle.rotation.y += ((back >= -0.001 ? 1 : -1) * 1.25 - turtle.rotation.y) * Math.min(1, dt * 5); turtle.rotation.z = Math.sin(t * 1.4 + i) * 0.03; turtle.tick(dt, 1.2); }
      else { o.rotation.z = Math.sin(t * 1.1 + i) * 0.012; if (look.lift === 'disc') lights.dot(x, y - 0.55, 0.2, 2.6, '#ff4fc4', 0.3 + 0.08 * Math.sin(t * 8)); else if (look.lift === 'crystal') lights.dot(x, y - 0.8, 0.2, 3, '#7a8bff', 0.32); }
    });
  }
}

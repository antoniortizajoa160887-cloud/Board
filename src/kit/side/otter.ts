/** Zip seen from the side. The rules say where he is; here he turns, leans, stretches, rolls over, and lands on his own feet. */
import * as THREE from 'three';
import type { Scope } from '../../engine/clock';
import { Actor } from '../actor';
import { glass } from '../globe';
import type { Lights } from '../lights';

/** How tall he is, in tiles. */
const SIZE = 1.56;
const damp = (dt: number, k: number) => 1 - Math.exp(-dt * k);

/** One moment of him: `slope` = the ground under his feet, `frozen` = his move is one still picture of a leap (which lifts its own feet), `bubble` = how big the bubble round him is. */
export interface Stance { x: number; y: number; dir: number; yaw: number; lean: number; slope?: number; frozen: boolean; show: boolean; bubble: number }

export class Otter extends THREE.Group {
  /** A push that makes him taller (or flatter, below 0), and a roll still to do: 2π is one forwards. */
  stretch = 0; spin = 0;
  readonly feet: THREE.Object3D[];
  private readonly body = new THREE.Group(); private readonly shell: THREE.Mesh; private readonly rest: number; private readonly p = new THREE.Vector3();
  private yaw = 1.2; private lean = 0; private tall = 1; private drop = 0; private round = 0; private time = 0;

  constructor(readonly hero: Actor) {
    super(); hero.scale.setScalar(SIZE / 1.3); this.body.add(hero);
    // He is dark, and the worlds are bright: his own colours shine a little by themselves.
    hero.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (!m?.map) return; const own = m.clone(); own.emissive.set('#ffffff'); own.emissiveMap = m.map; own.emissiveIntensity = 0.28; (o as THREE.Mesh).material = own; });
    this.feet = ['LeftFoot', 'RightFoot'].map(n => hero.getObjectByName(n)!); hero.updateMatrixWorld(true); this.rest = Math.min(...this.feet.map(f => f.getWorldPosition(this.p).y));
    this.shell = new THREE.Mesh(new THREE.SphereGeometry(0.92, 32, 24), glass('#1d5f9c', 1.3)); this.shell.visible = false; this.add(this.body, this.shell);
  }
  static async make(scope: Scope) { return new Otter(await Actor.make(scope, 'zip')); }

  /** Back to the beginning: he stands and looks at the player. */
  calm() { this.yaw = 0.5; this.stretch = this.spin = this.lean = this.drop = 0; this.hero.settle('idle'); }
  /** How much of the bubble is there, 0 to 1. */
  get bubble() { return this.round; }

  /** Fire under his shoes, `k` strong. With a direction it blows out behind him instead of down. */
  jets(lights: Lights, k: number, dir = 0) {
    const turn = dir ? (dir * Math.PI) / 2 : Math.PI + this.lean, dx = -dir * 0.32, dy = dir ? 0 : 1, p = this.p;
    for (const f of this.feet) {
      f.getWorldPosition(p); lights.flame(p.x + dx, p.y - dy * 0.36, p.z + 0.12, 0.6 * k * (0.85 + Math.random() * 0.3), turn, '#ff9a3a', 0.95, 1.7);
      lights.flame(p.x + dx * 0.6, p.y - dy * 0.2, p.z + 0.14, 0.34 * k, turn, '#fff0b8', 0.95, 1.5); lights.dot(p.x, p.y - 0.1, p.z, 1.3 * k, '#ff7a2a', 0.4);
    }
  }

  stand(dt: number, s: Stance) {
    const { hero, body, shell, p } = this, t = (this.time += dt);
    this.yaw += (s.yaw - this.yaw) * damp(dt, 15); this.lean += (s.lean - this.lean) * damp(dt, 14); if (this.spin) this.spin -= Math.sign(this.spin) * Math.min(Math.abs(this.spin), dt * 17);
    this.stretch += (0 - this.stretch) * damp(dt, 9); this.tall += (1 + this.stretch - this.tall) * damp(dt, 26); const tall = this.tall, thin = 1 / Math.sqrt(tall), roll = s.dir * -this.spin;
    body.position.set(s.x, s.y, 0); body.scale.set(thin, tall, thin); body.rotation.set(0, 0, this.lean + (s.slope ?? 0) + roll); body.visible = s.show;
    // He rolls round his middle, not round his feet.
    if (this.spin) { body.position.x += Math.sin(roll) * 0.62; body.position.y += 0.62 * (1 - Math.cos(roll)); }
    hero.rotation.y = this.yaw; hero.updateMatrixWorld(true);
    // The leap lifts its own feet; how high he is, the rules decide.
    const low = Math.min(...this.feet.map(f => hero.worldToLocal(f.getWorldPosition(p)).y)) - this.rest / hero.scale.y; this.drop += ((s.frozen ? low * hero.scale.y : 0) - this.drop) * damp(dt, 24); hero.position.y = -this.drop;
    this.round += (s.bubble - this.round) * damp(dt, 14); shell.visible = this.round > 0.03;
    if (shell.visible) { const w = 1 + Math.sin(t * 5) * 0.02; shell.position.set(s.x, s.y + 0.64, 0); shell.scale.set(this.round * w, this.round / w, this.round); }
  }
}

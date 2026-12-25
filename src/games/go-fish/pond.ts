/** The pond in the middle of the table: water, fish, lily leaves, and cards that float face down. */
import * as THREE from 'three';
import type { Scope } from '../../engine/clock';
import { CardMesh, CARD_H, CARD_T, CARD_W } from '../../kit/cards';
import { canvas, rounded } from '../../kit/paint';
import { ellipse, goldMetal, sweep } from '../../kit/shapes';
import { Koi, lily, Water } from '../../kit/water';
import type { Card } from '../../rules/cards';

interface Afloat { m: CardMesh; x: number; z: number; turn: number; phase: number }

const at = new THREE.Object3D();
/** Soft shadows below the floating cards. */
function shades() {
  const [cv, g] = canvas(80, 104);
  g.fillStyle = 'rgba(2,14,40,.1)';
  for (let k = 0; k < 9; k++) { rounded(g, 2 + k * 1.5, 2 + k * 1.5, 76 - k * 3, 100 - k * 3, 14); g.fill(); }
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(CARD_W, CARD_H), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }), 52);
  m.frustumCulled = false; m.count = 0; m.userData.plain = true;
  return m;
}


export class Pond extends THREE.Group {
  readonly cards: Afloat[] = [];
  private water: Water | null = null;
  private fish: Koi[] = [];
  private leaves: THREE.Group[] = [];
  private readonly shades = shades();
  private t = 0;
  rx = 1; rz = 1; scale1 = 0.44;
  /** Lights the cards up while the player may take one. */
  private glow = 0;

  constructor(scope: Scope) {
    super();
    scope.frame(dt => this.flow(dt), true);
  }

  /** Digs the pond again for another size. */
  dig(rx: number, rz: number, x: number, z: number, scale: number) {
    this.position.set(x, 0, z);
    if (this.water && rx === this.rx && rz === this.rz) return;
    for (const o of [...this.children]) if (!this.cards.some(c => c.m === o)) this.remove(o);
    const kx = rx / this.rx, kz = rz / this.rz;
    for (const c of this.cards) { c.x *= kx; c.z *= kz; c.m.scale.setScalar(scale); }
    this.rx = rx; this.rz = rz; this.scale1 = scale;
    this.water = new Water(rx, rz, { scale: 1.5 });
    this.water.position.y = 0.006;
    const rim = new THREE.Mesh(sweep(ellipse(rx, rz, 80), [[-0.015, 0.004], [-0.01, 0.05], [0.035, 0.066], [0.08, 0.05], [0.09, 0.0]]), goldMetal());
    rim.receiveShadow = rim.castShadow = true;
    this.fish = [
      new Koi({ rx: rx * 0.84, rz: rz * 0.8, size: 0.64, speed: 0.34, seed: 1.3, colors: ['#ff8a3c', '#fff3e2'] }),
      new Koi({ rx: rx * 0.84, rz: rz * 0.8, size: 0.56, speed: 0.42, seed: 3.9, colors: ['#fff1e0', '#ff5b3a'] }),
      new Koi({ rx: rx * 0.8, rz: rz * 0.76, size: 0.48, speed: 0.5, seed: 7.1, colors: ['#ffd25e', '#ff8f3a'] }),
    ];
    for (const f of this.fish) f.position.y = 0.01;
    this.leaves = [[2.45, 0.2, true], [2.9, 0.14, false], [-0.62, 0.18, false], [-0.3, 0.12, true]].map(([a, r, flower], i) => {
      const l = lily(r as number, i * 1.9, flower as boolean), k = 0.99 - (r as number) / Math.min(rx, rz);
      l.position.set(Math.cos(a as number) * rx * k, 0.022, -Math.sin(a as number) * rz * k);
      return l;
    });
    this.add(this.water, rim, this.shades, ...this.fish, ...this.leaves);
  }

  /** Where the k-th of n cards floats: spread evenly, a little out of order. */
  spot(k: number, n: number, rand: () => number) {
    const r = Math.sqrt((k + 0.5) / n) * 0.84, a = k * 2.39996, j = () => (rand() - 0.5) * 0.12;
    return { x: (Math.cos(a) * r + j()) * (this.rx - 0.08), z: (Math.sin(a) * r + j()) * (this.rz - 0.1), turn: rand() * Math.PI * 2 };
  }

  float(m: CardMesh, x: number, z: number, turn: number) {
    this.attach(m);
    m.scale.setScalar(this.scale1);
    this.cards.push({ m, x, z, turn, phase: this.cards.length * 1.7 });
    this.water?.ring(x, z, 0.7);
  }

  /** Takes a card out of the water; it is then a child of `to`. */
  take(m: CardMesh, to: THREE.Object3D) {
    const i = this.cards.findIndex(c => c.m === m);
    if (i < 0) return;
    const c = this.cards.splice(i, 1)[0];
    m.light(0);
    to.attach(m);
    for (const p of [1, 0.6]) this.water?.ring(c.x, c.z, p);
  }

  light(on: boolean) { this.glow = on ? 1 : 0; if (!on) for (const c of this.cards) c.m.light(0); }

  /** The floating card nearest to a place on the table. */
  near(x: number, z: number): CardMesh | null {
    let best: CardMesh | null = null, far = 0.5;
    for (const c of this.cards) { const d = Math.hypot(c.m.position.x + this.position.x - x, c.m.position.z + this.position.z - z); if (d < far) { far = d; best = c.m; } }
    return best;
  }
  inside(x: number, z: number) { return Math.hypot((x - this.position.x) / this.rx, (z - this.position.z) / this.rz) < 1.06; }
  find(c: Card) { return this.cards.find(o => o.m.tag === c)?.m; }
  drip(x: number, z: number) { this.water?.ring(x - this.position.x, z - this.position.z, 1); }

  private flow(dt: number) {
    if (!this.visible || !this.water) return;
    this.t += dt / 1000;
    this.water.flow(dt);
    for (const f of this.fish) f.swim(dt);
    this.leaves.forEach((l, i) => { l.position.y = 0.022 + 0.004 * Math.sin(this.t * 1.2 + i); l.rotation.z = 0.02 * Math.sin(this.t + i * 2); });
    this.cards.forEach((c, i) => {
      const s = this.t * 0.8 + c.phase;
      c.m.position.set(c.x + 0.018 * Math.sin(s * 0.6), 0.03 + CARD_T * i * 0.35 + 0.007 * Math.sin(s * 1.5), c.z + 0.016 * Math.cos(s * 0.5));
      c.m.rotation.set(0.035 * Math.sin(s * 1.1), c.turn + 0.05 * Math.sin(s * 0.35), 0.035 * Math.cos(s * 1.3));
      // Its shadow falls on the ground of the pond, a little to the side.
      at.position.set(c.x - 0.075 - 0.01 * Math.sin(s * 1.5), 0.0075, c.z + 0.07); at.rotation.set(-Math.PI / 2, 0, c.m.rotation.y); at.scale.setScalar(this.scale1 * 1.12); at.updateMatrix();
      this.shades.setMatrixAt(i, at.matrix);
      if (this.glow) c.m.light(0.35 + 0.3 * Math.max(0, Math.sin(this.t * 3 - i * 0.7)), '#b8fbff');
    });
    this.shades.count = this.cards.length;
    this.shades.instanceMatrix.needsUpdate = true;
  }
}

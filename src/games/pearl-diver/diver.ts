/** A diver: stands on a jetty, jumps in, swims after the pearls with a net, and climbs out again. */
import * as THREE from 'three';
import { model, type CharacterId } from '../../engine/assets';
import { easeIn, easeInOut, easeOut, linear, type Scope } from '../../engine/clock';
import { Actor } from '../../kit/actor';
import { paint } from '../../kit/paint';
import { DECK, pearlSkin, type Sea } from './sea';

const TALL: Record<CharacterId, number> = { ollie: 1.6, moe: 1.6, coral: 1.4, zip: 1.3, pip: 1.2 };
const up = new THREE.Vector3(), front = new THREE.Vector3(), side = new THREE.Vector3(), basis = new THREE.Matrix4(), want = new THREE.Quaternion();
const spot = new THREE.Matrix4(), none = new THREE.Quaternion(), size = new THREE.Vector3();

/** Places around a middle, nearest first: the pearls in the net lie as close as they can. */
const HEAP = (() => {
  const list: THREE.Vector3[] = [];
  for (let x = -5; x <= 5; x++) for (let y = -5; y <= 5; y++) for (let z = -5; z <= 5; z++) if ((x + y + z) % 2 === 0) list.push(new THREE.Vector3(x, y, z).multiplyScalar(Math.SQRT2));
  const mid = new THREE.Vector3(0.31, 0.17, 0.44);
  return list.map(p => p.sub(mid)).sort((a, b) => a.lengthSq() - b.lengthSq()).slice(0, 130);
})();

/** A round net that grows with what is in it. */
class Net extends THREE.Group {
  private readonly pearls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), pearlSkin(), HEAP.length);
  private readonly rope: THREE.Mesh;
  private n = 0;
  private big = 0.001;
  constructor() {
    super();
    const map = paint(256, 256, (g, w) => {
      g.clearRect(0, 0, w, w); g.lineWidth = 15;
      for (const [c, d] of [['rgba(120,70,20,.9)', 4], ['#ffd98a', 0]] as const) { g.strokeStyle = c; for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(k * w - 20 + d, -20); g.lineTo((k + 1) * w + 20 + d, w + 20); g.moveTo((k + 1) * w + 20 + d, -20); g.lineTo(k * w - 20 + d, w + 20); g.stroke(); } }
    }, { repeat: true });
    map.repeat.set(9, 5);
    this.rope = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, toneMapped: false }));
    this.pearls.frustumCulled = false; this.pearls.count = 0;
    HEAP.forEach((p, i) => this.pearls.setMatrixAt(i, spot.compose(p.clone().multiplyScalar(0.043), none, size.setScalar(0.043))));
    this.add(this.pearls, this.rope);
    this.count = 0;
  }
  get count() { return this.n; }
  set count(n: number) { this.n = n; this.pearls.count = Math.min(HEAP.length, n); }
  tick(dt: number) {
    const r = this.n ? HEAP[Math.min(HEAP.length, this.n) - 1].length() * 0.043 + 0.058 : 0.07;
    this.big += (r - this.big) * Math.min(1, dt * 12);
    this.rope.scale.setScalar(this.big);
  }
}

export class Diver {
  readonly body = new THREE.Group();
  readonly net = new Net();
  /** How far down the string of pearls. */
  n = 0;
  private readonly heading = new THREE.Vector3(0, 1, 0);
  private turned = 0;
  private wet = false;
  private floats = false;
  private t = Math.random() * 6;
  private readonly base = new THREE.Vector3();
  readonly tall: number;

  private constructor(private readonly scope: Scope, private readonly sea: Sea, readonly who: CharacterId, readonly side: 1 | -1, readonly actor: Actor) {
    const s = who === 'zip' ? 0.66 : who === 'pip' ? 0.68 : 0.6;
    this.tall = TALL[who] * s;
    actor.scale.setScalar(s); actor.position.y = -this.tall / 2;
    this.body.add(actor);
    this.home();
    this.net.visible = false;
    scope.frame(ms => this.tick(Math.min(0.1, ms / 1000)), true);
  }
  static async make(scope: Scope, sea: Sea, who: CharacterId, side: 1 | -1) {
    const [actor, zip] = await Promise.all([Actor.make(scope, who), model('zip')]);
    for (const c of zip.clips) if (c.name === 'run' || c.name === 'jump') actor.learn(c);
    const d = new Diver(scope, sea, who, side, actor);
    sea.add(d.body, d.net);
    return d;
  }
  drop() { this.body.removeFromParent(); this.net.removeFromParent(); }

  /** Dry, on the own jetty. */
  home() { this.wet = this.floats = false; this.base.set(this.side * this.sea.stand, DECK + this.tall / 2, 0); this.face(0, 1, -this.side * 0.3, true); this.actor.settle('idle'); this.n = 0; }

  /** Head towards (x, y); `turned` = how far the belly turns away from the viewer. */
  private face(x: number, y: number, turned: number, now = false) {
    this.heading.set(x, y, 0).normalize(); this.turned = turned;
    if (now) this.body.quaternion.copy(this.aim());
  }
  private aim() {
    up.copy(this.heading);
    // The belly points down when somebody swims level, and to the viewer when upright.
    const flat = up.x >= 0 ? 1 : -1;
    side.set(up.y * flat, -up.x * flat, 0);
    if (up.y > 0.8) side.set(1, 0, 0);
    front.copy(side).multiplyScalar(this.turned).add(new THREE.Vector3(0, 0, Math.sqrt(Math.max(0, 1 - this.turned ** 2))));
    front.addScaledVector(up, -front.dot(up)).normalize();
    side.crossVectors(up, front);
    return want.setFromRotationMatrix(basis.makeBasis(side, up, front));
  }

  private tick(dt: number) {
    this.t += dt;
    this.body.quaternion.slerp(this.aim(), Math.min(1, dt * 9));
    this.body.position.copy(this.base);
    if (this.floats) { this.body.position.y += 0.045 * Math.sin(this.t * 2.1); this.body.position.x += 0.02 * Math.sin(this.t * 1.3); }
    if (!this.net.visible) return;
    this.net.tick(dt);
    // The net hangs behind a swimmer and beside somebody who floats.
    const b = this.body.position, to = !this.wet ? front.set(b.x + this.side * 0.3, b.y - 0.12, 0.3) : this.floats ? front.set(b.x + 0.36, b.y - 0.2, 0.22) : front.copy(b).addScaledVector(this.heading, -0.5).setZ(0.2);
    this.net.position.lerp(to, Math.min(1, dt * 8));
  }

  private splash() { this.sea.bubble(this.base.x, -0.15, 14, 0.3); }

  /** Jumps from the jetty and floats above the first pearl. */
  async jump(sound: (name: 'jump' | 'splash') => void) {
    const from = this.base.clone(), to = this.sea.at(0);
    this.actor.play('jump', { fade: 0.12 }); sound('jump');
    await this.scope.wait(160);
    let in1 = false;
    await this.scope.tween(620, k => {
      this.base.set(from.x + (0 - from.x) * k, from.y + 1.5 * k - 2.6 * k * k, 0);
      if (k > 0.45) this.face(-this.side * 0.25, -1, 0.8);
      if (!in1 && this.base.y < 0) { in1 = true; this.splash(); sound('splash'); }
    }, linear);
    this.wet = true; this.net.visible = true; this.net.count = 0; this.net.position.copy(this.base);
    const mid = this.base.clone();
    await this.scope.tween(420, k => this.base.lerpVectors(mid, to, k), easeOut);
    this.rest(); this.n = 0;
  }
  /** Floats upright and waits. */
  rest() { this.floats = true; this.face(0.16, 1, -0.22); this.actor.play('run', { hold: true, speed: 0.42, fade: 0.35 }); }

  /** Swims to pearl number `to`; `each` is called for every pearl on the way. */
  async swim(to: number, ms: number, each: (n: number) => void) {
    this.floats = false; this.actor.play('run', { hold: true, speed: 0.95, fade: 0.15 });
    const from = this.n;
    let got = Math.floor(from);
    await this.scope.tween(ms * (to - from), k => {
      this.n = from + (to - from) * k; this.sea.at(this.n, this.base);
      this.sea.at(this.n + 0.25, up); up.sub(this.base); this.face(up.x, up.y, 0.72);
      while (got < Math.floor(this.n + 1e-4)) each(++got);
    }, linear);
    this.rest();
  }

  /** Back to the surface and onto the jetty. */
  async rise(o: { hurt?: boolean; sound: (name: 'splash') => void; ms: number }) {
    this.floats = false;
    const from = this.base.clone(), deep = -from.y, top = new THREE.Vector3(this.side * 0.12, -0.25, 0);
    this.actor.play(o.hurt ? 'jump' : 'run', { hold: true, speed: o.hurt ? 1.4 : 1.1, fade: 0.12 });
    let last = 0;
    await this.scope.tween(o.ms, k => {
      this.base.lerpVectors(from, top, k); this.base.x += Math.sin(k * Math.PI * 3) * 0.14 * (1 - k);
      this.face(Math.cos(k * Math.PI * 3) * 0.3, 1, 0.35);
      if ((1 - k) * deep < last - 0.35 || !last) { last = (1 - k) * deep || 0.01; this.sea.bubble(this.base.x, this.base.y - 0.4, o.hurt ? 4 : 2, 0.14); }
    }, o.hurt ? easeIn : easeInOut);
    this.splash(); o.sound('splash');
    const a = this.base.clone(), land = this.side * this.sea.stand, high = DECK + this.tall / 2;
    this.wet = false; this.face(0, 1, -this.side * 0.3);
    await this.scope.tween(520, k => { this.base.set(a.x + (land - a.x) * k, a.y + (high - a.y) * k + 1.7 * k * (1 - k), 0); }, linear);
    this.n = 0; this.base.set(land, high, 0); this.actor.settle('idle');
  }
}

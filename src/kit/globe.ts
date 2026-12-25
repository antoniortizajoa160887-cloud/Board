/** Numbered balls: a glass machine that blows them around, one that rises and is shown, a brass rail for the last ones. */
import * as THREE from 'three';
import { loop } from '../engine/audio';
import { easeInOut, easeOut, type Scope } from '../engine/clock';
import { canvas, FONT, type G } from './paint';
import { darkGold, goldMetal, lacquer } from './shapes';

export interface BallLook { color: string; letter?: string }

const COLS = 8, ROWS = 10, CELL = 256;
const UP = new THREE.Vector3(0, 1, 0), ACROSS = new THREE.Vector3(0, 0, 1);
/** Balls that are shown lean back a little: the number faces the camera above the table. */
const FACING = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.44);

/** Paints a ball unrolled: its colour with a white disc in front and one behind. */
function drawBall(g: G, x: number, y: number, w: number, n: number, look: BallLook) {
  const h = w / 2;
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = look.color; g.fillRect(x, y, w, h);
  for (const cx of [x + w / 4, x + (3 * w) / 4]) {
    const cy = y + h / 2, r = h * 0.31;
    g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.arc(cx, cy, r * 1.1, 0, 7); g.fill();
    g.fillStyle = '#fffdf4'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
    g.fillStyle = '#151a33'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (look.letter) {
      g.font = `600 ${r * 0.56}px ${FONT}`; g.fillText(look.letter, cx, cy - r * 0.56);
      g.font = `700 ${r * 1.08}px ${FONT}`; g.fillText(String(n), cx, cy + r * 0.26);
    } else { g.font = `700 ${r * 1.24}px ${FONT}`; g.fillText(String(n), cx, cy + r * 0.07); }
  }
  g.restore();
}

const gloss = () => new THREE.MeshStandardMaterial({ roughness: 0.2, metalness: 0, envMapIntensity: 0.85 });

/** All balls of a game on one picture, shared by the machine and the rail. */
export class BallSet {
  readonly map: THREE.CanvasTexture;
  constructor(readonly count: number, readonly look: (n: number) => BallLook) {
    const [c, g] = canvas(COLS * CELL, (ROWS * CELL) / 2);
    for (let n = 1; n <= count; n++) drawBall(g, ((n - 1) % COLS) * CELL, (Math.floor((n - 1) / COLS) * CELL) / 2, CELL, n, look(n));
    this.map = new THREE.CanvasTexture(c);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 4;
  }
}

/** Many balls drawn at once, each with its own number. */
export class Balls extends THREE.InstancedMesh {
  private readonly cell: THREE.InstancedBufferAttribute;
  private readonly m = new THREE.Matrix4();
  private readonly s = new THREE.Vector3();

  constructor(set: BallSet, many: number, radius: number) {
    const geometry = new THREE.SphereGeometry(radius, 22, 16);
    const cell = new THREE.InstancedBufferAttribute(new Float32Array(many * 2), 2);
    geometry.setAttribute('cell', cell);
    const material = gloss();
    material.map = set.map;
    material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 cell;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = (uv + cell) / vec2(${COLS}., ${ROWS}.);`);
    };
    super(geometry, material, many);
    this.cell = cell;
    this.frustumCulled = false;
    this.castShadow = true;
    for (let i = 0; i < many; i++) this.hide(i);
  }

  /** Which number the ball shows. */
  number(i: number, n: number) {
    this.cell.setXY(i, (n - 1) % COLS, ROWS - 1 - Math.floor((n - 1) / COLS));
    this.cell.needsUpdate = true;
  }
  place(i: number, at: THREE.Vector3, turn: THREE.Quaternion, size = 1) {
    this.setMatrixAt(i, this.m.compose(at, turn, this.s.setScalar(size)));
    this.instanceMatrix.needsUpdate = true;
  }
  hide(i: number) { this.setMatrixAt(i, this.m.makeScale(0, 0, 0)); this.instanceMatrix.needsUpdate = true; }
}

/** The ball that was just drawn, big enough to read from across the room. */
export class BigBall extends THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  private readonly g: G;
  constructor(private readonly set: BallSet, readonly radius: number) {
    super(new THREE.SphereGeometry(radius, 48, 32), gloss());
    const [c, g] = canvas(1024, 512);
    this.g = g;
    this.material.map = new THREE.CanvasTexture(c);
    this.material.map.colorSpace = THREE.SRGBColorSpace;
    this.material.map.anisotropy = 8;
    this.visible = false;
    this.castShadow = true;
  }
  show(n: number, look = this.set.look(n)) {
    drawBall(this.g, 0, 0, 1024, n, look);
    this.material.map!.needsUpdate = true;
    this.visible = true;
  }
}

/** Clear at the front, bright at the rim, like blown glass. */
export function glass(tint = '#dff4ff', rim = 0.75) {
  const m = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.04, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 1.5 });
  m.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      float rimLight = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.6);
      float shine = max(max(outgoingLight.r, outgoingLight.g), outgoingLight.b);
      gl_FragColor.a = clamp(.05 + rimLight * ${rim.toFixed(2)} + smoothstep(.55, 1.4, shine) * .8, 0., 1.);`);
  };
  return m;
}

const lathe = (points: [number, number][], material: THREE.Material, steps = 64) => {
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), steps), material);
  mesh.castShadow = true;
  return mesh;
};

/** The glass machine. Its origin is the middle of the foot, on the table. */
export class Globe extends THREE.Group {
  readonly balls: Balls;
  readonly r: number;
  /** Middle of the glass above the foot, and the top of the neck. */
  readonly middle: number;
  readonly top: number;
  private readonly p: THREE.Vector3[] = [];
  private readonly v: THREE.Vector3[] = [];
  private readonly q: THREE.Quaternion[] = [];
  /** The numbers still inside; the ball drawn at place i is `inside[i]`. */
  private inside: number[] = [];
  private air = 0;
  private wanted = 0;
  private calm = 0;
  private stop: (() => void) | null = null;
  private quiet: ((fade?: number) => void) | null = null;

  constructor(private readonly scope: Scope, private readonly set: BallSet, readonly R = 0.56) {
    super();
    this.r = R * 0.136;
    const foot = R * 0.42;
    this.middle = foot + R * 0.95;
    this.balls = new Balls(set, set.count, this.r);
    this.balls.position.y = this.middle;
    const shell = new THREE.Mesh(new THREE.SphereGeometry(R, 56, 40), glass());
    shell.position.y = this.middle;
    shell.renderOrder = 3;

    // Foot: navy lacquer between gold rings, with a cup that holds the glass.
    const a = Math.asin(0.46), y0 = this.middle - Math.cos(a) * R;
    const stand = lathe([[R * 0.78, 0], [R * 0.8, foot * 0.12], [R * 0.72, foot * 0.24], [R * 0.44, foot * 0.42], [R * 0.4, foot * 0.62], [R * 0.52, y0 - 0.02]], lacquer('#1b2a78', 0.24));
    const base = lathe([[0, 0.001], [R * 0.86, 0.001], [R * 0.86, foot * 0.1], [R * 0.8, foot * 0.16], [R * 0.7, foot * 0.17]], goldMetal());
    const cup = lathe([[R * 0.36, y0 - R * 0.1], [R * 0.47, y0 - R * 0.06], [R * 0.56, y0 + R * 0.05], [R * 0.53, y0 + R * 0.08], [R * 0.45, y0 + R * 0.02]], goldMetal());
    const belt = new THREE.Mesh(new THREE.TorusGeometry(R * 0.42, R * 0.035, 12, 48), goldMetal());
    belt.rotation.x = Math.PI / 2; belt.position.y = foot * 0.54;

    // Neck: a ring on the glass, a clear tube and a gold mouth.
    const w = this.r * 1.32, y1 = this.middle + R * 0.97, y2 = y1 + R * 0.5;
    this.top = y2;
    const collar = lathe([[w * 0.98, y1 - R * 0.02], [w * 1.9, y1 - R * 0.05], [w * 1.72, y1 + R * 0.04], [w * 1.12, y1 + R * 0.09], [w * 0.98, y1 + R * 0.09]], goldMetal(), 40);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(w, w, y2 - y1, 28, 1, true), glass('#e8f8ff', 0.9));
    tube.position.y = (y1 + y2) / 2; tube.renderOrder = 4;
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(w * 1.06, w * 0.16, 12, 36), goldMetal());
    mouth.rotation.x = Math.PI / 2; mouth.position.y = y2;
    this.add(base, stand, belt, cup, this.balls, shell, collar, tube, mouth);

    for (let i = 0; i < set.count; i++) {
      this.p.push(new THREE.Vector3()); this.v.push(new THREE.Vector3()); this.q.push(new THREE.Quaternion());
    }
    this.fill();
    scope.onEnd(() => this.quiet?.(0.1));
  }

  /** All balls back in the glass, lying still. */
  fill() {
    this.inside = Array.from({ length: this.set.count }, (_, i) => i + 1);
    this.inside.forEach((n, i) => {
      this.balls.number(i, n);
      const a = i * 2.39996, d = Math.sqrt(((i * 7) % 15) / 15) * this.R * 0.62;
      this.p[i].set(Math.cos(a) * d, -this.R * 0.62 + Math.floor(i / 15) * this.r * 2.2, Math.sin(a) * d);
      this.v[i].set(0, 0, 0);
      this.q[i].setFromEuler(new THREE.Euler(i * 1.7, i * 2.3, i * 0.9));
    });
    for (let k = 0; k < 170; k++) this.move(1 / 60);
    this.draw();
  }

  /** Air on or off. The balls come to rest by themselves. */
  blow(on: boolean) {
    this.wanted = on ? 1 : 0;
    if (on) this.quiet ??= loop('tumble', 0.32);
    else { this.quiet?.(0.8); this.quiet = null; }
    this.stop ??= this.scope.frame(dt => {
      const s = Math.min(0.05, dt / 1000);
      this.air += (this.wanted - this.air) * Math.min(1, s * 5);
      this.move(s / 2); this.move(s / 2);
      this.draw();
      this.calm = this.wanted || this.v.some((v, i) => i < this.inside.length && v.lengthSq() > 0.004) ? 0 : this.calm + s;
      if (this.calm > 0.5) { this.stop?.(); this.stop = null; }
    });
  }

  /** Takes a number out: returns where it was, in the machine's own space. */
  private take(n: number): THREE.Vector3 {
    const i = this.inside.indexOf(n), last = this.inside.length - 1;
    const at = i < 0 ? new THREE.Vector3(0, 0, 0) : this.p[i].clone();
    if (i >= 0) {
      this.inside[i] = this.inside[last];
      this.balls.number(i, this.inside[i]);
      this.p[i].copy(this.p[last]); this.v[i].copy(this.v[last]); this.q[i].copy(this.q[last]);
      this.inside.pop();
      this.balls.hide(last);
    }
    return at.setY(at.y + this.middle);
  }

  /** Ball `n` is sucked up through the neck, jumps out and comes to `to`, where it turns its number to the player. */
  async draw1(big: BigBall, n: number, to: THREE.Vector3, ms = 900) {
    const from = this.localToWorld(this.take(n)), small = this.r / big.radius;
    const neck = this.localToWorld(new THREE.Vector3(0, this.middle + this.R * 0.9, 0));
    const mouth = this.localToWorld(new THREE.Vector3(0, this.top + this.r, 0));
    big.show(n);
    big.scale.setScalar(small);
    big.quaternion.setFromEuler(new THREE.Euler(2.4, 1.2, 0.4));
    const start = big.quaternion.clone(), mid = new THREE.Vector3();
    await this.scope.tween(ms * 0.3, k => { big.position.lerpVectors(from, neck, k); big.rotateY(0.09); }, easeInOut);
    await this.scope.tween(ms * 0.22, k => { big.position.lerpVectors(neck, mouth, k); big.rotateX(0.12); }, easeOut);
    start.copy(big.quaternion);
    mid.lerpVectors(mouth, to, 0.45).setY(Math.max(mouth.y, to.y) + 0.34);
    await this.scope.tween(ms * 0.48, k => {
      const a = (1 - k) * (1 - k), b = 2 * k * (1 - k), c = k * k;
      big.position.set(mouth.x * a + mid.x * b + to.x * c, mouth.y * a + mid.y * b + to.y * c, mouth.z * a + mid.z * b + to.z * c);
      big.scale.setScalar(small + (1 - small) * k);
      big.quaternion.slerpQuaternions(start, FACING, Math.min(1, k * 1.15));
    }, easeOut);
    big.quaternion.copy(FACING);
  }

  private draw() { for (let i = 0; i < this.inside.length; i++) this.balls.place(i, this.p[i], this.q[i]); }

  private readonly axis = new THREE.Vector3();
  private readonly spin = new THREE.Quaternion();
  private move(dt: number) {
    const { p, v, q, r, R, air } = this, many = this.inside.length, wall = R - r;
    for (let i = 0; i < many; i++) {
      const a = p[i], s = v[i];
      s.y -= 6.5 * dt;
      if (air > 0.02) {
        const d = Math.hypot(a.x, a.z) + 1e-4;
        // A jet in the middle, falling back along the glass, with some swirl and chance.
        s.y += air * (Math.exp(-(d * d) / (0.13 * R * R)) * 27 * (1 - (a.y / R) * 0.35) + 2.2) * dt;
        const out = a.y > R * 0.25 ? 7 : -5;
        s.x += air * ((a.x / d) * out - a.z * 9 + (Math.random() - 0.5) * 34) * dt;
        s.z += air * ((a.z / d) * out + a.x * 9 + (Math.random() - 0.5) * 34) * dt;
      }
      s.multiplyScalar(1 - (0.5 + 1.4 * (1 - air)) * dt);
      a.addScaledVector(s, dt);
      const l = a.length();
      if (l > wall) {
        const f = (a.x * s.x + a.y * s.y + a.z * s.z) / l;
        if (f > 0) s.addScaledVector(a, (-f * 1.45) / l);
        a.multiplyScalar(wall / l);
      }
    }
    const two = 4 * r * r;
    for (let i = 0; i < many; i++) for (let j = i + 1; j < many; j++) {
      const a = p[i], b = p[j], x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, d2 = x * x + y * y + z * z;
      if (d2 >= two || d2 === 0) continue;
      const d = Math.sqrt(d2), push = (2 * r - d) / d / 2;
      a.x -= x * push; a.y -= y * push; a.z -= z * push;
      b.x += x * push; b.y += y * push; b.z += z * push;
      const f = ((v[j].x - v[i].x) * x + (v[j].y - v[i].y) * y + (v[j].z - v[i].z) * z) / d2;
      if (f < 0) {
        const e = f * 0.72;
        v[i].x += x * e; v[i].y += y * e; v[i].z += z * e;
        v[j].x -= x * e; v[j].y -= y * e; v[j].z -= z * e;
      }
    }
    for (let i = 0; i < many; i++) {
      const speed = v[i].length();
      if (speed < 0.03) continue;
      this.axis.crossVectors(UP, v[i]);
      if (this.axis.lengthSq() < 1e-6) this.axis.set(1, 0, 0);
      q[i].premultiply(this.spin.setFromAxisAngle(this.axis.normalize(), (speed * dt) / r / 2));
    }
  }
}

/** Two brass rods where the drawn balls come to rest, the newest at the left. */
export class Rail extends THREE.Group {
  readonly balls: Balls;
  readonly r: number;
  private readonly row: { slot: number; i: number }[] = [];
  private next = 0;

  constructor(private readonly scope: Scope, set: BallSet, readonly slots: number, r = 0.15, private readonly rows = 1) {
    super();
    this.r = r;
    this.balls = new Balls(set, slots * rows + 1, r);
    this.add(this.balls);
    const long = slots * this.step + r * 0.7;
    for (let k = 0; k < rows; k++) {
      const { y, z } = this.spot(0, k);
      for (const side of [-1, 1]) {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.13, r * 0.13, long, 14), goldMetal());
        rod.rotation.z = Math.PI / 2;
        rod.position.set(0, y - r * 0.92, z + side * r * 0.56);
        rod.castShadow = true;
        this.add(rod);
      }
      for (const x of [-long / 2, long / 2]) {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(r * 0.16, y - r * 0.92, r * 1.26), darkGold());
        foot.position.set(x * 0.985, (y - r * 0.92) / 2, z);
        this.add(foot);
        for (const side of [-1, 1]) {
          const knob = new THREE.Mesh(new THREE.SphereGeometry(r * 0.27, 18, 14), goldMetal());
          knob.position.set(x, y - r * 0.92, z + side * r * 0.56);
          knob.castShadow = true;
          this.add(knob);
        }
      }
    }
  }

  private get step() { return this.r * 2.14; }
  /** The middle of a ball on the rail. */
  spot(slot: number, row = 0) {
    return new THREE.Vector3((slot - (this.slots - 1) / 2) * this.step, this.r * 1.3 + (this.rows - 1 - row) * this.r * 1.7, (row - (this.rows - 1) / 2) * this.r * 2.3);
  }

  empty() { this.row.length = 0; this.next = 0; for (let i = 0; i < this.slots * this.rows + 1; i++) this.balls.hide(i); }

  /** The big ball drops onto the rail; the others roll one place on and the last one leaves. */
  async push(big: BigBall, n: number, ms = 380) {
    const many = this.slots + 1, i = this.next++ % many, from = big.position.clone(), to = this.localToWorld(this.spot(0));
    const turn = new THREE.Quaternion(), at = new THREE.Vector3();
    const old = [...this.row];
    this.row.unshift({ slot: 0, i });
    old.forEach(o => { o.slot++; });
    if (this.row.length > this.slots) this.row.pop();
    const small = this.r / big.radius;
    await Promise.all([
      ...old.map(o => {
        const a = this.spot(o.slot - 1), gone = o.slot >= this.slots;
        return this.scope.tween(ms, k => {
          at.copy(a).setX(a.x + this.step * k);
          this.balls.place(o.i, at, turn.setFromAxisAngle(ACROSS, -Math.PI * 2 * k).multiply(FACING), gone ? 1 - k : 1);
          if (gone && k >= 1) this.balls.hide(o.i);
        }, easeInOut);
      }),
      this.scope.tween(ms, k => {
        big.position.lerpVectors(from, to, k);
        big.position.y += Math.sin(k * Math.PI) * 0.12;
        big.scale.setScalar(1 + (small - 1) * k);
      }, easeInOut),
    ]);
    big.visible = false;
    this.balls.number(i, n);
    this.balls.place(i, this.spot(0), FACING);
  }

  /** The next free place of the rack, filled row by row. */
  async fillNext(big: BigBall, n: number, ms = 260, tint = '#ffffff') {
    const i = this.next++, spot = this.spot(i % this.slots, Math.floor(i / this.slots)), from = big.position.clone(), to = this.localToWorld(spot.clone());
    const small = this.r / big.radius, s0 = big.scale.x;
    await this.scope.tween(ms, k => {
      big.position.lerpVectors(from, to, k);
      big.position.y += Math.sin(k * Math.PI) * 0.16;
      big.scale.setScalar(s0 + (small - s0) * k);
    }, easeInOut);
    big.visible = false;
    this.balls.number(i, n);
    this.balls.setColorAt(i, new THREE.Color(tint));
    this.balls.instanceColor!.needsUpdate = true;
    this.balls.place(i, spot, FACING);
  }
}


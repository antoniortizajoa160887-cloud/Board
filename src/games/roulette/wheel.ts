/** The roulette wheel: a wooden bowl with gold deflectors, a turning rotor with 37 pockets, and the ball. */
import * as THREE from 'three';
import { loop, sfx } from '../../engine/audio';
import { easeIn, easeInOut, linear, type Scope } from '../../engine/clock';
import { FONT, gold, paint } from '../../kit/paint';
import { darkGold, goldMetal, lacquer, wood } from '../../kit/shapes';
import { colorOf, WHEEL_ORDER } from '../../rules/roulette';

export const RED = '#a30f1f', BLACK = '#0b0912', GREEN = '#0b7a48';
export const paintOf = (n: number) => ({ red: RED, black: BLACK, green: GREEN })[colorOf(n)];

const STEP = (Math.PI * 2) / 37, ROTOR = 0.97, BALL = 0.048;
/** The way of the ball from the track at the rim to the bottom of a pocket: distance from the middle, height. */
const FLOOR: [number, number][] = [[1.325, 0.262], [1.23, 0.238], [1.0, 0.125], [0.96, 0.105], [0.8, 0.09], [0.785, 0.05], [0.62, 0.042]];

function heightAt(r: number) {
  for (let i = 1; i < FLOOR.length; i++) {
    const [r0, y0] = FLOOR[i - 1], [r1, y1] = FLOOR[i];
    if (r >= r1) return y0 + ((y1 - y0) * Math.min(1, (r0 - Math.min(r0, r)) / (r0 - r1)));
  }
  return FLOOR[FLOOR.length - 1][1];
}

/** Turns a cross-section (outside to inside) around the middle. */
function lathe(points: [number, number][], mat: THREE.Material, around = 1, n = 96) {
  const g = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), n);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * around);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}

function face(size = 1536) {
  return paint(size, size, (g, w) => {
    const c = w / 2, k = c / ROTOR;
    g.translate(c, c);
    WHEEL_ORDER.forEach((n, i) => {
      const a = i * STEP - Math.PI / 2, half = STEP / 2;
      const ring = (r0: number, r1: number, fill: string) => { g.beginPath(); g.arc(0, 0, r1 * k, a - half, a + half); g.arc(0, 0, r0 * k, a + half, a - half, true); g.closePath(); g.fillStyle = fill; g.fill(); };
      ring(0.79, 0.97, paintOf(n));
      ring(0.6, 0.79, paintOf(n));
      ring(0.6, 0.79, 'rgba(0,0,0,.34)');
      g.save();
      g.rotate(a + Math.PI / 2);
      g.fillStyle = '#fff8e6'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `700 ${0.088 * k}px ${FONT}`;
      g.fillText(String(n), 0, -0.878 * k);
      g.restore();
      g.strokeStyle = gold(g, -c, -c, c, c); g.lineWidth = 0.008 * k;
      g.beginPath(); g.moveTo(Math.cos(a + half) * 0.79 * k, Math.sin(a + half) * 0.79 * k); g.lineTo(Math.cos(a + half) * 0.96 * k, Math.sin(a + half) * 0.96 * k); g.stroke();
    });
    g.lineWidth = 0.012 * k; g.strokeStyle = gold(g, -c, -c, c, c);
    for (const r of [0.96, 0.795]) { g.beginPath(); g.arc(0, 0, r * k, 0, 6.2832); g.stroke(); }
  });
}

export class RouletteWheel extends THREE.Group {
  private readonly rotor = new THREE.Group();
  private readonly ball = new THREE.Mesh(new THREE.SphereGeometry(BALL, 24, 16), new THREE.MeshStandardMaterial({ color: '#fffdf4', roughness: 0.16, metalness: 0.02, emissive: '#6b6250', emissiveIntensity: 0.35 }));
  /** How far the rotor has turned, in radians. */
  private turned = 0;

  constructor() {
    super();
    const w = wood('#5e2a14', '#2a0f06', 0.2);
    this.add(
      lathe([[1.42, 0], [1.5, 0.05], [1.5, 0.27], [1.465, 0.335]], w, 7),
      lathe([[1.465, 0.33], [1.45, 0.365], [1.41, 0.375], [1.37, 0.365], [1.35, 0.335]], goldMetal()),
      lathe([[1.352, 0.34], [1.33, 0.262], [1.23, 0.238]], w, 7),
      lathe([[1.23, 0.24], [1.215, 0.238], [1.21, 0.228]], goldMetal()),
      lathe([[1.212, 0.229], [1.0, 0.125], [0.975, 0.1], [0.97, 0.0]], wood('#7a3a19', '#3f1a0a', 0.22), 6),
    );
    // Eight gold diamonds on the slope that send the ball off its line.
    const gem = new THREE.OctahedronGeometry(1);
    for (let i = 0; i < 8; i++) {
      const d = new THREE.Mesh(gem, goldMetal()), a = (i / 8) * Math.PI * 2 + 0.2;
      d.scale.set(...(i % 2 ? [0.066, 0.026, 0.024] : [0.03, 0.026, 0.058]) as [number, number, number]);
      d.position.set(Math.cos(a) * 1.11, 0.196, Math.sin(a) * 1.11);
      d.rotation.set(0, -a, 0.45);
      d.castShadow = true;
      this.add(d);
    }
    const map = face(), dial = new THREE.MeshStandardMaterial({ map, roughness: 0.34, metalness: 0.05 });
    const top = new THREE.LatheGeometry([[0.968, 0.02], [0.965, 0.112], [0.95, 0.114], [0.8, 0.094], [0.788, 0.05], [0.62, 0.042], [0.61, 0.11]].map(([r, y]) => new THREE.Vector2(r, y)), 111);
    const p = top.getAttribute('position'), uv = top.getAttribute('uv');
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / (2 * ROTOR), 0.5 - p.getZ(i) / (2 * ROTOR));
    const disc = new THREE.Mesh(top, dial);
    disc.receiveShadow = true;
    const frets = new THREE.InstancedMesh(new THREE.BoxGeometry(0.17, 0.05, 0.009), goldMetal(), 37), m = new THREE.Matrix4(), e = new THREE.Euler();
    for (let i = 0; i < 37; i++) {
      const a = (i + 0.5) * STEP - Math.PI / 2;
      m.makeRotationFromEuler(e.set(0, -a, 0)).setPosition(Math.cos(a) * 0.704, 0.066, Math.sin(a) * 0.704);
      frets.setMatrixAt(i, m);
    }
    frets.castShadow = true;
    this.rotor.add(disc, frets,
      lathe([[0.622, 0.1], [0.61, 0.122], [0.592, 0.112]], goldMetal()),
      lathe([[0.6, 0.112], [0.45, 0.15], [0.3, 0.178], [0.16, 0.2]], wood('#6d3216', '#351408', 0.2), 5),
      lathe([[0.17, 0.195], [0.165, 0.222], [0.1, 0.24], [0.062, 0.29], [0.055, 0.35], [0.085, 0.38], [0.082, 0.41], [0.05, 0.43], [0.045, 0.5], [0.07, 0.53], [0.05, 0.57], [0, 0.585]], goldMetal(), 1, 40),
    );
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4, arm = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.2, 10), goldMetal()), knob = new THREE.Mesh(new THREE.SphereGeometry(0.034, 18, 12), i % 2 ? darkGold() : lacquer('#b3243a', 0.2));
      arm.rotation.set(0, -a, Math.PI / 2, 'YXZ');
      arm.position.set(Math.cos(a) * 0.14, 0.395, Math.sin(a) * 0.14);
      knob.position.set(Math.cos(a) * 0.25, 0.395, Math.sin(a) * 0.25);
      arm.castShadow = knob.castShadow = true;
      this.rotor.add(arm, knob);
    }
    this.ball.castShadow = true;
    this.add(this.rotor, this.ball);
    this.rest(0);
  }

  private turn(by: number) { this.turned += by; this.rotor.rotation.y = this.turned; }
  /** Puts the ball `ahead` radians before the middle of pocket `i`, `r` from the middle, `up` above the wood. */
  private put(i: number, ahead: number, r: number, up = 0) {
    const a = i * STEP - Math.PI / 2 - ahead - this.turned;
    this.ball.position.set(Math.cos(a) * r, heightAt(r) + BALL + up, Math.sin(a) * r);
  }
  /** The ball lies in the pocket of a number. */
  rest(n: number) { this.put(WHEEL_ORDER.indexOf(n), 0, 0.712); }

  /**
   * Rolls the ball until it rests on `n`. The rotor turns one way, the ball the other; it slows down on the
   * track, drops, hits a diamond, and hops over a few pockets. `falling` runs when it leaves the track.
   */
  async spin(scope: Scope, n: number, falling: () => void) {
    const i = WHEEL_ORDER.indexOf(n), roll = 4100 + Math.random() * 700, drop = 760;
    const hops: [ms: number, from: number, high: number][] = [[360, 6, 0.15], [270, 3, 0.085], [200, 1, 0.04]];
    const whole = roll + drop + hops.reduce((a, h) => a + h[0], 0) + 900;
    // The rotor runs on by itself through all parts of the spin.
    let t0 = 0;
    const rotor = scope.tween(whole, k => { const t = k * whole; this.turn((t - t0) * 0.00125 * (1 - 0.62 * k)); t0 = t; }, linear);
    const stop = loop('roll', 0.55);
    const start = hops[0][1] * STEP + Math.PI * 1.15, v1 = 0.0062, v0 = 0.0175;
    await scope.tween(roll, k => {
      const left = (1 - k) * roll, r = 1.287 - 0.05 * Math.max(0, (k - 0.72) / 0.28) ** 1.6;
      this.put(i, start + v1 * left + ((v0 - v1) * left * left) / (2 * roll), r);
    }, linear);
    stop(320);
    falling();
    const hit = 0.42;
    let struck = false;
    await scope.tween(drop, k => {
      const ahead = hops[0][1] * STEP + (1 - k) ** 1.25 * Math.PI * 1.15;
      if (k < hit) this.put(i, ahead, 1.237 - 0.125 * easeIn(k / hit));
      else {
        if (!struck) { struck = true; sfx('ball', { vol: 0.8 }); }
        const q = (k - hit) / (1 - hit);
        this.put(i, ahead, 1.112 - 0.375 * q, Math.sin(Math.PI * q) * 0.12);
      }
    }, linear);
    let vol = 0.9;
    for (let h = 0; h < hops.length; h++) {
      const [ms, from, high] = hops[h], to = hops[h + 1]?.[1] ?? 0, r0 = 0.737 - 0.012 * h;
      sfx('ball', { vol, rate: 1 + h * 0.04 });
      vol *= 0.66;
      await scope.tween(ms, k => { this.put(i, (from + (to - from) * k) * STEP, r0 - 0.012 * k, Math.sin(Math.PI * k) * high); }, linear);
    }
    sfx('ball', { vol: vol * 0.9 });
    // It rides along in its pocket while the wheel runs out.
    const riding = scope.frame(() => this.put(i, 0, 0.712));
    void rotor.then(riding, riding);
    this.put(i, 0, 0.712);
  }

  /** A short push of the rotor, so the wheel is alive when the camera arrives. */
  async nudge(scope: Scope) { let k0 = 0; await scope.tween(700, k => { this.turn((k - k0) * 0.35); k0 = k; }, easeInOut); }
}

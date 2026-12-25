/** The star: a dark wooden board with 121 holes, and marbles of glass that roll and jump on it. */
import * as THREE from 'three';
import { sfx } from '../../engine/audio';
import { easeInOut, linear, type Scope } from '../../engine/clock';
import type { Touch } from '../../engine/input';
import { gold, paint, type G } from '../../kit/paint';
import { darkGold, goldMetal, lacquer, poly, sheet, sweep, type P2 } from '../../kit/shapes';
import { HOLES, NEIGHBOURS, POINTS } from '../../rules/stars';
import type { Ctx } from '../registry';

/** From hole to hole. */
export const STEP = 0.286;
const R = 0.108, HIGH = 0.14, H = Math.sqrt(3) / 2;
/** From the middle to the corner of the board, and to its flat sides. */
export const REACH = 6.93 * STEP + 0.3, SIDE = REACH * H;
const flat = (i: number): P2 => [(HOLES[i].q + HOLES[i].r / 2) * STEP, HOLES[i].r * H * STEP];
const corner = (k: number, r: number): P2 => [Math.sin((k * Math.PI) / 3) * r, -Math.cos((k * Math.PI) / 3) * r];
/** The colors of the six points, clockwise from the top. */
const TINTS = ['#c4283c', '#2e8b4e', '#c97a12', '#0f8f88', '#6a3fb5', '#2a57c4'];
export const GLASS = ['#0fc4b4', '#f0364c', '#ffab1f'];

export class Marble extends THREE.Object3D {
  cell = -1;
  readonly ball: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  constructor(readonly side: number, material: THREE.MeshStandardMaterial, shape: THREE.BufferGeometry) {
    super();
    this.ball = new THREE.Mesh(shape, material); this.ball.castShadow = true; this.ball.position.y = R * 0.72;
    this.ball.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    this.add(this.ball);
  }
}
/** Colored glass with a ribbon inside. Light that falls in from above gathers at the bottom, as it does in a real marble. */
function marbleGlass(color: string) {
  const c = new THREE.Color(color), dark = `#${c.clone().multiplyScalar(0.34).getHexString()}`, light = `#${c.clone().lerp(new THREE.Color('#fff6e0'), 0.72).getHexString()}`;
  const map = paint(256, 128, (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    g.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const y = 10 + i * 13, s = i * 1.7; g.strokeStyle = i % 3 === 1 ? light : dark; g.globalAlpha = i % 3 === 1 ? 0.85 : 0.5; g.lineWidth = i % 3 === 1 ? 9 : 12;
      g.beginPath(); for (let x = -10; x <= w + 10; x += 8) g.lineTo(x, y + Math.sin((x / w) * Math.PI * 2 + s) * 17); g.stroke();
    }
    g.globalAlpha = 1;
  }, { mip: true });
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.07, metalness: 0, envMapIntensity: 1.35, emissive: color, emissiveIntensity: 0.05 });
  m.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec3 eye = normalize(vViewPosition);
      float caught = pow(clamp(dot(normal, normalize(vec3(.35, -.78, .5))), 0., 1.), 3.), edge = pow(1. - abs(dot(eye, normal)), 3.);
      totalEmissiveRadiance += diffuseColor.rgb * caught * 1.15 + vec3(1., .95, .85) * edge * .16;`);
  };
  return m;
}

export type Mark = 'last' | 'from' | 'go' | 'hint';
export interface Fingers {
  /** The holes that mean something now: own marbles, and where the picked one can go. */
  useful(): number[]; own(cell: number): boolean; pick(cell: number): void; drop(from: number, to: number): boolean; when(): boolean;
}

export class StarBoard extends THREE.Group {
  readonly men = new Map<number, Marble>();
  readonly crowd = new THREE.Group();
  readonly high = HIGH;
  private readonly glass = GLASS.map(marbleGlass);
  private readonly shape = new THREE.SphereGeometry(R, 30, 20);
  private readonly over; private readonly ink: G; private readonly marks = new Map<Mark, number[]>();

  constructor(private readonly ctx: Ctx, z: number) {
    super();
    const hex = poly([0, 1, 2, 3, 4, 5].map(k => corner(k, REACH)), 0.24), W = REACH * 2;
    const body = new THREE.Mesh(sweep(hex, [[0, 0], [0.05, 0.012], [0.07, 0.05], [0.05, 0.095], [0.02, 0.12]]), lacquer('#3b1a0d', 0.3)); body.receiveShadow = body.castShadow = true;
    const trim = new THREE.Mesh(sweep(hex, [[0.026, 0.112], [0.034, 0.135], [0.018, 0.153], [-0.012, 0.155], [-0.03, HIGH]]), goldMetal()); trim.castShadow = true;
    const foot = new THREE.Mesh(sweep(hex, [[0.075, 0], [0.085, 0.012], [0.07, 0.026]]), darkGold());
    const deck = new THREE.Mesh(sheet(hex, HIGH - 0.002), new THREE.MeshStandardMaterial({ color: '#2a1208', roughness: 0.5 }));
    const map = paint(1500, 1500, (g, w) => print(g, w, w / W), { mip: true });
    const top = new THREE.Mesh(new THREE.PlaneGeometry(W, W), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.42 })); top.rotation.x = -Math.PI / 2; top.position.y = HIGH; top.receiveShadow = true;
    const ink = paint(1000, 1000, () => {}); this.ink = (ink.image as HTMLCanvasElement).getContext('2d')!;
    this.over = new THREE.Mesh(new THREE.PlaneGeometry(W, W), new THREE.MeshBasicMaterial({ map: ink, transparent: true, depthWrite: false, toneMapped: false })); this.over.rotation.x = -Math.PI / 2; this.over.position.y = HIGH + 0.004; this.over.renderOrder = 1;
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(W + 1, W + 1), new THREE.MeshBasicMaterial({ visible: false })); pad.rotation.x = -Math.PI / 2; pad.position.y = HIGH + R;
    this.add(body, trim, foot, deck, top, this.over); this.crowd.add(pad);
    this.position.z = this.crowd.position.z = z; ctx.root.add(this, this.crowd);
  }

  /** Where a marble sits, counted from the middle of the board. */
  at(cell: number, out = new THREE.Vector3()) { const [x, z] = flat(cell); return out.set(x, HIGH, z); }
  /** The same in the room. */
  world(cell: number, up = R) { const p = this.at(cell); p.y += up; p.z += this.position.z; return p; }
  private near(x: number, z: number, cells: number[], most = STEP * 1.05) {
    let best = -1, d = most;
    for (const c of cells) { const [a, b] = flat(c), e = Math.hypot(a - x, b - z); if (e < d) { d = e; best = c; } }
    return best;
  }
  put(side: number, cell: number) { const m = new Marble(side, this.glass[side], this.shape); m.cell = cell; m.position.copy(this.at(cell)); this.men.set(cell, m); this.crowd.add(m); return m; }
  shift(from: number, to: number) { const m = this.men.get(from)!; this.men.delete(from); this.men.set(to, m); m.cell = to; return m; }

  /** Rolls one step, or jumps from hole to hole. */
  async walk(scope: Scope, m: Marble, way: number[], each?: (i: number) => void) {
    const jumps = way.length - 1, d = new THREE.Vector3(), axis = new THREE.Vector3(), q = new THREE.Quaternion(), turn = new THREE.Quaternion();
    for (let i = 1; i <= jumps; i++) {
      const a = this.at(way[i - 1]), b = this.at(way[i]); d.subVectors(b, a); const far = d.length(), leap = far > STEP * 1.5;
      axis.set(d.z, 0, -d.x).normalize(); q.copy(m.ball.quaternion);
      await scope.tween(leap ? Math.max(170, 250 - i * 12) : 210, k => { m.position.lerpVectors(a, b, k); if (leap) m.position.y += 0.3 * 4 * k * (1 - k); m.ball.quaternion.copy(turn.setFromAxisAngle(axis, (far / R) * k)).multiply(q); }, leap ? linear : easeInOut);
      sfx('knock', { vol: 0.5, rate: 1.25 + Math.min(8, i) * 0.07 }); each?.(i);
    }
  }

  mark(kind: Mark, cells: number[]) { this.marks.set(kind, cells); this.redraw(); }
  unmark(...kinds: Mark[]) { for (const k of kinds.length ? kinds : [...this.marks.keys()]) this.marks.delete(k); this.redraw(); }
  private redraw() {
    const g = this.ink, w = 1000, k = w / (REACH * 2), at = (c: number): P2 => { const [x, z] = flat(c); return [w / 2 + x * k, w / 2 + z * k]; };
    g.clearRect(0, 0, w, w); g.lineCap = g.lineJoin = 'round';
    const way = (cells: number[] | undefined, color: string, glow: string) => {
      if (!cells?.length) return;
      for (const [c, l] of [[glow, 17], [color, 5]] as [string, number][]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); cells.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...at(q))); g.stroke(); }
      g.strokeStyle = color; g.lineWidth = 6; for (const q of [cells[0], cells[cells.length - 1]]) { g.beginPath(); g.arc(...at(q), R * k * 1.12, 0, 7); g.stroke(); }
    };
    way(this.marks.get('last'), '#ffd98a', 'rgba(255,190,80,.35)');
    way(this.marks.get('hint'), '#7dfff0', 'rgba(60,240,220,.45)');
    for (const c of this.marks.get('go') ?? []) {
      const [x, y] = at(c), h = g.createRadialGradient(x, y, 2, x, y, 30); h.addColorStop(0, 'rgba(255,236,170,.95)'); h.addColorStop(0.42, 'rgba(255,204,90,.8)'); h.addColorStop(1, 'rgba(255,190,70,0)'); g.fillStyle = h; g.fillRect(x - 30, y - 30, 60, 60);
      g.beginPath(); g.arc(x, y, 10, 0, 7); g.fillStyle = '#fff3cf'; g.fill();
    }
    for (const c of this.marks.get('from') ?? []) { g.strokeStyle = '#ffe9ac'; g.lineWidth = 9; g.beginPath(); g.arc(...at(c), R * k * 1.3, 0, 7); g.stroke(); }
    (this.over.material.map as THREE.Texture).needsUpdate = true; this.ctx.stage.dirty();
  }

  /** Taps go to the nearest hole that means something, so that small holes are easy to hit on a phone. */
  hands(f: Fingers) {
    const { input, scope, stage } = this.ctx, spot = (x: number, y: number, up = R) => { const p = stage.onPlane(x, y, HIGH + up); return p ? [p.x, p.z - this.position.z] as P2 : null; };
    let held: Marble | null = null;
    const over = (t: Touch) => { const p = spot(t.x, t.y - 30, 0.2); if (p && held) { held.position.set(p[0], HIGH + 0.2, p[1]); stage.dirty(); } };
    input.drag(scope, this.crowd, {
      start: t => {
        const p = spot(t.x - t.dx, t.y - t.dy), c = p ? this.near(p[0], p[1], f.useful().filter(o => f.own(o))) : -1; if (c < 0) return false;
        f.pick(c); held = this.men.get(c) ?? null; if (!held) return false; over(t);
      },
      move: over,
      end: () => {
        const m = held; held = null; if (!m) return;
        const to = this.near(m.position.x, m.position.z, f.useful().filter(o => !f.own(o)));
        if (to < 0 || !f.drop(m.cell, to)) { const a = m.position.clone(), b = this.at(m.cell); scope.run(() => scope.tween(200, k => { m.position.lerpVectors(a, b, k); }, easeInOut)); }
      },
    }, { tap: t => { const p = spot(t.x, t.y); if (p) f.pick(this.near(p[0], p[1], f.useful())); }, when: f.when, reach: 0 });
  }
}

/** The painted top: mahogany star on walnut, colored points, golden rays between them. */
function print(g: G, w: number, k: number) {
  const c = w / 2, P = ([x, z]: P2): P2 => [c + x * k, c + z * k], line = (pts: P2[]) => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...P(p))); g.closePath(); };
  const tip = 8 * H * STEP + 0.17, inner = 4 * STEP + 0.075, star = Array.from({ length: 12 }, (_, i): P2 => { const a = (i * Math.PI) / 6, r = i % 2 ? inner : tip; return [Math.sin(a) * r, -Math.cos(a) * r]; });
  g.clearRect(0, 0, w, w); g.lineJoin = g.lineCap = 'round';
  const hex = poly([0, 1, 2, 3, 4, 5].map(i => corner(i, REACH - 0.02)), 0.22); line(hex); g.save(); g.clip();
  const wood = g.createRadialGradient(c, c, 0, c, c, c); wood.addColorStop(0, '#3d1d0f'); wood.addColorStop(1, '#241007'); g.fillStyle = wood; g.fillRect(0, 0, w, w);
  g.strokeStyle = '#ffcf9a'; g.globalAlpha = 0.06; g.lineWidth = 3; for (let y = 0; y < w; y += 15) { g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 60) g.lineTo(x, y + Math.sin(x * 0.006 + y * 0.03) * 13); g.stroke(); }
  g.globalAlpha = 1;
  // Rays between the points, from the inner corner of the star outwards.
  for (let i = 0; i < 6; i++) {
    const a = ((i * 2 + 1) * Math.PI) / 6, o: P2 = [Math.sin(a) * inner, -Math.cos(a) * inner];
    g.save(); line([o, star[(i * 2) % 12], corner(i, REACH), corner(i + 1, REACH), star[(i * 2 + 2) % 12]]); g.clip(); g.strokeStyle = gold(g, 0, 0, w, w);
    for (let j = -4; j <= 4; j++) { const b = a + j * 0.13; g.globalAlpha = j ? 0.62 : 1; g.lineWidth = j % 2 ? 3 : 6; g.beginPath(); g.moveTo(...P([o[0] + Math.sin(a) * 0.1, o[1] - Math.cos(a) * 0.1])); g.lineTo(...P([o[0] + Math.sin(b) * 2, o[1] - Math.cos(b) * 2])); g.stroke(); }
    g.globalAlpha = 1; g.restore();
  }
  g.strokeStyle = gold(g, 0, 0, w, w); g.lineWidth = 5; line(poly([0, 1, 2, 3, 4, 5].map(i => corner(i, REACH - 0.09)), 0.17)); g.stroke();
  // The star itself.
  const red = g.createRadialGradient(c, c, 0, c, c, tip * k); red.addColorStop(0, '#7a3d1e'); red.addColorStop(1, '#55260f'); line(star); g.fillStyle = red; g.fill();
  for (let i = 0; i < 6; i++) { line([star[(i * 2 + 11) % 12], star[i * 2], star[(i * 2 + 1) % 12]]); g.fillStyle = TINTS[i]; g.globalAlpha = 0.62; g.fill(); g.globalAlpha = 1; }
  g.strokeStyle = gold(g, 0, 0, w, w); g.lineWidth = 4; line([1, 3, 5, 7, 9, 11].map(i => star[i])); g.stroke(); g.lineWidth = 9; line(star); g.stroke();
  // Lines from hole to hole, then the holes.
  g.strokeStyle = 'rgba(255,222,160,.34)'; g.lineWidth = 3; g.beginPath();
  HOLES.forEach((_, i) => NEIGHBOURS[i].forEach(n => { if (n > i) { g.moveTo(...P(flat(i))); g.lineTo(...P(flat(n))); } })); g.stroke();
  HOLES.forEach((_, i) => {
    const [x, y] = P(flat(i)), r = STEP * 0.3 * k, h = g.createRadialGradient(x, y - r * 0.35, r * 0.1, x, y, r);
    h.addColorStop(0, '#0c0402'); h.addColorStop(0.72, '#1f0d06'); h.addColorStop(1, '#4a2412'); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = h; g.fill();
    g.strokeStyle = '#d9a452'; g.lineWidth = 3; g.stroke(); g.strokeStyle = 'rgba(255,226,170,.55)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r * 0.84, 0.5, 2.64); g.stroke();
  });
  g.restore();
}
export const TIP = (k: number) => POINTS[k][0];

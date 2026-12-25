/** The bodies of the eels: a round, glowing tube that follows the path of the head, with fins, eyes and a friendly (or grim) face. */
import * as THREE from 'three';
import { mix, paint, type G } from '../../kit/paint';
import type { P, Worm } from '../../rules/eel';

export interface Look { belly: string; side: string; flank: string; back: string; line: string; fin: string; edge: string; iris: string; grim?: boolean; fat: number }
export const HERO: Look = { belly: '#cdbcf5', side: '#4fb7ea', flank: '#3a63d8', back: '#3d2ba6', line: '#9dfaff', fin: '#8d4bf0', edge: '#66f2ff', iris: '#19b9d8', fat: 1.08 };
export const MORAYS: Look[] = [
  { belly: '#ffd9a0', side: '#f07a2c', flank: '#c93a26', back: '#7c1626', line: '#ffd23f', fin: '#b01c3c', edge: '#ffb03a', iris: '#e8a200', grim: true, fat: 0.98 },
  { belly: '#f3f0a8', side: '#9ccb3a', flank: '#3f8d3c', back: '#17523c', line: '#e6ff7a', fin: '#1f7d52', edge: '#d7ff5c', iris: '#d8c400', grim: true, fat: 0.98 },
  { belly: '#ffc9e4', side: '#f05aa8', flank: '#b72a92', back: '#5d1470', line: '#ff9ae6', fin: '#93208f', edge: '#ff8ad8', iris: '#f0428a', grim: true, fat: 0.98 },
];

const SIDES = 12, HEAD_TO = 1, NOSE = 0.5, TILE = 3.2;
/** How thick the head is, from the nose to the neck. */
const FACE: [number, number][] = [[-0.5, 0.012], [-0.485, 0.09], [-0.44, 0.165], [-0.37, 0.225], [-0.27, 0.278], [-0.14, 0.322], [0, 0.345], [0.14, 0.346], [0.3, 0.33], [0.46, 0.305], [0.62, 0.288], [0.8, 0.285], [1, 0.295]];
const smooth = (a: number, b: number, v: number) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
const sweepColors = (g: G, w: number, h: number, l: Look, light = 0) => {
  const q = g.createLinearGradient(0, 0, w, 0), c = (x: string) => (light ? mix(x, '#dff6ff', light) : x);
  for (const [at, x] of [[0, l.belly], [0.13, l.belly], [0.24, l.side], [0.35, l.flank], [0.5, l.back], [0.65, l.flank], [0.76, l.side], [0.87, l.belly], [1, l.belly]] as const) q.addColorStop(at, c(x));
  g.fillStyle = q; g.fillRect(0, 0, w, h);
};
type Dot = { x: number; y: number }[];
/** Zigzag lines that meet at the ends of the picture. */
function bolts(w: number, h: number): Dot[] {
  const out: Dot[] = [], n = 13;
  for (const u of [0.37, 0.63]) {
    const main: Dot = []; for (let i = 0; i <= n; i++) main.push({ x: w * (u + (i % n ? (Math.random() - 0.5) * 0.095 : 0)), y: (i / n) * h }); out.push(main);
    for (let i = 1; i < n; i += 2) { const p = main[i], way = (i % 4 === 1 ? 1 : -1) * (u < 0.5 ? -1 : 1), arm = [p]; for (let k = 1; k < 4; k++) arm.push({ x: p.x + way * k * w * (0.028 + Math.random() * 0.012), y: p.y + (k * 0.6 + (k % 2 ? 0.5 : -0.35)) * h * 0.024 }); out.push(arm); }
  }
  return out;
}
const draw = (g: G, all: Dot[], width: number) => { g.lineJoin = 'round'; g.lineCap = 'round'; all.forEach(l => { g.lineWidth = width * (l.length > 5 ? 1 : 0.62); g.beginPath(); l.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke(); }); };

function skins(l: Look) {
  const lines = bolts(256, 768), spots = (g: G, w: number, h: number, r: number) => { for (let i = 0; i < 12; i++) for (const u of [0.245, 0.755]) { g.beginPath(); g.arc(w * u, ((i + 0.5) / 12) * h, r * (i % 3 ? 0.7 : 1), 0, 7); g.fill(); } };
  const map = paint(256, 768, (g, w, h) => {
    sweepColors(g, w, h, l);
    // Soft clouds in the skin; each one is drawn again across the seam.
    for (let i = 0; i < 90; i++) { const x = w * (0.2 + Math.random() * 0.6), y = Math.random() * h, r = 8 + Math.random() * 22; g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.055)' : 'rgba(10,5,60,.1)'; for (const o of [-h, 0, h]) { g.beginPath(); g.ellipse(x, y + o, r * 0.7, r, 0, 0, 7); g.fill(); } }
    if (l.grim) for (let i = 0; i < 34; i++) { const x = w * (0.24 + Math.random() * 0.52), y = Math.random() * h, r = 5 + Math.random() * 9; g.fillStyle = 'rgba(30,4,30,.42)'; for (const o of [-h, 0, h]) { g.beginPath(); g.ellipse(x, y + o, r, r * 1.25, 0.3, 0, 7); g.fill(); } }
    g.strokeStyle = l.line; draw(g, lines, 5); g.fillStyle = l.line; spots(g, w, h, 6);
  }, { repeat: true });
  const glow = paint(256, 768, (g, w, h) => {
    sweepColors(g, w, h, l); g.fillStyle = 'rgba(0,0,0,.86)'; g.fillRect(0, 0, w, h); g.shadowColor = l.line; g.strokeStyle = l.line; g.fillStyle = l.line; g.shadowBlur = 16; g.globalAlpha = 0.75; draw(g, lines, 6); spots(g, w, h, 6); g.shadowBlur = 0; g.globalAlpha = 1; g.strokeStyle = mix(l.line, '#ffffff', 0.6); draw(g, lines, 2.4);
  }, { repeat: true });
  const face = paint(512, 512, (g, w, h) => {
    const y = (s: number) => ((s + NOSE) / (HEAD_TO + NOSE)) * h; sweepColors(g, w, h, l);
    let q = g.createLinearGradient(0, 0, 0, y(0.3)); q.addColorStop(0, mix(l.side, '#ffffff', 0.4)); q.addColorStop(0.55, `${mix(l.side, '#ffffff', 0.15)}aa`); q.addColorStop(1, `${l.side}00`); g.fillStyle = q; g.fillRect(0, 0, w, y(0.3));
    // Smile (or a grim line), nostrils, cheeks.
    if (l.grim) { g.fillStyle = '#fff6e0'; for (let i = 0; i < 9; i++) { const u = 0.32 + i * 0.045, k = Math.abs(i - 4) / 4, at = y(-0.385 + k * k * 0.12); for (const way of [1, -1]) { const o = way > 0 ? 0 : 11; g.beginPath(); g.moveTo(w * u - 9 + o, at); g.lineTo(w * u + 9 + o, at); g.lineTo(w * u + o, at + way * 21); g.closePath(); g.fill(); } } }
    const m = (d: number) => { g.beginPath(); g.moveTo(w * 0.24, y(l.grim ? -0.12 : -0.06) + d); g.bezierCurveTo(w * 0.31, y(l.grim ? -0.32 : -0.24) + d, w * 0.4, y(-0.4) + d, w * 0.5, y(-0.4) + d); g.bezierCurveTo(w * 0.6, y(-0.4) + d, w * 0.69, y(l.grim ? -0.32 : -0.24) + d, w * 0.76, y(l.grim ? -0.12 : -0.06) + d); g.stroke(); };
    g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 4; m(-6); g.strokeStyle = mix(l.back, '#12052e', 0.55); g.lineWidth = 6; m(0);
    for (const s of [-1, 1]) { g.fillStyle = mix(l.back, '#12052e', 0.4); g.beginPath(); g.ellipse(w * (0.5 + s * 0.055), y(-0.32), 6, 4, 0, 0, 7); g.fill(); if (!l.grim) { q = g.createRadialGradient(w * (0.5 + s * 0.235), y(0.07), 0, w * (0.5 + s * 0.235), y(0.07), 34); q.addColorStop(0, 'rgba(255,130,190,.62)'); q.addColorStop(1, 'rgba(255,130,190,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); } }
    // A bolt on the forehead, and the lines of the body begin.
    g.fillStyle = l.grim ? l.line : '#ffd35c'; g.beginPath(); const bx = w / 2, by = y(0.38); for (const [a, b] of [[7, -40], [-19, 4], [-3, 4], [-9, 38], [19, -8], [3, -8]]) g.lineTo(bx + a, by + b); g.closePath(); g.fill();
    g.strokeStyle = l.line; g.lineWidth = 7; g.lineJoin = 'round'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(w * (0.5 + s * 0.17), y(0.3)); g.lineTo(w * (0.5 + s * 0.12), y(0.5)); g.lineTo(w * (0.5 + s * 0.165), y(0.72)); g.lineTo(w * (0.5 + s * 0.13), y(1)); g.stroke(); }
  });
  return { map, glow, face };
}

/** A tube whose rings are placed anew for every picture. */
class Tube extends THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  private readonly pos: Float32Array; private readonly nor: Float32Array; private readonly map: Float32Array; private n = 0;
  constructor(rings: number, m: THREE.MeshStandardMaterial) {
    const g = new THREE.BufferGeometry(), v = rings * (SIDES + 1), index: number[] = []; super(g, m);
    this.pos = new Float32Array(v * 3); this.nor = new Float32Array(v * 3); this.map = new Float32Array(v * 2);
    for (let r = 0; r < rings - 1; r++) for (let j = 0; j < SIDES; j++) { const a = r * (SIDES + 1) + j, b = a + SIDES + 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
    g.setIndex(index); for (const [k, a, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['uv', this.map, 2]] as const) g.setAttribute(k, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
    this.frustumCulled = false; this.castShadow = true;
  }
  begin() { this.n = 0; }
  /** A ring around (x, y, z): `c`, `s` = where the body goes, `up` = how much it climbs, `lean` = how much the skin narrows. */
  ring(x: number, y: number, z: number, r: number, c: number, s: number, up: number, lean: number, v: number, wide = 1) {
    const k = Math.hypot(1, up), base = this.n++ * (SIDES + 1);
    for (let j = 0; j <= SIDES; j++) {
      const a = (j / SIDES) * Math.PI * 2, side = Math.sin(a) * wide, high = -Math.cos(a), i = (base + j) * 3, nx = -s * side - (c * up * high) / k, ny = high / k, nz = c * side - (s * up * high) / k;
      this.pos[i] = x + nx * r; this.pos[i + 1] = y + ny * r; this.pos[i + 2] = z + nz * r; this.nor[i] = nx + c * lean; this.nor[i + 1] = ny; this.nor[i + 2] = nz + s * lean; this.map[(base + j) * 2] = j / SIDES; this.map[(base + j) * 2 + 1] = v;
    }
  }
  done() { const { geometry: g } = this; for (const k of ['position', 'normal', 'uv']) g.attributes[k].needsUpdate = true; g.setDrawRange(0, Math.max(0, this.n - 1) * SIDES * 6); }
}

let eyes: Map<string, THREE.MeshStandardMaterial> | null = null;
const eyeball = new THREE.SphereGeometry(1, 20, 16);
function eyeSkin(iris: string) {
  eyes ??= new Map(); let m = eyes.get(iris);
  if (!m) eyes.set(iris, m = new THREE.MeshStandardMaterial({ roughness: 0.12, emissive: '#ffffff', emissiveIntensity: 0.28, map: paint(512, 256, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); const x = w / 4, y = h / 2, c = (r: number, f: string | CanvasGradient, dx = 0, dy = 0) => { g.fillStyle = f; g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill(); };
    const q = g.createRadialGradient(x, y + 16, 6, x, y, 62); q.addColorStop(0, mix(iris, '#ffffff', 0.55)); q.addColorStop(0.6, iris); q.addColorStop(1, mix(iris, '#06103a', 0.6)); c(62, '#0a1440'); c(57, q); c(35, '#070a26'); c(15, '#ffffff', -18, -20); c(7, '#ffffff', 17, 17);
  }, { keep: true }) }));
  m.emissiveMap = m.map; return m;
}

const spot: P = { x: 0, y: 0, h: 0 }, near: P = { x: 0, y: 0, h: 0 }, way = new THREE.Vector3(), back = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
/** Swallowed pearls travel down the body as soft bumps. */
export interface Gulp { s: number; k: number }

/** A small side fin with rays; it points to +x and a little back. */
function fan(look: Look): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), at: number[] = [], color: number[] = [], index: number[] = [], a = new THREE.Color(look.fin), b = new THREE.Color(look.edge), n = 16;
  for (let i = 0; i <= n; i++) { const w = 0.35 - (i / n) * 1.75, r = 0.43 * (0.86 + 0.14 * Math.sin((i / n) * Math.PI)) * (i % 4 ? 1 : 0.9), ray = i % 4 === 2 ? 0.95 : 0.5; for (const [q, c, k] of [[0.02, a, 0.95], [r * 0.62, a, 0.85], [r, b, ray]] as const) { at.push(Math.cos(w) * q, 0, Math.sin(w) * q * 1.1); color.push(c.r, c.g, c.b, k); } if (i) for (let k = 0; k < 2; k++) { const p = (i - 1) * 3 + k, q = i * 3 + k; index.push(p, p + 1, q, p + 1, q + 1, q); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 4)); g.setIndex(index); return g;
}

export class Eel extends THREE.Group {
  /** The way to the player's eye; heads glance at it. */
  static readonly viewer = new THREE.Vector3(0, 0.86, 0.5);
  private readonly face: Tube; private readonly tube: Tube; private readonly fins: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private readonly head = new THREE.Group(); private readonly balls: THREE.Mesh[] = []; private readonly lids: THREE.Mesh[] = []; private readonly paws: THREE.Mesh[] = [];
  private readonly skin: THREE.MeshStandardMaterial; private readonly mask: THREE.MeshStandardMaterial; private readonly finAt: Float32Array;
  private time = Math.random() * 9; private wink = 2; readonly gulps: Gulp[] = []; flash = 0; hurt = 0; private readonly rings = 130;

  constructor(readonly look: Look) {
    super(); const { map, glow, face } = skins(look), skin = { roughness: 0.3, metalness: 0.05, envMapIntensity: 0.75 };
    this.skin = new THREE.MeshStandardMaterial({ map, emissiveMap: glow, emissive: '#ffffff', emissiveIntensity: 1.2, ...skin }); this.mask = new THREE.MeshStandardMaterial({ map: face, emissiveMap: face, emissive: '#ffffff', emissiveIntensity: 0.16, ...skin });
    this.face = new Tube(FACE.length, this.mask); this.tube = new Tube(this.rings, this.skin);
    // Three ribbons: left, right and on the back. Two points a ring each.
    const g = new THREE.BufferGeometry(), v = this.rings * 6, color = new Float32Array(v * 4), index: number[] = [], a = new THREE.Color(look.fin), b = new THREE.Color(look.edge); this.finAt = new Float32Array(v * 3);
    for (let r = 0; r < this.rings; r++) for (let f = 0; f < 3; f++) { const i = (r * 6 + f * 2) * 4; a.toArray(color, i); color[i + 3] = 0.92; b.toArray(color, i + 4); color[i + 7] = 0.42; if (r) { const p = (r - 1) * 6 + f * 2, q = r * 6 + f * 2; index.push(p, p + 1, q, p + 1, q + 1, q); } }
    g.setIndex(index); g.setAttribute('position', new THREE.BufferAttribute(this.finAt, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(color, 4));
    this.fins = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false })); this.fins.frustumCulled = false; this.fins.renderOrder = 2;
    const lid = new THREE.MeshStandardMaterial({ color: look.grim ? look.back : mix(look.flank, look.back, 0.45), roughness: 0.35 }), cap = new THREE.SphereGeometry(1, 20, 11, 0, Math.PI * 2, 0, Math.PI / 2), paw = fan(look), web = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(eyeball, eyeSkin(look.iris)), l = new THREE.Mesh(cap, lid), r = look.grim ? 0.125 : 0.15; eye.scale.setScalar(r); eye.position.set(s * 0.185, 0.185, look.grim ? 0.05 : 0.07); l.scale.setScalar(r * 1.09); l.position.copy(eye.position); this.balls.push(eye); this.lids.push(l); this.head.add(eye, l);
      const p = new THREE.Mesh(paw, web); p.scale.x = s; p.renderOrder = 2; this.paws.push(p); this.add(p);
    }
    this.add(this.face, this.tube, this.fins, this.head);
  }
  /** Radius of the body `s` behind the head. */
  private girth(s: number, long: number, fat: number) { return 0.295 * fat * Math.pow(Math.max(0.0004, Math.min(1, (long - s) / Math.max(2.4, long * 0.5))), 0.62) * (0.96 + 0.04 * smooth(1, 2.2, s)); }

  /** Lays the body along the path. `power` is how strongly the lines shine. */
  follow(w: Worm, dt: number, speed = 1, power = 1) {
    this.time += dt * (0.6 + speed * 0.75); const t = this.time, fat = this.look.fat * (1 + Math.min(0.24, w.size / 260)), long = Math.max(3.4, w.long), n = Math.min(this.rings, Math.ceil((long - HEAD_TO) / 0.2) + 2), step = (long - HEAD_TO) / (n - 1); let up = 0;
    for (const g of this.gulps) g.s += dt * 9; while (this.gulps.length && this.gulps[0].s > long) this.gulps.shift();
    this.flash = Math.max(0, this.flash - dt * 1.8); this.skin.emissiveIntensity = (0.8 + 0.16 * Math.sin(t * 5)) * power + this.flash * 2.6; this.mask.emissiveIntensity = 0.14 + this.flash * 0.7;
    const wave = (s: number) => Math.sin(s * 1.9 - t * 6.2) * (0.012 + 0.07 * smooth(0.8, 5, s)), put = (s: number) => {
      // The middle of the body here, the way it goes, and how it climbs.
      if (s < 0) { spot.x = w.x - Math.cos(w.dir) * s; spot.y = w.y - Math.sin(w.dir) * s; spot.h = w.h; } else w.at(s, spot);
      w.at(Math.max(0, s - 0.16), near); let dx = near.x - spot.x, dy = near.y - spot.y; const h = near.h; w.at(Math.max(0.16, s + 0.16), near); if (s < 0.2) { dx = near.x - w.x; dy = near.y - w.y; const k = Math.hypot(dx, dy) || 1, q = smooth(-0.1, 0.5, s) * 0.8; dx = Math.cos(w.dir) * (1 - q) - (dx / k) * q; dy = Math.sin(w.dir) * (1 - q) - (dy / k) * q; } else { dx += spot.x - near.x; dy += spot.y - near.y; }
      const l = Math.hypot(dx, dy) || 1, c = dx / l, d = dy / l, o = s > 0 ? wave(s) : 0; up = s < 0.2 ? 0 : (h - near.h) / 0.32; spot.x -= d * o; spot.y += c * o; return [c, d] as const;
    };
    this.face.begin(); for (const [s, r] of FACE) { const [c, d] = put(s); this.face.ring(spot.x, spot.h + (s < 0 ? s * 0.06 : 0), spot.y, r * fat * (0.93 + 0.0 * s), c, d, up, s < -0.1 ? 0.8 : s < 0.1 ? 0.3 : -0.12, 1 - (s + NOSE) / (HEAD_TO + NOSE), 1.06); } this.face.done();
    this.tube.begin(); const f = this.finAt;
    for (let i = 0; i < n; i++) {
      const s = HEAD_TO + i * step, [c, d] = put(s); let r = i ? this.girth(s, long, fat) : 0.295 * fat * 0.93; if (i < 6) r = r * (i / 6) + 0.295 * fat * 0.93 * (1 - i / 6); for (const g of this.gulps) { const q = s - g.s; if (q > -1 && q < 1) r += 0.075 * g.k * Math.exp(-q * q * 9) * Math.min(1, r * 5); }
      this.tube.ring(spot.x, spot.h, spot.y, r, c, d, up, s > long * 0.55 ? -0.16 : 0, (s - HEAD_TO) / TILE);
      const beat = Math.sin(s * 4.4 - t * 11), grow = smooth(HEAD_TO, HEAD_TO + 1, s), tail = smooth(long - 2.2, long - 0.3, s), w1 = (0.17 + 0.05 * beat) * grow * fat + tail * 0.13, w2 = (0.2 * grow + tail * 0.12) * fat, at = i * 18;
      for (let k = 0; k < 2; k++) { const g = k ? 1 : -1, a = at + k * 6; f[a] = spot.x - d * r * 0.86 * g; f[a + 1] = spot.h - 0.02; f[a + 2] = spot.y + c * r * 0.86 * g; f[a + 3] = spot.x - d * (r + w1) * g; f[a + 4] = spot.h - 0.02 + beat * 0.07 * grow * g; f[a + 5] = spot.y + c * (r + w1) * g; }
      const lean = Math.sin(s * 3.1 - t * 7) * 0.14 * grow, a = at + 12; f[a] = spot.x; f[a + 1] = spot.h + r * 0.9; f[a + 2] = spot.y; f[a + 3] = spot.x - d * lean; f[a + 4] = spot.h + r + w2; f[a + 5] = spot.y + c * lean;
    }
    this.tube.done(); this.fins.geometry.attributes.position.needsUpdate = true; this.fins.geometry.setDrawRange(0, (n - 1) * 18);
    // Head: eyes, lids and the two small fins.
    this.head.position.set(w.x, w.h, w.y); this.head.rotation.y = Math.PI / 2 - w.dir; this.head.scale.setScalar(fat); if ((this.wink -= dt) < 0) this.wink = 1.6 + Math.random() * 3.2; const shut = this.hurt > 0 ? 1 : this.wink < 0.14 ? Math.sin((this.wink / 0.14) * Math.PI) : 0;
    const turn = -this.head.rotation.y; for (let i = 0; i < 2; i++) {
      // The eyes look ahead and a little up to the player, so that the pupils always show; the lids close over them.
      const s = i ? 1 : -1; way.copy(Eel.viewer).applyAxisAngle(Y, turn).multiplyScalar(this.look.grim ? 0.75 : 0.62); way.x += s * 0.16; way.y += 0.12; way.z += 0.55; this.balls[i].quaternion.setFromUnitVectors(Z, way.normalize());
      back.copy(way).negate(); if (this.look.grim) { back.x -= s * 1.3; back.y += 0.7; back.normalize().lerp(way, 0.36); } else back.y += 0.35; back.lerp(way, shut * 0.98); back.y += shut * (1 - shut) * 2; this.lids[i].quaternion.setFromUnitVectors(Y, back.normalize());
      const [c, d] = put(0.74), p = this.paws[i]; p.position.set(spot.x + d * 0.22 * fat * s, spot.h - 0.02, spot.y - c * 0.22 * fat * s); p.rotation.set(0, Math.PI / 2 - Math.atan2(d, c), s * (0.12 + 0.42 * Math.sin(t * 6 + i * 0.6)), 'YXZ'); p.scale.set(s * fat, fat, fat);
    }
  }
  gulp(k = 1) { if (this.gulps.length < 24) this.gulps.push({ s: 0, k }); }
}

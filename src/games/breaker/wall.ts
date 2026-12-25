/** The picture of Glass Breaker: a wall of bevelled glass in a golden frame, burning balls, shards, medallions. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { picture } from '../../engine/assets';
import { Creature } from '../../kit/creature';
import { Lights } from '../../kit/lights';
import { canvas, mix, paint, type G } from '../../kit/paint';
import { bunch, lacquer, satin } from '../../kit/shapes';
import { Stand } from '../../kit/stand';
import { Swarm } from '../../kit/swarm';
import { calm } from '../../platform';
import { H, Hall, PAD_H, PAD_Y, POWERS, R, W, type Power, type Tile } from '../../rules/breaker';

/** The size of one tile. */
export const U = 0.42;
export const FW = W * U, FH = H * U;
export const px = (x: number) => (x - W / 2) * U;
export const py = (y: number) => y * U;

export const HUES = ['#ff3d98', '#14c4d6', '#8a4bff', '#17b574', '#ffab1c', '#2f6cff'];

// ---- glass --------------------------------------------------------------------------------------

type Look = 'plain' | 'cracked' | 'thick' | 'prize' | 'bomb' | 'steel';
function star(g: G, x: number, y: number, r: number, n = 5, inner = 0.46) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / n, q = i % 2 ? r * inner : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }

/** One bevelled tile in its golden setting. */
function tile(g: G, x: number, y: number, s: number, hue: string, look: Look) {
  const metal = look === 'steel', m = s * 0.065, i = s * (metal ? 0.2 : 0.23), dark = '#070420';
  g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, s, s); g.clip();
  const rim = g.createLinearGradient(0, 0, s, s); [[0, '#ffe9ae'], [0.3, '#d39a3c'], [0.6, '#8a5416'], [1, '#f0c468']].forEach(([k, c]) => rim.addColorStop(k as number, c as string));
  g.fillStyle = rim; g.fillRect(0, 0, s, s);
  const side = (c: string, p: number[]) => { g.fillStyle = c; g.beginPath(); for (let k = 0; k < 8; k += 2) g.lineTo(p[k], p[k + 1]); g.fill(); }, a = m, b = s - m, c = i, d = s - i;
  side(mix(hue, '#ffffff', metal ? 0.4 : 0.5), [a, a, b, a, d, c, c, c]); side(mix(hue, '#ffffff', 0.14), [a, a, c, c, c, d, a, b]);
  side(mix(hue, dark, 0.36), [b, a, b, b, d, d, d, c]); side(mix(hue, dark, 0.58), [a, b, c, d, d, d, b, b]);
  const q = g.createRadialGradient(s * 0.5, s * 0.72, s * 0.02, s * 0.5, s * 0.5, s * 0.42); q.addColorStop(0, mix(hue, '#ffffff', metal ? 0.16 : 0.42)); q.addColorStop(0.55, hue); q.addColorStop(1, mix(hue, dark, metal ? 0.34 : 0.3));
  g.fillStyle = q; g.fillRect(c - 0.5, c - 0.5, d - c + 1, d - c + 1);
  g.lineJoin = g.lineCap = 'round';
  if (look === 'thick') {
    // A golden fan on double glass.
    g.strokeStyle = 'rgba(255,240,196,.95)'; g.lineWidth = s * 0.028;
    for (const r of [0.2, 0.38]) { g.beginPath(); g.arc(s / 2, d - s * 0.03, s * r, Math.PI, 0); g.stroke(); }
    for (let k = 1; k < 6; k++) { const t = Math.PI + (k * Math.PI) / 6; g.beginPath(); g.moveTo(s / 2 + Math.cos(t) * s * 0.07, d - s * 0.03 + Math.sin(t) * s * 0.07); g.lineTo(s / 2 + Math.cos(t) * s * 0.38, d - s * 0.03 + Math.sin(t) * s * 0.38); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = s * 0.02; g.strokeRect(s * 0.105, s * 0.105, s * 0.79, s * 0.79);
  }
  if (look === 'prize') {
    g.shadowColor = 'rgba(30,6,0,.6)'; g.shadowBlur = s * 0.05; const f = g.createLinearGradient(0, s * 0.25, 0, s * 0.75); f.addColorStop(0, '#fffbe0'); f.addColorStop(0.5, '#ffd257'); f.addColorStop(1, '#d8851a');
    g.fillStyle = f; star(g, s / 2, s * 0.52, s * 0.25); g.fill(); g.shadowBlur = 0; g.strokeStyle = '#fff6cf'; g.lineWidth = s * 0.018; g.stroke();
  }
  if (look === 'bomb') {
    const f = g.createRadialGradient(s / 2, s * 0.56, 0, s / 2, s * 0.56, s * 0.3); f.addColorStop(0, '#fffbd0'); f.addColorStop(0.35, '#ffc23a'); f.addColorStop(0.75, '#ff5a14'); f.addColorStop(1, 'rgba(255,60,10,0)'); g.fillStyle = f; g.fillRect(c, c, d - c, d - c);
    g.fillStyle = '#fff3b8'; g.beginPath(); g.moveTo(s * 0.5, s * 0.27); g.bezierCurveTo(s * 0.55, s * 0.42, s * 0.68, s * 0.46, s * 0.64, s * 0.6); g.arc(s * 0.5, s * 0.6, s * 0.14, 0, Math.PI); g.bezierCurveTo(s * 0.33, s * 0.48, s * 0.44, s * 0.47, s * 0.5, s * 0.27); g.fill();
  }
  if (metal) {
    g.strokeStyle = 'rgba(255,226,160,.9)'; g.lineWidth = s * 0.03; g.strokeRect(s * 0.27, s * 0.27, s * 0.46, s * 0.46);
    g.fillStyle = '#f1c56b'; for (const [u, v] of [[0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]]) { g.beginPath(); g.arc(s * u, s * v, s * 0.042, 0, 7); g.fill(); }
    g.beginPath(); g.moveTo(s * 0.5, s * 0.34); g.lineTo(s * 0.66, s * 0.5); g.lineTo(s * 0.5, s * 0.66); g.lineTo(s * 0.34, s * 0.5); g.fill();
  } else {
    // The room mirrors in the glass.
    g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.moveTo(s * 0.12, s * 0.62); g.lineTo(s * 0.62, s * 0.12); g.lineTo(s * 0.8, s * 0.12); g.lineTo(s * 0.12, s * 0.8); g.fill();
    g.fillStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.moveTo(s * 0.5, s * 0.88); g.lineTo(s * 0.88, s * 0.5); g.lineTo(s * 0.88, s * 0.58); g.lineTo(s * 0.58, s * 0.88); g.fill();
  }
  if (look === 'cracked') {
    const u = s * 0.44, v = s * 0.47, far = [0.5, 0.42, 0.55, 0.38, 0.52, 0.44, 0.5, 0.4], end = far.map((f, k) => { const t = k * 0.8 + 0.3; return [u + Math.cos(t) * s * f, v + Math.sin(t) * s * f]; });
    for (const [col, w, o] of [['rgba(6,2,30,.55)', 0.032, 1.5], ['rgba(255,255,255,.95)', 0.02, 0]] as const) {
      g.strokeStyle = col; g.lineWidth = s * w; g.beginPath();
      end.forEach(([X, Y], k) => { g.moveTo(u + o, v + o); g.lineTo((u + X) / 2 + s * 0.03 * (k % 2 ? 1 : -1) + o, (v + Y) / 2 + o); g.lineTo(X + o, Y + o); });
      end.forEach(([X, Y], k) => { const [X2, Y2] = end[(k + 1) % 8]; if (k % 3 === 2) return; g.moveTo(u + (X - u) * 0.45 + o, v + (Y - v) * 0.45 + o); g.lineTo(u + (X2 - u) * 0.45 + o, v + (Y2 - v) * 0.45 + o); }); g.stroke();
    }
  }
  g.restore();
}
const DEEP = '#6b0d25', IRON = '#5a6c9c';
const LOOKS: Look[] = ['plain', 'cracked', 'thick', 'prize'];
const tiles = () => paint(1020, 850, g => {
  LOOKS.forEach((l, row) => HUES.forEach((h, col) => tile(g, col * 170, row * 170, 170, h, l)));
  tile(g, 0, 680, 170, IRON, 'steel'); tile(g, 170, 680, 170, DEEP, 'bomb');
}, { mip: true });
const cellOf = (t: Tile) => t.kind === 'steel' ? 24 : t.kind === 'bomb' ? 25 : t.kind === 'prize' ? 18 + t.hue : t.hits < t.full ? 6 + t.hue : t.hits > 1 ? 12 + t.hue : t.hue;

const memo = new Map<string, string>();
const url = (key: string, draw: (g: G) => void) => { let u = memo.get(key); if (!u) { const [c, g] = canvas(96, 96); draw(g); memo.set(key, u = c.toDataURL()); } return u; };
export const tileUrl = (hue: number, look: Look) => url(`t${hue}${look}`, g => tile(g, 0, 0, 96, look === 'bomb' ? DEEP : look === 'steel' ? IRON : HUES[hue], look));

// ---- medallions ---------------------------------------------------------------------------------

/** The sign of a power, drawn around 0 | 0 with radius 1. */
function sign(g: G, p: Power) {
  const line = (...pts: number[]) => { g.beginPath(); for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke(); }, dot = (x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  g.lineWidth = 0.19; g.lineCap = g.lineJoin = 'round';
  if (p === 'wide') { line(-0.6, 0, 0.6, 0); line(-0.32, -0.3, -0.64, 0, -0.32, 0.3); line(0.32, -0.3, 0.64, 0, 0.32, 0.3); }
  else if (p === 'small') { line(-0.68, 0, -0.14, 0); line(0.68, 0, 0.14, 0); line(-0.42, -0.3, -0.12, 0, -0.42, 0.3); line(0.42, -0.3, 0.12, 0, 0.42, 0.3); }
  else if (p === 'three') { dot(0, -0.36, 0.25); dot(-0.38, 0.26, 0.25); dot(0.38, 0.26, 0.25); }
  else if (p === 'fire') { g.beginPath(); g.moveTo(0.04, -0.72); g.bezierCurveTo(0.12, -0.3, 0.6, -0.12, 0.5, 0.28); g.arc(0, 0.22, 0.5, 0.1, Math.PI); g.bezierCurveTo(-0.52, -0.06, -0.22, -0.1, -0.24, -0.34); g.bezierCurveTo(-0.02, -0.3, 0.06, -0.5, 0.04, -0.72); g.fill(); }
  else if (p === 'slow') { g.beginPath(); g.arc(0, 0, 0.56, 0, 7); g.stroke(); line(0, -0.32, 0, 0.02, 0.24, 0.16); }
  else if (p === 'catch') { g.lineWidth = 0.27; g.beginPath(); g.moveTo(-0.4, -0.5); g.lineTo(-0.4, 0.05); g.arc(0, 0.05, 0.4, Math.PI, 0, true); g.lineTo(0.4, -0.5); g.stroke(); }
  else if (p === 'cannon') { for (const x of [-0.34, 0.34]) { line(x, 0.5, x, -0.02); g.beginPath(); g.moveTo(x - 0.24, -0.1); g.lineTo(x, -0.62); g.lineTo(x + 0.24, -0.1); g.fill(); } }
  else if (p === 'net') { line(-0.62, 0.42, 0.62, 0.42); dot(0, -0.42, 0.2); line(-0.5, -0.1, 0, 0.22, 0.5, -0.1); }
  else { g.beginPath(); g.moveTo(0, 0.6); g.bezierCurveTo(-0.95, 0.02, -0.62, -0.62, -0.24, -0.5); g.quadraticCurveTo(-0.06, -0.46, 0, -0.22); g.quadraticCurveTo(0.06, -0.46, 0.24, -0.5); g.bezierCurveTo(0.62, -0.62, 0.95, 0.02, 0, 0.6); g.fill(); }
}
const ENAMEL: Record<Power, string> = { wide: '#0f8f9e', three: '#7a35d8', fire: '#d8480f', slow: '#1f63d0', catch: '#0f8a5a', cannon: '#b3700a', net: '#0f8f9e', heart: '#d4204f', small: '#5a1020' };
function medal(g: G, p: Power, s: number) {
  g.save(); g.translate(s / 2, s / 2); const r = s / 2;
  const q = g.createLinearGradient(-r, -r, r, r); q.addColorStop(0, '#fff0c0'); q.addColorStop(0.45, '#d9a045'); q.addColorStop(1, '#8a5316'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
  const e = g.createRadialGradient(0, r * 0.3, 0, 0, 0, r * 0.8); e.addColorStop(0, mix(ENAMEL[p], '#ffffff', 0.3)); e.addColorStop(1, mix(ENAMEL[p], '#05031c', 0.25)); g.fillStyle = e; g.beginPath(); g.arc(0, 0, r * 0.78, 0, 7); g.fill();
  g.strokeStyle = 'rgba(60,26,4,.55)'; g.lineWidth = r * 0.05; g.stroke();
  g.scale(r * 0.72, r * 0.72); g.fillStyle = g.strokeStyle = 'rgba(8,4,30,.45)'; g.translate(0.03, 0.07); sign(g, p); g.translate(-0.03, -0.07); g.fillStyle = g.strokeStyle = p === 'small' ? '#ffb0a0' : '#fff9e6'; sign(g, p); g.restore();
}
const medals = () => paint(480, 480, g => POWERS.forEach((p, i) => { g.save(); g.translate((i % 3) * 160, Math.floor(i / 3) * 160); g.fillStyle = '#d9a045'; g.fillRect(0, 0, 160, 160); medal(g, p, 160); g.restore(); }), { mip: true });
export const medalUrl = (p: Power) => url(`m${p}`, g => medal(g, p, 96));

// ---- the window behind the wall --------------------------------------------------------------------

/** The painted worlds outside the window: picture, middle of the piece that shows, light of the night over it. */
const VIEWS: [string, number, string, string][] = [
  ['worlds/lagoon.webp', 1330, '#8f7fdc', '#0d0a44'], ['worlds/cave.webp', 1120, '#d6d0ff', '#0a0830'], ['worlds/palace.webp', 560, '#b079cc', '#1e0a40'],
  ['worlds/storm.webp', 1010, '#d8e2ff', '#050f2c'], ['rooms/reef.webp', 800, '#b4bcf4', '#06123c'], ['rooms/sea.webp', 800, '#ab96e4', '#0a0a38'],
];
const viewOf = (level: number) => VIEWS[Math.floor((level - 1) / 3) % VIEWS.length];
async function windowPane(level: number) {
  const [path, x, light, dark] = viewOf(level), img = await picture(path);
  return paint(500, 850, (g, w, h) => {
    const ih = img.naturalHeight, iw = (ih * w) / h; g.drawImage(img, Math.max(0, Math.min(img.naturalWidth - iw, x - iw / 2)), 0, iw, ih, 0, 0, w, h);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = light; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
    const low = g.createLinearGradient(0, 0, 0, h); low.addColorStop(0, `${dark}a0`); low.addColorStop(0.35, `${dark}48`); low.addColorStop(0.7, `${dark}60`); low.addColorStop(1, `${dark}c8`); g.fillStyle = low; g.fillRect(0, 0, w, h);
    // The golden rays of the window frame.
    g.strokeStyle = 'rgba(255,206,120,.2)'; g.lineWidth = 3;
    for (let k = 0; k <= 12; k++) { const a = Math.PI + (k * Math.PI) / 12; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * 130, h * 0.36 + Math.sin(a) * 130); g.lineTo(w / 2 + Math.cos(a) * 560, h * 0.36 + Math.sin(a) * 560); g.stroke(); }
    for (const r of [130, 230]) { g.beginPath(); g.moveTo(w / 2 - r, h); g.lineTo(w / 2 - r, h * 0.36); g.arc(w / 2, h * 0.36, r, Math.PI, 0); g.lineTo(w / 2 + r, h); g.stroke(); }
    const shade = g.createLinearGradient(0, 0, w, 0); for (const [k, a] of [[0, 0.6], [0.12, 0.08], [0.88, 0.08], [1, 0.6]]) shade.addColorStop(k, `rgba(2,2,20,${a})`); g.fillStyle = shade; g.fillRect(0, 0, w, h);
  });
}

const lava = () => paint(256, 128, (g, w, h) => {
  g.fillStyle = '#b52a05'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 70; i++) { const x = (i * 71) % w, y = (i * 43) % h, r = 10 + ((i * 29) % 22); for (const o of [0, w, -w]) { const q = g.createRadialGradient(x + o, y, 0, x + o, y, r); q.addColorStop(0, i % 3 ? 'rgba(255,140,30,.6)' : 'rgba(255,240,150,.75)'); q.addColorStop(1, 'rgba(255,90,0,0)'); g.fillStyle = q; g.fillRect(x + o - r, y - r, r * 2, r * 2); } }
}, { mip: true, repeat: true });

// ---- the paddle -----------------------------------------------------------------------------------

/** Navy lacquer with a line of light, golden ends; its middle stretches. */
class Paddle extends THREE.Group {
  private readonly mid = new THREE.Group();
  private readonly ends: THREE.Group[] = [];
  private readonly guns: THREE.Object3D[] = [];
  readonly neon = new THREE.MeshBasicMaterial({ color: '#5ff0ff', toneMapped: false });
  private rise = 0;
  constructor() {
    super();
    const t = PAD_H * U;
    this.mid.add(new THREE.Mesh(new RoundedBoxGeometry(1, t, t * 1.5, 2, 0.02), lacquer('#1c2f9e')), new THREE.Mesh(new THREE.BoxGeometry(1, t * 0.26, 0.01).translate(0, 0, t * 0.76), this.neon));
    this.mid.add(bunch([new THREE.BoxGeometry(1, t * 0.17, t * 1.58).translate(0, t * 0.47, 0), new THREE.BoxGeometry(1, t * 0.17, t * 1.58).translate(0, -t * 0.47, 0)], satin('#cf9a48')));
    for (const s of [-1, 1]) {
      const end = new THREE.Group(), gold = [new THREE.SphereGeometry(t * 0.62, 20, 14).scale(0.92, 1, 1.24), new THREE.CylinderGeometry(t * 0.74, t * 0.74, 0.035, 24).rotateZ(Math.PI / 2).scale(1, 1, 1.16).translate(-s * 0.03, 0, 0)];
      end.add(bunch(gold, satin('#d9a548'))); const gem = new THREE.Mesh(new THREE.SphereGeometry(t * 0.26, 14, 10), this.neon); gem.position.set(s * t * 0.16, 0, t * 0.66); end.add(gem);
      const gun = bunch([new THREE.CylinderGeometry(0.045, 0.06, 0.2, 14).translate(0, 0.1, 0), new THREE.CylinderGeometry(0.066, 0.066, 0.035, 14).translate(0, 0.2, 0)], satin('#e0b05a')); gun.position.set(-s * 0.12, 0, 0); end.add(gun); this.guns.push(gun);
      this.ends.push(end); this.add(end);
    }
    this.add(this.mid); this.position.set(0, py(PAD_Y), 0.02);
  }
  set(x: number, w: number, cannon: boolean, dt: number) {
    const l = w * U - 0.2; this.position.x = px(x); this.mid.scale.x = l; this.ends[0].position.x = -l / 2 - 0.02; this.ends[1].position.x = l / 2 + 0.02;
    this.rise += ((cannon ? 1 : 0) - this.rise) * Math.min(1, dt * 10); for (const g of this.guns) { g.scale.y = Math.max(0.01, this.rise); g.visible = this.rise > 0.03; }
  }
}

// ---- everything together --------------------------------------------------------------------------

interface Shard { x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; rz: number; vr: number; s: number; t: number; cell: number }
interface Spark { x: number; y: number; vx: number; vy: number; t: number; life: number; s: number; color: string; kind: 'dot' | 'ring' | 'star' }

export class WallView extends THREE.Group {
  readonly stand: Stand;
  readonly paddle = new Paddle();
  private readonly tiles: Swarm;
  private readonly bits: Swarm;
  private readonly balls: Swarm;
  private readonly medals: Swarm;
  private readonly lights = new Lights(520);
  private readonly net: THREE.Mesh;
  private readonly lamp = new THREE.PointLight('#ff9a3c', 2.6, 3.4, 1.6);
  private readonly shards: Shard[] = [];
  private readonly sparks: Spark[] = [];
  private readonly glow = new Map<number, number>();
  private readonly tails = new Map<number, { x: number; y: number }[]>();
  private outside = '';
  private age = 0;
  private clock = 0;
  private heat = 0;

  constructor(private readonly jellies: Creature[], back: THREE.Texture) {
    super();
    this.stand = new Stand({ w: FW, h: FH, d: 0.56, tint: '#3b1470', lamp: '#ffb45a', top: 'beam', back });
    const map = tiles();
    this.tiles = new Swarm(new RoundedBoxGeometry(U * 0.97, U * 0.97, U * 0.62, 2, U * 0.05), new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.4, roughness: 0.14, metalness: 0.05 }), 96, 6, 5);
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.42, 0, 0.55, -0.3, 0, 0.05, 0.6, 0], 3)); tri.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0.2, 0.25, 0.8, 0.3, 0.5, 0.92], 2));
    this.bits = new Swarm(tri, new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.55, roughness: 0.08, side: THREE.DoubleSide, transparent: true, opacity: 0.88 }), 260, 6, 5);
    this.balls = new Swarm(new THREE.SphereGeometry(R * U, 22, 16), new THREE.MeshBasicMaterial({ map: lava(), toneMapped: false }), 12);
    this.medals = new Swarm(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 30).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ map: medals(), roughness: 0.3, metalness: 0.1, emissive: '#6b4a1a', emissiveIntensity: 0.35 }), 12, 3, 3);
    this.net = new THREE.Mesh(new THREE.BoxGeometry(FW, 0.035, 0.05), new THREE.MeshBasicMaterial({ color: '#7ff5ff', toneMapped: false })); this.net.position.set(0, py(0.3), 0);
    for (const j of jellies) { j.visible = false; this.add(j); }
    this.lamp.position.z = 0.5;
    this.add(this.stand, this.tiles, this.bits, this.balls, this.medals, this.paddle, this.net, this.lamp, this.lights);
  }
  static async make(level: number) {
    const [back, ...jellies] = await Promise.all([windowPane(level), Creature.make('jelly', U * 1.5), Creature.make('jelly', U * 1.5)] as const);
    jellies.forEach((j, i) => j.tint(i ? '#8d6bff' : '#ff6ac0', 0.45));
    const v = new WallView(jellies, back); v.outside = viewOf(level)[0]; return v;
  }

  /** A new wall: its tiles spring into place, and the window behind may show another sky. */
  lay(level: number) {
    this.age = 0; this.glow.clear(); this.tails.clear(); this.shards.length = 0;
    const to = viewOf(level)[0]; if (to === this.outside) return;
    this.outside = to;
    void windowPane(level).then(map => { const m = this.stand.pane!.material as THREE.MeshBasicMaterial; if (this.outside !== to || !this.parent) { map.dispose(); return; } m.map?.dispose(); m.map = map; m.needsUpdate = true; });
  }
  hit(id: number) { this.glow.set(id, 1); }
  /** Glass flies apart. */
  smash(x: number, y: number, hue: number, power = 1) {
    const n = (calm() ? 3 : 7) * power;
    for (let i = 0; i < n && this.shards.length < 250; i++) { const a = Math.random() * 6.3, v = 0.8 + Math.random() * 2.2; this.shards.push({ x: px(x) + Math.cos(a) * U * 0.25, y: py(y) + Math.sin(a) * U * 0.25, z: 0.12, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 1, vz: 0.6 + Math.random() * 2.4, rx: Math.random() * 6, rz: Math.random() * 6, vr: (Math.random() - 0.5) * 16, s: U * (0.24 + Math.random() * 0.34), t: 0, cell: hue }); }
    this.spray(x, y, HUES[hue] ?? '#ffd27a', 3);
  }
  spray(x: number, y: number, color: string, n: number, speed = 2.6) { for (let i = 0; i < n && this.sparks.length < 160; i++) { const a = Math.random() * 6.3, v = speed * (0.3 + Math.random() * 0.8); this.sparks.push({ x: px(x), y: py(y), vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.35 + Math.random() * 0.3, s: 0.1 + Math.random() * 0.1, color, kind: i % 3 ? 'dot' : 'star' }); } }
  ring(x: number, y: number, color: string, size = 1) { this.sparks.push({ x: px(x), y: py(y), vx: 0, vy: 0, t: 0, life: 0.38, s: size, color, kind: 'ring' }); }
  boom(x: number, y: number) { this.ring(x, y, '#ffb347', 2.2); this.ring(x, y, '#ff5a2a', 1.4); this.spray(x, y, '#ffcf6a', 14, 4.4); this.heat = 1; }

  draw(h: Hall, dt: number, waiting: boolean) {
    this.age += dt; this.clock += dt; this.heat = Math.max(0, this.heat - dt * 2);
    const { lights } = this; lights.begin();
    // The wall.
    this.tiles.begin();
    for (const row of h.rows) for (const t of row) {
      if (!t) continue;
      const p = h.place(t), late = (Math.abs(t.col - 4.5) * 0.05 + t.row * 0.045), k = Math.min(1, Math.max(0, (this.age - late) / 0.34)), s = k >= 1 ? 1 : k <= 0 ? 0 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
      if (s <= 0) continue;
      let q = this.glow.get(t.id) ?? 0; if (q > 0) { q = Math.max(0, q - dt * 3.4); this.glow.set(t.id, q); }
      const beat = t.kind === 'bomb' ? 0.25 + 0.25 * Math.sin(this.clock * 5 + t.col) : t.kind === 'prize' ? 0.12 + 0.12 * Math.sin(this.clock * 3 + t.col) : 0;
      this.tiles.put(cellOf(t), px(p.x) + Math.sin(q * 26) * q * 0.02, py(p.y), q * 0.05, { s, rz: Math.sin(q * 22) * q * 0.05, glow: q * 0.9 + beat });
    }
    this.tiles.done();
    // Shards and sparks.
    this.bits.begin();
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const b = this.shards[i]; b.t += dt; b.vy -= 9 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.rx += b.vr * dt; b.rz += b.vr * 0.6 * dt;
      if (b.t > 1.25 || b.y < -0.6) { this.shards.splice(i, 1); continue; }
      this.bits.put(b.cell, b.x, b.y, b.z, { s: b.s * Math.min(1, (1.25 - b.t) * 3), rx: b.rx, rz: b.rz });
    }
    this.bits.done();
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i]; p.t += dt; const k = p.t / p.life; if (k >= 1) { this.sparks.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 2.4 * dt; p.vy *= 1 - 2.4 * dt;
      if (p.kind === 'ring') lights.ring(p.x, p.y, 0.3, p.s * (0.25 + 0.75 * (1 - (1 - k) ** 2)), p.color, (1 - k) * 0.9); else if (p.kind === 'star') lights.star(p.x, p.y, 0.32, p.s * 3.2 * (1 - k * 0.5), p.color, 1 - k, p.t * 5); else lights.dot(p.x, p.y, 0.32, p.s * 2, p.color, 1 - k);
    }
    // The balls with their tails of fire.
    const fire = h.has('fire'), slow = h.has('slow'), body = fire ? ['#fff3c0', '#ffb020', '#ff4a08', '#8a1200'] : slow ? ['#e6fbff', '#58d8ff', '#2a6cff', '#0a1a80'] : ['#fff2c4', '#ffc04a', '#ff7a1c', '#7a2400'], big = fire ? 1.75 : 1;
    this.balls.begin(); const seen = new Set<number>(); let first = true;
    for (const b of h.balls) {
      seen.add(b.id); const x = px(b.x), y = py(b.y); let tail = this.tails.get(b.id); if (!tail) this.tails.set(b.id, tail = []);
      const last = tail[0]; if (!last || Math.hypot(last.x - x, last.y - y) > 0.055) { tail.unshift({ x, y }); if (tail.length > (fire ? 15 : 10)) tail.pop(); } else if (b.stuck !== null && tail.length > 1) tail.pop();
      this.balls.put(0, x, y, 0.08, { rx: -this.clock * 7, ry: this.clock * 3, s: fire ? 1.12 : 1, color: slow ? ICE : undefined });
      const turn = Math.atan2(-b.vx, b.vy) + Math.PI;
      tail.forEach((p, i) => { if (!i) return; const k = 1 - i / tail!.length, w = 0.5 + 0.5 * Math.sin(this.clock * 40 + i * 2.1 + b.id); lights.dot(p.x + (w - 0.5) * 0.05, p.y + (w - 0.5) * 0.04, 0.06, R * U * 4.6 * big * (0.35 + k * 0.65), k > 0.66 ? body[1] : k > 0.33 ? body[2] : body[3], k * 0.5); });
      if (b.stuck === null) lights.flame(x + Math.sin(turn) * -0.1 * big, y + Math.cos(turn) * 0.1 * big, 0.1, R * U * 5.2 * big, turn, body[1], 0.75, 1.6);
      lights.dot(x, y, 0.12, R * U * 6.4 * big, body[2], 0.62); lights.dot(x, y, 0.2, R * U * 3.2, body[0], 0.6);
      if (first) { this.lamp.position.set(x, y, 0.55); this.lamp.color.set(slow ? '#5ab4ff' : '#ff9a3c'); this.lamp.intensity = (fire ? 5 : 2.6) + this.heat * 5; first = false; }
    }
    for (const id of this.tails.keys()) if (!seen.has(id)) this.tails.delete(id);
    if (!h.balls.length) this.lamp.intensity = this.heat * 5;
    this.balls.done();
    // Where the ball will go.
    if (waiting) for (const b of h.balls) if (b.stuck !== null) { const a = h.swing + b.stuck * 0.35; for (let i = 1; i < 9; i++) { const l = i * 0.24 + ((this.clock * 0.5) % 0.24); lights.dot(px(b.x) + Math.sin(a) * l, py(b.y) + Math.cos(a) * l, 0.1, 0.13, '#fff0b8', 1 - i / 9.5); } }
    // Medallions, bolts, jellyfish, the net.
    this.medals.begin();
    for (const d of h.drops) { const bad = d.what === 'small'; this.medals.put(POWERS.indexOf(d.what), px(d.x), py(d.y), 0.16, { ry: Math.sin(this.clock * 4 + d.id) * 0.55, rz: Math.sin(this.clock * 2.6 + d.id) * 0.12, s: 1 + 0.05 * Math.sin(this.clock * 8) }); lights.dot(px(d.x), py(d.y), 0.05, 0.85, bad ? '#ff3a3a' : '#ffd07a', 0.42); }
    this.medals.done();
    for (const s of h.shots) { lights.star(px(s.x), py(s.y), 0.1, 0.34, '#ffe08a', 1); lights.flame(px(s.x), py(s.y) - 0.08, 0.1, 0.17, 0, '#ff9a2a', 0.9, 2.2); }
    this.jellies.forEach((j, i) => { const g = h.guests[i]; j.visible = !!g; if (g) { j.position.set(px(g.x), py(g.y), -0.06); j.rotation.set(0.12, Math.sin(g.t) * 0.4 + g.vx * 0.3, Math.sin(g.t * 1.6) * 0.14); j.tick(dt); lights.dot(px(g.x), py(g.y), -0.18, 1.1, i ? '#7a5aff' : '#ff5ab8', 0.3); } });
    this.net.visible = h.net; if (h.net) for (let i = 0; i <= 10; i++) lights.dot(px(i), py(0.3), 0.05, 0.36, '#4fe9ff', 0.4 + 0.2 * Math.sin(this.clock * 6 + i));
    // The paddle.
    this.paddle.set(h.pad.x, h.pad.w, h.has('cannon'), dt);
    this.paddle.neon.color.set(h.has('catch') ? '#7dffb0' : h.has('small') ? '#ff7a6a' : h.has('wide') ? '#ffe08a' : '#5ff0ff');
    lights.dot(px(h.pad.x), py(PAD_Y) - 0.06, -0.05, h.pad.w * U * 1.15, h.has('catch') ? '#2aff90' : '#2a7dff', 0.34);
    this.stand.lamps.emissiveIntensity = 0.6 + this.heat * 1.6 + Math.min(0.8, h.chain * 0.06);
    lights.done();
  }
}
const ICE = new THREE.Color('#8fd8ff');

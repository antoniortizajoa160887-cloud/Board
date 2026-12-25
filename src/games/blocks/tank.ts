/** The picture of Reef Blocks: a lit tank in a golden frame, glass blocks with sea signs, bubbles. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { canvas, mix, paint, rounded, type G } from '../../kit/paint';
import { Stand } from '../../kit/stand';
import { Swarm } from '../../kit/swarm';
import { H, TIDE, W } from '../../rules/reefBlocks';

/** The size of one block. */
export const C = 0.4;
export const TW = W * C, TH = H * C;
export const cx = (x: number) => (x + 0.5) * C - TW / 2;
export const cy = (y: number) => (y + 0.5) * C;

export const HUES = ['#14c2ad', '#ff6a55', '#ffb224', '#9a5cff', '#2f86ff', '#ff5aa6', '#63cf3f', '#7fd8ff'];
const DEEP = ['#036a66', '#a81f2e', '#b05c05', '#4a1fa8', '#0f3fae', '#a81d68', '#1f7d2c', '#2480b5'];

/** A sign for every colour, so nobody has to tell colours apart. */
function sign(g: G, k: number, x: number, y: number, r: number) {
  g.save(); g.translate(x, y); g.beginPath();
  if (k === 0) for (const o of [-0.45, 0.05, 0.55]) { g.moveTo(-r, o * r); g.bezierCurveTo(-r * 0.6, (o - 0.55) * r, -r * 0.3, (o - 0.55) * r, 0, o * r); g.bezierCurveTo(r * 0.3, (o + 0.55) * r, r * 0.6, (o + 0.55) * r, r, o * r); }
  else if (k === 1) for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.46 : r; if (i) g.lineTo(Math.cos(a) * q, Math.sin(a) * q); else g.moveTo(Math.cos(a) * q, Math.sin(a) * q); }
  else if (k === 2) { for (let i = 0; i <= 6; i++) { const a = Math.PI + (i * Math.PI) / 6; g.moveTo(0, r * 0.75); g.lineTo(Math.cos(a) * r, Math.sin(a) * r * 1.05 + r * 0.15); } g.moveTo(-r, r * 0.15); g.arc(0, r * 0.15, r, Math.PI, 0); }
  else if (k === 3) for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; g.moveTo(Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.4); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  else if (k === 4) { g.moveTo(-r, 0); g.quadraticCurveTo(-r * 0.1, -r * 0.95, r * 0.55, 0); g.quadraticCurveTo(-r * 0.1, r * 0.95, -r, 0); g.moveTo(r * 0.5, 0); g.lineTo(r, -r * 0.5); g.lineTo(r, r * 0.5); g.lineTo(r * 0.5, 0); }
  else if (k === 5) for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * Math.PI * 2) / 5; g.moveTo(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98); g.arc(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56, r * 0.42, a, a + Math.PI * 2); }
  else if (k === 6) { g.moveTo(0, r); g.lineTo(0, -r * 0.2); for (const s of [-1, 1]) for (const o of [-0.35, 0.3]) { g.moveTo(0, (o + 0.35) * r); g.quadraticCurveTo(s * r * 0.95, (o + 0.2) * r, s * r * 0.8, (o - 0.55) * r); g.quadraticCurveTo(s * r * 0.1, (o - 0.3) * r, 0, (o + 0.35) * r); } }
  else { g.moveTo(0, -r); g.bezierCurveTo(r * 0.3, -r * 0.35, r * 0.75, 0, r * 0.68, r * 0.42); g.arc(0, r * 0.35, r * 0.68, 0.1, Math.PI - 0.1); g.bezierCurveTo(-r * 0.75, 0, -r * 0.3, -r * 0.35, 0, -r); }
  g.restore();
}

/** One side of a block: lit from inside, bright rim, its sign pressed into the glass. */
function face(g: G, k: number, x: number, y: number, s: number) {
  g.save(); g.translate(x, y);
  g.fillStyle = DEEP[k]; g.fillRect(0, 0, s, s);
  const q = g.createRadialGradient(s * 0.5, s * 0.42, s * 0.04, s * 0.5, s * 0.5, s * 0.66);
  q.addColorStop(0, mix(HUES[k], '#ffffff', 0.38)); q.addColorStop(0.45, HUES[k]); q.addColorStop(1, DEEP[k]);
  g.fillStyle = q; g.fillRect(0, 0, s, s);
  g.lineWidth = s * 0.055; g.strokeStyle = mix(HUES[k], '#ffffff', 0.62); rounded(g, s * 0.045, s * 0.045, s * 0.91, s * 0.91, s * 0.15); g.stroke();
  g.lineWidth = s * 0.02; g.strokeStyle = 'rgba(4,8,40,.28)'; rounded(g, s * 0.095, s * 0.095, s * 0.81, s * 0.81, s * 0.11); g.stroke();
  g.lineCap = g.lineJoin = 'round'; g.lineWidth = s * 0.062;
  g.strokeStyle = 'rgba(5,10,48,.34)'; sign(g, k, s * 0.5, s * 0.535, s * 0.235); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.86)'; sign(g, k, s * 0.5, s * 0.515, s * 0.235); g.stroke();
  const t = g.createLinearGradient(0, s * 0.08, 0, s * 0.36); t.addColorStop(0, 'rgba(255,255,255,.62)'); t.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = t; rounded(g, s * 0.13, s * 0.1, s * 0.74, s * 0.24, s * 0.1); g.fill();
  g.restore();
}
const faces = () => paint(1024, 512, g => { for (let k = 0; k < 8; k++) face(g, k, (k % 4) * 256, Math.floor(k / 4) * 256, 256); }, { mip: true });

/** The same block for buttons and rules. */
const urls: string[] = [];
export function blockUrl(k: number): string {
  if (!urls[k]) { const [c, g] = canvas(96, 96); g.save(); rounded(g, 2, 2, 92, 92, 18); g.clip(); face(g, k, 0, 0, 96); g.restore(); urls[k] = c.toDataURL(); }
  return urls[k];
}

const DEPTHS: [string, string, string][] = [['#1c8f9e', '#0a3a6b', '#061538'], ['#2f7fc4', '#123a8a', '#0a1240'], ['#7a5bd0', '#33237f', '#120d3c'], ['#c2558f', '#5a2170', '#1a0c38'], ['#d9803f', '#6b2b4a', '#1c0d30']];
/** The water behind the blocks: light from above, soft shafts, faint lines for the columns. */
export function waterPane(level: number) {
  const [a, b, c] = DEPTHS[Math.floor((level - 1) / 2) % DEPTHS.length];
  return paint(540, 960, (g, w, h) => {
    const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, a); q.addColorStop(0.3, b); q.addColorStop(1, c); g.fillStyle = q; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const x = w * (0.02 + i * 0.19), v = g.createLinearGradient(0, 0, 0, h * 0.85); v.addColorStop(0, 'rgba(190,240,255,.2)'); v.addColorStop(1, 'rgba(190,240,255,0)');
      g.fillStyle = v; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w * 0.09, 0); g.lineTo(x + w * (0.02 + i * 0.03), h * 0.85); g.lineTo(x - w * 0.14, h * 0.85); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    for (let x = 0; x < W; x++) { g.fillStyle = x % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,20,.1)'; g.fillRect((x * w) / W, 0, w / W, h); }
    // Weed and rocks far behind.
    g.fillStyle = 'rgba(4,10,36,.55)';
    g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 18) g.lineTo(x, h - 46 - 30 * Math.sin(x * 0.019 + 1) - 16 * Math.sin(x * 0.061)); g.lineTo(w, h); g.fill();
    g.strokeStyle = 'rgba(4,14,44,.5)'; g.lineCap = 'round';
    for (let i = 0; i < 9; i++) { const x = 24 + i * 62 + 14 * Math.sin(i * 5), top = h - 150 - 90 * Math.abs(Math.sin(i * 2.3)); g.lineWidth = 9; g.beginPath(); g.moveTo(x, h); g.bezierCurveTo(x - 26, h - 70, x + 30, top + 60, x + 6, top); g.stroke(); }
    const e = g.createLinearGradient(0, 0, w, 0); e.addColorStop(0, 'rgba(0,0,20,.5)'); e.addColorStop(0.09, 'rgba(0,0,20,0)'); e.addColorStop(0.91, 'rgba(0,0,20,0)'); e.addColorStop(1, 'rgba(0,0,20,.5)'); g.fillStyle = e; g.fillRect(0, 0, w, h);
  });
}

/** The glass in front: two soft streaks. */
const shine = () => paint(270, 480, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  for (const [x, ww, a] of [[0.1, 0.16, 0.13], [0.32, 0.05, 0.1]] as const) { const q = g.createLinearGradient(0, 0, 0, h * 0.8); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(w * (x + 0.34), 0); g.lineTo(w * (x + 0.34 + ww), 0); g.lineTo(w * (x - 0.1 + ww), h * 0.8); g.lineTo(w * (x - 0.1), h * 0.8); g.fill(); }
});
const bubble = () => paint(128, 128, (g, w) => {
  const q = g.createRadialGradient(w * 0.5, w * 0.5, w * 0.2, w * 0.5, w * 0.5, w * 0.47); q.addColorStop(0, 'rgba(190,240,255,.05)'); q.addColorStop(0.8, 'rgba(200,245,255,.3)'); q.addColorStop(0.94, 'rgba(240,252,255,.95)'); q.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = q; g.fillRect(0, 0, w, w); g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(w * 0.35, w * 0.3, w * 0.09, w * 0.055, -0.7, 0, 7); g.fill();
}, { mip: true });
const outline = () => paint(128, 128, (g, w) => { g.clearRect(0, 0, w, w); g.fillStyle = 'rgba(255,255,255,.13)'; rounded(g, 12, 12, w - 24, w - 24, 20); g.fill(); g.lineWidth = 9; g.strokeStyle = 'rgba(255,240,200,.95)'; g.stroke(); }, { mip: true });

interface Bub { x: number; y: number; z: number; r: number; v: number; t: number }

export class TankView extends THREE.Group {
  readonly blocks: Swarm;
  readonly ghosts: Swarm;
  readonly pearls: Swarm;
  private readonly foam: Swarm;
  readonly stand: Stand;
  private readonly bubs: Bub[] = [];
  private readonly wave: THREE.Mesh;
  private next = 0;
  private clock = 0;

  constructor() {
    super();
    this.stand = new Stand({ w: TW, h: TH, d: 0.56, tint: '#16246e', lamp: '#4fe6d6', top: 'fans', back: waterPane(1) });
    const map = faces();
    this.blocks = new Swarm(new RoundedBoxGeometry(C * 0.965, C * 0.965, C * 0.94, 3, C * 0.13), new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.36, roughness: 0.12, metalness: 0.02, envMapIntensity: 1.1 }), 260, 4, 2);
    this.blocks.castShadow = false;
    this.ghosts = new Swarm(new THREE.PlaneGeometry(C * 0.98, C * 0.98), new THREE.MeshBasicMaterial({ map: outline(), transparent: true, depthWrite: false, toneMapped: false }), 8);
    this.pearls = new Swarm(new THREE.SphereGeometry(C * 0.25, 22, 16), new THREE.MeshStandardMaterial({ color: '#fff1c9', emissive: '#c98a2a', emissiveIntensity: 0.55, roughness: 0.14, metalness: 0.3 }), 90);
    this.foam = new Swarm(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: bubble(), transparent: true, depthWrite: false, toneMapped: false }), 120);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(TW, TH), new THREE.MeshBasicMaterial({ map: shine(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); glass.position.set(0, TH / 2, 0.3); glass.renderOrder = 6;
    // The surface of the water, and the tide that rolls over it.
    this.wave = new THREE.Mesh(new THREE.PlaneGeometry(TW, 0.09), new THREE.MeshBasicMaterial({ color: '#d9fbff', transparent: true, opacity: 0.75, toneMapped: false })); this.wave.position.set(0, TH - 0.02, -0.24);
    this.foam.renderOrder = 5; this.ghosts.renderOrder = 3;
    this.add(this.stand, this.blocks, this.pearls, this.ghosts, this.foam, glass, this.wave);
  }
  /** Another water behind the blocks. */
  tint(level: number) { const m = this.stand.pane!.material as THREE.MeshBasicMaterial; m.map?.dispose(); m.map = waterPane(level); m.needsUpdate = true; }
  /** Bubbles burst out of a place. */
  fizz(x: number, y: number, n = 4) { for (let i = 0; i < n; i++) this.bubs.push({ x: x + (Math.random() - 0.5) * C, y: y + (Math.random() - 0.5) * C, z: 0.26 + Math.random() * 0.1, r: 0.03 + Math.random() * 0.06, v: 1.4 + Math.random() * 2.2, t: Math.random() * 6 }); }
  /** Bubbles rise all the time; `power` is how full the tide is. */
  flow(dt: number, power: number) {
    this.clock += dt; this.next -= dt;
    if (this.next < 0 && this.bubs.length < 100) { this.next = 0.42; this.bubs.push({ x: (Math.random() - 0.5) * TW * 0.94, y: 0.1, z: -0.22, r: 0.02 + Math.random() * 0.045, v: 0.5 + Math.random() * 0.6, t: Math.random() * 6 }); }
    this.foam.begin();
    for (let i = this.bubs.length - 1; i >= 0; i--) {
      const b = this.bubs[i]; b.y += b.v * dt; b.t += dt;
      if (b.y > TH - 0.05) { this.bubs.splice(i, 1); continue; }
      this.foam.put(0, b.x + Math.sin(b.t * 4) * 0.035, b.y, b.z, { s: b.r * 2 });
    }
    this.foam.done();
    this.wave.position.y = TH - 0.03 + Math.sin(this.clock * 1.7) * 0.012;
    this.stand.lamps.emissiveIntensity = 0.45 + (power / TIDE) * 0.9 + (power >= TIDE ? 0.6 * Math.sin(this.clock * 6) : 0);
  }
}

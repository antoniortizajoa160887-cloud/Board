/** Felt tables with padded rails, gold trims and printed cloth. */
import * as THREE from 'three';
import { shared } from '../engine/stage';
import { profile } from '../state/save';
import { bounds, clothTile, goldMetal, grow, leather, sheet, sweep, wood, type P2 } from './shapes';
import { canvas, gold, paint, type G } from './paint';

export interface Felt { id: string; name: readonly [string, string]; main: string; deep: string; line: string }

/** Cloth colours. `house` takes the colour of the room; the others can be unlocked. */
export const FELTS: Felt[] = [
  { id: 'casino', name: ['Burgundy', 'Borgoña'], main: '#7d1431', deep: '#3f0819', line: '#f0c56a' },
  { id: 'cards', name: ['Emerald', 'Esmeralda'], main: '#0f7a53', deep: '#063b2b', line: '#f0cf86' },
  { id: 'boards', name: ['Plum', 'Ciruela'], main: '#6b2c68', deep: '#371336', line: '#ffcf9a' },
  { id: 'arcade', name: ['Violet', 'Violeta'], main: '#4a2aa8', deep: '#201056', line: '#9fe9ff' },
  { id: 'lagoon', name: ['Lagoon', 'Laguna'], main: '#0f7f8e', deep: '#063c4e', line: '#ffe0a0' },
  { id: 'midnight', name: ['Midnight', 'Medianoche'], main: '#23307f', deep: '#0c1238', line: '#f3cd7a' },
  { id: 'coral', name: ['Coral', 'Coral'], main: '#c2483d', deep: '#6b1a1f', line: '#ffe2a8' },
];
export const feltOf = (room: string): Felt => {
  const pick = profile.look.felt === 'house' ? room : profile.look.felt;
  return FELTS.find(f => f.id === pick) ?? FELTS[0];
};

/** The same cloth, darker: for tables that are seen from straight above, where the lamp shines right on them. */
export const deeper = (f: Felt, k = 0.5): Felt => ({ ...f, main: `#${new THREE.Color(f.main).lerp(new THREE.Color(f.deep), k).getHexString()}`, deep: `#${new THREE.Color(f.deep).multiplyScalar(1 - k * 0.5).getHexString()}` });

export interface TableOptions {
  shape: P2[];
  felt: Felt;
  /** Draws lines and words on the cloth. The canvas covers the box around the outline. */
  print?: (g: G, at: Print) => void;
  /** The leather of the rail. */
  rail?: string;
  /** Rail width; 0 leaves it out. */
  railWidth?: number;
  /** Height of a padded wall between the cloth and the rail, for tables that dice are thrown on. */
  wall?: number;
  /** Picture points per world unit. */
  detail?: number;
}

/** Turns table places into places on the print. */
export interface Print { w: number; h: number; s: number; x(v: number): number; y(z: number): number; felt: Felt }

export class Table extends THREE.Group {
  readonly cloth: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  constructor(private readonly o: TableOptions) {
    super();
    this.cloth = new THREE.Mesh(sheet(o.shape), new THREE.MeshStandardMaterial({ map: this.draw(), roughness: 0.95, metalness: 0, envMapIntensity: 0.35 }));
    this.cloth.receiveShadow = true;
    this.add(this.cloth);
    const rw = o.railWidth ?? 0.3, up = o.wall ?? 0;
    if (rw > 0) {
      const add = (g: THREE.BufferGeometry, m: THREE.Material, cast = true, y = up) => { const x = new THREE.Mesh(g, m); x.position.y = y; x.castShadow = cast; x.receiveShadow = true; this.add(x); };
      if (up) add(sweep(o.shape, [[0, 0], [0, up]], 5.5), quilt(o.rail ?? '#24337d'), true, 0);
      // A gold line where cloth and rail meet, the padded rail, a second gold line, and the wooden side.
      add(sweep(o.shape, [[-0.012, 0], [-0.008, 0.022], [0.012, 0.03], [0.034, 0.024], [0.04, 0]]), goldMetal(), false);
      const pad: [number, number][] = [];
      for (let i = 0; i <= 12; i++) { const a = Math.PI - (i / 12) * Math.PI; pad.push([0.04 + rw / 2 + (Math.cos(a) * rw) / 2, 0.02 + Math.sin(a) ** 0.72 * rw * 0.44]); }
      add(sweep(o.shape, pad, 2.4), leather(o.rail ?? '#24337d'));
      const e = 0.04 + rw;
      add(sweep(o.shape, [[e - 0.01, 0.03], [e + 0.012, 0.035], [e + 0.03, 0.01], [e + 0.024, -0.03], [e, -0.045]]), goldMetal());
      add(sweep(o.shape, [[e + 0.004, -0.04], [e - 0.02, -0.16], [e - 0.1, -0.34 - up], [e - 0.3, -0.5 - up]], 0.9), wood());
    }
  }

  private draw() {
    const b = bounds(this.o.shape), s = this.o.detail ?? 190, w = Math.round(b.w * s), h = Math.round(b.d * s), f = this.o.felt;
    return paint(w, h, g => {
      const q = g.createRadialGradient(w / 2, h * 0.5, 0, w / 2, h * 0.5, Math.max(w, h) * 0.62);
      q.addColorStop(0, f.main); q.addColorStop(0.6, f.main); q.addColorStop(1, f.deep);
      g.fillStyle = q; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.34;
      g.fillStyle = g.createPattern(clothTile(), 'repeat')!; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      this.o.print?.(g, { w, h, s, felt: f, x: v => (v - b.x) * s, y: z => (z - b.z) * s });
    });
  }

  /** Prints the cloth again, after a change of language or colour. */
  reprint(felt?: Felt) {
    if (felt) this.o.felt = felt;
    this.cloth.material.map?.dispose();
    this.cloth.material.map = this.draw();
    this.cloth.material.needsUpdate = true;
  }
}

/** Padded diamonds with a gold stud where they meet. */
const quilts = new Map<string, THREE.Material>();
function quilt(color: string) {
  let m = quilts.get(color);
  if (!m) {
    const tile = (bump: boolean) => paint(128, 128, (g, w) => {
      g.fillStyle = bump ? '#fff' : color; g.fillRect(0, 0, w, w);
      for (const [x, y] of [[0, 0], [w, 0], [0, w], [w, w], [w / 2, w / 2]]) {
        const q = g.createRadialGradient(x, y - w / 2, 0, x, y - w / 2, w * 0.5);
        q.addColorStop(0, bump ? '#fff' : 'rgba(255,255,255,.16)'); q.addColorStop(1, bump ? 'rgba(90,90,90,0)' : 'rgba(255,255,255,0)');
        g.fillStyle = q; g.fillRect(0, 0, w, w);
      }
      g.strokeStyle = bump ? '#222' : 'rgba(0,0,0,.42)'; g.lineWidth = w * 0.045;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(w, w); g.moveTo(w, 0); g.lineTo(0, w); g.stroke();
      for (const [x, y] of [[0, 0], [w, 0], [0, w], [w, w], [w / 2, w / 2]]) { g.fillStyle = bump ? '#fff' : '#f2c76b'; g.beginPath(); g.arc(x, y, w * 0.06, 0, 7); g.fill(); }
    }, { color: !bump, repeat: true });
    quilts.set(color, (m = shared(new THREE.MeshStandardMaterial({ map: shared(tile(false)), bumpMap: shared(tile(true)), bumpScale: 2.2, roughness: 0.5, metalness: 0.02 }))));
  }
  return m;
}

/** A band of deco scales that runs around the cloth, `from` and `to` inside its edge. */
export function printBand(g: G, at: Print, shape: P2[], from: number, to: number, power = 0.13, size = 0.13) {
  const r = Math.round(size * at.s), [tile, t] = canvas(r * 2, r * 2);
  t.strokeStyle = at.felt.line;
  t.lineWidth = r * 0.075;
  for (let row = -2; row < 4; row++) for (let col = -1; col < 3; col++) {
    const x = col * 2 * r + (row & 1 ? r : 0), y = (row + 1) * r;
    t.globalCompositeOperation = 'destination-out'; t.beginPath(); t.arc(x, y, r, 0, 7); t.fill();
    t.globalCompositeOperation = 'source-over';
    for (const k of [0.95, 0.66, 0.37]) { t.beginPath(); t.arc(x, y, r * k, 0, 7); t.stroke(); }
  }
  g.save();
  g.beginPath();
  for (const inset of [from, to]) { grow(shape, -inset).forEach(([x, z], i) => (i ? g.lineTo(at.x(x), at.y(z)) : g.moveTo(at.x(x), at.y(z)))); g.closePath(); }
  g.clip('evenodd');
  g.fillStyle = 'rgba(0,0,0,.13)'; g.fillRect(0, 0, at.w, at.h);
  g.globalAlpha = power; g.fillStyle = g.createPattern(tile, 'repeat')!; g.fillRect(0, 0, at.w, at.h);
  g.restore();
  printEdge(g, at, shape, to, 0.009);
}

/** The border line that follows the edge of the cloth. */
export function printEdge(g: G, at: Print, shape: P2[], inset = 0.12, width = 0.014) {
  const p = grow(shape, -inset);
  g.beginPath();
  p.forEach(([x, z], i) => (i ? g.lineTo(at.x(x), at.y(z)) : g.moveTo(at.x(x), at.y(z))));
  g.closePath();
  g.lineWidth = width * at.s;
  g.strokeStyle = gold(g, 0, 0, at.w, at.h);
  g.globalAlpha = 0.8;
  g.stroke();
  g.globalAlpha = 1;
}

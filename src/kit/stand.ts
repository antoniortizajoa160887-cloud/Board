/** The standing golden frame of the wall games: two fluted columns on a plinth, with a pane behind. The inside runs from y = 0 to h. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { bunch, lacquer, satin } from './shapes';

export interface StandLook {
  w: number; h: number;
  /** Depth of the inside. */
  d?: number;
  /** Colour of the lacquer between the gold, and of the lamps on the columns. */
  tint: string; lamp: string;
  /** The picture behind everything. */
  back?: THREE.Texture;
  /** A beam across the top, or only fans in the upper corners. */
  top?: 'beam' | 'fans' | 'none';
  /** Width of a column. */
  post?: number;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number, r = 0.02) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)).translate(x, y, z);
const rod = (r: number, h: number, x: number, y: number, z: number) => new THREE.CylinderGeometry(r, r, h, 14, 1).translate(x, y, z);

/** A fan of rays that opens from a corner; every other ray is left out. */
function fan(x: number, y: number, z: number, r: number, from: number, to: number, n: number, odd: boolean): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [], step = (to - from) / n;
  for (let i = odd ? 1 : 0; i < n; i += 2) {
    const s = new THREE.Shape(), a = from + i * step, b = a + step, r0 = r * 0.16;
    s.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); s.lineTo(Math.cos(a) * r, Math.sin(a) * r); s.absarc(0, 0, r, a, b, false); s.lineTo(Math.cos(b) * r0, Math.sin(b) * r0);
    out.push(new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false, curveSegments: 6 }).translate(x, y, z));
  }
  return out;
}

export class Stand extends THREE.Group {
  /** The lamps on top of the columns; their glow can follow the game. */
  readonly lamps: THREE.MeshStandardMaterial;
  readonly pane: THREE.Mesh | null = null;
  /** Half the width including the columns. */
  readonly half: number;

  constructor(o: StandLook) {
    super();
    const { w, h, d = 0.5, post = 0.36 } = o, X = w / 2 + post / 2 + 0.01, gold: THREE.BufferGeometry[] = [], color: THREE.BufferGeometry[] = [], zf = d / 2;
    this.half = w / 2 + post + 0.04;
    for (const s of [-1, 1]) {
      color.push(box(post, h + 0.1, d, s * X, h / 2, 0, 0.03));
      const r = post * 0.13;
      for (const k of [-0.3, 0, 0.3]) gold.push(rod(r, h - 0.1, s * X + k * post, h / 2, zf + 0.01));
      for (const y of [0.05, h * 0.34, h * 0.67, h - 0.05]) gold.push(box(post + 0.05, 0.07, d + 0.09, s * X, y, 0, 0.02));
      for (const y of [h * 0.34, h * 0.67]) { const g = new THREE.CylinderGeometry(post * 0.33, post * 0.33, 0.05, 6).rotateX(Math.PI / 2).translate(s * X, y, zf + 0.07); gold.push(g); }
      // The capital: three steps and a lamp.
      [[post + 0.14, 0.07], [post + 0.02, 0.07], [post - 0.12, 0.06]].reduce((y, [ww, hh]) => { gold.push(box(ww, hh, Math.min(d, ww) + 0.08, s * X, y + hh / 2, 0, 0.015)); return y + hh; }, h + 0.01);
      if (o.top === 'fans') { const at = s * (w / 2 - 0.001), a = s < 0 ? -Math.PI / 2 : Math.PI, z = -d / 2 + 0.02; gold.push(...fan(at, h - 0.02, z, 0.62, a, a + Math.PI / 2, 9, false)); color.push(...fan(at, h - 0.02, z, 0.58, a, a + Math.PI / 2, 9, true)); }
    }
    if (o.top === 'beam') {
      color.push(box(w + 0.1, 0.26, d, 0, h + 0.13, 0, 0.03));
      gold.push(box(w + 0.1, 0.05, d + 0.07, 0, h + 0.025, 0), box(w + 0.1, 0.06, d + 0.09, 0, h + 0.27, 0));
      for (let x = -w / 2 + 0.2; x < w / 2; x += 0.4) gold.push(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 4).rotateX(Math.PI / 2).translate(x, h + 0.145, zf + 0.015));
    }
    // The plinth, wider with every step; the lowest one runs out of the picture.
    let y = 0;
    for (const [ww, hh, m] of [[w + post * 2 + 0.16, 0.08, 1], [w + post * 2 + 0.1, 0.17, 0], [w + post * 2 + 0.3, 0.06, 1], [w + post * 2 + 0.24, 0.3, 0]] as const) { y -= hh; (m ? gold : color).push(box(ww, hh, d + (ww - w - post * 2) + 0.12, 0, y + hh / 2, 0, 0.02)); }
    this.add(bunch(gold, satin()), bunch(color, lacquer(o.tint, 0.3)));
    this.lamps = new THREE.MeshStandardMaterial({ color: o.lamp, emissive: o.lamp, emissiveIntensity: 0.75, roughness: 0.25 });
    for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.SphereGeometry(post * 0.34, 20, 14), this.lamps); b.position.set(s * X, h + 0.21 + post * 0.25, 0); this.add(b); }
    if (o.back) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.04, h + 0.02), new THREE.MeshBasicMaterial({ map: o.back, toneMapped: false })); p.position.set(0, h / 2, -d / 2); this.add(p); this.pane = p; }
  }
}

/** The chess pieces: turned like on a lathe, with gold rings, and a seahorse for the knight. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Piece } from '../../kit/boardgame';
import { goldMetal, lacquer } from '../../kit/shapes';
import { BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK } from '../../rules/chess';

type P = [number, number];
/** Outlines from the foot to the top: [distance from the middle, height]. */
const FOOT = (r: number): P[] => [[r, 0], [r, 0.02], [r - 0.006, 0.03], [r - 0.02, 0.036], [r - 0.02, 0.05], [r - 0.03, 0.062]];
const LINE: Record<number, P[]> = {
  [PAWN]: [...FOOT(0.122), [0.072, 0.084], [0.05, 0.112], [0.042, 0.15], [0.04, 0.176], [0.058, 0.184], [0.066, 0.192], [0.058, 0.202], [0.042, 0.206], [0.058, 0.222], [0.0665, 0.246], [0.064, 0.272], [0.05, 0.293], [0.028, 0.306], [0.0001, 0.31]],
  [ROOK]: [...FOOT(0.132), [0.092, 0.088], [0.08, 0.13], [0.074, 0.2], [0.073, 0.256], [0.08, 0.268], [0.1, 0.28], [0.106, 0.288], [0.106, 0.33], [0.076, 0.33], [0.074, 0.305], [0.0001, 0.303]],
  [KNIGHT]: [...FOOT(0.13), [0.096, 0.082], [0.09, 0.094], [0.094, 0.104], [0.086, 0.116], [0.0001, 0.118]],
  [BISHOP]: [...FOOT(0.13), [0.078, 0.09], [0.054, 0.13], [0.044, 0.19], [0.042, 0.25], [0.064, 0.258], [0.073, 0.267], [0.064, 0.277], [0.046, 0.283], [0.064, 0.31], [0.072, 0.338], [0.067, 0.37], [0.05, 0.402], [0.026, 0.428], [0.0001, 0.44]],
  [QUEEN]: [...FOOT(0.14), [0.09, 0.09], [0.062, 0.14], [0.05, 0.21], [0.047, 0.31], [0.07, 0.32], [0.08, 0.33], [0.07, 0.341], [0.05, 0.347], [0.056, 0.38], [0.072, 0.42], [0.097, 0.456], [0.086, 0.462], [0.06, 0.45], [0.05, 0.462], [0.03, 0.482], [0.0001, 0.49]],
  [KING]: [...FOOT(0.144), [0.094, 0.09], [0.067, 0.14], [0.055, 0.21], [0.052, 0.33], [0.075, 0.341], [0.085, 0.352], [0.075, 0.364], [0.054, 0.37], [0.06, 0.4], [0.074, 0.444], [0.088, 0.478], [0.082, 0.488], [0.062, 0.498], [0.036, 0.51], [0.0001, 0.515]],
};
/** Rounds the corners of an outline a little, so that light runs over it softly. */
function soft(p: P[]): P[] {
  const out: P[] = [p[0]];
  for (let i = 1; i < p.length - 1; i++) { const [a, b, c] = [p[i - 1], p[i], p[i + 1]]; for (const k of [0.28, 0]) out.push([b[0] + (a[0] - b[0]) * k, b[1] + (a[1] - b[1]) * k]); out.push([b[0] + (c[0] - b[0]) * 0.28, b[1] + (c[1] - b[1]) * 0.28]); }
  out.push(p[p.length - 1]); return out;
}
const lathe = (p: P[]) => new THREE.LatheGeometry(soft(p).map(([x, y]) => new THREE.Vector2(x, y)), 40);
const hoop = (r: number, y: number, t: number) => { const g = new THREE.TorusGeometry(r, t, 8, 40); g.rotateX(Math.PI / 2); g.translate(0, y, 0); return g; };
const ball = (r: number, x: number, y: number, z = 0) => { const g = new THREE.SphereGeometry(r, 16, 12); g.translate(x, y, z); return g; };
/** A rod with round ends, for the king's cross. */
const rod = (r: number, l: number, y: number, lying = false) => { const g = new THREE.CapsuleGeometry(r, l, 6, 14); if (lying) g.rotateZ(Math.PI / 2); g.translate(0, y, 0); return g; };
const block = (w: number, h: number, d: number, x: number, y: number, z: number, turn = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, 0, z); g.rotateY(turn); g.translate(x, y, 0); return g; };

/** The seahorse, seen from the side, looking left (100 wide, 140 high, y down). */
export const HORSE = 'M30 140 C22 122 30 108 44 96 C53 88 54 80 46 76 L18 73 C8 73 3 67 4 61 C5 55 11 53 19 53 L35 48 C36 33 44 23 57 19 C74 15 90 26 96 42 C103 62 98 82 90 96 C82 110 82 124 90 140 Z';
const CREST = 'M52 21 L50 4 L62 14 L70 1 L77 15 L91 9 L89 24 L104 26 L97 39 L110 48 L99 55 L109 69 L98 72 L103 87 L91 88 L92 104 L80 100 C92 80 94 60 88 45 C82 30 68 22 52 26 Z';
/** Turns an outline of M, L, C and Z into a flat shape. */
function outline(d: string, k: number, dx: number, dy: number) {
  const s = new THREE.Shape(), at = (x: number, y: number): [number, number] => [(x - dx) * k, (dy - y) * k];
  for (const [, c, rest] of d.matchAll(/([MLC])([^MLCZ]*)/g)) { const n = rest.trim().split(/[ ,]+/).map(Number); if (c === 'M') s.moveTo(...at(n[0], n[1])); else if (c === 'L') s.lineTo(...at(n[0], n[1])); else s.bezierCurveTo(...at(n[0], n[1]), ...at(n[2], n[3]), ...at(n[4], n[5])); }
  return s;
}
const slab = (d: string, depth: number, bevel: number) => { const g = new THREE.ExtrudeGeometry(outline(d, 0.00245, 58, 140), { depth, bevelThickness: bevel, bevelSize: bevel * 0.72, bevelOffset: -bevel * 0.5, bevelSegments: 4, curveSegments: 10 }); g.translate(0, 0.112, -depth / 2); return g; };

const merge = (list: THREE.BufferGeometry[]) => { const g = mergeGeometries(list.map(q => { const n = q.index ? q.toNonIndexed() : q; n.deleteAttribute('uv'); return n; }))!; g.userData.shared = true; return g; };
const MADE = new Map<number, [THREE.BufferGeometry, THREE.BufferGeometry]>();
/** Body and gold parts of a kind of piece. */
export function parts(kind: number) {
  let m = MADE.get(kind); if (m) return m;
  const foot = LINE[kind][0][0], body: THREE.BufferGeometry[] = [lathe(LINE[kind])], trim: THREE.BufferGeometry[] = [hoop(foot - 0.019, 0.043, 0.0085)];
  if (kind === PAWN) trim.push(hoop(0.06, 0.193, 0.008));
  if (kind === ROOK) {
    for (let i = 0; i < 6; i++) body.push(block(0.05, 0.05, 0.03, 0, 0.35, 0.09, (i / 6) * Math.PI * 2));
    trim.push(hoop(0.104, 0.3, 0.0085), hoop(0.079, 0.14, 0.007));
  }
  if (kind === KNIGHT) { body.push(slab(HORSE, 0.05, 0.024)); trim.push(slab(CREST, 0.018, 0.007), ball(0.0135, -0.018, 0.345, 0.043), ball(0.0135, -0.018, 0.345, -0.043), hoop(0.09, 0.103, 0.008)); }
  if (kind === BISHOP) { trim.push(hoop(0.066, 0.268, 0.0085), ball(0.019, 0, 0.452)); const cut = hoop(0.0735, 0, 0.0075); cut.rotateZ(0.95); cut.translate(0.006, 0.349, 0); trim.push(cut); }
  if (kind === QUEEN) { for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; trim.push(ball(0.0165, Math.sin(a) * 0.092, 0.472, Math.cos(a) * 0.092)); } trim.push(hoop(0.073, 0.331, 0.0085), ball(0.025, 0, 0.504)); }
  if (kind === KING) trim.push(hoop(0.078, 0.353, 0.0085), hoop(0.087, 0.48, 0.009), rod(0.0165, 0.09, 0.57), rod(0.0165, 0.062, 0.586, true), ball(0.022, 0, 0.586));
  MADE.set(kind, m = [merge(body), merge(trim)]); return m;
}

export class Figure extends THREE.Group implements Piece {
  cell = -1;
  private readonly body: THREE.Mesh;
  private readonly trim: THREE.Mesh;
  constructor(public code: number) {
    super(); this.body = new THREE.Mesh(undefined, lacquer(code > 0 ? '#efe5cf' : '#1d1b2a', code > 0 ? 0.34 : 0.2)); this.trim = new THREE.Mesh(undefined, goldMetal());
    this.body.castShadow = this.body.receiveShadow = this.trim.castShadow = true; this.add(this.body, this.trim); this.shape(code);
  }
  /** Turns it into another kind of piece of the same side. */
  shape(code: number) { this.code = code;[this.body.geometry, this.trim.geometry] = parts(Math.abs(code)); return this; }
}

/** The same pieces as flat pictures (100 x 120) for buttons and explanations. */
export function outlineOf(kind: number): string[] {
  if (kind === KNIGHT) return [`${HORSE}`, CREST];
  const s = 200, p = LINE[kind], y = (h: number) => (118 - h * s).toFixed(1), top = p[p.length - 1][1];
  const d = [`M${p.map(([x, h]) => `${(50 + x * s).toFixed(1)} ${y(h)}`).join('L')}L${[...p].reverse().map(([x, h]) => `${(50 - x * s).toFixed(1)} ${y(h)}`).join('L')}Z`];
  const dot = (x: number, h: number, r: number) => `M${x - r} ${y(h)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  if (kind === ROOK) d.push([28, 44, 60].map(x => `M${x} ${y(0.38)}h12v11h-12Z`).join(''));
  if (kind === BISHOP) d.push(dot(50, 0.455, 4.5), `M54 ${y(0.41)}L42 ${y(0.33)}`);
  if (kind === QUEEN) d.push([32, 41, 50, 59, 68].map(x => dot(x, 0.485, 4.4)).join(''));
  if (kind === KING) d.push(`M46 ${y(top + 0.105)}h8v6h7v8h-7v9h-8v-9h-7v-8h7Z`);
  return d;
}

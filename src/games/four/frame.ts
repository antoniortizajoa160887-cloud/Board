/** The golden standing frame of Four in a Row, with room for discs between its two plates. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { shared } from '../../engine/stage';
import { paint } from '../../kit/paint';
import { goldMetal, lacquer } from '../../kit/shapes';
import { COLS, ROWS, type Side } from '../../rules/four';

/** The size of one place, the height of the lowest place, the middles of the places. */
export const C = 0.46, FOOT = 0.42, TOP = FOOT + ROWS * C;
export const colX = (c: number) => (c - (COLS - 1) / 2) * C;
export const rowY = (r: number) => FOOT + (ROWS - r - 0.5) * C;
const HOLE = C * 0.405, R = C * 0.465, HALF = (COLS * C) / 2 + 0.05;

/** The front of the frame: flutes between the columns, rivets, fans in the corners. */
function plateFace() {
  const W = HALF * 2, H = ROWS * C + 0.18, s = 300;
  return paint(Math.round(W * s), Math.round(H * s), (g, w, h) => {
    const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#f6d489'); q.addColorStop(0.5, '#dca953'); q.addColorStop(1, '#b67f33'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    const c = C * s, x0 = w / 2 - (COLS * c) / 2, y0 = h - 0.08 * s - ROWS * c;
    const groove = (x: number, y: number, x1: number, y1: number, wide = 5) => {
      g.lineCap = 'round'; g.lineWidth = wide; g.strokeStyle = 'rgba(92,52,14,.62)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke();
      g.lineWidth = 2; g.strokeStyle = 'rgba(255,240,196,.75)'; g.beginPath(); g.moveTo(x + 3, y + 3); g.lineTo(x1 + 3, y1 + 3); g.stroke();
    };
    for (let i = 1; i < COLS; i++) for (const d of [-7, 7]) groove(x0 + i * c + d, 0, x0 + i * c + d, h, 4);
    for (let r = 0; r <= ROWS; r++) for (let i = 0; i <= COLS; i++) {
      const x = x0 + i * c, y = y0 + r * c;
      if (i > 0 && i < COLS && r > 0 && r < ROWS) {
        g.save(); g.translate(x, y); g.rotate(Math.PI / 4); const k = 13, e = g.createLinearGradient(-k, -k, k, k); e.addColorStop(0, '#fff3cc'); e.addColorStop(0.5, '#d49b43'); e.addColorStop(1, '#6d400f');
        g.fillStyle = 'rgba(70,38,8,.7)'; g.fillRect(-k - 3, -k - 3, k * 2 + 6, k * 2 + 6); g.fillStyle = e; g.fillRect(-k, -k, k * 2, k * 2); g.restore();
      }
    }
    for (const sx of [0, w]) for (const a of [0.1, 0.26, 0.42, 0.58]) { const d = sx ? Math.PI + a : -a; groove(sx, h, sx + Math.cos(d) * c * 0.62, h + Math.sin(-a) * c * 0.62, 3); }
    g.strokeStyle = 'rgba(92,52,14,.55)'; g.lineWidth = 6; g.strokeRect(9, -20, w - 18, h + 11);
  }, { mip: true });
}

const satin = (color: string) => new THREE.MeshStandardMaterial({ color, metalness: 0.42, roughness: 0.36, emissive: '#4a2c08', emissiveIntensity: 0.34 });

export class Frame extends THREE.Group {
  private readonly glow: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  constructor() {
    super();
    const y0 = FOOT - 0.08, y1 = TOP + 0.1, shape = new THREE.Shape();
    shape.moveTo(-HALF, y0); shape.lineTo(HALF, y0); shape.lineTo(HALF, y1);
    // The top edge dips above every column: this is where the discs go in.
    for (let c = COLS - 1; c >= 0; c--) { const x = colX(c), r = C * 0.36; shape.lineTo(x + r, y1); shape.quadraticCurveTo(x + r * 0.72, y1 - 0.085, x, y1 - 0.09); shape.quadraticCurveTo(x - r * 0.72, y1 - 0.085, x - r, y1); }
    shape.lineTo(-HALF, y1); shape.closePath();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const p = new THREE.Path(); p.absarc(colX(c), rowY(r), HOLE, 0, Math.PI * 2, true); shape.holes.push(p); }
    const plate = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 22 });
    const map = plateFace(); map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping; map.repeat.set(1 / (HALF * 2), 1 / (ROWS * C + 0.18)); map.offset.set(0.5, -y0 / (ROWS * C + 0.18));
    const face = new THREE.MeshStandardMaterial({ map, metalness: 0.38, roughness: 0.38, emissive: '#3b2206', emissiveIntensity: 0.4 }), side = satin('#c08a3c');
    for (const z of [0.052, -0.09]) { const m = new THREE.Mesh(plate, [face, side]); m.position.z = z; m.castShadow = m.receiveShadow = true; this.add(m); }
    // Bright rims around the places.
    const rim = new THREE.InstancedMesh(new THREE.TorusGeometry(HOLE + 0.004, 0.0115, 8, 36), goldMetal(), COLS * ROWS), o = new THREE.Matrix4();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) rim.setMatrixAt(r * COLS + c, o.makeTranslation(colX(c), rowY(r), 0.093));
    rim.frustumCulled = false; this.add(rim);
    this.posts(); this.bar();
    this.glow = new THREE.Mesh(new THREE.TorusGeometry(HOLE + 0.004, 0.021, 10, 40), new THREE.MeshBasicMaterial({ color: '#7ff2e4', transparent: true, opacity: 0.9 }));
    this.glow.position.z = 0.1; this.glow.visible = false; this.add(this.glow);
  }

  private posts() {
    const box = (w: number, h: number, d: number, x: number, y: number, z = 0) => { const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.18); g.translate(x, y + h / 2, z); return g; };
    // A foot seen from the side: wide at the ground, swinging up to the post.
    const f = new THREE.Shape(); f.moveTo(-0.6, 0); f.lineTo(0.6, 0); f.lineTo(0.6, 0.075); f.lineTo(0.55, 0.075); f.quadraticCurveTo(0.24, 0.13, 0.19, 0.6); f.lineTo(-0.19, 0.6); f.quadraticCurveTo(-0.24, 0.13, -0.55, 0.075); f.lineTo(-0.6, 0.075); f.closePath();
    const parts: THREE.BufferGeometry[] = [], trim: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      const x = s * (HALF + 0.105), foot = new THREE.ExtrudeGeometry(f, { depth: 0.24, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 14 });
      foot.rotateY(Math.PI / 2); foot.translate(x - 0.12, 0, 0);
      parts.push(foot, box(0.22, TOP + 0.12, 0.3, x, 0.02), box(0.29, 0.09, 0.37, x, TOP + 0.09), box(0.22, 0.09, 0.28, x, TOP + 0.17), box(0.14, 0.09, 0.18, x, TOP + 0.25));
      for (const d of [-0.055, 0, 0.055]) { const c = new THREE.CapsuleGeometry(0.017, TOP - 0.86, 6, 12); c.translate(x + d, (TOP + 0.62) / 2 + 0.06, 0.149); trim.push(c); }
      for (const [y, w] of [[TOP + 0.085, 0.15], [0.63, 0.12]]) { const c = new THREE.CapsuleGeometry(0.014, w * 1.55, 6, 12); c.rotateZ(Math.PI / 2); c.translate(x, y - 0.02, 0.156); trim.push(c); }
      const ball = new THREE.SphereGeometry(0.052, 20, 16); ball.translate(x, TOP + 0.38, 0); trim.push(ball);
    }
    const flat = (l: THREE.BufferGeometry[]) => mergeGeometries(l.map(g => (g.index ? g.toNonIndexed() : g)))!;
    for (const [l, m] of [[parts, satin('#cf9a48')], [trim, goldMetal()]] as const) { const o = new THREE.Mesh(flat(l), m); o.castShadow = o.receiveShadow = true; this.add(o); }
  }
  private bar() {
    const g = new RoundedBoxGeometry(HALF * 2 + 0.02, 0.17, 0.27, 3, 0.03), m = new THREE.Mesh(g, satin('#b98336')); m.position.y = FOOT - 0.13; m.castShadow = m.receiveShadow = true; this.add(m);
    const fan: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.5, l = 0.15 - Math.abs(i - 4) * 0.006, c = new THREE.CapsuleGeometry(0.0105, l, 4, 8); c.translate(0, l / 2 + 0.03, 0); c.rotateZ(-a); c.translate(0, FOOT - 0.2, 0.142); fan.push(c); }
    for (const s of [-1, 1]) for (const y of [0.045, -0.045]) { const c = new THREE.CapsuleGeometry(0.0085, HALF - 0.42, 4, 8); c.rotateZ(Math.PI / 2); c.translate(s * (HALF / 2 + 0.13), FOOT - 0.13 + y, 0.138); fan.push(c); }
    this.add(new THREE.Mesh(mergeGeometries(fan)!, goldMetal()));
  }
  /** Lights the place a disc would fall to. */
  aim(cell: { r: number; c: number } | null, color = '#7ff2e4') {
    this.glow.visible = !!cell; if (!cell) return;
    this.glow.material.color.set(color); this.glow.position.x = colX(cell.c); this.glow.position.y = rowY(cell.r);
  }
}

/** Teal with a star for the player, coral with a shell for the friend. */
const FACES = new Map<Side, THREE.Material>();
function faceOf(side: Side) {
  let m = FACES.get(side); if (m) return m;
  const mine = side > 0;
  FACES.set(side, m = shared(new THREE.MeshPhysicalMaterial({ roughness: 0.26, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.2, map: shared(paint(256, 256, (g, w) => {
    const c = w / 2, q = g.createRadialGradient(c, c * 0.8, 0, c, c, c); for (const [k, col] of mine ? [[0, '#34d6c6'], [0.6, '#12a095'], [1, '#07665f']] as const : [[0, '#ff9a94'], [0.6, '#f0525c'], [1, '#a71f38']] as const) q.addColorStop(k, col);
    g.fillStyle = q; g.fillRect(0, 0, w, w); g.translate(c, c);
    const draw = (color: string, d: number) => {
      g.save(); g.translate(d, d); g.fillStyle = g.strokeStyle = color; g.lineJoin = 'round'; g.lineCap = 'round';
      if (mine) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = c * (i % 2 ? 0.26 : 0.6); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); }
      else { g.lineWidth = c * 0.115; for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.36, r = c * (0.56 - Math.abs(i - 3) * 0.02); g.beginPath(); g.moveTo(0, c * 0.36); g.lineTo(Math.cos(a) * r, c * 0.12 + Math.sin(a) * r); g.stroke(); } g.beginPath(); g.ellipse(0, c * 0.4, c * 0.22, c * 0.09, 0, 0, 7); g.fill(); }
      g.restore();
    };
    draw(mine ? '#045048' : '#8b132c', 3); draw(mine ? '#a9fff2' : '#ffd7cf', -2); draw(mine ? '#5fe6d8' : '#ffb1a8', 0);
  }, { mip: true })) })));
  return m;
}

let body: THREE.BufferGeometry | null = null, face: THREE.BufferGeometry;
export class Disc extends THREE.Group {
  readonly glow: THREE.MeshPhysicalMaterial;
  constructor(readonly side: Side) {
    super();
    const h = 0.033;
    if (!body) {
      body = new THREE.LatheGeometry([[0.0001, -h], [R - 0.012, -h], [R, -h * 0.5], [R, h * 0.5], [R - 0.008, h], [R - 0.03, h], [R - 0.042, h * 0.66], [0.0001, h * 0.66]].map(([x, y]) => new THREE.Vector2(x, y)), 48); body.rotateX(Math.PI / 2);
      face = new THREE.CircleGeometry(R - 0.042, 44); face.translate(0, 0, h * 0.7); shared(body); shared(face);
    }
    const lac = lacquer(side > 0 ? '#0f978c' : '#e84856', 0.25), m = new THREE.Mesh(body, lac);
    this.glow = (faceOf(side) as THREE.MeshPhysicalMaterial).clone(); this.glow.userData = {}; this.glow.emissive.set(side > 0 ? '#3ff0dc' : '#ff8a80'); this.glow.emissiveIntensity = 0;
    const f = new THREE.Mesh(face, this.glow); m.castShadow = true; f.receiveShadow = true; this.add(m, f);
  }
}

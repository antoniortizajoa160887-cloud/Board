/** A board of squares: wooden frame, painted squares, lit places, and pieces to tap or drag. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { easeInOut, type Ease, type Scope } from '../engine/clock';
import type { Touch } from '../engine/input';
import type { Ctx } from '../games/registry';
import { FONT, gold, paint, rounded, type G } from './paint';
import { goldMetal, wood } from './shapes';

export interface BoardLook {
  /** Colors of the two kinds of squares; the same color twice makes a plain cloth with lines. */
  dark: string; light: string;
  /** Lines between the squares. */
  line: string;
  /** Wood of the frame: light and dark grain. */
  frame: [string, string];
  /** Stone instead of wood. */
  marble?: boolean;
  /** Letters and numbers along the edge. */
  names?: boolean;
  /** More to paint on the squares. */
  extra?: (g: G, cell: number, x0: number) => void;
}
export type Mark = 'last' | 'from' | 'go' | 'take' | 'hint' | 'check';
/** Something that stands on a square. */
export interface Man extends THREE.Object3D { cell: number }

export interface Hands {
  /** May this square's piece be picked up now? */
  can(cell: number): boolean;
  /** A square was touched, or a piece was picked up. */
  pick(cell: number): void;
  /** A dragged piece was let go over a square (-1 = beside the board). True when it stays there. */
  drop(from: number, to: number): boolean;
  when(): boolean;
}

export class Board8 extends THREE.Group {
  readonly size: number;
  readonly high = 0.13;
  readonly men = new Map<number, Man>();
  /** Holds the pieces and the place that feels taps. */
  readonly crowd = new THREE.Group();
  /** True when the player sits at the far side (black in chess). */
  turned = false;
  private readonly rim = 0.135;
  private readonly over: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly ink: G;
  private readonly marks = new Map<Mark, number[]>();
  private readonly top: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private readonly pad: THREE.Mesh;

  constructor(private readonly ctx: Ctx, private readonly look: BoardLook, readonly cell = 0.392, readonly n = 8) {
    super();
    const w = this.size = n * cell + 2 * this.rim, body = new THREE.Mesh(new RoundedBoxGeometry(w, this.high, w, 4, 0.045), wood(...look.frame, 0.36));
    body.position.y = this.high / 2; body.castShadow = body.receiveShadow = true;
    const foot = new THREE.Mesh(new RoundedBoxGeometry(w + 0.07, 0.035, w + 0.07, 3, 0.016), goldMetal()); foot.position.y = 0.018; foot.castShadow = true;
    this.top = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.05, w - 0.05), new THREE.MeshStandardMaterial({ roughness: 0.46, transparent: true }));
    this.top.rotation.x = -Math.PI / 2; this.top.position.y = this.high + 0.0015; this.top.receiveShadow = true;
    const map = paint(640, 640, () => {}); this.ink = (map.image as HTMLCanvasElement).getContext('2d')!;
    this.over = new THREE.Mesh(new THREE.PlaneGeometry(n * cell, n * cell), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
    this.over.rotation.x = -Math.PI / 2; this.over.position.y = this.high + 0.004; this.over.renderOrder = 1;
    this.pad = new THREE.Mesh(new THREE.PlaneGeometry(w, w), new THREE.MeshBasicMaterial({ visible: false })); this.pad.rotation.x = -Math.PI / 2; this.pad.position.y = this.high;
    this.add(foot, body, this.top, this.over); this.crowd.add(this.pad);
    ctx.root.add(this, this.crowd);
    this.print();
  }

  private print() {
    const { look, n } = this, side = this.size - 0.05, k = 1280 / side, x0 = (side / 2 - (n * this.cell) / 2) * k, c = this.cell * k;
    this.top.material.map?.dispose();
    this.top.material.map = paint(1280, 1280, (g, w) => {
      g.clearRect(0, 0, w, w);
      const r = x0 * 0.34;
      g.strokeStyle = gold(g, 0, 0, w, w); g.lineWidth = 5; rounded(g, r, r, w - 2 * r, w - 2 * r, 18); g.stroke();
      for (let row = 0; row < n; row++) for (let col = 0; col < n; col++) {
        const x = x0 + col * c, y = x0 + row * c, dark = (row + col) % 2 === 1;
        g.fillStyle = dark ? look.dark : look.light; g.fillRect(x, y, c + 1, c + 1);
        if (look.marble) { veins(g, x, y, c, row * 8 + col, dark); continue; }
        // Faint grain, so that no square looks like a plain tile.
        g.save(); g.beginPath(); g.rect(x, y, c, c); g.clip(); g.globalAlpha = dark ? 0.1 : 0.075; g.strokeStyle = dark ? '#ffffff' : '#5b3210'; g.lineWidth = 2;
        for (let i = -2; i < 9; i++) { const s = Math.sin(row * 7.1 + col * 3.7 + i * 1.9) * c * 0.09; g.beginPath(); g.moveTo(x, y + i * c * 0.13 + s); g.bezierCurveTo(x + c * 0.3, y + i * c * 0.13 - s, x + c * 0.7, y + i * c * 0.13 + 2 * s, x + c, y + i * c * 0.13 + s * 0.4); g.stroke(); }
        g.restore();
      }
      look.extra?.(g, c, x0);
      g.strokeStyle = look.line; g.lineWidth = 3;
      for (let i = 0; i <= n; i++) { const p = x0 + i * c; g.beginPath(); g.moveTo(x0, p); g.lineTo(x0 + n * c, p); g.moveTo(p, x0); g.lineTo(p, x0 + n * c); g.stroke(); }
      g.strokeStyle = gold(g, 0, 0, w, w); g.lineWidth = 8; g.strokeRect(x0 - 5, x0 - 5, n * c + 10, n * c + 10);
      if (look.names) {
        g.fillStyle = '#ffdf96'; g.font = `600 ${x0 * 0.6}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        for (let i = 0; i < n; i++) {
          const letter = 'abcdefgh'[this.turned ? n - 1 - i : i], digit = String(this.turned ? i + 1 : n - i), p = x0 + (i + 0.5) * c;
          g.fillText(letter, p, w - x0 * 0.6); g.fillText(digit, x0 * 0.62, p);
        }
      }
    }, { mip: true });
    this.top.material.needsUpdate = true;
  }
  turn(on: boolean) { if (on !== this.turned) { this.turned = on; if (this.look.names) this.print(); } }

  /** Middle of a square on the table. Square 0 lies at the far left. */
  at(cell: number, out = new THREE.Vector3()) {
    const i = this.turned ? this.n * this.n - 1 - cell : cell, h = (this.n - 1) / 2;
    return out.set(this.position.x + ((i % this.n) - h) * this.cell, this.high, this.position.z + (Math.floor(i / this.n) - h) * this.cell);
  }
  find(x: number, z: number) {
    const h = (this.n * this.cell) / 2, c = Math.floor((x - this.position.x + h) / this.cell), r = Math.floor((z - this.position.z + h) / this.cell);
    if (c < 0 || r < 0 || c >= this.n || r >= this.n) return -1;
    const i = r * this.n + c;
    return this.turned ? this.n * this.n - 1 - i : i;
  }

  put(man: Man, cell: number) { man.cell = cell; this.men.set(cell, man); man.position.copy(this.at(cell)); if (!man.parent) this.crowd.add(man); return man; }
  /** Moves the whole board. */
  place(x: number, z: number) { this.position.set(x, 0, z); this.pad.position.set(x, this.high, z); for (const [c, m] of this.men) m.position.copy(this.at(c)); }
  /** Moves a piece in the book only; the picture follows with `hop`. */
  shift(from: number, to: number) { const m = this.men.get(from)!; this.men.delete(from); this.men.set(to, m); m.cell = to; return m; }
  lift(cell: number) { const m = this.men.get(cell); this.men.delete(cell); return m; }
  empty() { for (const m of this.men.values()) m.removeFromParent(); this.men.clear(); }

  /** Lights squares. */
  mark(kind: Mark, cells: number[]) {
    this.marks.set(kind, cells); this.redraw();
  }
  unmark(...kinds: Mark[]) { for (const k of kinds.length ? kinds : [...this.marks.keys()]) this.marks.delete(k); this.redraw(); }
  private redraw() {
    const g = this.ink, W = 640, c = W / this.n, n2 = this.n * this.n;
    g.clearRect(0, 0, W, W);
    const each = (k: Mark, fn: (x: number, y: number) => void) => { for (const q of this.marks.get(k) ?? []) { const i = this.turned ? n2 - 1 - q : q; fn((i % this.n) * c, Math.floor(i / this.n) * c); } };
    const frame = (x: number, y: number, color: string, w: number) => { g.strokeStyle = color; g.lineWidth = w; rounded(g, x + w / 2 + 1, y + w / 2 + 1, c - w - 2, c - w - 2, 9); g.stroke(); };
    each('last', (x, y) => { g.fillStyle = 'rgba(255,205,90,.42)'; g.fillRect(x + 1, y + 1, c - 2, c - 2); });
    each('check', (x, y) => { const h = g.createRadialGradient(x + c / 2, y + c / 2, 2, x + c / 2, y + c / 2, c * 0.62); h.addColorStop(0, 'rgba(255,40,40,.95)'); h.addColorStop(1, 'rgba(255,40,40,0)'); g.fillStyle = h; g.fillRect(x, y, c, c); });
    each('from', (x, y) => { g.fillStyle = 'rgba(255,214,110,.5)'; g.fillRect(x + 1, y + 1, c - 2, c - 2); frame(x, y, '#ffe39a', 5); });
    each('hint', (x, y) => { g.fillStyle = 'rgba(60,240,220,.3)'; g.fillRect(x + 1, y + 1, c - 2, c - 2); frame(x, y, '#5ff5e4', 6); });
    each('go', (x, y) => { g.beginPath(); g.arc(x + c / 2, y + c / 2, c * 0.17, 0, 7); g.fillStyle = '#ffe7a6'; g.fill(); g.strokeStyle = 'rgba(40,20,0,.6)'; g.lineWidth = 3; g.stroke(); });
    each('take', (x, y) => { frame(x, y, '#ff6a4d', 7); });
    (this.over.material.map as THREE.Texture).needsUpdate = true; this.ctx.stage.dirty();
  }

  /** Lets the player tap squares and drag pieces. */
  hands(h: Hands) {
    const { input, scope, stage } = this.ctx;
    const under = (t: Touch) => {
      for (let o = t.hit ?? null; o; o = o.parent) if ((o as Man).cell !== undefined && this.men.get((o as Man).cell) === o) return (o as Man).cell;
      const p = stage.onPlane(t.x, t.y, this.high); return p ? this.find(p.x, p.z) : -1;
    };
    let held: Man | null = null, from = -1;
    const over = (t: Touch) => { const p = stage.onPlane(t.x, t.y - 26, this.high + 0.12); if (p && held) { held.position.set(p.x, this.high + 0.12, p.z); stage.dirty(); } };
    const drag = {
      start: (t: Touch) => {
        const c = under({ ...t, x: t.x - t.dx, y: t.y - t.dy }); if (c < 0 || !h.can(c)) return false;
        h.pick(c); held = this.men.get(c) ?? null; from = c; if (!held) return false; over(t);
      },
      move: over,
      end: () => { const m = held; held = null; if (!m) return; if (!h.drop(from, this.find(m.position.x, m.position.z))) scope.run(() => fly(scope, m, this.at(m.cell), 200, 0)); },
    };
    const tap = (t: Touch) => { const c = under(t); if (c >= 0) h.pick(c); };
    input.drag(scope, this.crowd, drag, { tap, when: h.when, reach: 0 });
  }
}

/** One square of polished stone: clouds, and thin crooked veins that differ from square to square. */
function veins(g: G, x: number, y: number, c: number, seed: number, dark: boolean) {
  let s = seed * 9301 + 49297; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  g.save(); g.beginPath(); g.rect(x, y, c, c); g.clip();
  for (let i = 0; i < 4; i++) { const px = x + r() * c, py = y + r() * c, q = g.createRadialGradient(px, py, 0, px, py, c * (0.35 + r() * 0.4)); q.addColorStop(0, dark ? 'rgba(150,170,230,.14)' : r() < 0.5 ? 'rgba(255,255,255,.17)' : 'rgba(120,90,70,.13)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x, y, c, c); }
  g.lineCap = g.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    let px = x + r() * c, py = y - 4, a = 1.1 + r() * 0.9; g.beginPath(); g.moveTo(px, py);
    while (py < y + c + 4) { a += (r() - 0.5) * 1.1; a = Math.min(2.5, Math.max(0.5, a)); px += Math.cos(a) * 16; py += Math.sin(a) * 16; g.lineTo(px, py); }
    g.strokeStyle = dark ? '#cfd8ff' : '#6d5648'; g.globalAlpha = 0.12 + r() * 0.2; g.lineWidth = 1 + r() * 2.2; g.stroke();
  }
  g.restore();
}

/** Carries a thing to a place in an arc. */
export async function fly(scope: Scope, o: THREE.Object3D, to: THREE.Vector3, ms = 300, lift = 0.25, ease: Ease = easeInOut, delay = 0) {
  const from = o.position.clone(), end = to.clone();
  await scope.tween(ms, k => { o.position.lerpVectors(from, end, k); o.position.y += lift * 4 * k * (1 - k); }, ease, delay);
}

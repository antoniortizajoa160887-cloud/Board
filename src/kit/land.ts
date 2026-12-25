/**
 * Land for the running games, made out of tiles: one rounded body of ground, darker towards the inside,
 * with a strip of grass, moss or gold along everything one can stand on.
 */
import * as THREE from 'three';
import { ROCK, isRamp, type Grid } from '../rules/tiles';
import { paint } from './paint';

type V = [number, number];
type G = CanvasRenderingContext2D;
/** A point of an outline with the direction that points out of the ground. */
export interface Rim { x: number; y: number; nx: number; ny: number }
/** Cells added around a level, so that no edge of the world ever shows. */
const SIDE = 6, BELOW = 14, ABOVE = 18;
export const FRONT = 1, BACK = -2.1;

const inside = (grid: Grid) => {
  const { w, h } = grid;
  return (x: number, y: number) => { if (x < -SIDE || x >= w + SIDE || y < -BELOW || y >= h + ABOVE) return 0; const c = grid.at(Math.max(0, Math.min(w - 1, x)), Math.max(0, Math.min(h - 1, y))); return y < 0 || y >= h ? (c === ROCK ? ROCK : 0) : c; };
};

/** Walks round all ground, in half tiles, and gives closed loops: ground lies to the left, so holes run the other way round. */
export function outline(grid: Grid): V[][] {
  const at = inside(grid), edges = new Set<number>(), id = (x: number, y: number) => (x + 64) * 512 + y + 64;
  const add = (x0: number, y0: number, x1: number, y1: number) => {
    // Straight sides in two halves, so that they cancel out against half slopes too.
    if ((x0 === x1 || y0 === y1) && Math.abs(x1 - x0) + Math.abs(y1 - y0) === 2) { const mx = (x0 + x1) / 2, my = (y0 + y1) / 2; add(x0, y0, mx, my); add(mx, my, x1, y1); return; }
    const a = id(x0, y0), b = id(x1, y1), back = b * 4194304 + a;
    if (!edges.delete(back)) edges.add(a * 4194304 + b);
  };
  for (let x = -SIDE; x < grid.w + SIDE; x++) for (let y = -BELOW; y < grid.h + ABOVE; y++) {
    const c = at(x, y), X = x * 2, Y = y * 2;
    if (c === ROCK) {
      if (at(x, y - 1) !== ROCK) add(X, Y, X + 2, Y);
      if (at(x + 1, y) !== ROCK) add(X + 2, Y, X + 2, Y + 2);
      if (at(x, y + 1) !== ROCK) add(X + 2, Y + 2, X, Y + 2);
      if (at(x - 1, y) !== ROCK) add(X, Y + 2, X, Y);
    } else if (isRamp(c)) {
      const l = Math.round(grid.rise(c, 0) * 2), r = Math.round(grid.rise(c, 1) * 2);
      add(X, Y, X + 2, Y);
      if (r) add(X + 2, Y, X + 2, Y + r);
      add(X + 2, Y + r, X, Y + l);
      if (l) add(X, Y + l, X, Y);
    }
  }
  const next = new Map<number, number[]>();
  for (const e of edges) { const a = Math.floor(e / 4194304), b = e - a * 4194304, list = next.get(a); if (list) list.push(b); else next.set(a, [b]); }
  const put = (i: number): V => { const x = Math.floor(i / 512); return [x - 64, i - x * 512 - 64]; }, loops: V[][] = [];
  for (const start of next.keys()) while (next.get(start)?.length) {
    const loop: V[] = []; let from = start, dir: V = [0, 0];
    do {
      const list = next.get(from)!, p = put(from); let pick = 0;
      // Where two corners touch, turn left: they stay two pieces of land.
      if (list.length > 1) { let best = -9; list.forEach((b, i) => { const q = put(b), turn = Math.atan2(dir[0] * (q[1] - p[1]) - dir[1] * (q[0] - p[0]), dir[0] * (q[0] - p[0]) + dir[1] * (q[1] - p[1])); if (turn > best && turn < 3.1) { best = turn; pick = i; } }); }
      const to = list.splice(pick, 1)[0], q = put(to), d: V = [q[0] - p[0], q[1] - p[1]];
      if (d[0] * dir[1] !== d[1] * dir[0] || !loop.length) loop.push([p[0] / 2, p[1] / 2]);
      dir = d; from = to;
    } while (from !== start);
    // The first point may lie in the middle of a straight side.
    const [a, b] = loop, z = loop[loop.length - 1]; if (b && (a[0] - z[0]) * (b[1] - a[1]) === (a[1] - z[1]) * (b[0] - a[0])) loop.shift();
    if (loop.length > 2) loops.push(loop);
  }
  return loops;
}

/** Rounds every corner; flat turns, where a slope begins, a little softer. */
function round(loop: V[], rad: number): Rim[] {
  const out: Rim[] = [], n = loop.length;
  loop.forEach((b, i) => {
    const a = loop[(i + n - 1) % n], c = loop[(i + 1) % n], la = Math.hypot(b[0] - a[0], b[1] - a[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const ux = (b[0] - a[0]) / la, uy = (b[1] - a[1]) / la, vx = (c[0] - b[0]) / lc, vy = (c[1] - b[1]) / lc, r = Math.min(ux * vx + uy * vy > 0.5 ? 0.3 : rad, la * 0.48, lc * 0.48), steps = 4;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, p = (1 - t) * (1 - t), q = t * t, m = 2 * t * (1 - t), nx = uy * (1 - t) + vy * t, ny = -ux * (1 - t) - vx * t, l = Math.hypot(nx, ny) || 1;
      out.push({ x: p * (b[0] - ux * r) + m * b[0] + q * (b[0] + vx * r), y: p * (b[1] - uy * r) + m * b[1] + q * (b[1] + vy * r), nx: nx / l, ny: ny / l });
    }
  });
  return out;
}

const area = (loop: { x: number; y: number }[]) => { let s = 0; loop.forEach((a, i) => { const b = loop[(i + 1) % loop.length]; s += a.x * b.y - b.x * a.y; }); return s / 2; };
const within = (x: number, y: number, loop: Rim[]) => { let on = false; for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) { const a = loop[i], b = loop[j]; if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) on = !on; } return on; };

/** How the edge of the ground looks at the front: how far a ring of points lies inside, how deep, and where it faces. */
const EDGE: [inset: number, z: number, out: number, front: number][] = [[0.14, FRONT, 0.12, 0.99], [0.045, FRONT - 0.045, 0.7, 0.7], [0, FRONT - 0.15, 0.98, 0.2], [0, BACK, 1, 0]];

/** A growing list of corners and triangles. */
class Skin {
  readonly at: number[] = []; readonly normal: number[] = []; readonly uv: number[] = []; readonly index: number[] = [];
  get n() { return this.at.length / 3; }
  put(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) { this.at.push(x, y, z); this.normal.push(nx, ny, nz); this.uv.push(u, v); }
  /** Joins two neighbouring rows of `n` points each, starting at `a` and `b`. */
  quad(a0: number, a1: number, b0: number, b1: number) { this.index.push(a0, b0, a1, a1, b0, b1); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.index); return g;
  }
}

function bodyOf(loops: Rim[][], tile: number) {
  const skin = new Skin(), outer = loops.filter(l => area(l) > 0), holes = loops.filter(l => area(l) < 0), base = new Map<Rim[], number>();
  for (const loop of loops) {
    const rows: number[] = [];
    for (const [inset, z, out, front] of EDGE) {
      rows.push(skin.n); let s = 0;
      loop.forEach((p, i) => {
        if (i) s += Math.hypot(p.x - loop[i - 1].x, p.y - loop[i - 1].y);
        const x = p.x - p.nx * inset, y = p.y - p.ny * inset;
        // The deep sides carry the picture along the edge, the front as it lies.
        if (z > 0) skin.put(x, y, z, p.nx * out, p.ny * out, front, x / tile, y / tile); else skin.put(x, y, z, p.nx, p.ny, 0, x / tile + (p.nx * 3) / tile, y / tile + (p.ny * 3) / tile);
      });
    }
    base.set(loop, rows[0]);
    for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i < loop.length; i++) { const j = (i + 1) % loop.length; skin.quad(rows[r] + i, rows[r] + j, rows[r + 1] + i, rows[r + 1] + j); }
  }
  for (const loop of outer) {
    const size = area(loop), mine = holes.filter(h => within(h[0].x, h[0].y, loop) && !outer.some(o => o !== loop && area(o) < size && within(h[0].x, h[0].y, o)));
    const flat = (l: Rim[]) => l.map(p => new THREE.Vector2(p.x - p.nx * EDGE[0][0], p.y - p.ny * EDGE[0][0])), ids = [loop, ...mine].flatMap(l => l.map((_, i) => base.get(l)! + i));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(flat(loop), mine.map(flat))) skin.index.push(ids[a], ids[b], ids[c]);
  }
  return skin.build();
}

/** Pieces of the outlines that face up (or down): what one walks on, and what hangs over one's head. */
function runs(loops: Rim[][], up: boolean): Rim[][] {
  const out: Rim[][] = [], ok = (p: Rim) => (up ? p.ny > 0.45 : p.ny < -0.45);
  for (const loop of loops) {
    const n = loop.length, first = loop.findIndex((p, i) => ok(p) && !ok(loop[(i + n - 1) % n]));
    if (first < 0) continue;
    let run: Rim[] = [];
    for (let k = 0; k <= n; k++) { const p = loop[(first + k) % n]; if (k < n && ok(p)) run.push(p); else { if (run.length > 1) out.push(run); run = []; } }
  }
  return out;
}
/** Long straight parts get points in between, so that ends can bend and light can run along. */
function dense(run: Rim[], step = 0.6): (Rim & { s: number })[] {
  const out: (Rim & { s: number })[] = []; let s = 0;
  run.forEach((p, i) => {
    if (i) { const q = run[i - 1], l = Math.hypot(p.x - q.x, p.y - q.y), n = Math.floor(l / step); for (let k = 1; k <= n; k++) { const t = k / (n + 1); out.push({ x: q.x + (p.x - q.x) * t, y: q.y + (p.y - q.y) * t, nx: q.nx + (p.nx - q.nx) * t, ny: q.ny + (p.ny - q.ny) * t, s: s + l * t }); } s += l; }
    out.push({ ...p, s });
  });
  return out;
}

export interface Ribbon { /** Tiles above and below the edge, and how long one picture is. */ up: number; down: number; long: number; /** Shines by itself, 0 … 1. */ glow?: number; draw(g: G, w: number, h: number, tile: number): void }
export interface Trim {
  /** The strip on top: colour above and at its front lip. */
  top: string; lip: string; thick?: number; rough?: number; metal?: number;
  /** Fine drawing on it. */
  grain?: Grain;
  /** What is painted over the front edge, and what hangs from ceilings. */
  edge?: Ribbon; hang?: Ribbon;
  /** Tubes of light along the front; a piece of land gets one of the colours. */
  tubes?: { colors: string[]; at: number; r: number };
}
export interface LandLook { ground: THREE.Texture; /** Tiles one picture covers. */ tile: number; tint: string; deep: string; /** 0–1: how dark the ground gets inside. */ dark: number; rough?: number; trim: Trim }
export interface Lamp { x: number; y: number; color: string; r: number; k?: number }

const ribbonPicture = (r: Ribbon) => { const tile = 96; return paint(Math.round(r.long * tile), Math.round((r.up + r.down) * tile), (g, w, h) => r.draw(g, w, h, tile), { mip: true, repeat: true }); };

export type Grain = 'grass' | 'stone' | 'plank' | 'plate';
/** What lies on top of the ground, seen flat: tufts, paving stones, deck planks or riveted plates. It goes four tiles in both directions and repeats. */
function grain(kind: Grain) {
  return paint(512, 512, (g, w, h) => {
    let n = 11; const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647, dab = (x: number, y: number, rx: number, ry: number, c: string) => { g.fillStyle = c; for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { g.beginPath(); g.ellipse(x + dx, y + dy, rx, ry, 0, 0, 7); g.fill(); } }, gap = (x: number, y: number, a: number, b: number, k = 0.5) => { g.fillStyle = `rgb(20 16 30 / ${k})`; g.fillRect(x, y, a, b); };
    g.fillStyle = '#d2d2d2'; g.fillRect(0, 0, w, h);
    if (kind === 'grass') for (let i = 0; i < 620; i++) { const light = rnd() < 0.5; dab(rnd() * w, rnd() * h, 3 + rnd() * 8, 16 + rnd() * 34, light ? 'rgb(255 255 225 / 13%)' : 'rgb(0 26 34 / 11%)'); }
    if (kind === 'stone') for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) { const a = w / 5, b = h / 4, x = c * a + (r % 2) * a * 0.5, y = r * b; dab(x + a / 2, y + b / 2, a * 0.62, b * 0.62, `rgb(${rnd() < 0.5 ? '255 255 245' : '10 14 40'} / ${(6 + rnd() * 9).toFixed(0)}%)`); for (const dx of [0, -w]) { gap(x + dx, y, 6, b, 0.42); gap(x + dx + 6, y, 3, b, 0.1); } gap(0, y, w, 7, 0.1); }
    if (kind === 'plank') for (let c = 0; c < 8; c++) { const a = w / 8; g.fillStyle = `rgb(${rnd() < 0.5 ? '255 240 215' : '40 14 6'} / ${(6 + rnd() * 12).toFixed(0)}%)`; g.fillRect(c * a, 0, a, h); for (let i = 0; i < 5; i++) gap(c * a + 6 + rnd() * (a - 12), 0, 1.5, h, 0.13); gap(c * a, 0, 5, h, 0.62); }
    if (kind === 'plate') for (let c = 0; c < 2; c++) { const a = w / 2; g.fillStyle = c ? 'rgb(255 255 255 / 10%)' : 'rgb(0 20 40 / 6%)'; g.fillRect(c * a, 0, a, h); gap(c * a, 0, 6, h, 0.6); for (let y = 24; y < h; y += 42) for (const x of [c * a + 22, c * a + a - 16]) { dab(x, y + 3, 5, 8, 'rgb(0 10 30 / 45%)'); dab(x, y, 4.5, 6, 'rgb(255 255 255 / 60%)'); } }
  }, { repeat: true });
}

/** Light and shadow of every tile as a small soft picture: dark inside, coloured where lamps stand. Its alpha says where ground is. */
function shades(grid: Grid, look: LandLook, lamps: Lamp[]) {
  const at = inside(grid), w = grid.w + SIDE * 2, h = grid.h + BELOW + ABOVE, far = new Float32Array(w * h).fill(99), data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { const c = at((i % w) - SIDE, Math.floor(i / w) - BELOW); if (c !== ROCK) far[i] = isRamp(c) ? 0.6 : 0; }
  const relax = (i: number, x: number, y: number, dx: number, dy: number, d: number) => { const nx = x + dx, ny = y + dy; if (nx >= 0 && nx < w && ny >= 0 && ny < h) far[i] = Math.min(far[i], far[ny * w + nx] + d); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; relax(i, x, y, -1, 0, 1); relax(i, x, y, 0, -1, 1); relax(i, x, y, -1, -1, 1.4); relax(i, x, y, 1, -1, 1.4); }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; relax(i, x, y, 1, 0, 1); relax(i, x, y, 0, 1, 1); relax(i, x, y, 1, 1, 1.4); relax(i, x, y, -1, 1, 1.4); }
  const deep = new THREE.Color(look.deep).convertLinearToSRGB(), lit = lamps.map(l => ({ ...l, c: new THREE.Color(l.color).convertLinearToSRGB() }));
  for (let i = 0; i < w * h; i++) {
    const x = (i % w) - SIDE + 0.5, y = Math.floor(i / w) - BELOW + 0.5, k = 1 - look.dark + look.dark * Math.exp(-Math.max(0, far[i] - 0.8) * 0.5), c = [deep.r + (1 - deep.r) * k, deep.g + (1 - deep.g) * k, deep.b + (1 - deep.b) * k];
    for (const l of lit) { const d = Math.hypot(l.x - x, l.y - y) / l.r; if (d < 1) { const g = (1 - d) * (1 - d) * (l.k ?? 1) * Math.min(1, k + 0.25); c[0] += l.c.r * g; c[1] += l.c.g * g; c[2] += l.c.b * g; } }
    for (let n = 0; n < 3; n++) data[i * 4 + n] = Math.min(255, c[n] * 127);
    data[i * 4 + 3] = far[i] > 0 ? 255 : 0;
  }
  const t = new THREE.DataTexture(data, w, h); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return { map: t, box: new THREE.Vector4(-SIDE, -BELOW, w, h) };
}

export class Land extends THREE.Group {
  /** Everything one can stand on, for whoever wants to put something there. */
  readonly tops: Rim[][];
  readonly shade: { map: THREE.DataTexture; box: THREE.Vector4 };

  constructor(grid: Grid, look: LandLook, lamps: Lamp[] = []) {
    super();
    const loops = outline(grid).map(l => round(l, 0.2)), shade = (this.shade = shades(grid, look, lamps)); this.tops = runs(loops, true);
    const lit = <M extends THREE.Material>(m: M, soft = 0): M => {
      m.onBeforeCompile = s => {
        s.uniforms.uShade = { value: shade.map }; s.uniforms.uBox = { value: shade.box };
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLand;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLand = position.xy;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLand; uniform sampler2D uShade; uniform vec4 uBox;')
          .replace('#include <map_fragment>', `#include <map_fragment>\n{ vec3 q = texture2D(uShade, (vLand - uBox.xy) / uBox.zw).rgb * 2.; diffuseColor.rgb *= mix(q * q, vec3(1.), ${soft.toFixed(2)}); }`);
      };
      m.customProgramCacheKey = () => `land-${soft}`; return m;
    };
    const { trim } = look;
    const body = new THREE.Mesh(bodyOf(loops, look.tile), lit(new THREE.MeshStandardMaterial({ map: look.ground, color: look.tint, roughness: look.rough ?? 0.85, metalness: 0 }))); body.receiveShadow = true; this.add(body);
    const lines = this.tops.map(r => dense(r)), thick = trim.thick ?? 0.07;
    // Strip on top: over the whole depth, with a round lip hanging over the front.
    const strip = new Skin(), T = new THREE.Color(trim.top), L = new THREE.Color(trim.lip), tint: number[] = [], SHAPE: [number, number, number, number, number][] = [[thick, BACK, 1, 0, 0], [thick, FRONT - 0.04, 1, 0.12, 0], [thick * 0.62, FRONT + 0.05, 0.72, 0.7, 0.4], [-0.02, FRONT + 0.085, 0.1, 1, 0.9], [-0.1, FRONT + 0.06, -0.6, 0.8, 1], [-0.13, FRONT - 0.02, -0.9, 0.3, 1]];
    for (const line of lines) {
      const all = line[line.length - 1].s, first = strip.n;
      for (const p of line) { const e = Math.min(1, 0.15 + p.s / 0.2, 0.15 + (all - p.s) / 0.2); for (const [o, z, no, nz, k] of SHAPE) { const q = o * e - 0.012 * (1 - e); strip.put(p.x + p.nx * q, p.y + p.ny * q, z > 0 ? FRONT + (z - FRONT) * e : z, p.nx * no, p.ny * no, nz, p.s / 4, z / 4); const wave = 0.93 + 0.07 * Math.sin(p.s * 1.7 + p.y); tint.push((T.r + (L.r - T.r) * k) * wave, (T.g + (L.g - T.g) * k) * wave, (T.b + (L.b - T.b) * k) * wave); } }
      for (let i = 0; i + 1 < line.length; i++) for (let r = 0; r + 1 < SHAPE.length; r++) { const a = first + i * SHAPE.length + r; strip.index.push(a, a + SHAPE.length, a + 1, a + 1, a + SHAPE.length, a + SHAPE.length + 1); }
    }
    const stripGeo = strip.build(); stripGeo.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
    const skinOf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: trim.rough ?? 0.75, metalness: trim.metal ?? 0, side: THREE.DoubleSide, ...(trim.grain ? { map: grain(trim.grain) } : {}) }); if (trim.grain) skinOf.color.setScalar(1.22);
    const cap = new THREE.Mesh(stripGeo, lit(skinOf, 0.35)); cap.receiveShadow = true; this.add(cap);
    if (trim.edge) this.ribbon(lines, trim.edge, lit, 1);
    if (trim.hang) this.ribbon(runs(loops, false).map(r => dense(r)), trim.hang, lit, 1);
    if (trim.tubes) this.tubes(lines, trim.tubes);
  }

  /** A painted ribbon that hangs along the edge, a little in front of the ground. */
  private ribbon(lines: (Rim & { s: number })[][], r: Ribbon, lit: <M extends THREE.Material>(m: M, soft?: number) => M, order: number) {
    const skin = new Skin();
    lines.forEach((line, n) => {
      const first = skin.n, shift = (n * 0.37) % 1;
      for (const p of line) { const u = p.s / r.long + shift; skin.put(p.x + p.nx * r.up, p.y + p.ny * r.up, FRONT + 0.1, 0, 0.25, 0.97, u, 1); skin.put(p.x - p.nx * r.down, p.y - p.ny * r.down, FRONT + 0.1, 0, 0, 1, u, 0); }
      for (let i = 0; i + 1 < line.length; i++) skin.quad(first + i * 2, first + i * 2 + 1, first + i * 2 + 2, first + i * 2 + 3);
    });
    const map = ribbonPicture(r), m = new THREE.Mesh(skin.build(), lit(new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.8, side: THREE.DoubleSide, ...(r.glow ? { emissive: '#fff', emissiveMap: map, emissiveIntensity: r.glow } : {}) }), 0.45)); m.renderOrder = order; m.receiveShadow = true; this.add(m);
  }

  private tubes(lines: (Rim & { s: number })[][], t: NonNullable<Trim['tubes']>) {
    t.colors.forEach((color, c) => {
      const skin = new Skin(), N = 6;
      lines.forEach((line, n) => {
        if (n % t.colors.length !== c) return;
        const all = line[line.length - 1].s, part = line.filter(p => p.s > 0.22 && p.s < all - 0.22), first = skin.n;
        for (const p of part) for (let k = 0; k <= N; k++) { const a = (k / N) * Math.PI * 2, o = -t.at + Math.cos(a) * t.r; skin.put(p.x + p.nx * o, p.y + p.ny * o, FRONT + 0.13 + Math.sin(a) * t.r, 0, 0, 1, 0, 0); }
        for (let i = 0; i + 1 < part.length; i++) for (let k = 0; k < N; k++) { const a = first + i * (N + 1) + k; skin.quad(a, a + 1, a + N + 1, a + N + 2); }
      });
      this.add(new THREE.Mesh(skin.build(), new THREE.MeshBasicMaterial({ color, toneMapped: false, side: THREE.DoubleSide })));
    });
  }
}

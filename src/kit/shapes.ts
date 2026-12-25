/** Building blocks for tables, frames and boards: outlines, swept rails, felt and wood. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { shared } from '../engine/stage';
import { canvas, paint, type G } from './paint';

export type P2 = [x: number, z: number];

// ---- outlines (seen from above, x to the right, z towards the player) ---------------------------

export function ellipse(rx: number, rz: number, n = 72, cx = 0, cz = 0): P2[] {
  return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]; });
}

/** A rectangle with round corners. */
export function box(w: number, d: number, r: number, steps = 7, cx = 0, cz = 0): P2[] {
  const out: P2[] = [], hw = w / 2 - r, hd = d / 2 - r;
  for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const) {
    for (let i = 0; i <= steps; i++) {
      const a = ((a0 + i / steps) * Math.PI) / 2;
      out.push([cx + sx * hw + Math.cos(a) * r, cz + sz * hd + Math.sin(a) * r]);
    }
  }
  return out;
}

/** A stadium: a rectangle whose short ends are half circles. */
export const stadium = (w: number, d: number, n = 20): P2[] => box(w, d, Math.min(w, d) / 2 - 0.001, n);

/** The half-round card table: straight on the dealer's side, curved towards the player. */
export function halfRound(w: number, back: number, front: number, n = 44): P2[] {
  const out: P2[] = [], hw = w / 2, r = 0.22;
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI; out.push([Math.cos(a) * hw, back + (front - back) * Math.sin(a) ** 0.82]); }
  // Two small round corners at the dealer's side.
  const corner = (cx: number, from: number): P2[] => Array.from({ length: 6 }, (_, i) => { const a = from + ((i + 0.5) / 6) * (Math.PI / 2); return [cx + Math.cos(a) * r, back + Math.sin(a) * r]; });
  return [...out, ...corner(-hw + r, Math.PI), ...corner(hw - r, Math.PI * 1.5)];
}

/** Which way is out, at every point of a closed outline that runs clockwise seen from above. */
function outward(path: P2[]): P2[] {
  const n = path.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const [x0, z0] = path[i], [x1, z1] = path[(i + 1) % n]; area += x0 * z1 - x1 * z0; }
  const s = area > 0 ? 1 : -1;
  return path.map((_, i) => {
    const [ax, az] = path[(i + n - 1) % n], [bx, bz] = path[(i + 1) % n];
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1;
    return [(s * dz) / l, (-s * dx) / l];
  });
}

/** Moves an outline out (or in, when negative). */
/** Any outline with straight sides and round corners. */
export function poly(corners: P2[], r: number, n = 7): P2[] {
  return corners.flatMap(([x, y], i) => {
    const [ax, ay] = corners[(i + corners.length - 1) % corners.length], [bx, by] = corners[(i + 1) % corners.length];
    const la = Math.hypot(ax - x, ay - y), lb = Math.hypot(bx - x, by - y), ux = (ax - x) / la, uy = (ay - y) / la, wx = (bx - x) / lb, wy = (by - y) / lb;
    const half = Math.acos(Math.max(-1, Math.min(1, ux * wx + uy * wy))) / 2, t = r / Math.tan(half), k = r / Math.sin(half), m = Math.hypot(ux + wx, uy + wy);
    const cx = x + ((ux + wx) / m) * k, cy = y + ((uy + wy) / m) * k, from = Math.atan2(y + uy * t - cy, x + ux * t - cx); let by2 = Math.atan2(y + wy * t - cy, x + wx * t - cx) - from;
    if (by2 > Math.PI) by2 -= 2 * Math.PI; if (by2 < -Math.PI) by2 += 2 * Math.PI;
    return Array.from({ length: n + 1 }, (_, j): P2 => [cx + r * Math.cos(from + (by2 * j) / n), cy + r * Math.sin(from + (by2 * j) / n)]);
  });
}
export function grow(path: P2[], by: number): P2[] {
  const o = outward(path);
  return path.map(([x, z], i) => [x + o[i][0] * by, z + o[i][1] * by]);
}

/**
 * Runs a profile (how far out, how high) around an outline: rails, trims, rims. Write the profile from
 * the inside over the top and down the outside; the other way round its faces look inwards.
 */
export function sweep(path: P2[], profile: [out: number, up: number][], uvScale = 1): THREE.BufferGeometry {
  const o = outward(path), n = path.length, m = profile.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const [x0, z0] = path[i], [x1, z1] = path[(i + 1) % n]; area += x0 * z1 - x1 * z0; }
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const along: number[] = [0];
  for (let j = 1; j < m; j++) along.push(along[j - 1] + Math.hypot(profile[j][0] - profile[j - 1][0], profile[j][1] - profile[j - 1][1]));
  let d = 0;
  for (let i = 0; i <= n; i++) {
    const a = i % n, [x, z] = path[a], [ox, oz] = o[a];
    if (i > 0) { const [px, pz] = path[i - 1]; d += Math.hypot(x - px, z - pz); }
    profile.forEach(([u, y], j) => { pos.push(x + ox * u, y, z + oz * u); uv.push(d * uvScale, along[j] * uvScale); });
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) {
    const a = i * m + j, b = a + 1, c = a + m, e = c + 1;
    if (area > 0) idx.push(a, c, b, b, c, e); else idx.push(a, b, c, b, e, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // The first and the last ring are the same place: give them the same normals so no seam shows.
  const q = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let j = 0; j < m; j++) {
    const a = j, b = n * m + j, v = new THREE.Vector3(q.getX(a) + q.getX(b), q.getY(a) + q.getY(b), q.getZ(a) + q.getZ(b)).normalize();
    q.setXYZ(a, v.x, v.y, v.z); q.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

/** A half circle, for padded rails and round trims. */
export function round(r: number, cx: number, cy: number, from = 0, to = Math.PI, n = 10): [number, number][] {
  return Array.from({ length: n + 1 }, (_, i) => { const a = to + ((from - to) * i) / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as [number, number]; });
}

/** A flat sheet filling an outline. The picture on it covers the box around the outline. */
export function sheet(path: P2[], y = 0): THREE.BufferGeometry {
  const s = new THREE.Shape(path.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ShapeGeometry(s, 1);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  g.computeBoundingBox();
  const b = g.boundingBox!, p = g.getAttribute('position'), uv: number[] = [];
  for (let i = 0; i < p.count; i++) uv.push((p.getX(i) - b.min.x) / (b.max.x - b.min.x), 1 - (p.getZ(i) - b.min.z) / (b.max.z - b.min.z));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** The box around an outline: left, back, width, depth. */
export function bounds(path: P2[]) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of path) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  return { x: x0, z: z0, w: x1 - x0, d: z1 - z0 };
}

// ---- materials that many games share ------------------------------------------------------------

const cache = new Map<string, THREE.Material>();
function keep<T extends THREE.Material>(key: string, make: () => T): T {
  let m = cache.get(key) as T | undefined;
  if (!m) cache.set(key, (m = shared(make())));
  return m;
}

export const goldMetal = () => keep('gold', () => new THREE.MeshStandardMaterial({ color: '#f0b850', metalness: 0.92, roughness: 0.27, emissive: '#7a4a0e', emissiveIntensity: 0.42 }));
export const darkGold = () => keep('darkgold', () => new THREE.MeshStandardMaterial({ color: '#b07d2e', metalness: 0.92, roughness: 0.42, emissive: '#4f300a', emissiveIntensity: 0.4 }));
export const chrome = () => keep('chrome', () => new THREE.MeshStandardMaterial({ color: '#dfe6f2', metalness: 1, roughness: 0.2 }));
export const lacquer = (color: string, rough = 0.28) => keep(`lacquer${color}${rough}`, () => new THREE.MeshStandardMaterial({ color, metalness: 0.05, roughness: rough }));
export const matte = (color: string) => keep(`matte${color}`, () => new THREE.MeshStandardMaterial({ color, metalness: 0, roughness: 0.85 }));

const noise = (g: G, w: number, h: number, power: number, step = 1) => {
  const im = g.getImageData(0, 0, w, h), d = im.data;
  for (let i = 0; i < d.length; i += 4 * step) { const v = (Math.random() - 0.5) * power; d[i] += v; d[i + 1] += v; d[i + 2] += v; }
  g.putImageData(im, 0, 0);
};

/** Leather for the padded rails. */
export const leather = (color: string) => keep(`leather${color}`, () => new THREE.MeshStandardMaterial({
  color, roughness: 0.4, metalness: 0.02,
  bumpMap: paint(128, 128, (g, w, h) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '40,40,40' : '215,215,215'},.16)`; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 2 + Math.random() * 5, 2 + Math.random() * 3, Math.random() * 3, 0, 6.29); g.fill(); }
  }, { color: false, repeat: true }),
  bumpScale: 0.6,
}));

/** Polished wood with its grain along the long side. */
export const wood = (light = '#8a4b26', dark = '#4c2411', rough = 0.32) => keep(`wood${light}${dark}${rough}`, () => new THREE.MeshStandardMaterial({
  roughness: rough, metalness: 0.02,
  map: paint(512, 256, (g, w, h) => {
    g.fillStyle = light; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 150; i++) {
      const y = Math.random() * h, a = 0.05 + Math.random() * 0.2;
      g.strokeStyle = dark; g.globalAlpha = a; g.lineWidth = 0.6 + Math.random() * 3.4;
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin((x / w) * Math.PI * 2 + i) * (2 + (i % 5)));
      g.stroke();
    }
    g.globalAlpha = 1; noise(g, w, h, 12);
  }, { repeat: true }),
}));

/** The cloth of the tables, as a tile that is laid under every print. */
let cloth: HTMLCanvasElement | null = null;
export function clothTile() {
  if (cloth) return cloth;
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
  noise(g, 256, 256, 60);
  g.globalAlpha = 0.18;
  for (let i = 0; i < 1500; i++) {
    g.strokeStyle = Math.random() < 0.5 ? '#000' : '#fff'; g.lineWidth = 0.7;
    const x = Math.random() * 256, y = Math.random() * 256, a = Math.random() * 6.28;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6); g.stroke();
  }
  return (cloth = c);
}

/** Flat gold that stays bright: pure metal mirrors the dark ceiling. */
export const satin = (color = '#cf9a48') => new THREE.MeshStandardMaterial({ color, metalness: 0.42, roughness: 0.36, emissive: '#4a2c08', emissiveIntensity: 0.34 });

/** Several simple shapes as one mesh. */
export function bunch(list: THREE.BufferGeometry[], material: THREE.Material): THREE.Mesh {
  const flat = list.map(g => { const f = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(f.attributes)) if (!['position', 'normal', 'uv'].includes(k)) f.deleteAttribute(k); return f; });
  const m = new THREE.Mesh(mergeGeometries(flat)!, material);
  m.castShadow = m.receiveShadow = true;
  return m;
}

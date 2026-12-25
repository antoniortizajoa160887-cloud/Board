/** The picture of Pearl Garden: leaf hedges under neon, a golden fence, pearls, doors, whirlpools and the gate. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { dispose } from '../../engine/stage';
import { Creature } from '../../kit/creature';
import { glass } from '../../kit/globe';
import { gold, mix, paint } from '../../kit/paint';
import { box, bunch, goldMetal, lacquer, poly, satin, sweep, type P2 } from '../../kit/shapes';
import { Swarm } from '../../kit/swarm';
import { isOpen, WAYS, type Garden, type Habit, type Swim, type Treat } from '../../rules/garden';

/** How thick and how high a hedge is; a cell measures 1. */
const T = 0.34, HIGH = 0.36, RIM = 0.17;
/** Neon above and below, three leaf tones, two floor tones. */
const THEMES = [
  { top: '#22e4f2', low: '#ff4fc8', leaf: ['#06312f', '#0f5b4f', '#2f9079'], floor: ['#241c5e', '#120e38'] },
  { top: '#ffc13b', low: '#ff5a4a', leaf: ['#12330f', '#2a6420', '#5e9d3c'], floor: ['#123f5a', '#0a1c38'] },
  { top: '#b06bff', low: '#22e4f2', leaf: ['#0a2a44', '#14506f', '#3485a0'], floor: ['#1c2468', '#0d1038'] },
  { top: '#ff5fb0', low: '#ffc13b', leaf: ['#3a0f38', '#67205c', '#a04a86'], floor: ['#3a1750', '#190a30'] },
  { top: '#a5f03c', low: '#4f8bff', leaf: ['#08322a', '#12604a', '#3f9a5e'], floor: ['#0f2f63', '#08163a'] },
];
/** The colour of each kind of jellyfish. */
export const JELLY: Record<Habit, string> = { drift: '#ff62bd', follow: '#9d5cff', guard: '#ffb02a', dash: '#2be0c0' };

const edge = (i: number) => (i % 2 ? (i - 1) / 2 - 0.5 + T / 2 : i / 2 - 0.5 - T / 2);
const area = (p: P2[]) => p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * y; }, 0);

/** The outlines of all hedges seen from above. */
function outlines(g: Garden): P2[][] {
  const W = 2 * g.w + 1, H = 2 * g.h + 1, id = (i: number, j: number) => j * 1000 + i, next = new Map<number, number>(), out: P2[][] = [];
  const solid = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= W || j >= H || (i % 2 && j % 2)) return false;
    if (i % 2 === 0 && j % 2 === 0) return true;
    if (j % 2) return i === 0 ? g.whirls?.[0] !== (j - 1) / 2 : i === W - 1 ? g.whirls?.[1] !== (j - 1) / 2 : !isOpen(g, i / 2 - 1, (j - 1) / 2, 1);
    return j === 0 ? i !== 2 * g.gate[0] + 1 : j === H - 1 || !isOpen(g, (i - 1) / 2, j / 2 - 1, 2);
  };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (solid(i, j)) {
    if (!solid(i, j - 1)) next.set(id(i, j), id(i + 1, j));
    if (!solid(i + 1, j)) next.set(id(i + 1, j), id(i + 1, j + 1));
    if (!solid(i, j + 1)) next.set(id(i + 1, j + 1), id(i, j + 1));
    if (!solid(i - 1, j)) next.set(id(i, j + 1), id(i, j));
  }
  while (next.size) {
    const first = next.keys().next().value as number, path: P2[] = [];
    for (let at = first; ;) { const to = next.get(at)!; next.delete(at); path.push([at % 1000, Math.floor(at / 1000)]); at = to; if (at === first) break; }
    const n = path.length;
    out.push(path.filter(([x, y], k) => { const a = path[(k + n - 1) % n], b = path[(k + 1) % n]; return !((a[0] === x && b[0] === x) || (a[1] === y && b[1] === y)); }).map(([i, j]) => [edge(i), edge(j)]));
  }
  return out;
}

/** Clipped leaves, the same on every side of the tile. */
const leaves = ([deep, mid, light]: string[]) => paint(512, 512, (g, w) => {
  g.fillStyle = deep; g.fillRect(0, 0, w, w);
  for (let i = 0; i < 1500; i++) {
    const k = i / 1500, x = Math.random() * w, y = Math.random() * w, a = Math.random() * 6.3, l = 15 + Math.random() * 11, tone = Math.random() * 0.5 + k * 0.62;
    g.fillStyle = tone < 0.55 ? mix(deep, mid, tone / 0.55) : mix(mid, light, Math.min(1, (tone - 0.55) / 0.5) ** 1.6);
    for (const dx of [-w, 0, w]) for (const dy of [-w, 0, w]) {
      const u = x + dx, v = y + dy; if (u < -30 || v < -30 || u > w + 30 || v > w + 30) continue;
      g.save(); g.translate(u, v); g.rotate(a); if (i % 2) { g.save(); g.globalAlpha = 0.4; g.translate(1.5, 3); g.fillStyle = '#00100c'; g.beginPath(); g.ellipse(0, 0, l, l * 0.4, 0, 0, 7); g.fill(); g.restore(); }
      g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * 0.62, l, 0); g.quadraticCurveTo(0, l * 0.62, -l, 0); g.fill(); g.restore();
    }
  }
}, { repeat: true, mip: true });

/** The dark polished floor with the light of the tubes on it. */
const floorOf = (g0: Garden, loops: P2[][], t: (typeof THEMES)[number]) => {
  const w = g0.w + T, h = g0.h + T, px = Math.min(128, 1536 / Math.max(w, h));
  return paint(Math.round(w * px), Math.round(h * px), (g, W, H) => {
    const q = g.createRadialGradient(W / 2, H * 0.5, 0, W / 2, H * 0.5, Math.hypot(W, H) * 0.55); q.addColorStop(0, t.floor[0]); q.addColorStop(1, t.floor[1]); g.fillStyle = q; g.fillRect(0, 0, W, H);
    g.save(); g.scale(px, px); g.translate(0.5 + T / 2, 0.5 + T / 2);
    // Fine golden lines: a small fan in every cell.
    g.lineWidth = 0.012; g.strokeStyle = 'rgba(255, 205, 130, .13)';
    for (let y = 0; y < g0.h; y++) for (let x = 0; x < g0.w; x++) for (const r of [0.16, 0.27, 0.38]) { g.beginPath(); g.arc(x, y + 0.24, r, Math.PI, 0); g.stroke(); }
    const [sx, sy] = g0.start;
    g.lineWidth = 0.03; g.strokeStyle = 'rgba(255, 220, 150, .6)'; g.beginPath(); g.arc(sx, sy, 0.27, 0, 7); g.stroke();
    g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round';
    for (const p of loops) for (let k = 0; k < 7; k++) { g.lineWidth = 0.46 * 0.68 ** k; g.strokeStyle = t.low; g.globalAlpha = 0.045 + k * 0.02; g.beginPath(); poly(p, 0.13).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke(); }
    g.restore();
  }, { mip: true });
};

/** A golden fence of scallops, see-through between its rods. */
const fencing = () => paint(256, 128, (g, w, h) => {
  g.lineCap = 'round'; g.strokeStyle = gold(g, 0, 0, 0, h);
  g.lineWidth = 9; g.beginPath(); g.moveTo(0, 6); g.lineTo(w, 6); g.moveTo(0, h - 5); g.lineTo(w, h - 5); g.stroke();
  for (const [cx, r] of [[0, 0], [w / 2, 0], [w, 0]] as const) for (const q of [104, 74, 44]) { g.lineWidth = 6; g.beginPath(); g.arc(cx, h + r, q, Math.PI, 0); g.stroke(); }
  for (const cx of [w / 4, (w * 3) / 4]) { g.lineWidth = 6; g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, 46); g.stroke(); g.beginPath(); g.arc(cx, 34, 9, 0, 7); g.fillStyle = '#ffe1a0'; g.fill(); }
}, { repeat: true, mip: true });

const spiral = () => paint(256, 256, (g, w) => {
  g.translate(w / 2, w / 2); g.lineCap = 'round';
  for (let a = 0; a < 5; a++) for (let i = 0; i < 40; i++) {
    const k = i / 40, r = 118 * (1 - k * 0.92), b = (a / 5) * Math.PI * 2 + k * 4.4; g.strokeStyle = `rgba(${150 + 105 * k}, ${240 + 15 * k}, 255, ${0.25 + 0.7 * k * (1 - k) * 2})`; g.lineWidth = 17 * (1 - k) + 3;
    g.beginPath(); g.arc(0, 0, r, b, b + 0.24); g.stroke();
  }
}, { mip: true });
const fade = () => paint(8, 64, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#000'); q.addColorStop(0.5, '#fff'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, w, h); }, { mip: false });
const ringOf = (color: string) => paint(128, 128, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); q.addColorStop(0, `${color}cc`); q.addColorStop(0.5, `${color}44`); q.addColorStop(1, `${color}00`); g.fillStyle = q; g.fillRect(0, 0, w, w); }, { mip: false });

const light = (map: THREE.Texture, color = '#fff') => new THREE.MeshBasicMaterial({ map, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
const flat = (w: number, h: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.rotation.x = -Math.PI / 2; return o; };

function heart(): THREE.Mesh {
  const s = new THREE.Shape(); s.moveTo(0, -0.17); s.bezierCurveTo(-0.26, 0.02, -0.17, 0.2, -0.07, 0.17); s.bezierCurveTo(-0.03, 0.16, 0, 0.11, 0, 0.09); s.bezierCurveTo(0, 0.11, 0.03, 0.16, 0.07, 0.17); s.bezierCurveTo(0.17, 0.2, 0.26, 0.02, 0, -0.17);
  return new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 4, curveSegments: 14 }).center(), new THREE.MeshStandardMaterial({ color: '#ff3f58', roughness: 0.2, emissive: '#a5102a', emissiveIntensity: 0.6 }));
}
function star(): THREE.Mesh {
  const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.095 : 0.2; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  return new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 3 }).center(), new THREE.MeshStandardMaterial({ color: '#ffd04a', metalness: 0.35, roughness: 0.22, emissive: '#b06a08', emissiveIntensity: 0.7 }));
}

const back = (k: number) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;
/** How a swimmer is turned when it looks up, right, down or left. */
const YAW = [2.55, Math.PI / 2, 0, -Math.PI / 2];
const V = new THREE.Vector3(), TINT = new THREE.Color();

export class GardenView extends THREE.Group {
  /** Everything of one garden; its own coordinates are cells. */
  private bed = new THREE.Group();
  private hedge = new THREE.Group();
  private pearls!: Swarm;
  private gate = new THREE.Group();
  private bars = new THREE.Group();
  private beam!: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private whirls: THREE.Mesh[] = [];
  private doors: { mesh: THREE.Group; set: number; k: number }[] = [];
  private neon: THREE.MeshBasicMaterial[] = [];
  private readonly treats: Record<Treat, THREE.Object3D>;
  private readonly bubble = new THREE.Mesh(new THREE.SphereGeometry(0.62, 32, 20), glass('#d8f6ff', 0.95));
  private readonly spots: THREE.Mesh[] = [];
  private age = 0;
  private flashing = 0;
  private puff = 0;
  private yaw = 0;
  /** 1 while the hero has just been caught. */
  hurt = 0;
  /** 0 to 1 while the hero leaves through the gate. */
  leaving = 0;
  /** Points of a jellyfish that bumps are shown by the game itself. */
  private constructor(private readonly hero: Creature, private readonly jellies: Creature[]) {
    super();
    const berry = new THREE.Group(), inner = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 16), new THREE.MeshStandardMaterial({ color: '#8ff4ff', emissive: '#4fe6ff', emissiveIntensity: 1.5, roughness: 0.15 }));
    berry.add(new THREE.Mesh(new THREE.SphereGeometry(0.23, 28, 18), glass('#a6f6ff', 1.6)), inner);
    this.treats = { berry, star: star(), heart: heart() };
    for (const o of Object.values(this.treats)) { o.visible = false; o.traverse(m => { m.castShadow = true; }); }
    for (let i = 0; i < 1 + jellies.length; i++) { const s = flat(1.25, 1.25, light(ringOf(i ? '#ff8fd8' : '#ffe08a'))); (s.material as THREE.MeshBasicMaterial).opacity = i ? 0.5 : 0.85; this.spots.push(s); }
    this.bubble.visible = false; this.add(this.bed);
  }
  static async make(crowd = 6) {
    const [hero, ...jellies] = await Promise.all([Creature.make('puffer', 0.7), ...Array.from({ length: crowd }, () => Creature.make('jelly', 0.68))]);
    hero.shine(0.55); return new GardenView(hero, jellies);
  }

  /** Plants a new garden. */
  lay(g: Garden, level: number, swim: Swim) {
    for (const o of [this.hero, ...this.jellies, this.bubble, ...this.spots, ...Object.values(this.treats)]) o.removeFromParent();
    dispose(this.bed); this.remove(this.bed);
    const t = THEMES[(level - 1) % THEMES.length], bed = (this.bed = new THREE.Group()), loops = outlines(g), smooth = loops.map(p => poly(p, 0.13));
    bed.position.set(-(g.w - 1) / 2, 0, -(g.h - 1) / 2); this.add(bed);
    this.hedge = new THREE.Group(); this.neon = [];
    // Leaves.
    const flats = smooth.map(p => p.map(([x, y]) => new THREE.Vector2(x, y))), rims = smooth.map((_, i) => i).filter(i => area(smooth[i]) > 0).sort((a, b) => area(smooth[b]) - area(smooth[a])), shapes = rims.map(i => new THREE.Shape(flats[i]));
    smooth.forEach((p, i) => { if (area(p) < 0) shapes[0].holes.push(new THREE.Path(flats[i])); });
    const green = new THREE.ExtrudeGeometry(shapes, { depth: HIGH - 0.05, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.045, bevelOffset: -0.045, bevelSegments: 2, curveSegments: 1 }); green.rotateX(Math.PI / 2); green.translate(0, HIGH - 0.05, 0);
    const leaf = leaves(t.leaf); leaf.repeat.set(0.5, 0.5);
    const bush = new THREE.Mesh(green, new THREE.MeshStandardMaterial({ map: leaf, bumpMap: leaf, bumpScale: 2.2, roughness: 0.72 })); bush.castShadow = bush.receiveShadow = true;
    // Tubes on the upper edge and at the foot, each with a soft shine around it.
    const circle = (out: number, up: number, r: number): [number, number][] => Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * Math.PI * 2; return [out + Math.sin(a) * r, up + Math.cos(a) * r]; });
    const tubes = (out: number, up: number, r: number, color: string, wide: number, shine: number) => {
      const core = new THREE.MeshBasicMaterial({ color: mix(color, '#ffffff', 0.42), toneMapped: false }), halo = light(fade(), color); halo.opacity = shine; halo.side = THREE.DoubleSide; this.neon.push(core, halo);
      const glow = new THREE.Mesh(mergeGeometries(smooth.map(p => sweep(p, [[out + wide, up + 0.012], [out - wide, up + 0.012]], 1 / (2 * wide)))), halo); glow.renderOrder = 2;
      this.hedge.add(new THREE.Mesh(mergeGeometries(smooth.map(p => sweep(p, circle(out, up, r)))), core), glow);
    };
    tubes(-0.05, HIGH + 0.004, 0.019, t.top, 0.115, 0.62); tubes(0.03, 0.03, 0.016, t.low, 0.15, 0.5);
    this.hedge.add(bush); bed.add(this.hedge);
    // Floor and golden frame.
    const map = floorOf(g, loops, t), floor = flat(g.w + T, g.h + T, new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.62, roughness: 0.32 })); floor.position.set((g.w - 1) / 2, 0, (g.h - 1) / 2); floor.receiveShadow = true; bed.add(floor);
    this.frame(bed, g); this.build(bed, g, t.top);
    this.pearls = new Swarm(new THREE.SphereGeometry(0.066, 14, 10), new THREE.MeshStandardMaterial({ color: '#fff1da', roughness: 0.2, metalness: 0.1, emissive: '#ffdca8', emissiveIntensity: 0.35 }), swim.total + 1); bed.add(this.pearls);
    bed.add(this.hero, ...this.jellies, this.bubble, ...this.spots, ...Object.values(this.treats));
    this.jellies.forEach((j, i) => { const on = i < swim.jellies.length; j.visible = this.spots[i + 1].visible = on; if (on) j.tint(JELLY[swim.jellies[i].habit]); });
    this.age = 0; this.leaving = 0; this.hurt = 0;
  }
  private frame(bed: THREE.Group, g: Garden) {
    const mx = (g.w - 1) / 2, mz = (g.h - 1) / 2, path = box(g.w + T, g.h + T, 0.24, 7, mx, mz), around = 2 * (g.w + g.h + 2 * T);
    const rim = new THREE.Mesh(sweep(path, [[-0.02, -0.02], [-0.02, 0.03], [0, 0.05], [RIM - 0.02, 0.05], [RIM, 0.03], [RIM, -0.08], [RIM + 0.05, -0.12], [RIM + 0.05, -0.2]]), goldMetal());
    const side = new THREE.Mesh(sweep(path, [[RIM - 0.01, -0.12], [RIM + 0.02, -0.5], [RIM - 0.02, -0.86]]), lacquer('#1d1a5a', 0.25)), foot = new THREE.Mesh(sweep(path, [[RIM + 0.02, -0.5], [RIM + 0.055, -0.53], [RIM + 0.02, -0.56]]), goldMetal());
    const wire = fencing(), tall = 0.3, n = Math.round(around / 0.6); wire.repeat.set(n / around, 1 / tall);
    const fence = new THREE.Mesh(sweep(path, [[0.075, 0.05], [0.075, 0.05 + tall]]), new THREE.MeshStandardMaterial({ map: wire, alphaTest: 0.45, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.34, emissive: '#5a370a', emissiveIntensity: 0.4 }));
    rim.receiveShadow = true; bed.add(rim, side, foot, fence);
    const posts: THREE.BufferGeometry[] = [], post = (x: number, z: number, h: number) => { posts.push(new THREE.CylinderGeometry(0.05, 0.062, h, 12).translate(x, 0.05 + h / 2, z), new THREE.SphereGeometry(0.075, 14, 10).translate(x, 0.1 + h, z)); }, a = g.w / 2 + T / 2, b = g.h / 2 + T / 2, c = 0.03;
    for (const s of [-1, 1]) for (const u of [-1, 1]) post(mx + s * (a + c), mz + u * (b + c), 0.44);
    for (const s of [-1, 1]) for (const k of [-0.34, 0, 0.34]) post(mx + s * (a + 0.075), mz + k * g.h, 0.36);
    for (const k of [-0.25, 0.25]) post(mx + k * g.w, mz + b + 0.075, 0.36);
    const all = bunch(posts, satin('#d9a448')); all.castShadow = true; bed.add(all);
  }
  /** The gate, the golden doors and the whirlpools. */
  private build(bed: THREE.Group, g: Garden, color: string) {
    const gate = (this.gate = new THREE.Group()), arch = new THREE.Shape(), R = 0.52, r = 0.36, up = 0.34;
    arch.moveTo(-R, 0); arch.lineTo(-R, up); arch.absarc(0, up, R, Math.PI, 0, true); arch.lineTo(R, 0); arch.lineTo(r, 0); arch.lineTo(r, up); arch.absarc(0, up, r, 0, Math.PI, false); arch.lineTo(-r, 0);
    const parts: THREE.BufferGeometry[] = [new THREE.ExtrudeGeometry(arch, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 20 }).translate(0, 0, -0.06)];
    for (let i = 0; i < 9; i++) { const a = Math.PI * (0.08 + (0.84 * i) / 8), l = 0.16 + 0.12 * Math.sin(a) + (i % 2 ? 0 : 0.05); parts.push(new THREE.BoxGeometry(0.045, l, 0.05).translate(0, R + l / 2, 0).rotateZ(a - Math.PI / 2).translate(0, up, 0).toNonIndexed()); }
    const bow = bunch(parts, satin('#e0aa4c')); bow.castShadow = true;
    this.bars = new THREE.Group(); this.bars.add(bunch([-0.24, -0.12, 0, 0.12, 0.24].map(x => new THREE.CylinderGeometry(0.017, 0.017, up + Math.sqrt(r * r - x * x), 8).translate(x, (up + Math.sqrt(r * r - x * x)) / 2, 0)), goldMetal()));
    this.beam = new THREE.Mesh(new THREE.PlaneGeometry(2 * r, up + r), light(paint(64, 64, (c, w, h) => { const q = c.createLinearGradient(0, h, 0, 0); q.addColorStop(0, '#fff'); q.addColorStop(1, mix(color, '#ffffff', 0.35)); c.fillStyle = q; c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * 0.5); c.arc(w / 2, h * 0.5, w / 2, Math.PI, 0); c.lineTo(w, h); c.fill(); }, { mip: false })));
    this.beam.position.set(0, (up + r) / 2, -0.04); this.beam.material.opacity = 0;
    const carpet = flat(0.9, 1.5, light(ringOf('#ffe9b0'))); carpet.position.set(0, 0.03, 0.5); carpet.name = 'carpet';
    gate.add(bow, this.bars, this.beam, carpet); gate.position.set(g.gate[0], 0, -0.5); bed.add(gate);
    this.doors = g.doors.map(d => {
      const mesh = new THREE.Group(), [a, b] = WAYS[d.dir], wide = 1 - T + 0.02, panel = new THREE.Mesh(new THREE.PlaneGeometry(wide, HIGH + 0.06), new THREE.MeshStandardMaterial({ color: '#d9a448', metalness: 0.45, roughness: 0.34, emissive: '#5a370a', emissiveIntensity: 0.4, side: THREE.DoubleSide })); panel.geometry.dispose();
      panel.geometry = new THREE.BoxGeometry(wide, HIGH + 0.04, 0.08) as unknown as THREE.PlaneGeometry; panel.position.y = (HIGH + 0.04) / 2; panel.castShadow = true;
      const lamp = new THREE.MeshBasicMaterial({ color: d.set ? '#62f4ff' : '#ff9a5a', toneMapped: false }), dots = bunch([-0.2, 0, 0.2].flatMap(x => [0.05, -0.05].map(z => new THREE.SphereGeometry(0.036, 12, 8).translate(x, HIGH * 0.6, z))), lamp), top = bunch([-0.2, 0, 0.2].map(x => new THREE.SphereGeometry(0.03, 12, 8).translate(x, HIGH + 0.045, 0)), lamp);
      mesh.add(panel, dots, top); mesh.position.set(d.x + a / 2, 0, d.y + b / 2); if (a) mesh.rotation.y = Math.PI / 2;
      const slot = flat(wide, 0.12, new THREE.MeshStandardMaterial({ color: '#c9923c', metalness: 0.5, roughness: 0.4, emissive: '#4a2c08', emissiveIntensity: 0.5 })); slot.position.set(d.x + a / 2, 0.006, d.y + b / 2); if (a) slot.rotation.z = Math.PI / 2; bed.add(slot, mesh);
      return { mesh, set: d.set, k: 0 };
    });
    this.whirls = (g.whirls ?? []).map((row, i) => {
      const x = i ? g.w - 0.5 : -0.5, m = light(spiral(), '#3fc4f4'), o = flat(0.84, 0.84, m); o.position.set(x, 0.05, row); o.renderOrder = 3;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.028, 10, 40), new THREE.MeshBasicMaterial({ color: '#c6fbff', toneMapped: false })); ring.rotation.x = Math.PI / 2; ring.position.copy(o.position); bed.add(o, ring); return o;
    });
  }

  /** The place of a cell in the world, for texts and sparks. */
  at(x: number, y: number, up = 0.5) { return this.bed.localToWorld(V.set(x, up, y).clone()); }
  /** All tubes light up for a moment. */
  shine() { this.flashing = 1; }

  show(s: Swim, dt: number) {
    const { hero, bubble, treats } = this; this.age += dt; const age = this.age, grow = Math.min(1, age / 0.7);
    this.hedge.scale.y = Math.max(0.02, back(grow)); this.flashing = Math.max(0, this.flashing - dt * 1.3);
    const beat = s.open ? 0.5 + 0.5 * Math.sin(age * 7) : 0; this.neon.forEach((m, i) => { if (i % 2) m.opacity = (i > 2 ? 0.5 : 0.62) * (1 + 0.7 * this.flashing + 0.35 * beat); });
    // Pearls: a small wave runs through them.
    this.pearls.begin();
    for (const k of s.pearls) { const x = (k % 1000) / 2, y = Math.floor(k / 1000) / 2, w = Math.sin(age * 3.2 - (x + y) * 0.9), a = Math.max(0, Math.min(1, age * 2.6 - (x + y) * 0.07)); if (a > 0) this.pearls.put(0, x, 0.15 + 0.022 * w, y, { s: a * (1 + 0.1 * w), glow: 0.12 + 0.12 * w }); }
    this.pearls.done();
    // The pufferfish leans back a little, so its face is seen from above.
    const h = s.hero, to = YAW[h.face]; this.yaw += Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw)) * Math.min(1, dt * 13); this.puff += ((s.puffed ? 1 : 0) - this.puff) * Math.min(1, dt * 14);
    const edgeIn = Math.max(0, Math.min(1, Math.min(h.x + 0.62, s.g.w - 0.38 - h.x) / 0.5)), spin = this.hurt ? (1 - this.hurt) * 14 : 0, k = this.leaving, size = (1 + 0.5 * this.puff + 0.03 * Math.sin(age * 9) * this.puff) * edgeIn * (this.hurt ? Math.max(0.01, this.hurt) : 1) * (1 - 0.75 * k);
    hero.position.set(h.x, 0.31 + 0.2 * this.puff + 0.035 * Math.sin(age * 4.5) + (this.hurt ? (1 - this.hurt) * 0.5 : 0), h.y - k * 0.9); hero.rotation.set(-0.62, this.yaw + spin, 0.06 * Math.sin(age * 5)); hero.scale.setScalar((0.8 / 0.95) * Math.max(0.01, size));
    hero.tick(dt, h.dir >= 0 ? 1.25 : 0.45); hero.flash(s.safe > 0 && !this.hurt && age > 0.8 ? 0.32 * (0.5 + 0.5 * Math.sin(age * 22)) : 0);
    bubble.visible = this.puff > 0.05 && !this.hurt; bubble.position.copy(hero.position); bubble.scale.setScalar(Math.max(0.01, (0.55 + 0.5 * this.puff + (s.air < 0.3 ? 0.03 * Math.sin(age * 30) : 0)) * edgeIn));
    this.spots[0].position.set(h.x, 0.022, h.y); this.spots[0].scale.setScalar(size * 0.95);
    s.jellies.forEach((j, i) => {
      const o = this.jellies[i], dizzy = j.state === 'dizzy', scared = s.puffed && !dizzy && Math.hypot(j.x - h.x, j.y - h.y) < 3.4, dash = j.state === 'dash', b = Math.sin(age * 3.3 + i * 1.7), a = Math.min(1, Math.max(0, age * 2 - 0.5 - i * 0.12));
      o.position.set(j.x + (scared ? 0.025 * Math.sin(age * 40 + i) : 0), (dizzy ? 0.62 : 0.38) + 0.05 * b, j.y);
      const side = j.dir < 0 ? 0 : WAYS[j.dir][0], down = j.dir < 0 ? 0 : WAYS[j.dir][1]; o.rotation.x += (-0.5 + down * (dash ? 0.6 : 0.22) - o.rotation.x) * Math.min(1, dt * 8); o.rotation.z += (-side * (dash ? 0.7 : 0.26) - o.rotation.z) * Math.min(1, dt * 8); o.rotation.y = dizzy ? age * 7 : 0.25 * Math.sin(age * 1.4 + i);
      const p = (dizzy ? 0.62 : j.state === 'chase' ? 1.1 : 1) * a; o.scale.set((0.68 / 0.95) * p * (dash ? 0.86 : 1), (0.68 / 0.95) * p * (dash ? 1.16 : 1 + 0.05 * b), (0.68 / 0.95) * p); o.flash(dizzy ? 0.55 : scared ? 0.3 + 0.2 * Math.sin(age * 18) : j.state === 'chase' || dash ? 0.12 + 0.12 * Math.sin(age * 16) : 0); o.tick(dt, dizzy ? 0.3 : dash ? 2 : 1);
      this.spots[i + 1].position.set(j.x, 0.022, j.y); this.spots[i + 1].scale.setScalar(p * 0.9); (this.spots[i + 1].material as THREE.MeshBasicMaterial).color.copy(TINT.set(j.state === 'chase' || dash ? '#ff6a5a' : '#ffffff'));
    });
    for (const [kind, o] of Object.entries(treats)) {
      const t = s.treat; o.visible = !!t && t.what === kind && (t.time > 2.5 || Math.sin(t.time * 16) > -0.2); if (!t || !o.visible) continue;
      o.position.set(t.x, 0.42 + 0.06 * Math.sin(age * 3), t.y); o.rotation.set(-0.6, Math.sin(age * 2) * 0.7, 0); o.scale.setScalar(1.1 * Math.min(1, (11 - t.time) * 3) + 0.05 * Math.sin(age * 6));
    }
    for (const d of this.doors) { const shut = d.set !== s.turn ? 1 : 0, soon = s.doorsIn < 0.9 ? 0.05 * Math.sin(age * 34) : 0; d.k += Math.sign(shut - d.k) * Math.min(Math.abs(shut - d.k), dt * 4); d.mesh.position.y = (d.k - 1) * (HIGH + 0.09) + (d.k > 0.98 ? soon : Math.abs(soon) * 1.5); }
    this.whirls.forEach((o, i) => { o.rotation.z -= dt * (i ? -5 : 5); });
    this.bars.position.y += ((s.open ? -0.8 : 0) - this.bars.position.y) * Math.min(1, dt * 5); this.beam.material.opacity += ((s.open ? 0.8 + 0.2 * beat : 0.1) - this.beam.material.opacity) * Math.min(1, dt * 5);
    const c = this.gate.getObjectByName('carpet') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; c.material.opacity = s.open ? 0.75 + 0.25 * beat : 0.12;
  }
}

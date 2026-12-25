/** The picture of Bubble Arch: a golden arch with a crown that sinks on its chains, bubbles of colored glass, baby turtles, and a brass cannon in shallow water. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Creature } from '../../kit/creature';
import { glass } from '../../kit/globe';
import { Lights, Sparks } from '../../kit/lights';
import { canvas, mix, paint, type G } from '../../kit/paint';
import { viewOf, windowPane } from '../../kit/pane';
import { bunch, lacquer, satin, sweep, type P2 } from '../../kit/shapes';
import { Swarm } from '../../kit/swarm';
import { calm } from '../../platform';
import { CANNON, CHARGE, FLOOR, LINE, RISE, ROW, W, xOf, yOf, type Ammo, type Arch, type Bubble, type Path } from '../../rules/bubbles';

/** Size of a bubble; height of the inside; the round part starts at CY; IN = half the width inside the frame. */
export const U = 0.46, FH = FLOOR * U, RI = RISE * U, CY = FH - RI, IN = RI + 0.1;
const POST = 0.32, OUT = IN + POST;
const TURTLE = (U * 1.02) / 0.95;
export const bx = (x: number) => (x - W / 2) * U, by = (y: number) => FH - y * U;
export const HUES = ['#f22d46', '#ffab12', '#46b72f', '#12b9d6', '#8640f2', '#ff6cc0'];
const BLANK = 6, STONE = 7, SPARK = 8, RAINBOW = 9, BOLT = 10, BLAST = 11;
export const cellOf = (a: Ammo) => (a.kind === 'glass' ? a.hue : a.kind === 'rainbow' ? RAINBOW : a.kind === 'bolt' ? BOLT : BLAST);

// ---- the painted bubbles: a disc that lies on the front of a ball ----------------------------------
const SIGNS: ((g: G) => void)[] = [
  g => { g.moveTo(0, 0.86); g.bezierCurveTo(-1.35, -0.05, -0.85, -0.98, 0, -0.36); g.bezierCurveTo(0.85, -0.98, 1.35, -0.05, 0, 0.86); },
  g => { for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 0.44 : 1; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } },
  g => { for (const a of [0, 1, 2]) { const t = (a * Math.PI * 2) / 3 - Math.PI / 2, x = Math.cos(t) * 0.45, y = Math.sin(t) * 0.45 - 0.08; g.moveTo(x + 0.44, y); g.arc(x, y, 0.44, 0, 7); } g.moveTo(-0.1, 0.1); g.lineTo(-0.2, 0.95); g.lineTo(0.2, 0.95); g.lineTo(0.1, 0.1); },
  g => { g.moveTo(0, -1); g.bezierCurveTo(0.2, -0.5, 0.72, -0.1, 0.72, 0.34); g.arc(0, 0.34, 0.72, 0, Math.PI); g.bezierCurveTo(-0.72, -0.1, -0.2, -0.5, 0, -1); },
  g => { g.arc(0, 0, 0.88, -0.9, 2.5, false); g.arc(-0.34 + 0.02, -0.28, 0.76, 2.2, -0.62, true); },
  g => { g.moveTo(0, -0.95); g.lineTo(0.78, 0); g.lineTo(0, 0.95); g.lineTo(-0.78, 0); },
];
const bolt = (g: G) => { for (const [x, y] of [[0.2, -1], [-0.55, 0.12], [-0.06, 0.12], [-0.24, 1], [0.58, -0.24], [0.08, -0.24]]) g.lineTo(x, y); };

function sign(g: G, s: number, draw: (g: G) => void, fill: string, shade: string, size = 0.25) {
  for (const [d, c] of [[0.02, shade], [0, fill]] as const) { g.save(); g.translate(s / 2 + s * d * 0.4, s * (0.5 + d)); g.scale(s * size, s * size); g.beginPath(); draw(g); g.closePath(); g.fillStyle = c; g.fill(); g.restore(); }
}
function ball(g: G, cell: number, s: number) {
  const hue = HUES[cell] ?? ['#dff4ff', '#7d7f8c', '#17246e', '#ffffff', '#16184f', '#3a0f2c'][cell - BLANK], q = g.createRadialGradient(s * 0.5, s * 0.64, 0, s / 2, s / 2, s * 0.5);
  g.fillStyle = mix(hue, '#12032c', 0.4); g.fillRect(0, 0, s, s);
  if (cell === RAINBOW) for (let i = 0; i < 48; i++) { g.fillStyle = `hsl(${i * 7.5} 95% 62%)`; g.beginPath(); g.moveTo(s / 2, s / 2); g.arc(s / 2, s / 2, s * 0.75, (i * Math.PI) / 24, ((i + 1.2) * Math.PI) / 24); g.fill(); }
  else { q.addColorStop(0, mix(hue, '#ffffff', cell > BLANK ? 0.22 : 0.42)); q.addColorStop(0.5, hue); q.addColorStop(0.86, mix(hue, '#14032e', 0.34)); q.addColorStop(1, mix(hue, '#14032e', 0.6)); g.fillStyle = q; g.fillRect(0, 0, s, s); }
  if (cell < BLANK) sign(g, s, SIGNS[cell], mix(hue, '#ffffff', 0.74), mix(hue, '#1a0430', 0.5));
  else if (cell === STONE) for (let i = 0; i < 15; i++) { const a = i * 2.4, r = s * (0.05 + 0.028 * i), x = s / 2 + Math.cos(a) * r, y = s / 2 + Math.sin(a) * r, z = s * (0.06 + ((i * 7) % 5) * 0.009); g.fillStyle = '#4b4c5a'; g.beginPath(); g.arc(x, y + z * 0.18, z, 0, 7); g.fill(); g.fillStyle = i % 3 ? '#b9bac4' : '#d8d2c4'; g.beginPath(); g.arc(x, y, z * 0.86, 0, 7); g.fill(); g.fillStyle = '#383846'; g.beginPath(); g.arc(x, y, z * 0.4, 0, 7); g.fill(); }
  else if (cell === SPARK) { g.lineCap = g.lineJoin = 'round'; for (const [w, c] of [[0.05, '#3f7bff'], [0.02, '#e8fbff']] as const) { g.strokeStyle = c; g.lineWidth = s * w; for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 + 0.3; g.beginPath(); g.moveTo(s / 2, s / 2); for (let k = 1; k < 5; k++) g.lineTo(s / 2 + Math.cos(a + (k % 2 ? 0.28 : -0.2)) * s * 0.095 * k, s / 2 + Math.sin(a + (k % 2 ? 0.28 : -0.2)) * s * 0.095 * k); g.stroke(); } } sign(g, s, SIGNS[1], '#fffbe0', '#2a55ff', 0.16); }
  else if (cell === RAINBOW) sign(g, s, SIGNS[1], '#ffffff', 'rgba(60,10,90,.55)', 0.26);
  else if (cell === BOLT) { sign(g, s, bolt, '#ffd44a', '#04041c', 0.31); }
  else if (cell === BLAST) { for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; g.fillStyle = i % 2 ? '#ff8a2a' : '#ffd44a'; g.beginPath(); g.moveTo(s / 2 + Math.cos(a - 0.12) * s * 0.1, s / 2 + Math.sin(a - 0.12) * s * 0.1); g.lineTo(s / 2 + Math.cos(a) * s * (i % 2 ? 0.27 : 0.36), s / 2 + Math.sin(a) * s * (i % 2 ? 0.27 : 0.36)); g.lineTo(s / 2 + Math.cos(a + 0.12) * s * 0.1, s / 2 + Math.sin(a + 0.12) * s * 0.1); g.fill(); } g.fillStyle = '#fff3c0'; g.beginPath(); g.arc(s / 2, s / 2, s * 0.13, 0, 7); g.fill(); }
  // Light that bends round the edge, and the window in the upper left.
  g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,.34)'; g.lineWidth = s * 0.026; g.beginPath(); g.arc(s / 2, s / 2, s * 0.43, 0.5, 2.3); g.stroke();
  g.save(); g.translate(s * 0.31, s * 0.27); g.rotate(-0.72); g.scale(1, 0.5); const e = g.createRadialGradient(0, 0, 0, 0, 0, s * 0.15); e.addColorStop(0, 'rgba(255,255,255,.85)'); e.addColorStop(0.6, 'rgba(255,255,255,.42)'); e.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = e; g.beginPath(); g.arc(0, 0, s * 0.15, 0, 7); g.fill(); g.restore();
}
const urls = new Map<number, string>();
/** The picture of one bubble for the explanations. */
export function ballUrl(cell: number): string {
  let u = urls.get(cell);
  if (!u) { const [c, g] = canvas(96, 96); g.beginPath(); g.arc(48, 48, 46, 0, 7); g.clip(); ball(g, cell, 96); urls.set(cell, u = c.toDataURL()); }
  return u;
}
export const CELLS = { stone: STONE, spark: SPARK, rainbow: RAINBOW, bolt: BOLT, blast: BLAST };
/** A ball whose picture is laid on from the front. */
function round(r: number, w = 26, h = 18) {
  const g = new THREE.SphereGeometry(r, w, h), p = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + (p.getX(i) / r) * 0.485, 0.5 + (p.getY(i) / r) * 0.485);
  return g;
}

// ---- the golden arch -------------------------------------------------------------------------------
/** Down one side, along the bottom, up the other and over the top. */
function outline(half: number, low: number): P2[] {
  const out: P2[] = [[half, low], [-half, low]];
  for (let i = 0; i <= 56; i++) { const a = Math.PI - (i * Math.PI) / 56; out.push([Math.cos(a) * half, -CY - Math.sin(a) * half]); }
  return out;
}
const up = (g: THREE.BufferGeometry) => g.rotateX(Math.PI / 2);
const bead = (x: number, z: number, r: number, n = 8): [number, number][] => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI - (i * Math.PI) / n; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; });
const box = (w: number, h: number, d: number, x: number, y: number, z: number, r = 0.02) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)).translate(x, y, z);
const lathe = (pts: [number, number][], n = 40) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
function rays(x: number, y: number, z: number, r0: number, r1: number, n: number, odd: number, depth = 0.05): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [], step = Math.PI / n;
  for (let i = odd; i < n; i += 2) { const a = i * step, b = a + step, s = new THREE.Shape(); s.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); s.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); s.absarc(0, 0, r1, a, b, false); s.lineTo(Math.cos(b) * r0, Math.sin(b) * r0); out.push(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 5 }).translate(x, y, z)); }
  return out;
}

function frame(): THREE.Object3D[] {
  const D = 0.27, low = 0.2, gold: THREE.BufferGeometry[] = [], color: THREE.BufferGeometry[] = [], s: [number, number][] = [[0, -D], [0, D - 0.05], [0.05, D], [POST - 0.05, D], [POST, D - 0.05], [POST, -D]];
  color.push(up(sweep(outline(IN, low), s)));
  gold.push(up(sweep(outline(IN, low), bead(0.015, D - 0.01, 0.05))), up(sweep(outline(IN, low), bead(POST - 0.02, D - 0.02, 0.065))));
  const mid = IN + POST / 2;
  for (const k of [-1, 1]) for (const y of [0.05, CY * 0.33, CY * 0.67, CY]) gold.push(box(POST + 0.07, 0.075, D * 2 + 0.1, k * mid, y, 0));
  // The crest above the arch.
  const top = CY + OUT; gold.push(...rays(0, top - 0.04, -0.06, 0.1, 0.46, 11, 0, 0.12)); color.push(...rays(0, top - 0.04, -0.05, 0.1, 0.41, 11, 1, 0.08));
  gold.push(new THREE.CylinderGeometry(0.13, 0.13, 0.2, 24).rotateX(Math.PI / 2).translate(0, top, 0.02));
  let y = 0;
  for (const [w, h, m] of [[OUT * 2 + 0.16, 0.08, 1], [OUT * 2 + 0.1, 0.17, 0], [OUT * 2 + 0.3, 0.06, 1], [OUT * 2 + 0.24, 0.34, 0]] as const) { y -= h; (m ? gold : color).push(box(w, h, D * 2 + 0.3 + (w - OUT * 2), 0, y + h / 2, 0.06)); }
  const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.095, 20, 14), new THREE.MeshStandardMaterial({ color: '#ff5fa8', emissive: '#c21a6a', emissiveIntensity: 0.6, roughness: 0.12 })); jewel.position.set(0, top, 0.13);
  const a = bunch(gold, satin()), b = bunch(color, lacquer('#3c1666', 0.3)); a.castShadow = b.receiveShadow = true;
  return [a, b, jewel];
}
/** The part that sinks: a golden half ring with a plaque in front that carries the lamps. */
function crown(): THREE.Object3D[] {
  const s = new THREE.Shape(), r0 = RI + 0.022, r1 = IN - 0.012; s.moveTo(r1, 0); s.absarc(0, 0, r1, 0, Math.PI, false); s.lineTo(-r0, 0); s.absarc(0, 0, r0, Math.PI, 0, true);
  const gold: THREE.BufferGeometry[] = [new THREE.ExtrudeGeometry(s, { depth: 0.4, bevelEnabled: false, curveSegments: 60 }).translate(0, CY, -0.2)], color: THREE.BufferGeometry[] = [];
  const y = CY + RI + 0.2; gold.push(box(1.36, 0.27, 0.1, 0, y, 0.36, 0.05), ...[-1, 1].map(k => new THREE.CylinderGeometry(0.115, 0.115, 0.13, 20).rotateX(Math.PI / 2).translate(k * 0.68, y, 0.36))); color.push(box(1.18, 0.18, 0.05, 0, y, 0.4, 0.04));
  return [bunch(gold, satin('#d9a552')), bunch(color, lacquer('#160a3a', 0.35))];
}

// ---- the cannon ------------------------------------------------------------------------------------
const MUZZLE = 0.5;
class Cannon extends THREE.Group {
  readonly barrel = new THREE.Group();
  kick = 0;
  constructor() {
    super();
    const gold = satin('#dca44e'), dark = lacquer('#2a1470', 0.22);
    const tube = bunch([lathe([[0.24, 0.45], [0.29, 0.42], [0.3, 0.37], [0.25, 0.33], [0.245, 0.27], [0.27, 0.25], [0.27, 0.2], [0.25, 0.18], [0.27, 0], [0.3, -0.06], [0.31, -0.12], [0.3, -0.2], [0.22, -0.3], [0.1, -0.35], [0.09, -0.38], [0.12, -0.41], [0.08, -0.46], [0, -0.47]].reverse() as [number, number][])], gold), ring = bunch([lathe([[0.272, 0.01], [0.292, 0.03], [0.282, 0.15], [0.258, 0.17]])], dark), inner = new THREE.Mesh(new THREE.CircleGeometry(0.245, 32).rotateX(-Math.PI / 2).translate(0, 0.4, 0), new THREE.MeshBasicMaterial({ color: '#0a0420' }));
    this.barrel.add(tube, ring, inner); this.barrel.position.z = 0.04;
    const hub = bunch([new THREE.CylinderGeometry(0.21, 0.23, 0.07, 32).rotateX(Math.PI / 2).translate(0, 0, 0.38), new THREE.CylinderGeometry(0.21, 0.23, 0.07, 32).rotateX(Math.PI / 2).translate(0, 0, -0.32), box(0.2, 0.5, 0.07, 0, -0.24, 0.37), box(0.2, 0.5, 0.07, 0, -0.24, -0.32), lathe([[0, -0.2], [0.5, -0.2], [0.56, -0.24], [0.56, -0.3], [0.66, -0.34], [0.72, -0.42], [0.72, -0.52]].reverse() as [number, number][], 48).translate(0, -0.03, 0)], gold);
    const disc = bunch([new THREE.CylinderGeometry(0.15, 0.15, 0.08, 28).rotateX(Math.PI / 2).translate(0, 0, 0.39)], dark), gem = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 14), new THREE.MeshStandardMaterial({ color: '#45e6ff', emissive: '#0f9fd0', emissiveIntensity: 0.7, roughness: 0.1 })); gem.position.z = 0.44;
    hub.castShadow = tube.castShadow = true; this.add(this.barrel, hub, disc, gem); this.position.set(0, by(CANNON), 0);
  }
  aim(turn: number, dt: number) { this.kick = Math.max(0, this.kick - dt * 5); this.barrel.rotation.z = -turn; this.barrel.position.set(-Math.sin(turn) * this.kick * 0.16, -Math.cos(turn) * this.kick * 0.16, 0.04); }
}

/** Water that rises to a level: waves, foam and rays of light. */
const water = (alpha: number, phase: number) => new THREE.ShaderMaterial({
  uniforms: { t: { value: 0 }, level: { value: 0.2 }, rough: { value: 1 } }, transparent: true, depthWrite: false,
  vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform float t, level, rough; varying vec2 p;
    void main() {
      float e = level + rough * (.03 * sin(p.x * 4.3 + t * 2.1 + ${phase.toFixed(1)}) + .018 * sin(p.x * 9.7 - t * 3.3 + ${phase.toFixed(1)})), d = e - p.y; if (d < 0.) discard;
      float foam = smoothstep(.07, .0, d), net = pow(.5 + .5 * sin(p.x * 7. + sin(p.y * 6. + t * 1.4) * 1.6), 6.) * exp(-d * 2.4);
      vec3 c = mix(vec3(.16, .78, .86), vec3(.03, .2, .52), clamp(d * .75, 0., 1.)) + net * vec3(.25, .4, .4);
      gl_FragColor = vec4(mix(c, vec3(.92, 1., 1.), foam * .85), mix(${alpha.toFixed(2)}, .96, foam));
    }`,
});

interface Drop { cell: number; x: number; y: number; z: number; vx: number; vy: number; vr: number; rz: number; hue: number; wait: number }
interface Pop { b: Bubble; at: number; n: number }
interface Swim { body: Creature; x: number; y: number; t: number; side: number }
const LOAD = 0.22, CUP = { x: -1.32, y: 0.42, z: 0.2 }, GIFT = { x: 1.32, y: 0.42, z: 0.2 };
const DIM = new THREE.Color('#6a5a9a'), WARM = new THREE.Color('#fff3d0'), RED = new THREE.Color('#ff3b30'), GREEN = new THREE.Color('#7dffd0'), OFF = new THREE.Color('#3a2468');

export class ArchView extends THREE.Group {
  readonly cannon = new Cannon();
  private readonly press = new THREE.Group();
  private readonly pane: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly balls: Swarm; private readonly shells: Swarm; private readonly bulbs: Swarm; private readonly links: Swarm;
  private readonly lights = new Lights(420);
  private readonly sparks = new Sparks(0.34, 220);
  private readonly seas: [THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>, THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>];
  private readonly line: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly places: [number, number][] = [];
  private readonly turtles = new Map<number, Creature>();
  private readonly push = new Map<number, { x: number; y: number; vx: number; vy: number }>();
  private readonly drops: Drop[] = []; private readonly pops: Pop[] = []; private readonly swims: Swim[] = [];
  private outside = ''; private clock = 0; private age = 0; private sink = 0; private tide = 0.2; private swell = 0; private joy = 0; private load = 1; private cup = 1; private swap = 1;
  /** The bubble on its way. */
  flight: { path: Path; cell: number; s: number; hue: number } | null = null;
  /** Called when a bubble bursts, falls into the water, or a turtle comes free. */
  heard: (what: 'pop' | 'plop' | 'free', n: number) => void = () => {};

  private constructor(private readonly herd: Creature[], back: THREE.Texture) {
    super();
    const s = new THREE.Shape(); s.moveTo(-IN, 0); s.lineTo(IN, 0); s.lineTo(IN, CY); s.absarc(0, CY, IN, 0, Math.PI, false); s.lineTo(-IN, 0);
    back.repeat.set(1 / (IN * 2), 1 / (CY + IN)); back.offset.set(0.5, 0);
    this.pane = new THREE.Mesh(new THREE.ShapeGeometry(s, 40), new THREE.MeshBasicMaterial({ map: back, toneMapped: false, color: new THREE.Color(1.5, 1.5, 1.5) })); this.pane.position.z = -0.27;
    const map = paint(1024, 768, g => { for (let i = 0; i < 12; i++) { g.save(); g.translate((i % 4) * 256, Math.floor(i / 4) * 256); g.beginPath(); g.rect(0, 0, 256, 256); g.clip(); ball(g, i, 256); g.restore(); } }, { mip: true });
    this.balls = new Swarm(round(U * 0.492), new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.4, roughness: 0.07, metalness: 0, envMapIntensity: 1.15 }), 190, 4, 3);
    const clear = glass('#9fe6ff', 0.9); clear.envMapIntensity = 0.42; clear.roughness = 0.12; this.shells = new Swarm(new THREE.SphereGeometry(U * 0.5, 26, 18), clear, 12); this.shells.renderOrder = 4;
    this.bulbs = new Swarm(new THREE.SphereGeometry(1, 12, 9), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25, emissive: '#000000' }), 120);
    this.links = new Swarm(new THREE.TorusGeometry(0.042, 0.013, 6, 14).scale(0.8, 1.25, 1), satin('#dca44e'), 260);
    const mid = IN + POST / 2, n = Math.round(CY / 0.3), m = Math.round((Math.PI * mid) / 0.3);
    for (let i = 0; i < n; i++) this.places.push([-mid, (i + 0.5) * (CY / n)]);
    for (let i = 0; i <= m; i++) { const a = Math.PI - (i * Math.PI) / m; this.places.push([Math.cos(a) * mid, CY + Math.sin(a) * mid]); }
    for (let i = n - 1; i >= 0; i--) this.places.push([mid, (i + 0.5) * (CY / n)]);
    const sea = (a: number, ph: number, z: number) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(IN * 2, FH).translate(0, FH / 2, 0), water(a, ph)); q.position.z = z; q.renderOrder = z > 0 ? 5 : 2; return q; };
    this.seas = [sea(0.9, 0, -0.24), sea(0.5, 2.6, 0.27)];
    this.line = new THREE.Mesh(new THREE.PlaneGeometry(IN * 2, 0.022), new THREE.MeshBasicMaterial({ color: '#7fe9ff', transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false })); this.line.position.set(0, by(LINE), -0.2);
    const cups = bunch([CUP, GIFT].flatMap(c => [lathe([[0.2, 0], [0.21, 0.03], [0.07, 0.08], [0.05, 0.14], [0.09, 0.17], [0.2, 0.22], [0.235, 0.3], [0.215, 0.31], [0.16, 0.24], [0, 0.2]]).translate(c.x, c.y - 0.42, c.z)]), satin('#dca44e')); cups.castShadow = true;
    this.press.add(...crown());
    for (const t of herd) { t.visible = false; this.add(t); }
    this.add(this.pane, ...frame(), this.press, this.balls, this.shells, this.bulbs, this.links, this.cannon, cups, ...this.seas, this.line, this.lights);
  }
  static async make(level: number) {
    const [back, ...herd] = await Promise.all([windowPane(level, 1.62, 0.33), ...Array.from({ length: 9 }, () => Creature.make('turtle', TURTLE * 0.95))] as const);
    (herd as Creature[]).forEach((t, i) => { t.tint(['#8affc0', '#ffd98a', '#9ad8ff'][i % 3], 0.22); });
    const v = new ArchView(herd as Creature[], back); v.outside = viewOf(level)[0]; return v;
  }
  get half() { return OUT + 0.1; }
  get top() { return CY + OUT + 0.44; }

  lay(level: number) {
    this.age = 0; this.sink = 0; this.push.clear(); this.pops.length = 0; this.flight = null; this.load = this.cup = this.swap = 1; for (const t of this.turtles.values()) t.visible = false; this.turtles.clear();
    const to = viewOf(level)[0]; if (to === this.outside) return;
    this.outside = to;
    void windowPane(level, 1.62, 0.33).then(map => { const m = this.pane.material; if (this.outside !== to || !this.parent) { map.dispose(); return; } map.repeat.copy(m.map!.repeat); map.offset.copy(m.map!.offset); m.map!.dispose(); m.map = map; m.needsUpdate = true; });
  }

  // ---- what happens ----------------------------------------------------------------------------
  spot(r: number, c: number) { return new THREE.Vector3(bx(xOf(r, c)), by(yOf(r)) - this.sink, 0.3); }
  shoot(path: Path, ammo: Ammo) { this.flight = { path, cell: cellOf(ammo), s: MUZZLE / U, hue: ammo.kind === 'glass' ? ammo.hue : 1 }; this.cannon.kick = 1; this.load = 0; const a = this.at(path, 1.4); this.sparks.spray(a.x, a.y, '#ffe6a0', calm() ? 3 : 7, 2.4); }
  swapped() { this.swap = 0; }
  arrived(gift: boolean) { this.flight = null; this.cup = 0; if (gift) { this.sparks.ring(CUP.x, CUP.y + 0.1, '#ffe08a', 1.2); this.sparks.spray(CUP.x, CUP.y + 0.1, '#ffe08a', 12, 2.6); } }
  /** Everything near a new bubble gives way for a moment. */
  bump(r: number, c: number, all: Iterable<Bubble>) {
    const x = xOf(r, c), y = yOf(r);
    for (const b of all) { const dx = xOf(b.r, b.c) - x, dy = yOf(b.r) - y, d = Math.hypot(dx, dy); if (d < 0.1 || d > 2.6) continue; const k = (1 - d / 2.9) * 1.7, p = this.push.get(b.id) ?? { x: 0, y: 0, vx: 0, vy: 0 }; p.vx += (dx / d) * k; p.vy -= (dy / d) * k; this.push.set(b.id, p); }
  }
  burst(list: Bubble[], r: number, c: number) { const far = (b: Bubble) => Math.hypot(xOf(b.r, b.c) - xOf(r, c), yOf(b.r) - yOf(r)); [...list].sort((a, b) => far(a) - far(b)).forEach((b, i) => this.pops.push({ b, at: this.clock + Math.min(0.75, i * 0.036), n: i })); }
  fall(list: Bubble[], wait = 0) {
    const s = [...list].sort((a, b) => b.r - a.r || a.c - b.c);
    s.forEach((b, i) => { const p = this.spot(b.r, b.c); this.drops.push({ cell: this.cell(b), x: p.x, y: p.y, z: 0, vx: (Math.random() - 0.5) * 1.1, vy: 0.6 * Math.random(), vr: (Math.random() - 0.5) * 9, rz: 0, hue: b.hue, wait: wait + i * 0.022 }); });
  }
  free(b: Bubble) {
    const body = this.turtles.get(b.id); if (!body) return; this.turtles.delete(b.id);
    const p = this.spot(b.r, b.c); this.sparks.ring(p.x, p.y, '#bff6ff', 1.1); this.sparks.spray(p.x, p.y, '#dffbff', calm() ? 4 : 10, 2.2);
    this.swims.push({ body, x: p.x, y: p.y, t: 0, side: p.x < 0 ? -1 : 1 });
  }
  /** The tide comes in, washes the lowest bubbles off, and goes out again. */
  wave() { this.swell = 1; }
  cheer() { this.joy = 1; for (const k of [-1, 1]) this.sparks.spray(k * 1.4, CY + 0.6, '#ffe08a', 16, 4); }
  private cell(b: Bubble) { return b.kind === 'glass' ? b.hue : b.kind === 'stone' ? STONE : b.kind === 'spark' ? SPARK : BLANK; }
  /** Where a bubble is after `s` of its way. */
  private at(path: Path, s: number) { let left = s; for (let i = 1; i < path.pts.length; i++) { const [x0, y0] = path.pts[i - 1], [x1, y1] = path.pts[i], l = Math.hypot(x1 - x0, y1 - y0); if (left <= l || i === path.pts.length - 1) { const k = Math.min(1, left / Math.max(1e-6, l)); return { x: bx(x0 + (x1 - x0) * k), y: by(y0 + (y1 - y0) * k) - this.sink }; } left -= l; } return { x: 0, y: 0 }; }

  // ---- the picture -------------------------------------------------------------------------------
  draw(arch: Arch, dt: number, turn: number, aim: Path | null, reach: number) {
    this.clock += dt; this.age += dt; const { lights, balls, shells, bulbs, clock } = this, still = calm();
    lights.begin(); balls.begin(); shells.begin(); bulbs.begin();
    const goal = arch.down * ROW * U; this.sink += Math.max(-3.2 * dt, Math.min(2.4 * dt, goal - this.sink)); this.press.position.y = -this.sink;
    // The bubbles that hang.
    const here = new Set<number>(), low = LINE - arch.lowest, fear = low < 1.8 ? (1.8 - low) / 1.8 : 0;
    for (const b of arch.cells.values()) {
      const late = (Math.abs(xOf(b.r, b.c) - W / 2) * 0.03 + b.r * 0.055), k = Math.min(1, Math.max(0, (this.age - late) / 0.36)), s = k >= 1 ? 1 : k <= 0 ? 0 : 1 + 2.6 * (k - 1) ** 3 + 1.6 * (k - 1) ** 2; if (s <= 0) continue;
      let ox = 0, oy = 0; const p = this.push.get(b.id);
      if (p) { p.vx += (-p.x * 240 - p.vx * 15) * dt; p.vy += (-p.y * 240 - p.vy * 15) * dt; p.x += p.vx * dt; p.y += p.vy * dt; ox = p.x; oy = p.y; if (Math.abs(p.x) + Math.abs(p.y) + (Math.abs(p.vx) + Math.abs(p.vy)) * 0.02 < 0.001) this.push.delete(b.id); }
      if (fear > 0 && !still && b.r >= arch.cells.size / 99 && yOf(b.r) + arch.down * ROW > LINE - 2.6) ox += Math.sin(clock * 38 + b.id) * 0.011 * fear;
      const x = bx(xOf(b.r, b.c)) + ox, y = by(yOf(b.r)) - this.sink + oy;
      if (b.kind === 'turtle') {
        here.add(b.id);
        let t = this.turtles.get(b.id); if (!t) { t = this.herd.find(h => !h.visible); if (!t) continue; this.turtles.set(b.id, t); t.visible = true; }
        t.scale.setScalar(s * TURTLE); t.position.set(x + Math.sin(clock * 1.1 + b.id) * 0.018, y + Math.sin(clock * 1.7 + b.id) * 0.02, 0); t.rotation.set(0.95 + Math.sin(clock * 1.3 + b.id) * 0.12, Math.sin(clock * 0.8 + b.id * 2) * 0.55, Math.sin(clock * 1.2 + b.id) * 0.12, 'ZYX'); t.tick(dt, 0.55);
        shells.put(0, x, y, 0, { s }); lights.dot(x, y, -0.2, U * 2.2 * s, '#3ad6ff', 0.34);
      } else { balls.put(this.cell(b), x, y, 0, { s, glow: b.kind === 'spark' ? 0.25 + 0.35 * Math.max(0, Math.sin(clock * 9 + b.id)) : 0 }); if (b.kind === 'spark') lights.dot(x, y, 0.26, U * 2.1, '#4a8dff', 0.3 + 0.22 * Math.sin(clock * 13 + b.id)); }
    }
    for (const [id, t] of this.turtles) if (t.visible && !here.has(id)) { t.visible = false; this.turtles.delete(id); }
    // Those that are about to burst.
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const { b, at, n } = this.pops[i], p = this.spot(b.r, b.c), color = b.kind === 'glass' ? HUES[b.hue] : b.kind === 'spark' ? '#8ab8ff' : '#cfcfe0';
      if (clock < at) { balls.put(this.cell(b), p.x, p.y, 0.02, { s: 1 + 0.16 * Math.max(0, 1 - (at - clock) * 9), glow: Math.max(0, 0.7 - (at - clock) * 4) }); continue; }
      this.pops.splice(i, 1); this.sparks.ring(p.x, p.y, mix(color, '#ffffff', 0.3), 0.72); this.sparks.spray(p.x, p.y, color, still ? 2 : 5, 2.5); if (b.kind === 'spark') for (const k of [-1, 1]) this.sparks.spray(p.x + k * 0.6, p.y, '#8ab8ff', 8, 4); this.heard('pop', n);
    }
    // Those that fall.
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i]; if ((d.wait -= dt) <= 0) { d.vy -= 13 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z = Math.min(0.32, d.z + dt * 1.2); d.rz += d.vr * dt; const wall = RI - U * 0.3; if (Math.abs(d.x) > wall) { d.x = Math.sign(d.x) * wall; d.vx *= -0.6; } }
      if (d.y < this.tide + 0.02) { this.drops.splice(i, 1); this.sparks.spray(d.x, this.tide + 0.05, '#c9fbff', still ? 2 : 4, 2.3); this.sparks.ring(d.x, this.tide + 0.03, '#a8f4ff', 0.5); this.heard('plop', i); continue; }
      if (d.cell === BLANK) shells.put(0, d.x, d.y, d.z); else balls.put(d.cell, d.x, d.y, d.z, { rz: d.rz });
    }
    // Free turtles swim away.
    for (let i = this.swims.length - 1; i >= 0; i--) {
      const q = this.swims[i], k = (q.t += dt) / 2; if (k >= 1) { q.body.visible = false; this.swims.splice(i, 1); continue; }
      const e = k * k * (3 - 2 * k), x = q.x + q.side * (e * 3.6) + Math.sin(k * 7) * 0.22, y = q.y + Math.sin(k * 3.1) * 1.1 - e * 0.5; q.body.position.set(x, y, 0.25 + e * 1.5); q.body.scale.setScalar(TURTLE * (1 + 1.3 * Math.min(1, k * 4))); q.body.rotation.set(0.8, q.side * (0.5 + e * 0.8), -q.side * (0.35 + k * 6.3 * (k < 0.35 ? k / 0.35 : 1) * 0.16), 'ZYX'); q.body.tick(dt, 1.8);
      if (!still) { lights.dot(x, y, 0.1 + e, 0.9, '#46e0ff', 0.4 * (1 - k)); if (Math.random() < dt * 26) this.sparks.spray(x, y - 0.1, '#d9fbff', 1, 0.7); }
    }
    this.sparks.draw(lights, dt);
    // The shot, and the way it will take.
    const f = this.flight;
    if (f) { const p = this.at(f.path, f.s); balls.put(f.cell, p.x, p.y, 0, { glow: 0.2 }); for (let i = 1; i < 8; i++) { const q = this.at(f.path, Math.max(1.1, f.s - i * 0.34)); lights.dot(q.x, q.y, -0.04, U * (1.5 - i * 0.14), HUES[f.hue], 0.5 - i * 0.06); } }
    if (aim && !f) {
      const color = arch.now.kind === 'glass' ? HUES[arch.now.hue] : '#ffe08a', end = Math.min(reach, aim.long - 0.45), step = 0.62;
      for (let s = 1.75 + ((clock * 1.5) % step); s < end; s += step) { const p = this.at(aim, s), k = Math.min(1, (end - s) / 2.2, (s - 1.5) / 0.6); lights.dot(p.x, p.y, 0.24, 0.3, mix(color, '#ffffff', 0.35), 0.35 + 0.65 * k); lights.dot(p.x, p.y, 0.25, 0.13, '#ffffff', 0.9 * k); }
      if (reach > aim.long) { const p = this.spot(aim.r, aim.c); lights.ring(p.x, p.y, 0.05, U * 1.24, color, 0.75 + 0.2 * Math.sin(clock * 6)); }
    }
    // The cannon, the bubble in it and the next one on its cup.
    this.load = Math.min(1, this.load + dt / LOAD); this.cup = Math.min(1, this.cup + dt / 0.25); this.swap = Math.min(1, this.swap + dt / 0.26); this.cannon.aim(turn, dt);
    const m = { x: Math.sin(turn) * MUZZLE, y: by(CANNON) + Math.cos(turn) * MUZZLE }, hop = (k: number, a: { x: number; y: number }, b: { x: number; y: number }, h: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k + Math.sin(k * Math.PI) * h });
    const now = f ? arch.next : arch.now, p = this.swap < 1 ? hop(this.swap, CUP, m, 0.5) : hop(this.load, CUP, m, 0.42); balls.put(cellOf(now), p.x, p.y, 0.06, { rz: -turn, s: 1 }); if (now.kind !== 'glass') lights.star(p.x, p.y, 0.32, 0.95, '#ffe9a8', 0.4 + 0.25 * Math.sin(clock * 7), clock);
    if (!f) { const q = this.swap < 1 ? hop(this.swap, m, CUP, -0.05) : CUP, s = this.cup < 1 ? this.cup * (2 - this.cup) * 0.8 : 0.8; balls.put(cellOf(arch.next), q.x, q.y + 0.03, CUP.z, { s: this.swap < 1 ? 0.8 + 0.2 * (1 - this.swap) : s }); if (arch.next.kind !== 'glass') lights.star(q.x, q.y + 0.05, 0.5, 0.95, '#ffe9a8', 0.4 + 0.25 * Math.sin(clock * 7), clock); }
    // The next special bubble, with a ring of lamps that fills.
    const full = arch.charge / CHARGE; balls.put(cellOf({ kind: arch.gift, hue: 0 }), GIFT.x, GIFT.y + 0.03, GIFT.z, { s: 0.55 + 0.14 * full, color: full > 0.99 ? undefined : DIM });
    for (let i = 0; i < 12; i++) { const a = Math.PI / 2 - (i * Math.PI) / 6, on = i < Math.floor(full * 12 + 0.001), x = GIFT.x + Math.cos(a) * 0.29, y = GIFT.y + 0.05 + Math.sin(a) * 0.29; bulbs.put(0, x, y, GIFT.z, { s: 0.028, color: on ? WARM : OFF, glow: on ? 0.9 : 0.1 }); if (on) lights.dot(x, y, GIFT.z + 0.04, 0.14, '#ffc85a', 0.55); }
    // The lamps on the crown: misses that are left.
    const py = CY + RI + 0.2 - this.sink, left = arch.pips, all = arch.patience; for (let i = 0; i < all; i++) { const on = i < left, x = (i - (all - 1) / 2) * Math.min(0.25, 1.1 / all), last = left === 1; bulbs.put(0, x, py, 0.43, { s: 0.062, color: on ? (last ? RED : GREEN) : OFF, glow: on ? 0.75 : 0.05 }); if (on) lights.dot(x, py, 0.5, 0.3, last ? '#ff3a2a' : '#3affc0', last ? 0.5 + 0.35 * Math.sin(clock * 9) : 0.42); }
    // The running lamps around the arch.
    this.joy = Math.max(0, this.joy - dt / 2.4); const speed = this.joy > 0 ? 3.2 : 0.5;
    this.places.forEach(([x, y], i) => { const w = this.joy > 0 ? Math.max(0, Math.sin(i * 1.05 - clock * speed * 5)) : Math.max(0, Math.sin(i * 0.42 - clock * speed * 4)) ** 4, k = fear > 0 ? 0.25 + 0.75 * Math.max(0, Math.sin(clock * 7)) * fear : 0.25 + 0.75 * w; bulbs.put(0, x, y, 0.27, { s: 0.043, color: fear > 0.35 ? RED : WARM, glow: k }); if (k > 0.3) lights.dot(x, y, 0.33, 0.26, fear > 0.35 ? '#ff4a30' : '#ffb84a', (k - 0.25) * 0.75); });
    // The chains.
    this.links.begin(); if (this.sink > 0.02) for (const k of [-1, 1]) { const x = RI * 0.62, y0 = CY + Math.sqrt(IN * IN - x * x) - this.sink, y1 = y0 + this.sink; for (let y = y1, i = 0; y > y0 - 0.04; y -= 0.088, i++) this.links.put(0, k * x, y, 0, { ry: i % 2 ? Math.PI / 2 : 0 }); } this.links.done();
    // The line, and the water.
    this.line.material.color.set(fear > 0 ? '#ff5a4a' : '#6fe4ff'); this.line.material.opacity = fear > 0 ? 0.5 + 0.35 * Math.sin(clock * 8) : 0.3; for (const k of [-1, 1]) { const x = k * (IN - 0.03), y = by(LINE); bulbs.put(0, x, y, 0.1, { s: 0.05, color: fear > 0 ? RED : GREEN, glow: 0.7 }); lights.dot(x, y, 0.16, 0.34, fear > 0 ? '#ff4030' : '#3adfff', 0.5); }
    this.swell = Math.max(0, this.swell - dt / 1.7); const h = this.swell > 0 ? Math.sin(Math.PI * Math.min(1, (1 - this.swell) * 1.05)) ** 0.8 : 0; this.tide = 0.2 + h * (by(LINE - 3.6) - 0.2);
    for (const q of this.seas) { const u = q.material.uniforms; u.t.value = clock; u.level.value = this.tide; u.rough.value = 1 + h * 2.4; }
    balls.done(); shells.done(); bulbs.done(); lights.done();
  }
}

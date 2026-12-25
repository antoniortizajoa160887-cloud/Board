/** The dark reef: sea floor, corals, lanterns, pearls and creatures, the eel in the middle of it, and the lightning of its rings. */
import * as THREE from 'three';
import { texture } from '../../engine/assets';
import type { Stage } from '../../engine/stage';
import { easeBack } from '../../engine/clock';
import { Creature } from '../../kit/creature';
import { Forge, glowing } from '../../kit/forge';
import { glass } from '../../kit/globe';
import { ADD, Lights, Sparks } from '../../kit/lights';
import { paint } from '../../kit/paint';
import { Swarm } from '../../kit/swarm';
import type { Happening, P, Reef, TreatKind } from '../../rules/eel';
import { pearlSkin } from '../pearl-diver/sea';
import { Eel, HERO, MORAYS } from './body';
import { Beds, lanternFoot, lanternGold, petal, type Plant } from './corals';
import { dusk, night, pool } from './dusk';

interface World { dark: string; floor: string; rock: string; grass: string; corals: string[] }
/** Every two reefs the sea changes its colours. */
const WORLDS: World[] = [
  { dark: '#17336b', floor: '#ffffff', rock: '#8d93c9', grass: '#3fbf7a', corals: ['#ff7a5c', '#ff4f86', '#ffae2b', '#b05cff', '#ff8cc4'] },
  { dark: '#30206e', floor: '#ecd4ff', rock: '#8f7ec8', grass: '#2fb8a6', corals: ['#b45cff', '#ff57b4', '#6474ff', '#ff9ad8', '#4fd0ff'] },
  { dark: '#0e4c56', floor: '#d2ffe6', rock: '#6fa8a0', grass: '#7fd44a', corals: ['#22d3a6', '#ffcf33', '#5be07a', '#ff8842', '#45cbe8'] },
  { dark: '#51204e', floor: '#ffddc9', rock: '#b4899c', grass: '#c0a23c', corals: ['#ff6446', '#ffbf33', '#ff4676', '#ff9250', '#dc58d2'] },
];
const COLORS = ['#7feaff', '#ffd98a', '#ff6fa8', '#ffb36a'].map(c => new THREE.Color(c)), [AQUA, WARM, RED] = COLORS;
const TREAT: Record<TreatKind, string> = { shield: '#7fe0ff', magnet: '#ff6a7a', volt: '#ffe066', heart: '#ff5a8c' };
const rand = (a: number, b: number) => a + Math.random() * (b - a), pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

function treats(): Record<TreatKind, THREE.BufferGeometry> {
  const flat = (path: [number, number][], h: number, c: string, glow = 0.5, f = new Forge()) => { const s = new THREE.Shape(path.map(([x, y]) => new THREE.Vector2(x, y))); return f.add(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.03, bevelSegments: 2 }), c, 0, 0, -h / 2, { glow }); };
  const heart: [number, number][] = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * Math.PI * 2; return [0.0155 * 16 * Math.sin(a) ** 3, 0.0155 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) + 0.03]; });
  const badge: [number, number][] = [[-0.22, 0.2], [0, 0.27], [0.22, 0.2], [0.21, -0.04], [0.12, -0.19], [0, -0.28], [-0.12, -0.19], [-0.21, -0.04]], m = new Forge().add(new THREE.TorusGeometry(0.17, 0.065, 10, 20, Math.PI), '#e8303f', 0, 0.02, 0, { glow: 0.45 });
  for (const s of [-1, 1]) m.rod(0.065, 0.065, 0.1, '#e8303f', s * 0.17, -0.08, 0, { glow: 0.45 }).rod(0.066, 0.066, 0.1, '#eef4ff', s * 0.17, -0.18, 0, { glow: 0.3 });
  return { heart: flat(heart, 0.1, '#ff3f74').build(), volt: flat([[0.05, 0.29], [-0.17, -0.04], [-0.02, -0.04], [-0.07, -0.29], [0.17, 0.07], [0.02, 0.07]], 0.1, '#ffd83a', 0.7).build(), shield: flat(badge.map(([x, y]) => [x * 0.68, y * 0.68] as [number, number]), 0.16, '#dff8ff', 0.3, flat(badge, 0.1, '#1f8fe0')).build(), magnet: m.build() };
}
function urchin() {
  const f = new Forge(); f.ball(0.26, '#3b1c66', 0, 0, 0, { glow: 0.12 }); const v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), e = new THREE.Euler();
  for (let i = 0; i < 74; i++) { const y = 1 - (i / 73) * 1.65, a = i * 2.39996, r = Math.sqrt(Math.max(0, 1 - y * y)); v.set(Math.cos(a) * r, y, Math.sin(a) * r); if (v.z > 0.42 && v.y > 0.35 && Math.abs(v.x) < 0.62) continue; e.setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, v), 'YXZ'); const t = { rx: e.x, ry: e.y, rz: e.z }; f.add(new THREE.CylinderGeometry(0.012, 0.03, 0.2, 5), '#7a35c4', v.x * 0.34, v.y * 0.34, v.z * 0.34, { ...t, glow: 0.15 }).add(new THREE.ConeGeometry(0.013, 0.1, 5), '#ff5fb0', v.x * 0.48, v.y * 0.48, v.z * 0.48, { ...t, glow: 0.9 }); }
  // A cross little face that looks up at the player.
  for (const s of [-1, 1]) f.ball(0.082, '#ffffff', s * 0.095, 0.17, 0.17, { glow: 0.35 }).ball(0.042, '#12062a', s * 0.085, 0.215, 0.222).add(new THREE.BoxGeometry(0.13, 0.035, 0.05), '#24103f', s * 0.1, 0.255, 0.16, { rz: s * 0.45, rx: -0.4 });
  return f.build();
}
const WEB = `varying vec2 vP; uniform float uK, uSeed;
  float r(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(r(i), r(i + vec2(1., 0.)), f.x), mix(r(i + vec2(0., 1.)), r(i + vec2(1.)), f.x), f.y); }
  void main() { vec2 p = vP * 1.5 + uSeed; float a = abs(n(p + uK * 2.) * .6 + n(p * 2.3 - uK * 3.) * .4 - .5), line = smoothstep(.055, 0., a) + .4 * smoothstep(.17, 0., a), k = pow(1. - uK, 1.4);
    gl_FragColor = vec4(mix(vec3(.16, .62, 1.), vec3(.86, 1., 1.), min(1., line)) * (line * 1.15 + .2) * k, 1.); }`;
interface Web { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; t: number; poly: P[]; to: { x: number; y: number }[]; cx: number; cy: number; r: number }

export class ReefView extends THREE.Group {
  readonly hero = new Eel(HERO); private readonly rivals = new Map<number, Eel>(); private readonly spare: Eel[] = [];
  private readonly beds = new Beds({ rock: 210, brain: 60, fingers: 70, tubes: 60, pompon: 70, table: 44, star: 30, anemone: 70, grass: 70 });
  private readonly foot: THREE.InstancedMesh; private readonly petals: Swarm; private readonly globes: Swarm; private readonly links: Swarm; private readonly shades: Swarm;
  private readonly pearls = new Swarm(new THREE.SphereGeometry(1, 16, 12), pearlSkin(), 260); private readonly urchins = new Swarm(urchin(), glowing(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 })), 12); private readonly arrows: Swarm;
  private readonly lights = new Lights(900, 7); readonly sparks = new Sparks(0.75, 240); private readonly jellies: Creature[] = []; private readonly puffers: Creature[] = [];
  private readonly gifts: { group: THREE.Group; icons: Record<TreatKind, THREE.Mesh> }[] = []; private readonly bubble: THREE.Mesh; private webs: Web[] = []; private readonly iris: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly open: number[] = []; private readonly plankton = Array.from({ length: 46 }, () => ({ x: rand(-9, 9), y: rand(-11, 11), h: rand(0.3, 2.4), v: Math.random() * 9 })); private readonly ground: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private time = 0; private day = 0.1; private glare = 0; private readonly at = new THREE.Vector3(); private readonly to = new THREE.Vector3(); private look = { x: 0, y: 0 }; private readonly c = new THREE.Color(); /** Closes over the picture between two reefs, 0 to 1. */ shut = 0;

  private constructor(floor: THREE.Texture) {
    super(); floor.wrapS = floor.wrapT = THREE.MirroredRepeatWrapping; floor.anisotropy = 4;
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), dusk(new THREE.MeshStandardMaterial({ map: floor, roughness: 0.95, metalness: 0, envMapIntensity: 0.7 }), { floor: true })); this.ground.receiveShadow = true;
    const gold = lanternGold(); this.foot = new THREE.InstancedMesh(lanternFoot(), gold, 8); this.foot.castShadow = this.foot.receiveShadow = true; this.foot.frustumCulled = false; const leaf = lanternGold(); leaf.side = THREE.DoubleSide; this.petals = new Swarm(petal(), leaf, 80); this.petals.castShadow = true;
    this.globes = new Swarm(new THREE.SphereGeometry(1, 22, 16), new THREE.MeshStandardMaterial({ roughness: 0.16 }), 8); this.links = new Swarm(new THREE.TorusGeometry(0.1, 0.034, 8, 16).scale(1.35, 1, 1), lanternGold(), 40);
    this.shades = new Swarm(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: paint(128, 128, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, w * 0.1, w / 2, w / 2, w / 2); q.addColorStop(0, 'rgba(4,8,36,.62)'); q.addColorStop(0.6, 'rgba(4,8,36,.34)'); q.addColorStop(1, 'rgba(4,8,36,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); }) }), 420); this.shades.renderOrder = 1;
    const tip = new THREE.Shape([[0, 0.24], [0.2, -0.1], [0, -0.02], [-0.2, -0.1]].map(([x, y]) => new THREE.Vector2(x, y))); this.arrows = new Swarm(new THREE.ExtrudeGeometry(tip, { depth: 0.04, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false }), 8); this.arrows.renderOrder = 8;
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(0.7, 28, 20), glass('#9feaff', 1)); this.bubble.renderOrder = 6; this.bubble.visible = false; this.lights.rotation.x = -Math.PI / 2; this.urchins.castShadow = this.pearls.castShadow = true;
    const icons = treats(), solid = glowing(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.1 })), skin = glass('#1d5f9c', 1.1), ball = new THREE.SphereGeometry(0.47, 24, 18);
    for (let i = 0; i < 5; i++) { const group = new THREE.Group(), all = {} as Record<TreatKind, THREE.Mesh>; for (const k of Object.keys(icons) as TreatKind[]) { const m = all[k] = new THREE.Mesh(icons[k], solid); m.scale.setScalar(1.12); m.rotation.x = -0.75; group.add(m); } const b = new THREE.Mesh(ball, skin); b.renderOrder = 5; group.add(b); group.visible = false; this.gifts.push({ group, icons: all }); this.add(group); }
    this.iris = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uAt: { value: new THREE.Vector2() }, uR: { value: 9 }, uA: { value: 1 } }, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 vP; uniform vec2 uAt; uniform float uR, uA; void main() { vec2 d = (vP - uAt) * vec2(uA, 1.); float l = length(d); gl_FragColor = vec4(mix(vec3(.02, .035, .12), vec3(.85, .66, .3), smoothstep(uR + .05, uR + .02, l)), smoothstep(uR - .004, uR + .004, l)); }' }));
    this.iris.frustumCulled = false; this.iris.renderOrder = 99; this.iris.visible = false;
    this.add(this.ground, this.shades, this.beds, this.foot, this.petals, this.globes, this.links, this.pearls, this.urchins, this.hero, this.bubble, this.lights, this.arrows, this.iris);
  }
  static async make(): Promise<ReefView> {
    const v = new ReefView(await texture('worlds/seafloor.webp')); for (let i = 0; i < 6; i++) v.jellies.push(await Creature.make('jelly', 1.05)); for (let i = 0; i < 4; i++) v.puffers.push(await Creature.make('puffer', 0.98));
    for (const c of [...v.jellies, ...v.puffers]) { c.visible = false; c.shine(0.34); v.add(c); } return v;
  }

  // ---- a new reef --------------------------------------------------------------------------------
  lay(r: Reef) {
    const { beds, ground } = this, w = WORLDS[((r.level - 1) >> 1) % WORLDS.length], R = r.radius, size = (R + 17) * 2, tile = R * 2 + 1.5, t = ground.material.map!; night.uDark.value.set(w.dark); ground.material.color.set(w.floor); ground.scale.set(size, 1, size); t.repeat.setScalar(size / tile); t.offset.setScalar(0.5 - size / tile / 2);
    beds.clearAll(); this.shades.begin(); const shade = (x: number, y: number, s: number) => this.shades.put(0, x, 0.012, y, { s }), tint = (c: string) => `#${this.c.set(c).offsetHSL(rand(-0.025, 0.025), rand(-0.06, 0.06), rand(-0.05, 0.07)).getHexString()}`;
    const kinds: Plant[] = ['pompon', 'fingers', 'tubes', 'brain', 'table', 'pompon', 'fingers', 'tubes'], grow = (x: number, y: number, s: number) => { const k = pick(kinds); beds.plant(k, x, y, s * (k === 'table' ? 0.82 : k === 'brain' ? 0.66 : 1), tint(pick(w.corals))); shade(x, y, s * 2.5); };
    // The rim: rocks with corals before them, and glowing anemones that show where the reef ends.
    for (let row = 0; row < 3; row++) { const at = R + 0.75 + row * 1.5, n = Math.round((Math.PI * 2 * at) / (1.12 + row * 0.42)); for (let i = 0; i < n; i++) { const a = ((i + rand(-0.25, 0.25)) / n) * Math.PI * 2, q = at + rand(-0.2, 0.35), x = Math.cos(a) * q, y = Math.sin(a) * q; if (row === 0 && i % 4 === 0) { beds.plant('anemone', x * 0.985, y * 0.985, rand(0.85, 1.1), tint(pick(w.corals))); shade(x, y, 1.4); } else if (row ? Math.random() < 0.55 : i % 4 === 2) { const s = rand(0.5, 0.75) * (1 + row * 0.34); beds.plant('rock', x, y, s, tint(w.rock)); shade(x, y, s * 3); if (Math.random() < 0.5) beds.plant('grass', x * 0.96, y * 0.96, rand(0.8, 1.1), tint(w.grass)); } else grow(x, y, rand(0.62, 0.95) * (1 + row * 0.16)); } }
    // Inside: rocks with a little garden around them. The lamps stand on rocks of their own.
    const garden = (x: number, y: number, s: number, n: number) => { beds.plant('rock', x, y, s * 1.06, tint(w.rock)); shade(x, y, s * 3.1); for (let i = 0; i < n; i++) { const a = rand(0, 6.28), q = s * rand(0.78, 0.98), k = Math.random(), px = x + Math.cos(a) * q, py = y + Math.sin(a) * q; if (k < 0.3) beds.plant('grass', px, py, rand(0.35, 0.55), tint(w.grass)); else beds.plant(pick(['pompon', 'fingers', 'tubes', 'brain'] as Plant[]), px, py, rand(0.24, 0.36), tint(pick(w.corals))); } };
    for (const o of r.rocks) { garden(o.x, o.y, o.r, 5); beds.plant(pick(['fingers', 'tubes', 'pompon'] as Plant[]), o.x, o.y, o.r * 0.7, tint(pick(w.corals)), undefined, 1.25); } for (const l of r.lamps) garden(l.x, l.y, l.r, 6);
    // Flat things to swim over.
    for (let i = 0; i < 26; i++) { const a = rand(0, 6.28), q = Math.sqrt(Math.random()) * (R - 1), x = Math.cos(a) * q, y = Math.sin(a) * q; if ([...r.lamps, ...r.rocks].some(o => Math.hypot(o.x - x, o.y - y) < o.r + 0.6)) continue; if (i % 2) beds.plant('star', x, y, rand(0.2, 0.32), tint(pick(w.corals)), undefined, 0.8); else { beds.plant('rock', x, y, rand(0.09, 0.19), tint(w.rock), undefined, 0.6); beds.plant('grass', x + 0.12, y, rand(0.16, 0.26), tint(w.grass)); } }
    beds.done(); this.shades.done(); const m = new THREE.Matrix4(); this.foot.count = r.lamps.length; r.lamps.forEach((l, i) => { const s = 0.92 + l.r * 0.2; this.foot.setMatrixAt(i, m.compose(this.at.set(l.x, l.r * 0.62, l.y), new THREE.Quaternion(), this.to.set(s, s, s))); this.open[i] = l.lit ? 1 : 0; }); this.foot.instanceMatrix.needsUpdate = true;
    // Chains between lamps that belong together.
    this.links.begin(); r.lamps.forEach((l, i) => { const o = r.lamps.find((q, j) => j > i && q.pair === l.pair); if (!o) return; const n = 11, a = Math.atan2(o.y - l.y, o.x - l.x); for (let k = 0; k < n; k++) { const f = 0.14 + (k / (n - 1)) * 0.72; this.links.put(0, l.x + (o.x - l.x) * f, Math.max(0.08, l.r * 0.95 - Math.sin(f * Math.PI) * 0.72), l.y + (o.y - l.y) * f, { ry: -a, rx: k % 2 ? Math.PI / 2 : 0, s: 1.05 }); } }); this.links.done();
    for (const e of this.rivals.values()) { e.visible = false; this.spare.push(e); } this.rivals.clear(); for (const o of this.webs) this.drop(o); this.webs = []; this.sparks.clear(); this.hero.gulps.length = 0; this.look = { x: r.hero.x, y: r.hero.y }; this.day = 0.1;
  }
  private drop(o: Web) { this.remove(o.mesh); o.mesh.geometry.dispose(); o.mesh.material.dispose(); }

  // ---- camera ------------------------------------------------------------------------------------
  camera(stage: Stage, r: Reef, dt: number) {
    const { w, h } = stage.safe, F = 32, t = Math.tan((F / 2) * (Math.PI / 180)), size = 1 + Math.min(0.24, r.hero.size / 260), far = Math.max(4.75 / (t * (w / h)), 5.1 / t) * size, k = 1 - Math.exp(-dt * 3.4), lead = r.dashing ? 1.7 : 1.1, pitch = 60 * (Math.PI / 180);
    this.look.x += (r.hero.x + Math.cos(r.hero.dir) * lead - this.look.x) * k; this.look.y += (r.hero.y + Math.sin(r.hero.dir) * lead - this.look.y) * k;
    this.to.set(this.look.x, 0.2, this.look.y); this.at.set(this.look.x, Math.sin(pitch) * far, this.look.y + Math.cos(pitch) * far); stage.aim(this.at, this.to, F);
    const q = 0.5, x = Math.round(this.look.x / q) * q, y = Math.round(this.look.y / q) * q; stage.shadowBox(Math.min(13, Math.max(7, far * t * 0.8)), x, y);
    if (this.iris.visible = this.shut > 0) { const u = this.iris.material.uniforms, p = this.at.set(r.hero.x, 0.3, r.hero.y).project(stage.camera); u.uAt.value.set(p.x, p.y); u.uA.value = stage.width / stage.height; u.uR.value = (1 - this.shut) ** 1.6 * 2.6; }
  }
  spot(x: number, y: number, up = 0.5) { return new THREE.Vector3(x, up, y); }

  // ---- lightning ---------------------------------------------------------------------------------
  ring(e: Extract<Happening, { what: 'ring' }>, r: Reef) {
    const { poly } = e, flat = poly.map(p => new THREE.Vector2(p.x, p.y)), faces = THREE.ShapeUtils.triangulateShape(flat, []), g = new THREE.BufferGeometry(), at = new Float32Array(poly.length * 3); poly.forEach((p, i) => { at[i * 3] = p.x; at[i * 3 + 1] = 0.16; at[i * 3 + 2] = p.y; }); g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setIndex(faces.flat());
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uK: { value: 0 }, uSeed: { value: Math.random() * 90 } }, vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: WEB })); mesh.frustumCulled = false; mesh.renderOrder = 3; this.add(mesh);
    const cx = poly.reduce((s, p) => s + p.x, 0) / poly.length, cy = poly.reduce((s, p) => s + p.y, 0) / poly.length, to = [...e.foes, ...e.lamps.map(i => r.lamps[i]), ...e.half.map(i => r.lamps[i]), ...e.pearls.slice(0, 8)];
    this.webs.push({ mesh, t: 0, poly, to: to.length ? to : [{ x: cx, y: cy }], cx, cy, r: Math.sqrt(poly.reduce((s, p) => Math.max(s, (p.x - cx) ** 2 + (p.y - cy) ** 2), 0)) + 1.6 }); this.hero.flash = 1;
    for (const f of e.foes) { this.sparks.spray(f.x, -f.y, '#ffd2f4', 14, 3.6, 1.5); this.sparks.ring(f.x, -f.y, '#ff9ae6', 2.2); } for (const i of e.lamps) { const l = r.lamps[i]; this.sparks.spray(l.x, -l.y, '#ffd35c', 26, 5, 2); this.sparks.ring(l.x, -l.y, '#ffe9a8', 5); }
  }
  burst(x: number, y: number, color: string, n = 10, size = 1) { this.sparks.spray(x, -y, color, n, 3, size); }
  /** The whole reef lights up. */
  bright(r: Reef) { this.glare = 1; for (const l of r.lamps) this.sparks.ring(l.x, -l.y, '#fff2c0', 7); }
  /** A zigzag of light from one place to another. */
  private arc(ax: number, ay: number, bx: number, by: number, h: number, color: string, k: number, wide = 0.2) {
    const l = Math.hypot(bx - ax, by - ay), n = Math.max(2, Math.round(l / 0.42)); let x = ax, y = ay; this.c.set(color).multiplyScalar(k);
    for (let i = 1; i <= n; i++) { const f = i / n, o = i < n ? (Math.random() - 0.5) * 0.42 : 0, qx = ax + (bx - ax) * f - ((by - ay) / l) * o, qy = ay + (by - ay) * f + ((bx - ax) / l) * o, d = Math.hypot(qx - x, qy - y); this.lights.put(0, (x + qx) / 2, -(y + qy) / 2, h, { sx: d * 1.9, sy: wide, rz: Math.atan2(-(qy - y), qx - x), color: this.c }); x = qx; y = qy; }
  }

  // ---- every picture -----------------------------------------------------------------------------
  draw(r: Reef, dt: number, power = 1) {
    const { hero, lights } = this, t = (this.time += dt), h = r.hero; night.uTime.value = t; lights.begin();
    // Day comes with every lamp.
    const goal = r.bright ? 1 : 0.1 + 0.24 * (r.lit / r.lamps.length); this.day += (goal - this.day) * Math.min(1, dt * (r.bright ? 3 : 1.6)); this.glare = Math.max(0, this.glare - dt * 0.8); night.uDay.value = this.day + this.glare * 0.35;
    const speed = r.dashing ? 1.9 : 1, volt = r.volt > 0 ? 1 : 0; hero.hurt = Math.max(0, r.safe - 1.7); hero.visible = r.safe <= 0 || r.bright > 0 || Math.sin(r.safe * 26) > -0.35; hero.follow(h, dt, speed, (0.75 + r.charge * 0.55 + (r.dashing ? 0.9 : 0) + volt * 0.7) * power);
    const p: P = { x: 0, y: 0, h: 0 }; for (let i = 0; i < 9; i++) { h.at((i / 8) * h.long * 0.96, p); pool(i, p.x, p.y, i ? 1.65 : 2.7, (i ? 0.5 : 0.95) * (r.dashing ? 1.15 : 1), AQUA); }
    // Little arcs run over the body when it is well charged.
    const arcs = r.dashing || volt ? 5 : r.charge > 0.6 ? 1 : 0; for (let i = 0; i < arcs; i++) { const s = 0.4 + Math.random() * (h.long - 1); h.at(s, p); const { x, y, h: up } = p; h.at(Math.min(h.long, s + 0.5 + Math.random() * 0.7), p); const o = Math.random() < 0.5 ? 0.34 : -0.34; this.arc(x + o * Math.sin(h.dir), y - o * Math.cos(h.dir), p.x, p.y, up + 0.42, volt ? '#ffe27a' : '#8ff6ff', 0.9, 0.13); }
    if (r.dashing) { h.at(h.long, p); if (Math.random() < dt * 40) this.sparks.spray(p.x, -p.y, volt ? '#ffe27a' : '#8ff6ff', 1, 1.4); }
    for (const g of hero.gulps) { h.at(g.s, p); lights.dot(p.x, -p.y, p.h + 0.4, 0.9 * g.k + 0.3, '#c8fbff', 0.55); }
    lights.dot(h.x, -h.y, h.h + 0.1, 2.6, '#3fc8ff', 0.16 + 0.1 * hero.flash); if (r.magnet > 0) for (let i = 0; i < 2; i++) { const k = 1 - ((t * 0.9 + i / 2) % 1); lights.ring(h.x, -h.y, 0.3, 0.8 + k * 6.4, '#ff8a9a', (1 - k) * 0.6 * Math.min(1, r.magnet)); }
    this.bubble.visible = r.shield; if (r.shield) { this.bubble.position.set(h.x, h.h, h.y); this.bubble.scale.setScalar(1 + Math.sin(t * 4) * 0.03); }
    // Lanterns: closed and dim, then open and golden.
    this.petals.begin(); this.globes.begin(); r.lamps.forEach((l, i) => {
      const s = 0.92 + l.r * 0.2, y = l.r * 0.62 + 0.4 * s; if (l.lit) this.open[i] = Math.min(1, this.open[i] + dt * 1.25); const o = this.open[i], k = o < 1 ? easeBack(o) : 1, ember = 0.5 + 0.5 * Math.sin(t * 2.1 + i * 2);
      for (let q = 0; q < 9; q++) { const a = (q / 9) * Math.PI * 2 + i, b = 0.16 * s; this.petals.put(0, l.x + Math.sin(a) * b, y - 0.02, l.y + Math.cos(a) * b, { ry: a, rx: 0.1 + k * 0.92, s: s * (0.98 + 0.1 * k) }); }
      this.c.set(o > 0 ? '#ffe2a0' : '#2c4f9c'); this.globes.put(0, l.x, y + 0.27 * s, l.y, { s: 0.245 * s * (1 + 0.12 * k), color: this.c, glow: o > 0 ? 0.9 + 0.5 * k : 0.25 + ember * 0.35 });
      if (o > 0) { lights.dot(l.x, -l.y, y + 0.5, 2.4 * k + ember * 0.1, '#ffc46a', 0.5); lights.star(l.x, -l.y, y + 0.55, 1.7 * k, '#fff0c4', 0.5, t * 0.12 + i); } else lights.dot(l.x, -l.y, y + 0.4, 1.3, '#5f8fff', 0.2 + ember * 0.16);
      if (i < 8) pool(9 + i, l.x, l.y, o > 0 ? 1.4 + 3.2 * k : 1.35, o > 0 ? 1.05 * Math.min(1, o * 3) : 0.34, o > 0 ? WARM : AQUA);
    }); this.petals.done(); this.globes.done(); for (let i = r.lamps.length; i < 8; i++) pool(9 + i, 0, 0, 1, 0);
    // Pearls hop out of the sand and shimmer.
    this.pearls.begin(); for (const o of r.pearls) { const k = Math.min(1, o.t / 0.3), s = (o.big ? 0.22 : 0.15) * k, y = 0.2 + s * 0.4 + 0.05 * Math.sin(t * 2.6 + o.id) + Math.sin(k * Math.PI) * 0.6; this.pearls.put(0, o.x, y, o.y, { s, color: this.c.set(o.big ? '#ffd25a' : o.id % 3 ? '#fff1e4' : '#ffd9ea'), glow: o.big ? 0.42 : 0.1 }); lights.dot(o.x, -o.y, y + 0.05, o.big ? 1.5 : 1, o.big ? '#ffc23f' : '#ffcfa8', o.big ? 0.5 : 0.17 + 0.06 * Math.sin(t * 3 + o.id)); if (o.big) lights.star(o.x, -o.y, y + 0.25, 0.9, '#fff3c0', 0.6 + 0.3 * Math.sin(t * 4 + o.id), 0.4); } this.pearls.done();
    // Creatures.
    this.urchins.begin(); let j = 0, q = 0; const calm = 1 - Math.min(1, r.bright * 2); for (const f of r.foes) {
      if (f.kind === 'urchin') { const s = 0.92 + 0.05 * Math.sin(t * 2.4 + f.id); this.urchins.put(0, f.x, 0.32, f.y, { s, ry: 0.08 * Math.sin(t * 1.3 + f.id) }); lights.dot(f.x, -f.y, 0.1, 1.9, '#ff3f8f', 0.34); }
      else if (f.kind === 'jelly') { const c = this.jellies[j++]; if (!c) continue; c.visible = true; c.position.set(f.x, 0.72 + 0.12 * Math.sin(t * 1.7 + f.id), f.y); c.rotation.x = -0.25; c.tick(dt); lights.dot(f.x, -f.y, 0.1, 2.1, '#ff6ad8', 0.36); }
      else { const c = this.puffers[q++]; if (!c) continue; c.visible = true; c.position.set(f.x, 0.5 + 0.05 * Math.sin(t * 3 + f.id), f.y); c.rotation.y = Math.PI / 2 - f.dir; c.tick(dt, f.full > 0 ? 0.5 : 1); const s = (f.full > 0 ? 1.16 : 1) * (0.98 / 0.95); c.scale.setScalar(s); lights.dot(f.x, -f.y, 0.1, 2, '#ff8a2a', f.full > 0 ? 0.14 : 0.4); }
    } this.urchins.done(); for (; j < this.jellies.length; j++) this.jellies[j].visible = false; for (; q < this.puffers.length; q++) this.puffers[q].visible = false; void calm;
    for (const [id, e] of this.rivals) if (!r.morays.some(m => m.id === id)) { e.visible = false; this.spare.push(e); this.rivals.delete(id); }
    for (const m of r.morays) { let e = this.rivals.get(m.id); if (!e) { const i = this.spare.findIndex(s => s.look === MORAYS[m.hue]); e = i >= 0 ? this.spare.splice(i, 1)[0] : new Eel(MORAYS[m.hue]); e.visible = true; e.gulps.length = 0; this.rivals.set(m.id, e); this.add(e); } e.follow(m, dt, 0.8, 0.9); lights.dot(m.x, -m.y, 0.1, 2.2, m.hue === 1 ? '#c8ff4a' : m.hue ? '#ff6ad0' : '#ff8a2a', 0.3); }
    this.gifts.forEach((g, i) => { const o = r.treats[i]; if (g.group.visible = !!o) { const k = Math.min(1, o.t / 0.35), out = o.t > 12.5 ? 0.5 + 0.5 * Math.sin(o.t * 9) : 1; g.group.position.set(o.x, 0.72 + 0.08 * Math.sin(t * 2.4 + o.id), o.y); g.group.scale.setScalar(Math.max(0.01, easeBack(k)) * (0.94 + 0.06 * out)); g.group.rotation.y = Math.sin(t * 1.6 + o.id) * 0.5; for (const n of Object.keys(g.icons) as TreatKind[]) g.icons[n].visible = n === o.kind; lights.dot(o.x, -o.y, 0.3, 2.3, TREAT[o.kind], 0.3 * out); lights.ring(o.x, -o.y, 0.2, 1.2 + 0.7 * ((t * 0.8) % 1), TREAT[o.kind], (1 - ((t * 0.8) % 1)) * 0.7); } });
    // Golden arrows point to lamps that are still dark.
    this.arrows.begin(); if (!r.bright) for (const l of r.lamps) { const dx = l.x - h.x, dy = l.y - h.y, d = Math.hypot(dx, dy); if (l.lit || d < 4.4) continue; const a = Math.atan2(dy, dx), k = Math.max(0.2, Math.min(1, 1.5 - d / 14)), o = 1.25 + 0.06 * Math.sin(t * 5); this.arrows.put(0, h.x + Math.cos(a) * o, 1.2, h.y + Math.sin(a) * o, { ry: -a - Math.PI / 2, s: 0.55 + 0.35 * k, color: this.c.set('#ffd35c').multiplyScalar(0.45 + 0.55 * k) }); } this.arrows.done();
    // Rings of lightning.
    let flash = 0; this.webs = this.webs.filter(o => { o.t += dt; const k = o.t / 0.75; if (k >= 1) { this.drop(o); return false; } o.mesh.material.uniforms.uK.value = k; const b = (1 - k) ** 1.3; for (let i = 0; i < o.poly.length; i += 3) { const a = o.poly[i]; lights.dot(a.x + rand(-0.06, 0.06), -a.y + rand(-0.06, 0.06), a.h + 0.2, 0.75 * (0.7 + Math.random() * 0.6), '#8ff2ff', b * 0.8); } if (k < 0.7) for (const g of o.to) for (let i = 0; i < 2; i++) { const a = o.poly[Math.floor(Math.random() * o.poly.length)]; this.arc(a.x, a.y, g.x, g.y, 0.55, i ? '#ffffff' : '#7fe8ff', b * 1.3, 0.2); } if (flash < 3) pool(17 + flash++, o.cx, o.cy, o.r, b * 1.6, AQUA); return true; }); while (flash < 3) pool(17 + flash++, 0, 0, 1, 0); if (r.safe > 1.7 && !r.bright) pool(19, h.x, h.y, 3.4, (r.safe - 1.7) * 2.4, RED);
    // Specks of light drift in the water.
    for (const s of this.plankton) { s.v += dt; const x = this.look.x + ((((s.x + s.v * 0.16 - this.look.x) % 18) + 27) % 18) - 9, y = this.look.y + ((((s.y - s.v * 0.1 - this.look.y) % 24) + 36) % 24) - 12; lights.dot(x, -y, s.h, 0.13, '#9fe8ff', 0.35 + 0.3 * Math.sin(s.v * 2)); }
    this.sparks.draw(lights, dt); lights.done();
  }
}

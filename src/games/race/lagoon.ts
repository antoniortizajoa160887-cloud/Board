/** The lagoon of the turtle race: water, stones, lily pads, currents, beaches, the pearl shell and the turtles themselves. */
import * as THREE from 'three';
import { model, picture, texture, type CharacterId } from '../../engine/assets';
import { shared } from '../../engine/stage';
import { sand, scallop, shell, starfish } from '../../kit/beach';
import { canvas, gold, paint, stamp } from '../../kit/paint';
import { ellipse, goldMetal, grow, matte, sheet, sweep, wood, type P2 } from '../../kit/shapes';
import { lily, Water } from '../../kit/water';
import { isPad, isStart, isWhirl, QUARTER, RING } from '../../rules/race';
import type { Course } from './course';

/** The colour of every player's turtles. */
export const TEAM: Record<CharacterId, string> = { zip: '#0fae9e', coral: '#f4513f', ollie: '#f2a313', pip: '#8450e6', moe: '#6bb233' };

const satin = () => new THREE.MeshStandardMaterial({ color: '#cf9a48', metalness: 0.42, roughness: 0.36, emissive: '#4a2c08', emissiveIntensity: 0.34 });
const coats = new Map<CharacterId, Promise<THREE.Texture>>();
/** The turtle's paint in the colours of a player: the plates of the shell full, the skin lighter, the gold stays. */
function coat(who: CharacterId) {
  if (!coats.has(who)) coats.set(who, picture('models/turtle.webp').then(im => {
    const N = 512, [c, g] = canvas(N, N); g.drawImage(im, 0, 0, N, N);
    const px = g.getImageData(0, 0, N, N), d = px.data, t = new THREE.Color(TEAM[who]).convertLinearToSRGB(), skin = t.clone().lerp(new THREE.Color(1, 1, 1), 0.34), hsl = { h: 0, s: 0, l: 0 }, k = new THREE.Color();
    for (let i = 0; i < d.length; i += 4) {
      const hi = Math.max(d[i], d[i + 1], d[i + 2]); k.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.LinearSRGBColorSpace).getHSL(hsl, THREE.LinearSRGBColorSpace);
      const to = hsl.h > 0.4 && hsl.h < 0.6 && hi > 70 && hsl.s > 0.16 ? skin : hi > 168 && hsl.s < 0.34 ? t : null;
      if (!to) continue;
      const v = Math.min(1.12, hi / (to === t ? 226 : 205));
      d[i] = Math.min(255, to.r * v * 255); d[i + 1] = Math.min(255, to.g * v * 255); d[i + 2] = Math.min(255, to.b * v * 255);
    }
    g.putImageData(px, 0, 0);
    const x = shared(new THREE.CanvasTexture(c)); x.flipY = false; x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; return x;
  }));
  return coats.get(who)!;
}

/** One turtle. Its flippers beat while it swims or jumps. */
export class Turtle extends THREE.Group {
  readonly body: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  readonly halo: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly beat = { uBeat: { value: 0 } };
  power = 0;
  private constructor(src: THREE.Mesh, map: THREE.Texture, glow: THREE.Texture, readonly who: CharacterId) {
    super();
    const m = (src.material as THREE.MeshStandardMaterial).clone(); m.userData = {}; m.map = map;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.beat);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBeat;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float k = smoothstep(.2, .46, abs(position.x)); transformed.y += k * uBeat; transformed.z -= k * abs(uBeat) * .5; }');
    };
    m.customProgramCacheKey = () => 'turtle';
    this.body = new THREE.Mesh(src.geometry, m); this.body.castShadow = true; this.body.receiveShadow = true;
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, opacity: 0 }));
    this.halo.rotation.x = -Math.PI / 2; this.halo.position.y = 0.02; this.halo.renderOrder = 3;
    this.add(this.body, this.halo);
  }
  static async herd(who: CharacterId, n: number): Promise<Turtle[]> {
    const [{ scene }, map, src] = [await model('turtle'), await coat(who), await ring()]; let mesh!: THREE.Mesh; scene.traverse(o => { if ((o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
    return Array.from({ length: n }, () => new Turtle(mesh, map, src, who));
  }
  tick(now: number, k: number) { this.beat.uBeat.value = Math.sin(now * 0.021 + k * 2) * 0.13 * this.power + Math.sin(now * 0.0018 + k * 1.7) * 0.012; }
}
let halo: Promise<THREE.Texture> | null = null;
const ring = () => (halo ??= Promise.resolve(shared(paint(192, 192, (g, w) => {
  const q = g.createRadialGradient(w / 2, w / 2, w * 0.2, w / 2, w / 2, w / 2);
  q.addColorStop(0, 'rgba(255,240,180,0)'); q.addColorStop(0.5, 'rgba(255,226,140,.95)'); q.addColorStop(0.62, 'rgba(255,246,214,1)'); q.addColorStop(0.7, 'rgba(255,205,96,.5)'); q.addColorStop(1, 'rgba(255,190,80,0)');
  g.fillStyle = q; g.fillRect(0, 0, w, w);
}))));

const flat = (r: number, map: THREE.Texture, x: number, z: number, y: number, turn = 0, light = false) => {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 36), light ? new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }) : new THREE.MeshStandardMaterial({ map, roughness: 0.4, transparent: true, depthWrite: false }));
  m.rotation.set(-Math.PI / 2, 0, turn); m.position.set(x, y, z); m.receiveShadow = !light; return m;
};
/** Sand and wood keep their grain at any size. */
const grained = (geo: THREE.BufferGeometry, k: number) => { const p = geo.getAttribute('position'), uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) * k; uv[i * 2 + 1] = -p.getZ(i) * k; } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo; };

/** How high a turtle stands on a stone. */
export const STONE_Y = 0.052, SAND_Y = 0.075, HUB_Y = 0.13;
/** How far the big shell is open. */
const OPEN = -1.72;

export class Lagoon extends THREE.Group {
  readonly water: Water;
  readonly pearl: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly whirls: THREE.Mesh[] = [];
  private readonly flows: THREE.Texture[] = [];
  private readonly foams: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly lid: THREE.Group;

  constructor(readonly c: Course, teams: (CharacterId | null)[], shape: P2[], palm: THREE.Texture) {
    super();
    const r = c.gap * 0.42, put = (...o: THREE.Object3D[]) => this.add(...o);
    this.water = new Water(1, 1, { shallow: '#15a3a6', deep: '#0c6f95', light: '#a8fbff', scale: 0.85, foam: 0, mirror: 0.22, rough: 0.34 }, shape);
    this.water.position.y = -0.02; put(this.water);
    // The rim of the pool: tiles between two gold lines, and its wooden side.
    const rim = (profile: P2[], m: THREE.Material, k = 1) => { const o = new THREE.Mesh(sweep(shape, profile, k), m); o.castShadow = o.receiveShadow = true; put(o); };
    rim([[-0.02, -0.1], [-0.02, 0.06], [0.02, 0.1], [0.3, 0.1], [0.34, 0.06]], tiles(), 2.2);
    rim([[-0.03, 0.055], [-0.03, 0.09], [0, 0.118], [0.035, 0.112], [0.03, 0.09]], goldMetal()); rim([[0.29, 0.09], [0.3, 0.115], [0.34, 0.115], [0.375, 0.07], [0.37, 0]], goldMetal());
    rim([[0.36, 0.04], [0.34, -0.14], [0.26, -0.42], [0.08, -0.6]], wood(), 0.9);

    this.stones(teams, r);
    for (let k = 0; k < 4; k++) this.isle(k, teams[k], palm);

    // The stone in the middle, with the shell.
    const hub = ellipse(c.hub[0], c.hub[1], 64), marble = new THREE.MeshStandardMaterial({ map: paint(512, Math.round(512 * c.hub[1] / c.hub[0]), (g, w, h) => {
      const q = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) / 2); q.addColorStop(0, '#8a5b7c'); q.addColorStop(1, '#4b2f63'); g.fillStyle = q; g.fillRect(0, 0, w, h);
      g.strokeStyle = gold(g, 0, 0, w, h); for (const [k, l] of [[0.93, 7], [0.5, 4]]) { g.lineWidth = l; g.beginPath(); g.ellipse(w / 2, h / 2, (w / 2) * k, (h / 2) * k, 0, 0, 7); g.stroke(); }
      g.lineWidth = 3; for (let i = 0; i < 32; i++) { const t = (i / 32) * Math.PI * 2, a = i % 2 ? 0.86 : 0.8; g.beginPath(); g.moveTo(w / 2 + Math.cos(t) * (w / 2) * 0.53, h / 2 + Math.sin(t) * (h / 2) * 0.53); g.lineTo(w / 2 + Math.cos(t) * (w / 2) * a, h / 2 + Math.sin(t) * (h / 2) * a); g.stroke(); }
    }), roughness: 0.35 });
    const top = new THREE.Mesh(sheet(hub, HUB_Y), marble), wall = new THREE.Mesh(sweep(hub, [[-0.01, HUB_Y], [0.03, HUB_Y - 0.02], [0.07, 0.04], [0.09, -0.06]]), matte('#6b4a78')), line = new THREE.Mesh(sweep(hub, [[-0.05, HUB_Y], [-0.03, HUB_Y + 0.025], [0.01, HUB_Y + 0.022], [0.03, HUB_Y - 0.01]]), goldMetal());
    for (const o of [top, wall, line]) { o.castShadow = o.receiveShadow = true; put(o); }
    const big = Math.min(c.hub[0], c.hub[1]) * 0.86, low = scallop(big), cup = scallop(big); this.lid = new THREE.Group(); this.lid.add(cup);
    low.position.set(0, HUB_Y - big * 0.02, -big * 0.42); cup.scale.y = -1; this.lid.position.set(0, HUB_Y + big * 0.12, -big * 0.42); this.lid.rotation.x = OPEN;
    this.pearl = new THREE.Mesh(new THREE.SphereGeometry(big * 0.27, 28, 20), new THREE.MeshStandardMaterial({ color: '#fff4ec', roughness: 0.12, emissive: '#ffc7b4', emissiveIntensity: 0.4, envMapIntensity: 1.3 }));
    this.pearl.position.set(0, HUB_Y + big * 0.3, big * 0.06); this.pearl.castShadow = true;
    put(low, this.lid, this.pearl);
  }

  private stones(teams: (CharacterId | null)[], r: number) {
    const { c } = this, list: { at: P2; color: string }[] = [], plain = '#c3c8bf', dim = '#8f9a98';
    const own = (k: number) => (teams[k] ? TEAM[teams[k]!] : dim);
    c.ring.forEach((at, i) => { if (!isPad(i)) list.push({ at, color: i % QUARTER === 0 || isStart(i) ? own(Math.floor(i / QUARTER) % 4) : isWhirl(i) ? '#1d6fb8' : plain }); });
    c.lanes.forEach((l, k) => { if (teams[k]) for (const at of l) list.push({ at, color: own(k) }); });
    const side = new THREE.LatheGeometry([[0.72, -0.35], [0.95, -0.1], [1, 0.08], [0.98, 0.2], [0.9, 0.25]].map(([x, y]) => new THREE.Vector2(x * r, y * r)), 28);
    const lip = new THREE.LatheGeometry([[0.99, 0.12], [1.02, 0.2], [0.97, 0.28], [0.88, 0.29], [0.85, 0.24]].map(([x, y]) => new THREE.Vector2(x * r, y * r)), 28);
    const face = new THREE.CircleGeometry(r * 0.9, 28); face.rotateX(-Math.PI / 2); face.translate(0, 0.25 * r, 0);
    const slab = paint(128, 128, (g, w) => {
      const q = g.createRadialGradient(w * 0.42, w * 0.38, 4, w / 2, w / 2, w * 0.6); q.addColorStop(0, '#ffffff'); q.addColorStop(1, '#d9d3cb'); g.fillStyle = q; g.fillRect(0, 0, w, w);
      for (let i = 0; i < 90; i++) { const t = i * 2.4, d = Math.sqrt(i / 90) * w * 0.44; g.fillStyle = i % 3 ? 'rgba(110,96,90,.16)' : 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(w / 2 + Math.cos(t) * d, w / 2 + Math.sin(t) * d, 1 + (i % 4) * 0.7, 0, 7); g.fill(); }
      g.strokeStyle = 'rgba(96,78,70,.3)'; g.lineWidth = 3; g.beginPath(); g.arc(w / 2, w / 2, w * 0.35, 0, 7); g.stroke();
    });
    const parts: [THREE.BufferGeometry, THREE.Material, boolean][] = [[side, new THREE.MeshStandardMaterial({ roughness: 0.6 }), true], [face, new THREE.MeshStandardMaterial({ map: slab, roughness: 0.42 }), true], [lip, satin(), false]], m = new THREE.Matrix4(), tint = new THREE.Color();
    for (const [geo, mat, coloured] of parts) {
      const o = new THREE.InstancedMesh(geo, mat, list.length); o.castShadow = coloured; o.receiveShadow = true; o.frustumCulled = false;
      list.forEach(({ at: [x, z], color }, i) => { o.setMatrixAt(i, m.makeTranslation(x, 0, z)); if (coloured) o.setColorAt(i, tint.set(color)); });
      this.add(o);
    }
    const star = paint(128, 128, (g, w) => stamp(g, 'M50 6 L62 37 L95 38 L69 58 L78 91 L50 72 L22 91 L31 58 L5 38 L38 37 Z', w / 2, w / 2, w * 0.62, '#fff3cf'));
    const spin = paint(192, 192, (g, w) => { g.lineCap = 'round'; g.strokeStyle = '#d6fbff'; for (let k = 0; k < 3; k++) { g.lineWidth = 11; g.beginPath(); for (let i = 0; i <= 30; i++) { const t = (k / 3) * Math.PI * 2 + (i / 30) * 3.6, q = w * (0.05 + 0.36 * (i / 30)); g[i ? 'lineTo' : 'moveTo'](w / 2 + Math.cos(t) * q, w / 2 + Math.sin(t) * q); } g.globalAlpha = 0.95; g.stroke(); } });
    c.ring.forEach(([x, z], i) => {
      const k = Math.floor(i / QUARTER), y = 0.27 * r;
      if (isStart(i) && teams[k]) this.add(flat(r * 0.8, star, x, z, y));
      if (isWhirl(i)) { const w = flat(r * 0.86, spin, x, z, y, 0, true); this.whirls.push(w); this.add(w); }
      if (isPad(i)) {
        const [px, pz] = c.ring[(i + 1) % RING], [qx, qz] = c.ring[(i + RING - 1) % RING], nx = pz - qz, nz = qx - px, l = Math.hypot(nx, nz) || 1, out = Math.sign((nx * x + nz * z) || 1);
        const pad = lily(r * 1.18, i), bud = lily(r * 0.55, i + 2, true);
        pad.position.set(x, 0.03, z); bud.position.set(x + (nx / l) * out * r * 0.95, 0.05, z + (nz / l) * out * r * 0.95); this.add(pad, bud);
      }
    });
    // The currents: foam that runs from a whirl along the next stones.
    const foam = canvas(128, 128)[1], band = foam.createLinearGradient(0, 0, 128, 0); for (const [k, v] of [[0, 0], [0.16, 0.62], [0.5, 0.34], [0.84, 0.62], [1, 0]]) band.addColorStop(k, `rgba(150,240,255,${v})`);
    foam.fillStyle = band; foam.fillRect(0, 0, 128, 128); foam.strokeStyle = '#f2ffff'; foam.lineCap = foam.lineJoin = 'round'; foam.lineWidth = 9;
    for (const y of [34, 98]) { foam.beginPath(); foam.moveTo(14, y - 15); foam.lineTo(64, y + 17); foam.lineTo(114, y - 15); foam.stroke(); }
    c.rides.forEach(way => {
      const curve = new THREE.CatmullRomCurve3(way.map(([x, z]) => new THREE.Vector3(x, 0, z))), N = 60, pos: number[] = [], uv: number[] = [], idx: number[] = [], len = curve.getLength();
      for (let i = 0; i <= N; i++) { const p = curve.getPointAt(i / N), t = curve.getTangentAt(i / N), q = r * 1.62 * Math.min(1, 0.62 + (i / N) * 2, 0.62 + (1 - i / N) * 2); for (const s of [-1, 1]) { pos.push(p.x - t.z * s * q, 0.004, p.z + t.x * s * q); uv.push((s + 1) / 2, -((i / N) * len) / (r * 3.2)); } if (i < N) { const v = i * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
      const map = new THREE.CanvasTexture(foam.canvas); map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; this.flows.push(map);
      const o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.8 })); o.renderOrder = 1; this.add(o);
    });
  }

  private isle(k: number, who: CharacterId | null, palm: THREE.Texture) {
    const i = this.c.isles[k], round = (rx: number, rz: number): P2[] => Array.from({ length: 56 }, (_, n) => { const t = (n / 56) * Math.PI * 2, s = 1 / (Math.abs(Math.cos(t)) ** 3 + Math.abs(Math.sin(t)) ** 3) ** (1 / 3), q = s * (1 + 0.03 * Math.sin(t * 3 + k * 2) + 0.02 * Math.sin(t * 5 + k)); return [i.x + Math.cos(t) * rx * q, i.z + Math.sin(t) * rz * q]; });
    const shore = round(i.rx, i.rz), map = sand(), dry = new THREE.MeshStandardMaterial({ map, color: '#d6bf9f', roughness: 0.95 });
    const top = new THREE.Mesh(grained(sheet(shore, SAND_Y), 0.8), dry), side = new THREE.Mesh(sweep(shore, [[0, SAND_Y], [0.06, SAND_Y - 0.02], [0.15, -0.05]], 0.8), new THREE.MeshStandardMaterial({ map, color: '#a98660', roughness: 0.9 }));
    top.receiveShadow = side.receiveShadow = true;
    const foam = new THREE.Mesh(sweep(grow(shore, 0.1), [[0, 0], [0.075, 0]]), new THREE.MeshBasicMaterial({ color: '#eafffb', transparent: true, opacity: 0.6, depthWrite: false })); foam.position.y = 0.006; foam.renderOrder = 1; this.foams.push(foam);
    this.add(top, side, foam);
    const tree = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.MeshBasicMaterial({ map: palm, color: '#d9c4cf', alphaTest: 0.4, transparent: true, side: THREE.DoubleSide }));
    const away = who ? 0.86 : 0.35; tree.position.set(i.x + i.side * i.rx * away, SAND_Y + 0.535, i.z - i.rz * (who ? 0.82 : 0.2)); tree.rotation.x = -0.45; tree.scale.x = i.side; this.add(tree);
    const bits: [THREE.Object3D, number, number, number][] = [[starfish('#e2683f'), 0.78, 0.86, 0.5], [shell('#f3ddc8'), -0.8, 0.8, 0.55], ...(who ? [] : [[shell('#d9c7ea'), 0.1, 0.35, 0.9] as [THREE.Object3D, number, number, number]])];
    for (const [o, x, z, s] of bits) { o.position.set(i.x + x * i.rx * 0.9, SAND_Y - 0.005, i.z + z * i.rz * 0.92); o.scale.multiplyScalar(s); o.rotation.y = k * 2 + x * 3; this.add(o); }
  }

  flow(ms: number, now: number) {
    this.water.flow(ms);
    for (const w of this.whirls) w.rotation.z -= ms * 0.0035;
    for (const f of this.flows) f.offset.y += ms * 0.0008;
    this.foams.forEach((f, i) => { f.material.opacity = 0.42 + 0.22 * Math.sin(now * 0.0016 + i * 1.7); });
    this.lid.rotation.x = OPEN + Math.sin(now * 0.0011) * 0.05;
  }
}

const tiles = () => new THREE.MeshStandardMaterial({ map: (() => { const t = paint(128, 128, g => { g.fillStyle = '#0d5f6e'; g.fillRect(0, 0, 128, 128); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = ['#14808c', '#0f6c7c', '#1a92980', '#126f86'][(x * 3 + y * 5) % 4].slice(0, 7); g.fillRect(x * 32 + 2, y * 32 + 2, 28, 28); } }, { repeat: true }); return t; })(), roughness: 0.3 });

export const loadPalm = () => texture('props/palm.webp');

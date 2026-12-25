/**
 * What lies behind the land of the running games: a painted world, ridges that pass by more slowly the farther away they are,
 * painted trees and towers standing on them, and water at the bottom of everything.
 */
import * as THREE from 'three';
import { picture, texture } from '../engine/assets';
import type { Stage } from '../engine/stage';
import type { Rng } from '../rules/rng';
import { paint } from './paint';

export interface Ridge { z: number; /** How fast it passes by: 1 = like the land. */ pace: number; /** Its height over the ground one walks on, and how much that changes. */ rise: number; swing: number; /** 0–1: how much air lies before it. */ haze: number; lip: string; dark: number; every: number; things: Thing[]; /** Hangs from above instead. */ over?: boolean; /** Flat blocks about this wide, like roofs, instead of hills. */ block?: number }
/** A painted thing: picture, height in tiles, how often, how deep it stands in the ground, whether wind moves it. */
export type Thing = [name: string, tall: number, often: number, sink?: number, sway?: number];
export interface VistaLook {
  painting: string; /** Where the horizon is in the painting, from below, and how much of the screen lies under it. */ horizon: number; at: number;
  sky: string; zenith: string; floor: string; haze: string; ridges: Ridge[];
  water: { near: string; far: string; light: string; foam?: string; /** Colour of the ground mirrored in front of the land, and of the water nearest to the eye. */ soil: string; deep: string };
}

/** One clock for everything that moves in the wind. */
export const wind = { value: 0 };
const flat = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0); flat.userData.shared = true;

/** A painted picture out in the world; `haze` mixes in the colour of the air, `sway` moves its top. */
export function painted(map: THREE.Texture, haze = '#000', k = 0, sway = 0, light = 1) {
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, color: new THREE.Color(light, light, light) }), air = { value: new THREE.Color(haze) };
  m.onBeforeCompile = s => {
    s.uniforms.uAir = air; s.uniforms.uWind = wind;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;').replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.x += sin(uWind * 1.3 + modelMatrix[3].x * .7) * ${sway.toFixed(3)} * position.y * position.y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uAir;').replace('#include <map_fragment>', `#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uAir, ${k.toFixed(3)});`);
  };
  m.customProgramCacheKey = () => `painted-${k.toFixed(3)}-${sway.toFixed(3)}`; return m;
}

/** Pictures of things with their shape, loaded once. */
export class Things {
  private readonly list = new Map<string, { map: THREE.Texture; wide: number }>(); private readonly skins = new Map<string, THREE.MeshBasicMaterial>();
  async load(names: string[]) { await Promise.all([...new Set(names)].map(async n => { const path = `props/${n}.webp`, [img, map] = await Promise.all([picture(path), texture(path)]); this.list.set(n, { map, wide: img.naturalWidth / img.naturalHeight }); })); return this; }
  /** How wide a thing is when it is `tall` high. */
  wide(name: string, tall: number) { return this.list.get(name)!.wide * tall; }
  mesh(name: string, tall: number, o: { haze?: string; k?: number; sway?: number; light?: number; mirror?: boolean } = {}) {
    const t = this.list.get(name)!, key = `${name}|${o.haze}|${o.k ?? 0}|${o.sway ?? 0}|${o.light ?? 1}`;
    let skin = this.skins.get(key); if (!skin) this.skins.set(key, (skin = painted(t.map, o.haze, o.k, o.sway, o.light)));
    const m = new THREE.Mesh(flat, skin); m.scale.set(t.wide * tall * (o.mirror ? -1 : 1), tall, 1); if (o.mirror) skin.side = THREE.DoubleSide; return m;
  }
}

/** Draws by chance, but always the same for one level. */
export const pickThing = (list: Thing[], rng: Rng) => { let r = rng() * list.reduce((s, t) => s + t[2], 0); return list.find(t => (r -= t[2]) < 0) ?? list[0]; };

const cloudy = () => paint(256, 256, (g, w, h) => {
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) { const x = rnd() * w, y = rnd() * h, r = 10 + rnd() * 34, c = rnd() < 0.5 ? '0,0,0' : '255,255,255'; for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { const s = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); s.addColorStop(0, `rgba(${c},.22)`); s.addColorStop(1, `rgba(${c},0)`); g.fillStyle = s; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2); } }
}, { color: false, mip: true, repeat: true });

/** The colour as the screen shows it, for shaders that write their colour straight out. */
const plain = (c: string) => new THREE.Color(c).convertLinearToSRGB();

export class Vista extends THREE.Group {
  private readonly sky: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private readonly sea: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly ridges: { group: THREE.Group; pace: number }[] = [];
  private readonly ray = new THREE.Raycaster(); private readonly corner = new THREE.Vector2();
  private static readonly DEPTH = -17;

  /** `ground(x)` = how high the land is at x, `level(x)` = height of the water there, `wide` = length of the land. */
  private constructor(private readonly look: VistaLook, map: THREE.Texture, private readonly shape: number, ground: THREE.Texture, things: Things, rng: Rng, private readonly land: { wide: number; level(x: number): number; ground(x: number): number }, shade: { map: THREE.Texture; box: THREE.Vector4 }) {
    super();
    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ depthWrite: false, uniforms: { uMap: { value: map }, uMove: { value: new THREE.Vector4() }, uSky: { value: plain(look.sky) }, uTop: { value: plain(look.zenith) }, uFloor: { value: plain(look.floor) } },
      vertexShader: 'varying vec2 vP; uniform vec4 uMove; void main() { vP = uv * uMove.xy + uMove.zw; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 vP; uniform sampler2D uMap; uniform vec3 uSky, uTop, uFloor;
        void main() { vec3 c = texture2D(uMap, clamp(vP, .002, .998)).rgb;
          c = mix(c, mix(uSky, uTop, clamp((vP.y - 1.) * 1.6, 0., 1.)), smoothstep(.82, 1., vP.y)); c = mix(uFloor, c, smoothstep(0., .12, vP.y)); gl_FragColor = vec4(c, 1.); }` }));
    this.sky.renderOrder = -20; this.sky.frustumCulled = false; this.add(this.sky);
    for (const r of look.ridges) this.ridges.push({ group: this.ridge(r, ground, things, rng), pace: r.pace });
    const w = look.water;
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uNear: { value: plain(w.near) }, uFar: { value: plain(w.far) }, uLight: { value: plain(w.light) }, uFoam: { value: plain(w.foam ?? '#ffffff') }, uSoil: { value: plain(w.soil) }, uDeep: { value: plain(w.deep) }, uTime: wind, uNoise: { value: cloudy() }, uShade: { value: shade.map }, uBox: { value: shade.box }, uLevel: { value: 0 } },
      vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vW; uniform vec3 uNear, uFar, uLight, uFoam, uSoil, uDeep; uniform float uTime, uLevel; uniform sampler2D uNoise, uShade; uniform vec4 uBox;
        void main() {
          float d = clamp((3. - vW.z) / 19., 0., 1.); vec2 p = vec2(vW.x, vW.z * 2.4);
          float a = texture2D(uNoise, p * .041 + uTime * vec2(.011, .017)).r + texture2D(uNoise, p * .077 - uTime * vec2(.016, .009)).r - 1.;
          float front = smoothstep(1., 15., vW.z); vec3 c = mix(mix(uNear, uFar, pow(d, .65)), uDeep, front * .85); c += uLight * (smoothstep(.1, .3, a) * .34 + smoothstep(.3, .36, a) * .4) * (.35 + .65 * d);
          float land = texture2D(uShade, (vec2(vW.x, uLevel) - uBox.xy) / uBox.zw).a, edge = vW.z - 1.06 - .07 * sin(vW.x * 2.6 + uTime * 1.4) - .05 * sin(vW.x * 5.3 - uTime * 1.9);
          c = mix(c, uSoil, land * smoothstep(1., 1.3, vW.z) * smoothstep(6.5 + a * 5., 1.2, vW.z) * .62);
          c = mix(c, uFoam, land * smoothstep(.16, .0, abs(edge)) * .7);
          gl_FragColor = vec4(c, max(mix(.8, .95, d), mix(.84, .97, front)) * smoothstep(0., .06, 1. - d));
        }` }));
    this.sea.position.z = 2.5; this.sea.renderOrder = -1; this.sea.frustumCulled = false; this.add(this.sea);
  }

  static async make(look: VistaLook, ground: THREE.Texture, things: Things, rng: Rng, land: { wide: number; level(x: number): number; ground(x: number): number }, shade: { map: THREE.Texture; box: THREE.Vector4 }) {
    const [img, map] = await Promise.all([picture(`${look.painting}.webp`), texture(`${look.painting}.webp`, { color: false })]); map.generateMipmaps = false; map.minFilter = THREE.LinearFilter;
    return new Vista(look, map, img.naturalWidth / img.naturalHeight, ground, things, rng, land, shade);
  }

  private ridge(r: Ridge, ground: THREE.Texture, things: Things, rng: Rng) {
    const group = new THREE.Group(), { wide, ground: high } = this.land, len = wide * r.pace + 60, a = rng() * 9, b = rng() * 9, step = 0.75, n = Math.ceil(len / step), tile = 7;
    const wave = (x: number) => Math.sin(x * 0.17 + a) * 0.62 + Math.sin(x * 0.41 + b) * 0.38;
    // The land at the same moment of the way, softened: far hills don't know every step.
    const base = (x: number) => { let s = 0; for (let k = -3; k <= 3; k++) s += high(Math.max(2, Math.min(wide - 3, x / r.pace + k * 4))); return (s / 7) * r.pace; };
    const top = (x: number) => { const w = wave(x), gap = Math.max(0, Math.min(1, (-0.25 - w) / 0.4)); return base(x) + (r.over ? r.rise - r.swing * w + gap * 9 : r.rise + r.swing * w - gap * 8) + Math.sin(x * 1.9 + b) * 0.12; };
    // Where the outline has its points, and how high each is; blocks have two at every side.
    const points: [number, number][] = [], roofs: [number, number][] = [];
    if (r.block) for (let x = -30; x < len - 30;) { const w = r.block * (0.6 + rng() * 0.8), y = Math.round(top(x + w / 2) * 2) / 2; points.push([x + 0.01, y], [x + w - 0.01, y]); roofs.push([x + w / 2, y]); x += w; }
    else for (let i = 0; i <= n; i++) points.push([-30 + i * step, top(-30 + i * step)]);
    const at: number[] = [], uv: number[] = [], k: number[] = [], index: number[] = [], up = r.over ? 1 : -1;
    for (let i = 0; i < points.length; i++) {
      const [x, y] = points[i];
      for (const [dy, v] of [[0, 0], [0.16, 0.02], [0.17, 0.06], [16, 1]]) { at.push(x, y + dy * up, 0); uv.push(x / tile, (y + dy * up) / tile); k.push(v); }
      if (i) for (let q = 0; q < 3; q++) { const c = (i - 1) * 4 + q; index.push(c, c + 1, c + 4, c + 4, c + 1, c + 5); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('aDown', new THREE.Float32BufferAttribute(k, 1)); geo.setIndex(index);
    const m = new THREE.MeshBasicMaterial({ map: ground, side: THREE.DoubleSide }), air = { value: new THREE.Color(this.look.haze) }, lip = { value: new THREE.Color(r.lip) };
    m.onBeforeCompile = s => {
      s.uniforms.uAir = air; s.uniforms.uLip = lip; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aDown; varying float vDown;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDown = aDown;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDown; uniform vec3 uAir, uLip;').replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb = mix(uLip, diffuseColor.rgb * ${r.dark.toFixed(2)}, smoothstep(.02, .06, vDown)); diffuseColor.rgb = mix(diffuseColor.rgb, uAir, clamp(${r.haze.toFixed(2)} + smoothstep(.08, .8, vDown) * .7, 0., .84));`);
    };
    m.customProgramCacheKey = () => `ridge-${r.haze}-${r.dark}`;
    const hill = new THREE.Mesh(geo, m); hill.renderOrder = -10 + r.z * 0.1; group.add(hill);
    const spots: [number, number][] = roofs.filter(() => rng() < 0.7);
    if (!r.block) for (let x = -20 + rng() * r.every; x < len - 40; x += r.every * (0.55 + rng() * 0.9)) if (wave(x) > -0.05) spots.push([x, top(x)]);
    if (r.things.length) for (const [x, y] of spots) {
      const [name, tall, , sink = 0.1, sway = 0] = pickThing(r.things, rng), o = things.mesh(name, tall * (0.85 + rng() * 0.3), { haze: this.look.haze, k: r.haze, sway, light: 0.5 + r.dark * 0.5, mirror: rng() < 0.4 });
      o.position.set(x, y - sink * tall * (r.over ? -1 : 1), -0.05); if (r.over) o.scale.y *= -1; o.renderOrder = hill.renderOrder - 0.05; group.add(o);
    }
    group.position.z = r.z; this.add(group); return group;
  }

  /** Moves everything to where the camera looks; `x`, `y` = the point of the land in the middle of the picture. */
  follow(stage: Stage, x: number, y: number) {
    const see = (nx: number, ny: number, out: THREE.Vector3) => { this.ray.setFromCamera(this.corner.set(nx, ny), stage.camera); const { origin: o, direction: d } = this.ray.ray, k = (Vista.DEPTH - o.z) / d.z; return out.copy(d).multiplyScalar(k).add(o); };
    const a = see(-1, -1, new THREE.Vector3()), b = see(1, 1, new THREE.Vector3()), w = (b.x - a.x) * 1.04, h = (b.y - a.y) * 1.04, { look, shape, land } = this;
    this.sky.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, Vista.DEPTH); this.sky.scale.set(w, h, 1);
    // The painting pans from its left to its right side while one crosses the level.
    const tall = Math.max(h * 0.74, (w * 1.16) / shape), long = tall * shape, way = Math.max(0, Math.min(1, x / land.wide)), low = h * look.at - tall * look.horizon - Math.max(-1.6, Math.min(1.6, (y - land.level(x) - 6) * 0.09));
    (this.sky.material.uniforms.uMove.value as THREE.Vector4).set(w / long, h / tall, way * (1 - w / long), -low / tall);
    for (const l of this.ridges) { l.group.position.x = x * (1 - l.pace); l.group.position.y = y * (1 - l.pace); }
    const level = land.level(x); this.sea.position.set(x, level, 2.5); this.sea.scale.set(w * 1.3, 1, 37); this.sea.material.uniforms.uLevel.value = level;
  }
}

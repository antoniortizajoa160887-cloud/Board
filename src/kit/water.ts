/** Moving water: light that dances on the ground, small waves, foam at the edge, and rings where something falls in. */
import * as THREE from 'three';
import { canvas } from './paint';
import { ellipse, sheet, type P2 } from './shapes';

export interface WaterLook { shallow?: string; deep?: string; light?: string; /** Size of the waves. */ scale?: number; foam?: number; /** How much of the room mirrors in it. */ mirror?: number; rough?: number }
interface Ring { x: number; z: number; age: number; power: number }

const RINGS = 6;

export class Water extends THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  private readonly rings: Ring[] = Array.from({ length: RINGS }, () => ({ x: 0, z: 0, age: 9, power: 0 }));
  private readonly u: Record<string, THREE.IUniform>;
  private next = 0;

  /** Water inside an ellipse with a shallow edge, or, with `path`, a sea without a shore. */
  constructor(rx: number, rz: number, look: WaterLook = {}, path?: P2[]) {
    super(sheet(path ?? ellipse(rx, rz, 72), 0), new THREE.MeshStandardMaterial({ roughness: look.rough ?? 0.16, metalness: 0, envMapIntensity: look.mirror ?? 0.55 }));
    const c = (v: string) => new THREE.Color(v);
    this.u = {
      uT: { value: 0 }, uSize: { value: new THREE.Vector2(path ? 1e5 : rx, path ? 1e5 : rz) }, uScale: { value: look.scale ?? 1 }, uFoam: { value: look.foam ?? 0.7 },
      uShallow: { value: c(look.shallow ?? '#0c7f86') }, uDeep: { value: c(look.deep ?? '#07285a') }, uLight: { value: c(look.light ?? '#9ff5ff') },
      uRings: { value: Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, 9, 0)) },
    };
    const m = this.material;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = position.xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
        varying vec2 vWp; uniform float uT, uScale, uFoam; uniform vec2 uSize; uniform vec3 uShallow, uDeep, uLight; uniform vec4 uRings[${RINGS}];
        float swell(vec2 p) { return sin(p.x * 2.1 + uT * 1.1) + sin(p.y * 2.7 - uT * .9 + p.x) + .6 * sin((p.x - p.y) * 3.9 + uT * 1.7); }
        // Lines of light on the ground: the seams between slowly wandering cells.
        vec2 seed(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
        float web(vec2 p, float wide) {
          p += .14 * vec2(sin(p.y * 2.3 + uT * .7), cos(p.x * 2.1 - uT * .6));
          vec2 c = floor(p), f = fract(p); float a = 8., b = 8.;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec2 g = vec2(float(x), float(y)), r = g + .5 + .4 * sin(uT * .75 + 6.2831 * seed(c + g)) - f;
            float d = dot(r, r);
            if (d < a) { b = a; a = d; } else if (d < b) b = d;
          }
          float k = 1. - smoothstep(0., wide, sqrt(b) - sqrt(a));
          return k * k;
        }
        float rings(vec2 p) {
          float sum = 0.;
          for (int i = 0; i < ${RINGS}; i++) { float a = uRings[i].z, d = distance(p, uRings[i].xy); sum += uRings[i].w * max(0., 1. - a) * (smoothstep(.075, 0., abs(d - a * .62)) + .6 * smoothstep(.05, 0., abs(d - a * .38))); }
          return sum;
        }`)
        .replace('#include <color_fragment>', /* glsl */`
        vec2 wp = vWp * uScale; float wave = swell(wp), far = length(vWp / uSize);
        vec3 wet = mix(uDeep, uShallow, smoothstep(.05, 1.02, far + .03 * wave));
        float shine = web(wp * 1.55, .3) * .75 + web(wp * 2.7 + 9., .42) * .3, ringed = rings(vWp);
        wet = mix(wet, vec3(.86, 1., 1.), uFoam * smoothstep(.945 + .012 * wave, 1., far));
        diffuseColor.rgb = wet + uLight * (shine * mix(.16, .34, far) + ringed * .5);`)
        .replace('#include <normal_fragment_begin>', /* glsl */`#include <normal_fragment_begin>
        { float e = .03; vec2 gr = vec2(swell(wp + vec2(e, 0.)) - wave, swell(wp + vec2(0., e)) - wave) / e; normal = normalize(normal + (viewMatrix * vec4(-gr.x * .045, 0., -gr.y * .045, 0.)).xyz); }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uLight * (shine * .07 + ringed * .16);');
    };
    this.receiveShadow = true;
    this.userData.plain = true;
  }

  /** A ring runs over the water from here (in the water's own coordinates). */
  ring(x: number, z: number, power = 1) { const r = this.rings[this.next++ % RINGS]; r.x = x; r.z = z; r.age = 0; r.power = power; }

  /** Moves the water on; call it from a background frame. */
  flow(ms: number) {
    this.u.uT.value += ms / 1000;
    this.rings.forEach((r, i) => { r.age += ms / 1500; (this.u.uRings.value as THREE.Vector4[])[i].set(r.x, r.z, r.age, r.power); });
  }
}

/** A fish seen from above: its body bends along the way it swims. */
export class Koi extends THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  private t: number;
  constructor(private readonly o: { rx: number; rz: number; size: number; speed: number; seed: number; colors: [string, string] }) {
    const N = 12, pos = new Float32Array(N * 2 * 3), uv: number[] = [], idx: number[] = [];
    for (let i = 0; i < N; i++) { uv.push(i / (N - 1), 0, i / (N - 1), 1); if (i) { const a = i * 2; idx.push(a - 2, a - 1, a, a, a - 1, a + 1); } }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const [cv, g] = canvas(192, 96), [a, b] = o.colors;
    // Head on the left, tail on the right.
    g.fillStyle = a;
    g.beginPath(); g.moveTo(8, 48); g.bezierCurveTo(24, 12, 84, 14, 134, 42); g.quadraticCurveTo(156, 16, 188, 10); g.quadraticCurveTo(168, 48, 188, 86); g.quadraticCurveTo(156, 80, 134, 54); g.bezierCurveTo(84, 82, 24, 84, 8, 48); g.fill();
    g.globalAlpha = 0.75; g.beginPath(); g.moveTo(54, 26); g.quadraticCurveTo(72, 0, 88, 2); g.lineTo(82, 28); g.moveTo(54, 70); g.quadraticCurveTo(72, 96, 88, 94); g.lineTo(82, 68); g.fill();
    g.globalAlpha = 1; g.fillStyle = b;
    for (const [x, y, r] of [[38, 46, 13], [76, 52, 15], [112, 46, 9]]) { g.beginPath(); g.ellipse(x, y, r, r * 0.72, 0.3, 0, 7); g.fill(); }
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
    super(geo, new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.86, depthWrite: false, side: THREE.DoubleSide, color: '#d5ecef' }));
    this.t = o.seed * 10;
    this.frustumCulled = false; this.userData.plain = true; this.renderOrder = 1;
    this.swim(0);
  }

  private way(t: number): P2 {
    const { rx, rz, seed } = this.o;
    return [rx * (0.62 * Math.sin(t * 0.7 + seed) + 0.2 * Math.sin(t * 1.9 + seed * 3)), rz * (0.6 * Math.cos(t * 0.53 + seed * 2) + 0.2 * Math.sin(t * 1.3))];
  }

  swim(ms: number) {
    this.t += (ms / 1000) * this.o.speed;
    const p = this.geometry.attributes.position as THREE.BufferAttribute, N = p.count / 2, { size } = this.o;
    // Walk back along the way it came, one step of the body at a time.
    let t = this.t, [x, z] = this.way(t);
    for (let i = 0; i < N; i++) {
      const [ax, az] = this.way(t + 0.03), [bx, bz] = this.way(t - 0.03), l = Math.hypot(ax - bx, az - bz) || 1, dx = (ax - bx) / l, dz = (az - bz) / l;
      const s = i / (N - 1), wag = Math.sin(this.t * 14 - s * 5) * 0.09 * s * s * size, half = size * 0.25;
      p.setXYZ(i * 2, x - dz * (half + wag), 0, z + dx * (half + wag));
      p.setXYZ(i * 2 + 1, x + dz * (half - wag), 0, z - dx * (half - wag));
      const step = size / (N - 1);
      t -= step / Math.max(0.05, l / 0.06); x -= dx * step; z -= dz * step;
    }
    p.needsUpdate = true;
  }
}

/** A lily leaf with its notch. */
export function lily(r: number, turn: number, flower = false): THREE.Group {
  const g = new THREE.Group(), [cv, c] = canvas(128, 128), grad = c.createRadialGradient(64, 64, 6, 64, 64, 64);
  grad.addColorStop(0, '#9be36f'); grad.addColorStop(0.75, '#3fa95a'); grad.addColorStop(1, '#23763f');
  c.fillStyle = grad; c.fillRect(0, 0, 128, 128);
  c.strokeStyle = 'rgba(225,255,190,.4)'; c.lineWidth = 2;
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + Math.cos(a) * 60, 64 + Math.sin(a) * 60); c.stroke(); }
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
  const leaf = new THREE.Mesh(new THREE.CircleGeometry(r, 28, 0.25, Math.PI * 2 - 0.5), new THREE.MeshStandardMaterial({ map, roughness: 0.6 }));
  leaf.rotation.set(-Math.PI / 2, 0, turn); leaf.castShadow = true; leaf.receiveShadow = true;
  g.add(leaf);
  if (flower) {
    const petal = new THREE.SphereGeometry(r * 0.3, 10, 8), pink = new THREE.MeshStandardMaterial({ color: '#ff9fc8', roughness: 0.55, emissive: '#7a1f4a', emissiveIntensity: 0.35 });
    for (const [n, out, up, tilt] of [[7, 0.3, 0.07, 0.5], [5, 0.15, 0.13, 0.95]]) for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + up * 9, m = new THREE.Mesh(petal, pink);
      m.scale.set(1.25, 0.24, 0.62); m.rotation.set(0, -a, tilt, 'YXZ'); m.position.set(Math.cos(a) * r * out, r * up * 3 + 0.01, Math.sin(a) * r * out);
      m.castShadow = true; g.add(m);
    }
    const heart = new THREE.Mesh(new THREE.SphereGeometry(r * 0.13, 10, 8), new THREE.MeshStandardMaterial({ color: '#ffd45e', emissive: '#a86a00', emissiveIntensity: 0.4 }));
    heart.position.y = r * 0.42; g.add(heart);
  }
  g.userData.plain = true;
  return g;
}

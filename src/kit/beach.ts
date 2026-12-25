/** A beach by lamplight: sand, a woven mat, shells and starfish, and a sea whose waves can roll over everything. */
import * as THREE from 'three';
import type { Scope } from '../engine/clock';
import { shared } from '../engine/stage';
import { canvas, gold, paint, rounded, SUIT_SHAPE, stamp } from './paint';

const SEA = /* glsl */`
  varying vec2 vP; uniform float uT, uShore, uSurge, uWet, uCalm;
  float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
  float line(float x) { return .17 * sin(x * 1.1 + 1.3) + .08 * sin(x * 2.9 + uT * .22) + .22 * (n(vec2(x * 1.6, uT * .1)) - .5); }
  void main() {
    float bend = line(vP.x), edge = uShore + uSurge + bend + .13 * sin(uT * .75) * uCalm, d = edge - vP.y;
    float wet = smoothstep(0., .22, uWet + bend * 1.1 + .06 * n(vP * 9.) - vP.y);
    if (d < 0.) { gl_FragColor = vec4(.09, .045, .05, .34 * wet); if (wet < .01) discard; }
    else {
      float a = n(vP * 1.9 + vec2(uT * .13, uT * .2)), b = n(vP * 4.3 - vec2(uT * .2, uT * .11)), k = smoothstep(0., 2.6, d);
      vec3 c = mix(vec3(.05, .42, .45), vec3(.012, .09, .22), k);
      float net = smoothstep(.075, .0, abs(a * .62 + b * .38 - .5)) * (1. - .75 * k);
      c += vec3(.28, .72, .7) * net * .42;
      float lace = smoothstep(.09, .0, abs(d - .045 - .035 * b)) + .8 * smoothstep(.62, .3, abs(b - .5) * 5.) * smoothstep(.62, .06, d) * smoothstep(.36, .52, a);
      float swell = smoothstep(.07, .0, abs(fract(d * .52 - uT * .06 + a * .32) - .5) - .012) * smoothstep(.5, 1.1, d) * smoothstep(5.5, 1.5, d) * step(.4, b);
      c = mix(c, vec3(.93, .98, .95), clamp(lace * .92 + swell * .34, 0., 1.));
      gl_FragColor = vec4(c, clamp(mix(.4, .97, smoothstep(0., 1.5, d)) + lace, 0., 1.));
    }
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class Beach extends THREE.Group {
  private readonly u = { uT: { value: 0 }, uShore: { value: -4 }, uSurge: { value: 0 }, uWet: { value: -4 }, uCalm: { value: 1 } };
  /** The pool of light around the mat: its picture is stretched over the sand, the night goes on at its rim. */
  private readonly lamp: THREE.Texture;
  private rug: THREE.Mesh | null = null;
  private things = new THREE.Group();
  private at = { w: 3, d: 3 };

  constructor(scope: Scope) {
    super();
    const flat = (w: number, d: number, m: THREE.Material, y: number) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); o.rotation.x = -Math.PI / 2; o.position.y = y; this.add(o); return o; };
    const map = sand(); map.repeat.set(8, 8);
    const ground = flat(26, 26, new THREE.MeshStandardMaterial({ map, color: '#cfa173', roughness: 0.95 }), 0);
    ground.receiveShadow = true;
    const [c, g] = canvas(256, 256), lamp = g.createRadialGradient(128, 128, 30, 128, 128, 128);
    lamp.addColorStop(0, 'rgba(12,8,40,0)'); lamp.addColorStop(0.5, 'rgba(8,9,44,.3)'); lamp.addColorStop(1, 'rgba(3,9,46,.86)');
    g.fillStyle = lamp; g.fillRect(0, 0, 256, 256);
    this.lamp = new THREE.CanvasTexture(c);
    const dark = flat(26, 26, new THREE.MeshBasicMaterial({ map: this.lamp, transparent: true, depthWrite: false }), 0.004);
    dark.renderOrder = 1;
    const sea = flat(26, 26, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, fragmentShader: SEA, vertexShader: 'varying vec2 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }' }), 0.03);
    sea.renderOrder = 3;
    this.add(this.things);
    scope.frame(dt => { this.u.uT.value += dt / 1000; this.u.uWet.value = Math.max(this.u.uShore.value + this.u.uSurge.value, this.u.uWet.value - dt * 0.00016); }, true);
  }

  /** Lays the mat (w × d) in the middle and puts the water's edge at `shore`. */
  lay(w: number, d: number, shore: number, seed = 1) {
    this.at = { w, d };
    this.u.uShore.value = shore; this.u.uWet.value = shore + 0.4;
    this.lamp.repeat.set(26 / Math.max(w * 2.6, d * 2.1), 26 / Math.max(d * 2.3, w * 1.4));
    this.lamp.offset.set((1 - this.lamp.repeat.x) / 2, (1 - this.lamp.repeat.y) / 2);
    this.rug?.removeFromParent();
    const s = 150, m = 0.2, map = paint((w + m * 2) * s, (d + m * 2) * s, (g, W, H) => mat(g, W, H, m * s, s));
    this.rug = new THREE.Mesh(new THREE.PlaneGeometry(w + m * 2, d + m * 2), new THREE.MeshStandardMaterial({ map, roughness: 0.92, transparent: true }));
    this.rug.rotation.x = -Math.PI / 2; this.rug.position.y = 0.008; this.rug.receiveShadow = true; this.rug.renderOrder = 2;
    this.add(this.rug);
    this.things.clear();
    // Shells and starfish beside the mat, wherever the player sees sand.
    let r = seed * 7.13;
    const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
    for (let i = 0; i < 12; i++) {
      const o = i % 3 === 0 ? starfish(['#e2683f', '#f0b24a', '#c4476b'][(i / 3) % 3 | 0]) : i % 3 === 1 ? shell(['#f3ddc8', '#e9b7a4', '#d9c7ea'][(i / 3) % 3 | 0]) : pebble(['#8f8396', '#b9a99a', '#6d6b86'][(i / 3) % 3 | 0]);
      const side = i % 2 ? 1 : -1, end = i % 4 < 2;
      o.position.set(end ? (rnd() - 0.5) * w * 1.3 : side * (w / 2 + 0.34 + rnd() * 0.8), 0, end ? d / 2 + 0.45 + rnd() * 1.1 : (rnd() - 0.42) * d);
      o.rotation.y = rnd() * 6.3; o.scale.multiplyScalar(0.8 + rnd() * 0.5);
      this.things.add(o);
    }
  }

  /** How far the water reaches now (z on the sand). */
  get edge() { return this.u.uShore.value + this.u.uSurge.value; }

  /** A wave comes up over the mat; `under` runs while everything is under water, then the wave goes back. */
  async tide(scope: Scope, under: () => Promise<void>) {
    const far = this.at.d / 2 + 0.9 - this.u.uShore.value, u = this.u;
    await scope.tween(1500, k => { u.uSurge.value = far * k; u.uCalm.value = 1 - k; }, k => 1 - (1 - k) ** 2.2);
    await under();
    await scope.tween(1900, k => { u.uSurge.value = far * (1 - k); u.uCalm.value = k; }, k => k * k * (3 - 2 * k));
  }
}

let grains: THREE.Texture | null = null;
/** Fine sand with wind ripples that fade in and out; the picture repeats without seams. */
export function sand() {
  if (grains) return grains;
  const N = 512, T = Math.PI * 2 / N, [c, g] = canvas(N, N), img = g.createImageData(N, N), d = img.data;
  const high = (x: number, y: number) => {
    const u = x * T, v = y * T, p = v * 9 + 1.5 * Math.sin(u + 0.6 * Math.sin(v)) + 0.7 * Math.sin(u * 3 + v * 2) + 0.35 * Math.sin(u * 5 - v * 3 + 1);
    return (0.5 + 0.5 * Math.sin(p)) ** 1.6 * (0.55 + 0.45 * Math.sin(u * 2 + v + 2 * Math.sin(v * 2 + 1)));
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, k = (high(x, y) - high(x + 2, y + 5)) * 0.3, r = Math.random(), e = (r - 0.5) * 0.13 + (r > 0.985 ? 0.2 : r < 0.012 ? -0.24 : 0), l = 0.8 + k + e;
    d[i] = 255 * Math.min(1, l * 1.12); d[i + 1] = 255 * Math.min(1, l); d[i + 2] = 255 * Math.min(1, l * 0.86); d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  grains = shared(new THREE.CanvasTexture(c)); grains.wrapS = grains.wrapT = THREE.RepeatWrapping; grains.colorSpace = THREE.SRGBColorSpace; grains.anisotropy = 8;
  return grains;
}

/** A straw mat with bright ends, a gold deco border and fringes. */
function mat(g: CanvasRenderingContext2D, W: number, H: number, m: number, s: number) {
  g.strokeStyle = '#ead3a4'; g.lineWidth = 0.012 * s; g.lineCap = 'round';
  for (let x = m * 1.2; x < W - m; x += 0.045 * s) for (const [y0, dir] of [[m, -1], [H - m, 1]]) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x + Math.sin(x * 3) * 0.02 * s, y0 + dir * (0.1 + 0.035 * Math.sin(x * 7)) * s); g.stroke(); }
  g.save(); rounded(g, m, m, W - m * 2, H - m * 2, 0.05 * s); g.clip();
  g.fillStyle = '#17606b'; g.fillRect(0, 0, W, H);
  const bands: [number, number, string][] = [[0, 0.07, '#d8573f'], [0.07, 0.1, '#f2c46a'], [0.1, 0.16, '#0f3f58'], [0.16, 0.18, '#f2c46a']];
  for (const [a, b, c] of bands) { g.fillStyle = c; g.fillRect(0, m + a * s, W, (b - a) * s); g.fillRect(0, H - m - b * s, W, (b - a) * s); }
  // The weave: short light and dark threads.
  const t = 0.03 * s;
  for (let y = m, j = 0; y < H - m; y += t, j++) for (let x = m + (j % 2) * t, i = 0; x < W - m; x += t * 2, i++) { g.fillStyle = (i + j) % 3 ? 'rgba(255,255,255,.045)' : 'rgba(0,0,0,.09)'; g.fillRect(x, y, t * 1.7, t * 0.72); }
  g.restore();
  g.strokeStyle = gold(g, 0, 0, W, H); g.lineWidth = 0.014 * s; rounded(g, m + 0.055 * s, m + 0.215 * s, W - m * 2 - 0.11 * s, H - m * 2 - 0.43 * s, 0.05 * s); g.stroke();
  g.globalAlpha = 0.8; for (const [x, y] of [[W / 2, m + 0.13 * s], [W / 2, H - m - 0.13 * s]]) stamp(g, SUIT_SHAPE.D, x, y, 0.07 * s, '#f2c46a'); g.globalAlpha = 1;
}

const dull = (color: string, rough = 0.7) => new THREE.MeshStandardMaterial({ color, roughness: rough });
const solid = (geo: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; return o; };

export function starfish(color: string) {
  const s = new THREE.Shape();
  for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2, k = 0.075 + 0.115 * ((1 + Math.cos(a * 5)) / 2) ** 1.7; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k); }
  const o = solid(new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.034, bevelSize: 0.03, bevelOffset: -0.034, bevelSegments: 4 }), dull(color, 0.8));
  o.rotation.x = -Math.PI / 2; o.position.y = 0.01;
  return new THREE.Group().add(o);
}

/** One half of a big open shell: the hinge lies at 0, the fan opens towards the viewer, its hollow side is up. */
export function scallop(r: number, ribs = 9): THREE.Group {
  const U = ribs * 8, V = 14, pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color(), deep = new THREE.Color('#d6476f'), mid = new THREE.Color('#ff9fae'), pale = new THREE.Color('#fff1e2'), rim: THREE.Vector3[] = [];
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
    const u = (i / U) * 2 - 1, v = j / V, wave = Math.cos(ribs * Math.PI * u), t = u * 1.28, q = r * (0.1 + 0.9 * v) * (1 - 0.13 * u * u) * (1 + 0.035 * wave * v), y = r * (0.34 * v * v * v - 0.16 * Math.sin(Math.PI * v) * (1 - u * u) + 0.028 * wave * v + 0.12);
    pos.push(Math.sin(t) * q, y, Math.cos(t) * q);
    c.copy(deep).lerp(mid, Math.min(1, v * 1.8)).lerp(pale, Math.max(0, v * 1.7 - 0.75)).multiplyScalar(0.8 + 0.2 * (wave * 0.5 + 0.5)); col.push(c.r, c.g, c.b);
    if (j === V) rim.push(new THREE.Vector3(Math.sin(t) * q, y, Math.cos(t) * q));
    if (i < U && j < V) { const a = j * (U + 1) + i, b = a + U + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const g = new THREE.Group(), fan = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, side: THREE.DoubleSide })), edge = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim), U, r * 0.028, 7), new THREE.MeshStandardMaterial({ color: '#e0a94e', metalness: 0.42, roughness: 0.34, emissive: '#4a2c08', emissiveIntensity: 0.34 }));
  fan.castShadow = fan.receiveShadow = edge.castShadow = true; g.add(fan, edge); return g;
}

export function shell(color: string) {
  const geo = new THREE.SphereGeometry(0.13, 40, 10, 0, Math.PI * 2, 0, Math.PI / 2), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z + 0.115, x), r = Math.hypot(x, z + 0.115);
    p.setXYZ(i, x * (0.55 + 0.45 * Math.min(1, r / 0.16)), p.getY(i) * 0.5 + 0.007 * Math.cos(a * 22) * Math.min(1, r / 0.1), z);
  }
  geo.computeVertexNormals();
  return new THREE.Group().add(solid(geo, dull(color, 0.45)));
}

function pebble(color: string) { const o = solid(new THREE.SphereGeometry(0.07, 18, 10), dull(color, 0.5)); o.scale.set(1.2, 0.5, 0.9); return new THREE.Group().add(o); }

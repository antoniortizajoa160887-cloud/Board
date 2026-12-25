/** The sea of Pearl Diver, cut open from top to bottom: jetties and jars above, a shaft full of pearls below. */
import * as THREE from 'three';
import { model, texture, type ThingId } from '../../engine/assets';
import { glass } from '../../kit/globe';
import { DISPLAY, FONT, gold, paint, rounded, type G } from '../../kit/paint';
import { goldMetal, wood } from '../../kit/shapes';
import { Sheet, Sprites, type Sprite } from '../../kit/sprites';
import { CLAM, CLAMS, GOAL } from '../../rules/pearls';

export const STEP = 0.2, TOP = -0.75, DEEP = TOP - GOAL * STEP - 5, DECK = 0.3;
const FRONT = 1.25, BACK = -3.2;

const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Smooth hills between -1 and 1. */
function hills(x: number, y = 0, z = 0) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = (v: number) => v * v * (3 - 2 * v), u = s(x - i), v = s(y - j), w = s(z - k);
  const at = (a: number, b: number, c: number) => hash(i + a + (j + b) * 57 + (k + c) * 113);
  const row = (b: number, c: number) => mix(at(0, b, c), at(1, b, c), u);
  return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w) * 2 - 1;
}

const DEPTH = /* glsl */`
  varying vec2 vP; uniform float uT;
  vec3 deep(float d) {
    vec3 c = mix(vec3(.36, .95, .88), vec3(.05, .66, .72), smoothstep(0., 3.2, d));
    c = mix(c, vec3(.03, .40, .58), smoothstep(2.5, 8., d));
    c = mix(c, vec3(.04, .20, .44), smoothstep(7., 14., d));
    return mix(c, vec3(.03, .08, .25), smoothstep(12., 22., d));
  }
  float dot1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
  float soft(float x) { float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(dot1(i), dot1(i + 1.), f); }`;
const PASS = 'varying vec2 vP; void main() { vP = (modelMatrix * vec4(position, 1.)).xy; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }';

/** Pearls glow a little and change their colour towards the edge. */
export const pearlSkin = () => {
  const m = new THREE.MeshStandardMaterial({ color: '#fff4ec', roughness: 0.22, envMapIntensity: 1.1, emissive: '#8f7f98', emissiveIntensity: 0.4 });
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float edge = pow(1. - abs(dot(normalize(vViewPosition), normal)), 1.6);
      outgoingLight = mix(outgoingLight, outgoingLight * vec3(.62, .95, 1.12) + vec3(.03, .08, .12), edge);
      #include <opaque_fragment>`);
  };
  return m;
};
const ball = new THREE.SphereGeometry(1, 20, 14);
const spot = new THREE.Matrix4(), at = new THREE.Vector3(), none = new THREE.Quaternion(), size = new THREE.Vector3();

/** A glass jar with a place for a hundred pearls. */
/** Size of the pearls in the jars: a hundred of them fill a jar. */
export const JAR_PEARL = 0.0405;

export class Jar extends THREE.Group {
  private static places: [number, number, number][] | null = null;
  private readonly pearls: THREE.InstancedMesh;
  private n = 0;

  constructor() {
    super();
    const R = 0.2, r = JAR_PEARL;
    this.pearls = new THREE.InstancedMesh(ball, pearlSkin(), GOAL);
    this.pearls.frustumCulled = false;
    Jar.pack(R - 0.012, r).forEach((p, i) => this.pearls.setMatrixAt(i, spot.compose(at.set(...p), none, size.setScalar(r))));
    this.pearls.count = 0;
    const lathe = (pts: [number, number][], m: THREE.Material) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 40), m);
    const wall = lathe([[0, 0.004], [R, 0.004], [R, 0.6], [R * 0.9, 0.67], [R * 0.9, 0.72]], glass('#e6fbff', 0.9));
    wall.renderOrder = 3;
    const ring = (y: number, radius: number, thick: number) => { const m = new THREE.Mesh(new THREE.TorusGeometry(radius, thick, 10, 48), goldMetal()); m.rotation.x = Math.PI / 2; m.position.y = y; return m; };
    this.add(this.pearls, wall, ring(0.02, R + 0.004, 0.02), ring(0.72, R * 0.9, 0.018));
  }
  private static pack(R: number, r: number) {
    if (this.places) return this.places;
    const list: [number, number, number][] = [];
    let seed = 5;
    const rand = () => hash(seed++);
    while (list.length < GOAL) {
      let best: [number, number, number] = [0, 9, 0];
      for (let t = 0; t < 70; t++) {
        const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * (R - r), x = Math.cos(a) * d, z = Math.sin(a) * d;
        let y = r + 0.006;
        for (const [ox, oy, oz] of list) { const q = (x - ox) ** 2 + (z - oz) ** 2; if (q < 4 * r * r) y = Math.max(y, oy + Math.sqrt(4 * r * r - q)); }
        if (y < best[1]) best = [x, y, z];
      }
      list.push(best);
    }
    return (this.places = list);
  }
  get count() { return this.n; }
  set count(n: number) { this.n = Math.max(0, Math.min(GOAL, n)); this.pearls.count = this.n; }
  /** The height up to which it is full. */
  get level() { return this.n ? Jar.places![this.n - 1][1] : 0.05; }
}

/** One half of a shell: ribs that run to a wavy edge. */
function shell(up: 1 | -1, grown = 1) {
  const U = 48, V = 14, g = new THREE.BufferGeometry(), p: number[] = [], index: number[] = [];
  for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) {
    const a = (i / U - 0.5) * 2.9, v = j / V, rib = Math.cos(a * 11), d = v * (1 + 0.055 * rib * v) * (1 - 0.1 * Math.abs(a / 1.45) ** 3) * grown;
    p.push(Math.sin(a) * d, up * (0.4 * Math.sin(Math.PI * Math.min(1, 0.06 + v * 0.94)) ** 0.8 + 0.022 * rib * v) * grown, Math.cos(a) * d * 0.92);
  }
  for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const a = i * (V + 1) + j, b = a + V + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}

/** A golden clam that opens and shows a golden pearl. */
export class Clam extends THREE.Group {
  private readonly lid = new THREE.Group();
  readonly pearl: THREE.Mesh;
  constructor() {
    super();
    const inside = new THREE.MeshStandardMaterial({ color: '#ffd9de', roughness: 0.35, side: THREE.DoubleSide, emissive: '#a2566e', emissiveIntensity: 0.35 });
    const outside = goldMetal().clone(); outside.side = THREE.DoubleSide;
    const half = (up: 1 | -1) => { const g = new THREE.Group(); g.add(new THREE.Mesh(shell(up), outside), new THREE.Mesh(shell(up, 0.95), inside)); return g; };
    this.lid.add(half(1));
    this.pearl = new THREE.Mesh(ball, new THREE.MeshStandardMaterial({ color: '#ffd257', roughness: 0.18, metalness: 0.35, emissive: '#c77a10', emissiveIntensity: 0.55 }));
    this.pearl.scale.setScalar(0.23); this.pearl.position.set(0, 0.0, 0.5);
    this.add(this.lid, half(-1), this.pearl);
    this.open = 0;
  }
  set open(k: number) { this.lid.rotation.x = -0.04 - k * 0.95; this.pearl.visible = k > 0.02; }
}

export const FISH = ['fish-gold', 'fish-coral', 'fish-blue'];
const fish = (body: string, fin: string, stripe: string) => (g: G, s: number) => {
  g.translate(s / 2, s / 2); g.scale(s / 100, s / 100);
  g.fillStyle = fin; g.beginPath(); g.moveTo(-18, 0); g.quadraticCurveTo(-34, -24, -46, -22); g.quadraticCurveTo(-38, 0, -46, 22); g.quadraticCurveTo(-34, 24, -18, 0); g.fill();
  g.beginPath(); g.moveTo(-12, -16); g.quadraticCurveTo(4, -40, 18, -14); g.fill();
  g.beginPath(); g.moveTo(-8, 14); g.quadraticCurveTo(0, 32, 14, 14); g.fill();
  const q = g.createLinearGradient(0, -22, 0, 22); q.addColorStop(0, body); q.addColorStop(1, stripe);
  g.fillStyle = q; g.beginPath(); g.ellipse(6, 0, 34, 20, 0, 0, 7); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 5; g.beginPath(); g.arc(4, 0, 17, -0.95, 0.95); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(25, -5, 6.4, 0, 7); g.fill(); g.fillStyle = '#10203c'; g.beginPath(); g.arc(26.5, -5, 3.6, 0, 7); g.fill();
};
export const PICTURES: Record<string, (g: G, s: number) => void> = {
  bubble: (g, s) => {
    const c = s / 2, r = s * 0.44, q = g.createRadialGradient(c, c, r * 0.55, c, c, r);
    q.addColorStop(0, 'rgba(200,250,255,.04)'); q.addColorStop(0.8, 'rgba(200,250,255,.2)'); q.addColorStop(1, 'rgba(235,255,255,.72)');
    g.fillStyle = q; g.beginPath(); g.arc(c, c, r, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = s * 0.05; g.lineCap = 'round'; g.beginPath(); g.arc(c, c, r * 0.68, 3.5, 4.5); g.stroke();
  },
  'fish-gold': fish('#ffe27a', '#f59a2a', '#f7a62c'), 'fish-coral': fish('#ffb09a', '#d8455f', '#ee5a5f'), 'fish-blue': fish('#a5e8ff', '#3465d8', '#3f8df0'),
};

interface Rising { s: Sprite; v: number; sway: number }
interface Swimmer { s: Sprite; y: number; v: number; phase: number }

export class Sea extends THREE.Group {
  readonly jars = [new Jar(), new Jar()];
  readonly clams: Clam[] = [];
  readonly sway: number;
  /** Where the divers stand, left and right of the middle. */
  readonly stand: number;
  readonly lamp = new THREE.Vector3(0, 2, 0);
  readonly sprites: Sprites;
  private readonly uT = { value: 0 };
  private readonly uLamp = { value: new THREE.Vector3(0, 0, 2.3) };
  private readonly pearls: THREE.InstancedMesh;
  private readonly rings: (Sprite | null)[] = [];
  private readonly rising: Rising[] = [];
  private readonly school: Swimmer[] = [];
  private readonly creatures: { o: THREE.Object3D; id: ThingId; x: number; y: number; z: number; phase: number }[] = [];
  private readonly goal: THREE.Mesh;
  /** Pearls on the move: thrown about by the puffer, or on their way into a jar. */
  readonly loose = new THREE.InstancedMesh(ball, pearlSkin(), 60);
  private readonly flying: { p: THREE.Vector3; v: THREE.Vector3; age: number; life: number }[] = [];

  /** `half` is half the width of the open water. */
  constructor(readonly half: number, sheet: Sheet) {
    super();
    this.sway = half * 0.56;
    this.stand = half > 2 ? 1.1 : 0.76;
    this.sprites = new Sprites(sheet, 260);
    this.sprites.material.side = THREE.DoubleSide;
    this.sprites.renderOrder = 4;
    this.pearls = new THREE.InstancedMesh(ball, pearlSkin(), GOAL + 1);
    this.pearls.frustumCulled = false;
    this.goal = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 + 0.5, (half * 2 + 0.5) * 0.17), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
    this.goal.position.z = -0.35;
    this.loose.frustumCulled = false; this.loose.count = 0;
    this.add(this.back(), this.front(), this.pearls, this.loose, this.sprites, this.goal);
    for (const c of CLAMS) this.clam(c);
    this.reset();
  }

  /** Where pearl number n waits. */
  at(n: number, out = new THREE.Vector3()) { return out.set(Math.sin(n * Math.PI * 0.15) * this.sway, TOP - n * STEP, 0); }

  private back() {
    const m = new THREE.ShaderMaterial({
      uniforms: { uT: this.uT }, vertexShader: PASS, fragmentShader: /* glsl */`${DEPTH}
      void main() {
        float d = -vP.y; vec3 c = deep(d);
        float s = vP.x + vP.y * .42, beam = soft(s * .9 + uT * .05) * soft(s * 2.3 - uT * .09 + 7.);
        c += vec3(.55, .8, .7) * beam * .8 * exp(-d * .17);
        float side = sign(vP.x) * 17., x = abs(vP.x);
        float far = ${(this.half * 0.62).toFixed(2)} + 1.5 * soft(vP.y * .42 + side) + .4 * soft(vP.y * 1.5 + side), near = ${(this.half * 0.95).toFixed(2)} + 1.1 * soft(vP.y * .6 + side + 40.) + .3 * soft(vP.y * 2.3 + side);
        c = mix(c, c * vec3(.74, .84, .88), smoothstep(far, far + .12, x));
        c = mix(c, c * vec3(.62, .74, .82), smoothstep(near, near + .1, x));
        gl_FragColor = vec4(c, 1.);
      }`,
    });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(40, -DEEP + 4), m);
    o.position.set(0, (DEEP - 4) / 2, BACK);
    // The water's skin, seen from above and from below.
    const top = new THREE.Mesh(new THREE.PlaneGeometry(40, FRONT - BACK), new THREE.ShaderMaterial({
      uniforms: { uT: this.uT }, side: THREE.DoubleSide, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `${DEPTH} void main() { float w = sin(vP.x * 3. + uT + sin(vP.y * 5. - uT * .7) * 1.4) * sin(vP.y * 9. + uT * 1.3 + vP.x);
        vec3 c = mix(vec3(.16, .72, .74), vec3(.80, 1., .96), smoothstep(.35, 1., w)); gl_FragColor = vec4(gl_FrontFacing ? c * .94 : c * vec3(.72, .92, .95), 1.); }`,
    }));
    top.rotation.x = -Math.PI / 2; top.position.set(0, 0, (FRONT + BACK) / 2);
    const g = new THREE.Group(); g.add(o, top); return g;
  }

  /** The water in front of everything: thicker the deeper it is, but not around the diver's lamp. */
  private front() {
    const m = new THREE.ShaderMaterial({
      uniforms: { uT: this.uT, uLamp: this.uLamp }, transparent: true, depthWrite: false, vertexShader: PASS, fragmentShader: /* glsl */`${DEPTH}
      uniform vec3 uLamp;
      void main() {
        float w = .04 * sin(vP.x * 2.3 + uT * 1.4) + .024 * sin(vP.x * 5.1 - uT * 2.), d = w - vP.y;
        if (d < 0.) discard;
        float lamp = smoothstep(uLamp.z, uLamp.z * .3, distance(vP, uLamp.xy)), a = mix(.14, .84, smoothstep(0., 19., d)) * (1. - .86 * lamp);
        vec3 c = deep(d) * .8; float foam = smoothstep(.05, .012, d);
        gl_FragColor = vec4(mix(c, vec3(.94, 1., .98), foam), max(a, foam * .85));
      }`,
    });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(40, -DEEP + 5), m);
    o.position.set(0, (DEEP - 4) / 2 + 0.5, FRONT); o.renderOrder = 6;
    return o;
  }

  private clam(n: number) {
    const c = new Clam(), p = this.at(n + CLAM / 2);
    c.scale.setScalar(0.36); c.position.set(p.x * 1.12, p.y - 0.1, -0.2); c.rotation.set(0.12, -Math.sign(p.x) * 0.35, 0);
    this.clams.push(c); this.add(c);
  }

  /** Everything that needs pictures: the rocks, the islands, the jetties, the plants and the creatures. */
  async dress() {
    const [sand, rock, palm, coral, crystals, column, chest] = await Promise.all([
      texture('ground/sand.webp', { repeat: true }), texture('ground/rock.webp', { repeat: true }),
      ...['palm', 'coral', 'crystals', 'column', 'chest'].map(k => texture(`props/${k}.webp`)),
    ]);
    const stone = new THREE.MeshStandardMaterial({ map: sand, roughness: 0.95, envMapIntensity: 0.5 });
    stone.onBeforeCompile = s => {
      s.uniforms.uDeep = { value: rock };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvY = (modelMatrix * vec4(position, 1.)).y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vY; uniform sampler2D uDeep;')
        .replace('#include <map_fragment>', 'diffuseColor.rgb *= mix(texture2D(map, vMapUv).rgb, texture2D(uDeep, vMapUv * .8).rgb * 1.5, smoothstep(-6., -11., vY));');
    };
    for (const side of [1, -1] as const) {
      this.add(wall(side, this.half, stone));
      const isle = new THREE.Mesh(chunk(11 + side, 0.06), stone);
      isle.scale.set(2.6, 0.34, 1.2); isle.position.set(side * (this.half + 2.45), 0.02, -0.55);
      this.add(isle);
      CLAMS.forEach((n, i) => {
        const c = this.clams[i].position;
        if (Math.sign(c.x) !== side) return;
        const ledge = new THREE.Mesh(chunk(n, 0.16), stone), reach = this.half + 0.5 - Math.abs(c.x) + 0.42;
        ledge.scale.set(reach / 2 + 0.1, 0.17, 0.55); ledge.position.set(side * (this.half + 0.5 - reach / 2), c.y - 0.27, -0.3);
        this.add(ledge);
      });
      this.jetty(side);
    }
    const card = (map: THREE.Texture, x: number, y: number, z: number, h: number, turn = 0, tint = '#ffffff') => {
      const im = map.image as { width: number; height: number }, m = new THREE.Mesh(new THREE.PlaneGeometry(h * im.width / im.height, h).translate(0, h / 2, 0), new THREE.MeshBasicMaterial({ map, alphaTest: 0.4, color: tint, toneMapped: false, side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.rotation.z = turn; this.add(m); return m;
    };
    const w = this.half;
    card(palm, -w - 0.62, 0.16, -1.1, 1.75, 0.08); card(palm, w + 0.7, 0.16, -1.2, 1.6, -0.1); card(palm, w + 2.2, 0.2, -1.4, 2, 0.05); card(palm, -w - 2.4, 0.2, -1.5, 1.9);
    const grow = (map: THREE.Texture, n: number, side: number, h: number, tint?: string) => card(map, side * (w + 0.12 + 0.1 * hills(n)), TOP - n * STEP, -0.35, h, side * 0.75, tint);
    ([[4, 1, 0.62], [9, -1, 0.72], [16, -1, 0.5], [27, 1, 0.7], [34, -1, 0.6]] as const).forEach(([n, s, h]) => grow(coral, n, s, h, s > 0 ? '#ffffff' : '#ffd0f4'));
    ([[52, 1, 0.6], [58, -1, 0.66], [68, 1, 0.7], [75, -1, 0.62], [84, 1, 0.74], [91, -1, 0.7], [98, 1, 0.8]] as const).forEach(([n, s, h]) => grow(crystals, n, s, h));
    card(column, -w + 0.12, TOP - 50 * STEP, -1.5, 1.5, 0.05, '#9fc4c8'); card(column, w - 0.2, TOP - 47 * STEP, -1.7, 1.6, -0.12, '#9fc4c8'); card(column, w * 0.2, TOP - 56 * STEP, -2.2, 1.5, 0.3, '#7ba6b4');
    card(chest, -w * 0.45, TOP - 107 * STEP, -0.8, 0.8); card(chest, w * 0.5, TOP - 107 * STEP, -1, 0.7);
    for (let n = 10; n <= GOAL; n += 10) this.sign(n);
    const add = async (id: ThingId, x: number, n: number, z: number, scale: number, tint?: string) => {
      const o = (await model(id)).scene; o.scale.setScalar(scale);
      if (tint) o.traverse(k => { const m = (k as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m) { const c = m.clone(); c.color.set(tint); (k as THREE.Mesh).material = c; } });
      this.creatures.push({ o, id, x, y: TOP - n * STEP, z, phase: hash(n) * 7 }); this.add(o);
    };
    await Promise.all([add('turtle', 0, 13, -1.5, 0.85), add('jelly', -w * 0.55, 33, -0.9, 0.62), add('jelly', w * 0.6, 37, -1.3, 0.5, '#ffb4e8'), add('jelly', w * 0.5, 71, -1.1, 0.55, '#b9c4ff'), add('octo', -w * 0.2, 88, -1.7, 1.25), add('crab', w * 0.86, 51.5, -0.25, 0.42)]);
    for (let i = 0; i < 26; i++) {
      const n = 3 + Math.floor(i / 5) * 9 + hash(i) * 4, v = (0.16 + 0.1 * hash(i + 9)) * (Math.floor(i / 5) % 2 ? 1 : -1), s = 0.13 + 0.05 * hash(i + 3);
      const f = this.sprites.put(FISH[Math.floor(i / 5) % 3], 0, 0, s, { z: -1.2 - hash(i + 5) * 0.8, w: Math.sign(v) * s });
      this.school.push({ s: f, y: TOP - n * STEP, v, phase: hash(Math.floor(i / 5)) * 6 + (i % 5) * 0.42 + hash(i) * 0.2 });
    }
  }

  private jetty(side: 1 | -1) {
    const from = this.stand - 0.36, to = this.half + 0.9, plank = wood('#a86a3a', '#6a3a1c', 0.6);
    for (let x = from, i = 0; x < to; x += 0.17, i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.05, 0.92 + 0.05 * hills(i * 1.7)), plank);
      b.position.set(side * (x + 0.08), DECK - 0.025 + 0.006 * hills(i * 2.3), 0); b.rotation.y = 0.02 * hills(i * 3.1); b.receiveShadow = true; this.add(b);
    }
    for (const x of [from + 0.1, from + 0.95, from + 1.8]) for (const z of [-0.38, 0.38]) {
      if (x > to) continue;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 1.3, 10), plank);
      post.position.set(side * x, DECK - 0.62, z); this.add(post);
    }
    const jar = this.jars[side < 0 ? 0 : 1];
    jar.position.set(side * (this.stand + (this.half > 2 ? 0.78 : 0.56)), DECK, 0.12);
    this.add(jar);
  }

  private sign(n: number) {
    const map = paint(256, 160, (g, w, h) => {
      g.translate(w / 2, h / 2); g.rotate(-0.03);
      g.fillStyle = 'rgba(0,20,40,.35)'; rounded(g, -w * 0.43, -h * 0.34 + 6, w * 0.88, h * 0.74, 22); g.fill();
      const q = g.createLinearGradient(0, -60, 0, 60); q.addColorStop(0, '#c98a4e'); q.addColorStop(1, '#8a5227');
      g.fillStyle = q; rounded(g, -w * 0.44, -h * 0.38, w * 0.88, h * 0.74, 22); g.fill();
      g.strokeStyle = '#f7d48a'; g.lineWidth = 7; rounded(g, -w * 0.4, -h * 0.33, w * 0.8, h * 0.64, 16); g.stroke();
      g.fillStyle = '#fff3d2'; g.font = `700 ${h * 0.5}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 0, 0);
    });
    const side = Math.sin(n * Math.PI * 0.15) > 0.01 ? -1 : 1, o = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.31), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
    o.position.set(side * (this.half - 0.2), TOP - n * STEP, 0.05); o.renderOrder = 2;
    this.add(o);
  }

  /** Hangs the golden line at the depth where the game is won. */
  finish(n: number) {
    this.goal.visible = n > 0 && n <= GOAL;
    this.goal.position.y = TOP - n * STEP - 0.12;
    // The sign hangs where the path of pearls does not run.
    const left = this.at(n, at).x > 0; this.goal.scale.x = left ? 1 : -1;
    const m = this.goal.material as THREE.MeshBasicMaterial;
    m.map ??= paint(1024, 174, (g, w, h) => {
      const y = (x: number) => h * (0.12 + 0.36 * Math.sin((x / w) * Math.PI));
      for (let i = 0; i < 14; i++) {
        const x = (w * (i + 0.5)) / 14, a = x - w * 0.028, b = x + w * 0.028;
        if (Math.abs(x - w * 0.34) < w * 0.09) continue;
        g.fillStyle = i % 2 ? '#19b7b2' : '#ffce55'; g.beginPath(); g.moveTo(a, y(a)); g.lineTo(b, y(b)); g.lineTo(x, y(x) + h * 0.34); g.fill();
      }
      g.strokeStyle = '#ffe6a4'; g.lineWidth = 7; g.beginPath(); for (let x = 0; x <= w; x += 16) g.lineTo(x, y(x)); g.stroke();
      g.fillStyle = '#7a1f45'; rounded(g, w * 0.41, h * 0.2, w * 0.18, h * 0.62, 26); g.fill(); g.strokeStyle = '#ffd873'; g.lineWidth = 7; g.stroke();
      g.fillStyle = gold(g, 0, h * 0.25, 0, h * 0.8); g.font = `${h * 0.44}px ${DISPLAY}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(GOAL), w / 2, h * 0.52);
    });
  }

  private place(n: number, on: boolean) {
    const gap = CLAMS.some(c => n > c && n <= c + CLAM);
    this.at(n, at);
    this.pearls.setMatrixAt(n, spot.compose(at, none, size.setScalar(on && n > 0 && !gap ? 0.068 : 0)));
    const old = this.rings[n]; if (old) { this.sprites.drop(old); this.rings[n] = null; }
    if (on && n > 0 && !gap) this.rings[n] = this.sprites.put('bubble', at.x, at.y, 0.23, { z: 0.02, alpha: 0.8 });
  }
  /** All pearls back in their places, all clams closed. */
  reset() { for (let n = 0; n <= GOAL; n++) this.place(n, true); this.pearls.instanceMatrix.needsUpdate = true; for (const c of this.clams) c.open = 0; }
  take(n: number) { this.place(n, false); this.pearls.instanceMatrix.needsUpdate = true; this.bubble(at.x, at.y, 3, 0.1); }

  bubble(x: number, y: number, n = 1, spread = 0.05) {
    for (let i = 0; i < n; i++) {
      if (this.rising.length > 70) return;
      const s = 0.04 + Math.random() * 0.07;
      this.rising.push({ s: this.sprites.put('bubble', x + (Math.random() - 0.5) * spread * 2, y + (Math.random() - 0.5) * spread * 2, s, { z: 0.15 }), v: 0.7 + Math.random() * 0.7 + s * 3, sway: Math.random() * 7 });
    }
  }

  /** The net bursts: its pearls fly off and sink. */
  scatter(from: THREE.Vector3, n: number) {
    for (let i = 0; i < Math.min(50, n); i++) {
      const a = Math.random() * Math.PI * 2, v = 0.9 + Math.random() * 1.5;
      this.flying.push({ p: from.clone(), v: new THREE.Vector3(Math.cos(a) * v, Math.sin(a) * v + 0.5, (Math.random() - 0.5) * 0.8), age: 0, life: 1.6 + Math.random() * 0.7 });
    }
    this.bubble(from.x, from.y, 16, 0.35);
  }

  /** Moves everything on; `eye` is the camera. */
  tick(ms: number, eye: THREE.Vector3) {
    const dt = Math.min(0.1, ms / 1000), t = (this.uT.value += dt), k = (eye.z - FRONT) / (eye.z - this.lamp.z);
    this.uLamp.value.x = eye.x + (this.lamp.x - eye.x) * k; this.uLamp.value.y = eye.y + (this.lamp.y - eye.y) * k;
    for (let i = this.rising.length - 1; i >= 0; i--) {
      const b = this.rising[i]; b.s.y += b.v * dt; b.s.x += Math.sin(t * 5 + b.sway) * dt * 0.12;
      if (b.s.y > -0.03) { this.sprites.drop(b.s); this.rising.splice(i, 1); }
    }
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i]; f.age += dt;
      if (f.age > f.life) { this.flying.splice(i, 1); continue; }
      f.v.multiplyScalar(1 - 1.7 * dt); f.v.y -= 1.1 * dt; f.p.addScaledVector(f.v, dt);
    }
    this.loose.count = Math.min(60, this.flying.length);
    for (let i = 0; i < this.loose.count; i++) { const f = this.flying[i]; this.loose.setMatrixAt(i, spot.compose(f.p, none, size.setScalar(0.06 * Math.min(1, (f.life - f.age) * 3)))); }
    this.loose.instanceMatrix.needsUpdate = true;
    const span = this.half * 2 + 3;
    for (const f of this.school) { const u = (((t * f.v + f.phase * 0.5) % span) + span) % span; f.s.x = u - span / 2; f.s.y = f.y + 0.06 * Math.sin(t * 2 + f.phase * 3); f.s.turn = 0.08 * Math.cos(t * 2 + f.phase * 3); }
    for (const c of this.creatures) {
      const p = t * 0.6 + c.phase, o = c.o;
      if (c.id === 'jelly') { const beat = Math.sin(p * 3); o.position.set(c.x + 0.1 * Math.sin(p * 0.7), c.y + 0.25 * Math.sin(p) + 0.05 * beat, c.z); const s = o.scale.x || 1; o.scale.set(s, s * (1 + 0.0 * beat), s); o.rotation.z = 0.12 * Math.sin(p * 0.8); }
      else if (c.id === 'turtle') { const r = this.half * 0.95, a = p * 0.5; o.position.set(Math.sin(a) * r, c.y + 0.14 * Math.sin(p * 1.7), c.z + 0.5 * Math.cos(a)); o.rotation.set(0, Math.atan2(Math.cos(a), -0.5 * Math.sin(a)), 0.1 * Math.sin(p * 1.7)); }
      else if (c.id === 'crab') { o.position.set(c.x + 0.08 * Math.sin(p * 2.2), c.y, c.z); o.rotation.z = 0.07 * Math.sin(p * 9); }
      else { o.position.set(c.x + 0.14 * Math.sin(p * 0.6), c.y + 0.1 * Math.sin(p), c.z); o.rotation.set(0.1, 0.2 * Math.sin(p * 0.5), 0.06 * Math.sin(p * 0.9)); }
    }
  }
}

/** A lump of rock, round but never smooth. */
function chunk(seed: number, rough: number) {
  const g = new THREE.IcosahedronGeometry(1, 5), p = g.getAttribute('position'), uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + rough * (hills(x * 2.1 + seed, y * 2.1, z * 2.1) + 0.5 * hills(x * 5 + seed, y * 5, z * 5));
    p.setXYZ(i, x * k, y * k, z * k); uv[i * 2] = x * 0.6 + seed * 0.37; uv[i * 2 + 1] = (y * 0.4 + z * 0.35) * 0.8;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.computeVertexNormals();
  return g;
}

/** The rock on one side of the shaft, from the island on top to the bottom of the sea. */
function wall(side: 1 | -1, half: number, stone: THREE.Material) {
  const across: [number, number][] = [[0.9, -3.15], [0.4, -2.6], [0.12, -2], [0, -1.4], [0, -0.85], [0.06, -0.35], [0.2, 0.1], [0.46, 0.45], [0.85, 0.7], [1.4, 0.86], [2.2, 0.94], [3.4, 0.9], [5, 0.8], [9, 0.6]];
  const rows = Math.ceil((0.12 - DEEP) / 0.16), n = across.length, p = new Float32Array((rows + 1) * n * 3), uv = new Float32Array((rows + 1) * n * 2), index: number[] = [], seed = side * 31;
  for (let r = 0; r <= rows; r++) {
    const y = 0.12 - r * 0.16, edge = half + 0.05 + 0.24 * hills(y * 0.75 + seed) + 0.1 * hills(y * 2.2 + seed);
    across.forEach(([out, z], c) => {
      const b = 0.2 * hills(out * 1.3 + seed, y * 1.5, z * 1.5) + 0.08 * hills(out * 3.4 + seed, y * 3.9, z * 3.9), i = r * n + c;
      p.set([side * (edge + out - b * 0.8), y + b * 0.3, z + b], i * 3); uv.set([(out + z * 0.8) * 0.36 * side, y * 0.36], i * 2);
      if (r < rows && c < n - 1) { const q = i + n; if (side > 0) index.push(i, q, i + 1, i + 1, q, q + 1); else index.push(i, i + 1, q, i + 1, q + 1, q); }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  return new THREE.Mesh(g, stone);
}

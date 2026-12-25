/** The lagoon at night: four pavilions on their own islands, with the crew waving from the piers. */
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { easeInOut, easeOut, Scope } from '../engine/clock';
import { model, type CharacterId, type ThingId } from '../engine/assets';
import type { Stage, View } from '../engine/stage';
import { Actor } from '../kit/actor';
import { darkGold, ellipse, goldMetal, lacquer, matte, sheet, sweep, wood } from '../kit/shapes';
import { paint } from '../kit/paint';
import type { RoomKey } from '../games/registry';
import { profile } from '../state/save';

const v = new THREE.Vector3();

interface Island { group: THREE.Group; actor: Actor | null; who: CharacterId; at: THREE.Vector3 }

/** The pavilions stand in a row along the shore; the camera travels sideways past them. */
const PLACES: Record<RoomKey, { model: ThingId; who: CharacterId; x: number; z: number; turn: number; glow: string; size: number }> = {
  casino: { model: 'casino', who: 'ollie', x: -4.35, z: 0, turn: 0.2, glow: '#ffb45e', size: 1.85 },
  cards: { model: 'cards', who: 'coral', x: -1.45, z: -0.35, turn: -0.16, glow: '#7dffc0', size: 1.85 },
  boards: { model: 'boards', who: 'moe', x: 1.45, z: -0.1, turn: 0.16, glow: '#ff9d7a', size: 1.8 },
  arcade: { model: 'arcade', who: 'zip', x: 4.35, z: -0.3, turn: -0.2, glow: '#6fd2ff', size: 1.85 },
};
/** Where the horizon and the moon are in the painting, as parts of its size. */
const HORIZON = 0.664, MOON_X = 0.605;

export class HallScene {
  readonly islands = {} as Record<RoomKey, Island>;
  readonly scope = new Scope();
  private readonly moon = new THREE.Vector2(0.1, -1);
  private room: RoomKey = 'casino';
  ready = false;

  constructor(private readonly stage: Stage) {}

  async build(progress?: (k: number) => void) {
    const { stage, scope } = this, world = stage.world;
    this.scope.onEnd(stage.onDraw(() => this.sky()));
    let done = 0;
    const step = () => progress?.(++done / 9);
    this.makeWater(world);
    step();
    await Promise.all((Object.keys(PLACES) as RoomKey[]).map(async key => {
      const p = PLACES[key], g = new THREE.Group();
      g.position.set(p.x, 0, p.z);
      g.rotation.y = p.turn;
      world.add(g);
      this.islands[key] = { group: g, actor: null, who: p.who, at: new THREE.Vector3(p.x, 0, p.z) };
      island(g, key, p.glow);
      g.position.y = -2.4;
      const m = await model(p.model);
      if (scope.ended) return;
      const b = new THREE.Box3().setFromObject(m.scene), low = b.min.y;
      m.scene.scale.setScalar(p.size);
      m.scene.position.set(0, 0.13 - low * p.size, -0.22);
      g.add(m.scene);
      step();
      const a = await Actor.make(scope, p.who);
      if (scope.ended) return;
      a.scale.setScalar(0.6);
      a.position.set(key === 'boards' ? 0.78 : 0.68, 0.13, 0.7);
      a.rotation.y = -0.12 - p.turn * 0.7;
      g.add(a);
      this.islands[key].actor = a;
      step();
      // Each island rises out of the water as soon as it is here.
      scope.run(async () => {
        if (key === this.room) a.play('wave', { speed: 1.25, times: 2 });
        await scope.tween(1500, k => { g.position.y = -2.4 * (1 - k); }, easeOut);
      });
    }));
    this.lanterns(world);
    this.ready = true;
  }

  private makeWater(world: THREE.Group) {
    const size = profile.settings.lite ? 256 : 640;
    const w = new Reflector(new THREE.PlaneGeometry(30, 17), {
      textureWidth: size, textureHeight: size, clipBias: 0.001, multisample: 0,
      shader: {
        name: 'Lagoon',
        uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, moon: { value: null } },
        vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
          void main(){ vUv = textureMatrix * vec4(position,1.0); vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `uniform sampler2D tDiffuse; uniform float time; uniform vec2 moon; varying vec4 vUv; varying vec3 vW;
          float h(vec2 p){ return fract(sin(dot(p, vec2(41.3,289.1))) * 43758.5453); }
          float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
          void main(){
            vec2 p = vW.xz; float t = time;
            vec2 q = vec2(p.x*2.2, p.y*5.0);
            float a = n(q + vec2(t*.22, t*.5)), b = n(q*2.3 - vec2(t*.33, -t*.42));
            vec2 r = vec2(a - .5, b - .5);
            float near = smoothstep(-6., 4., p.y);
            vec4 uv = vUv; uv.x += (r.x * .03 + (n(q*4.1) - .5) * .016) * uv.w * (.5 + near); uv.y += r.y * .05 * uv.w * (.5 + near);
            vec4 m = texture2DProj(tDiffuse, uv);
            vec3 V = normalize(cameraPosition - vW);
            float fres = .34 + .66 * pow(1. - max(V.y, 0.), 3.);
            vec3 deep = mix(vec3(.012,.035,.105), vec3(.022,.05,.15), a);
            vec3 sky = mix(vec3(.05,.05,.17), vec3(.36,.17,.22), smoothstep(-1.5, -7., p.y));
            vec3 c = mix(deep, sky, fres * .5);
            c = mix(c, m.rgb, clamp(m.a, 0., 1.) * fres * .92);
            // The moon's path: broken pieces of light on the line from the eye to the moon.
            vec2 d = normalize(p - cameraPosition.xz);
            float path = exp(-pow((d.x * moon.y - d.y * moon.x) / .075, 2.));
            float g = smoothstep(.62, .82, n(vec2(p.x*5.5 + t*.25, p.y*15. - t*.9)));
            c += vec3(1., .86, .58) * path * g * .85 * (1. - clamp(m.a, 0., 1.));
            c += vec3(.35,.5,.9) * smoothstep(.8, .95, n(q*vec2(1.7,2.6) + vec2(t*.3, -t*.6))) * .12 * near;
            float edge = smoothstep(-9., -3.4, p.y);
            gl_FragColor = vec4(c, edge * .95);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      },
    });
    w.rotation.x = -Math.PI / 2;
    const m = w.material as THREE.ShaderMaterial;
    m.transparent = true;
    m.depthWrite = false;
    m.uniforms.moon.value = this.moon;
    w.renderOrder = -1;
    w.position.z = -0.6;
    world.add(w);
    this.scope.frame((_, now) => { m.uniforms.time.value = now / 1000; }, true);
    this.scope.onEnd(() => w.dispose());
  }

  /** Paper lanterns that drift on the water. */
  private lanterns(world: THREE.Group) {
    const glow = glowTexture(), list: { g: THREE.Group; x: number; z: number; s: number }[] = [];
    const body = new THREE.CylinderGeometry(0.05, 0.062, 0.12, 6), mat = new THREE.MeshBasicMaterial({ color: '#ffcf86', toneMapped: false });
    const spots: [number, number][] = [[-2.9, 0.95], [0.05, 0.85], [2.9, 0.95], [-5.75, 0.9], [5.8, 0.8], [-5.1, -2.6], [-2.6, -2.9], [0.4, -2.5], [3.4, -3.1], [5.4, -2.3], [-3.6, -3.6], [1.9, -3.9]];
    spots.forEach(([x, z], i) => {
      const g = new THREE.Group(), m = new THREE.Mesh(body, mat);
      m.position.y = 0.07;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: '#ffae52', blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.75, toneMapped: false }));
      s.scale.setScalar(0.72);
      s.position.y = 0.09;
      g.add(m, s);
      g.position.set(x, 0, z);
      g.scale.setScalar(i > 4 ? 0.85 : 1);
      world.add(g);
      list.push({ g, x, z, s: i * 1.7 });
    });
    this.scope.frame((_, now) => {
      const t = now / 1000;
      for (const l of list) { l.g.position.set(l.x + Math.sin(t * 0.23 + l.s) * 0.12, Math.sin(t * 1.3 + l.s) * 0.012, l.z + Math.cos(t * 0.19 + l.s) * 0.1); l.g.rotation.z = Math.sin(t * 1.1 + l.s) * 0.06; }
    }, true);
  }

  /** Glides to a pavilion, and its host waves. */
  focus(room: RoomKey, ms = 1100) {
    this.room = room;
    const i = this.islands[room], p = PLACES[room], wide = this.stage.safe.w > this.stage.safe.h * 1.05;
    const look: View = {
      pitch: 8, fov: 34, align: 0.7, pad: 0.012,
      see: [[p.x - 1.12, 0, p.z + 0.9], [p.x + 1.12, 0, p.z + 0.9], [p.x, wide ? 1.72 : 1.95, p.z], [p.x, -0.12, p.z + 1.3]],
    };
    this.stage.shadowBox(1.9, p.x, p.z);
    this.stage.view(look, ms, easeInOut);
    if (ms > 0) i?.actor?.play('wave', { speed: 1.35 });
  }

  /** Lines the painted sky up with the 3D water, whatever the camera does. */
  private sky() {
    const { stage } = this, c = stage.camera, { x, w } = stage.safe;
    v.set(0, 0, -1).applyQuaternion(c.quaternion);
    v.y = 0;
    v.normalize().multiplyScalar(1000).add(c.position);
    v.y = c.position.y;
    const line = stage.project(v).y, size = Math.max(w, line / HORIZON) * 1.02, left = x + (w - size) / 2;
    const s = document.getElementById('backdrop')!.style;
    s.setProperty('--sky-w', `${size.toFixed(1)}px`);
    s.setProperty('--sky-x', `${left.toFixed(1)}px`);
    s.setProperty('--sky-y', `${(line - size * HORIZON).toFixed(1)}px`);
    stage.at(left + size * MOON_X, line, 1000, v).sub(c.position);
    this.moon.set(v.x, v.z).normalize();
  }

  greet() { this.islands[this.room]?.actor?.play('wave', { speed: 1.3 }); }

  /** Which pavilion is under a point of the screen. */
  hit(x: number, y: number): RoomKey | null {
    const ray = this.stage.ray(x, y);
    let best: RoomKey | null = null, near = Infinity;
    for (const [k, i] of Object.entries(this.islands) as [RoomKey, Island][]) {
      const h = ray.intersectObject(i.group, true)[0];
      if (h && h.distance < near) { near = h.distance; best = k; }
    }
    return best;
  }

  end() { this.scope.end(); }
}

let glowTex: THREE.CanvasTexture | null = null;
export const glowTexture = () => (glowTex ??= paint(128, 128, g => {
  const q = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.22, 'rgba(255,255,255,.5)'); q.addColorStop(0.55, 'rgba(255,255,255,.13)'); q.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = q; g.fillRect(0, 0, 128, 128);
}, { keep: true }));

/** A round pier with a gold rim, light at the water line, palms and lamps. */
function island(g: THREE.Group, key: RoomKey, glow: string) {
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, y = 0, cast = false) => { const x = new THREE.Mesh(geo, m); x.position.y = y; x.castShadow = cast; x.receiveShadow = true; g.add(x); return x; };
  const outer = ellipse(1.14, 1.06, 56), inner = ellipse(0.98, 0.9, 56);
  add(sheet(outer), wood('#7a4a30', '#3d2216', 0.6), 0.07);
  add(sweep(outer, [[0, 0.07], [0.02, 0.062], [0.024, 0], [0.02, -0.12]]), lacquer('#1b1f45', 0.5));
  add(sweep(outer, [[-0.02, 0.071], [-0.014, 0.084], [0.014, 0.084], [0.026, 0.068]]), goldMetal());
  add(sheet(inner), tiles(key), 0.13);
  add(sweep(inner, [[0, 0.13], [0.014, 0.126], [0.018, 0.07]]), lacquer('#f1e3c6', 0.5));
  // Light under the edge of the pier.
  const ring = add(sweep(outer, [[0.026, 0.02], [0.03, 0.012], [0.026, 0.002]]), new THREE.MeshBasicMaterial({ color: new THREE.Color(glow).multiplyScalar(1.5), toneMapped: false }));
  ring.castShadow = false;
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4), new THREE.MeshBasicMaterial({ map: glowTexture(), color: glow, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.004;
  g.add(halo);
  for (const [x, z, h, lean] of [[-0.9, 0.12, 1.02, 0.5], [0.86, -0.42, 1.12, -0.42]] as const) palm(g, x, z, h, lean);
  for (const x of [-0.5, 0.18]) lamp(g, x, 0.82, glow);
}

const floors = new Map<string, THREE.Material>();
function tiles(key: RoomKey) {
  let m = floors.get(key);
  if (!m) {
    const [a, b] = { casino: ['#5e1b34', '#7c2744'], cards: ['#14513c', '#1d6b4e'], boards: ['#8a5a4b', '#a06c58'], arcade: ['#2a2170', '#392e92'] }[key];
    m = new THREE.MeshStandardMaterial({
      roughness: 0.42, map: paint(256, 256, g => {
        g.fillStyle = a; g.fillRect(0, 0, 256, 256);
        g.fillStyle = b;
        for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) g.fillRect(x * 32, y * 32, 32, 32);
        g.strokeStyle = 'rgba(240,200,110,.55)'; g.lineWidth = 3;
        for (const r of [40, 64, 112]) { g.beginPath(); g.arc(128, 128, r, 0, 6.29); g.stroke(); }
      }, { keep: true }),
    });
    m.userData.shared = true;
    (m as THREE.MeshStandardMaterial).map!.userData.shared = true;
    floors.set(key, m);
  }
  return m;
}

function lamp(g: THREE.Group, x: number, z: number, glow: string) {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.016, 0.42, 8), darkGold());
  post.position.set(x, 0.34, z);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 10), new THREE.MeshBasicMaterial({ color: '#fff0cc', toneMapped: false }));
  bulb.position.set(x, 0.575, z);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: glow, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85, toneMapped: false }));
  s.position.copy(bulb.position);
  s.scale.setScalar(0.46);
  post.castShadow = true;
  g.add(post, bulb, s);
}

let leaf: THREE.BufferGeometry | null = null;
/** One palm leaf: a long arched blade, folded along its middle. */
function leafShape() {
  if (leaf) return leaf;
  const pos: number[] = [], idx: number[] = [], N = 9;
  for (let i = 0; i <= N; i++) {
    const k = i / N, x = k * 0.62, y = 0.2 * Math.sin(k * 2.3) - 0.34 * k * k, w = 0.075 * Math.sin(Math.PI * Math.min(1, k * 0.93 + 0.07)) ** 0.7;
    pos.push(x, y - w * 0.55, -w, x, y, 0, x, y - w * 0.55, w);
    if (i < N) { const a = i * 3; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4); }
  }
  leaf = new THREE.BufferGeometry();
  leaf.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  leaf.setIndex(idx);
  leaf.computeVertexNormals();
  leaf.userData.shared = true;
  return leaf;
}

function palm(g: THREE.Group, x: number, z: number, h: number, lean: number) {
  const tree = new THREE.Group();
  tree.position.set(x, 0.07, z);
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(), new THREE.Vector3(-lean * 0.08, h * 0.55, 0), new THREE.Vector3(-lean * 0.42, h, 0.02));
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.026, 7), matte('#7d5b45'));
  trunk.castShadow = true;
  tree.add(trunk);
  const green = new THREE.MeshStandardMaterial({ color: '#2f8f62', roughness: 0.6, side: THREE.DoubleSide });
  for (let i = 0; i < 9; i++) {
    const l = new THREE.Mesh(leafShape(), green);
    l.position.copy(curve.getPoint(1));
    l.rotation.set(0, (i / 9) * Math.PI * 2 + lean, 0);
    l.rotation.z = 0.1 * ((i % 3) - 1);
    l.scale.setScalar(0.82 + (i % 2) * 0.16);
    l.castShadow = true;
    tree.add(l);
  }
  g.add(tree);
}

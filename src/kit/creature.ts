/** Small swimmers and walkers without a skeleton: their own colour, and arms, fins or legs that move in the shader. */
import * as THREE from 'three';
import { model, type ThingId } from '../engine/assets';

/** How a body moves by itself; x to the side, y up, z where it looks. */
const MOVES = {
  puffer: 'transformed.x += sin(uTime * 9. + position.z * 6.) * .16 * pow(max(0., -position.z), 1.4) * uLife; transformed.y += sin(uTime * 5. + position.x * 8.) * .012;',
  jelly: 'float low = max(0., .08 - position.y); transformed.xz *= 1. + .09 * sin(uTime * 3.4 + position.y * 5.) * uLife; transformed.x += sin(uTime * 3.1 + position.y * 11.) * low * .3 * uLife; transformed.z += cos(uTime * 2.7 + position.y * 10.) * low * .26 * uLife;',
  crab: 'float leg = smoothstep(.02, -.2, position.y) * step(.12, abs(position.x)); transformed.y += max(0., sin(uTime * 15. + position.x * 11. + position.z * 9.)) * .07 * leg * uLife;',
  octo: 'float low = max(0., .02 - position.y); transformed.x += sin(uTime * 2.6 + position.z * 9. + position.x * 4.) * low * .34 * uLife; transformed.y += sin(uTime * 3.2 + position.x * 9.) * low * .2 * uLife;',
  bot: 'transformed.y += abs(sin(uTime * 8.)) * .015 * uLife;',
  turtle: 'float fin = smoothstep(.2, .46, abs(position.x)), beat = sin(uTime * 7.); transformed.y += fin * beat * .15 * uLife; transformed.z -= fin * abs(beat) * .08 * uLife;',
} as const;
type Kind = keyof typeof MOVES;

export class Creature extends THREE.Group {
  readonly body: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly u = { uTime: { value: Math.random() * 9 }, uLife: { value: 1 }, uHue: { value: 0 }, uFlash: { value: 0 } };

  private constructor(geo: THREE.BufferGeometry, src: THREE.MeshStandardMaterial, readonly kind: Kind) {
    super();
    const m = src.clone(); m.userData = {};
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uLife;').replace('#include <begin_vertex>', `#include <begin_vertex>\n{ ${MOVES[kind]} }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHue; uniform float uFlash;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          { vec3 k = vec3(.57735); float c = cos(uHue), n = sin(uHue); vec3 q = diffuseColor.rgb; diffuseColor.rgb = max(vec3(0.), q * c + cross(k, q) * n + k * dot(k, q) * (1. - c)); }`)
        .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(1., .96, .86), uFlash);\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => `creature-${kind}`;
    this.body = new THREE.Mesh(geo, m); this.body.castShadow = true; this.add(this.body);
  }
  /** `size` is the largest measure of the body; its middle lies at the group's place. */
  static async make(kind: Kind, size: number): Promise<Creature> {
    const { scene } = await model(kind as ThingId); let mesh!: THREE.Mesh; scene.updateMatrixWorld(true); scene.traverse(o => { if ((o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
    const c = new Creature(mesh.geometry, mesh.material as THREE.MeshStandardMaterial, kind);
    mesh.matrixWorld.decompose(c.body.position, c.body.quaternion, c.body.scale); c.body.userData.shared = true;
    c.scale.setScalar(size / 0.95); return c;
  }
  /** Turns all its colours round the colour wheel (0 to 1). */
  hue(k: number) { this.u.uHue.value = k * Math.PI * 2; return this; }
  /** Paints it over with a colour. */
  tint(color: string, shine = 0.25) { const m = this.body.material; m.color.set(color); m.emissive.set(color); m.emissiveIntensity = shine; m.emissiveMap = m.map; return this; }
  /** Lets its own colours shine by themselves, so it stands out. */
  shine(k: number) { const m = this.body.material; m.emissiveMap = m.map; m.emissive.set('#ffffff'); m.emissiveIntensity = k; return this; }
  /** White light over the whole body, 0 to 1. */
  flash(k: number) { this.u.uFlash.value = k; }
  tick(dt: number, life = 1) { this.u.uTime.value += dt * (0.4 + 0.6 * life); this.u.uLife.value = life; }
}

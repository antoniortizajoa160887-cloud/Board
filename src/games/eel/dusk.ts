/** Night on the sea floor: everything is dim and blue until a light comes near. */
import * as THREE from 'three';

/** Lights that move along with the eel, lights of the lamps, and flashes. */
export const POOLS = 20;
export const night = {
  uTime: { value: 0 }, /** How bright the whole reef is, 0 to 1. */ uDay: { value: 0.1 }, uDark: { value: new THREE.Color('#16305f') },
  /** x, z, how far it reaches, how strong. */ uPool: { value: Array.from({ length: POOLS }, () => new THREE.Vector4(0, 0, 1, 0)) }, uHue: { value: Array.from({ length: POOLS }, () => new THREE.Color('#fff')) },
};
export function pool(i: number, x: number, z: number, r: number, k: number, color?: THREE.Color) { night.uPool.value[i].set(x, z, r, k); if (color) night.uHue.value[i].copy(color); }

/** `sway`: how far the tops of soft things move with the water. */
export function dusk<T extends THREE.MeshStandardMaterial>(m: T, { sway = 0, floor = false } = {}): T {
  const before = m.onBeforeCompile, was = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r); Object.assign(s.uniforms, night);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSea; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${sway ? `{ vec3 at = vec3(0.);
          #ifdef USE_INSTANCING
            at = instanceMatrix[3].xyz;
          #endif
          float k = max(0., transformed.y) * ${sway.toFixed(2)}; transformed.x += sin(uTime * 1.3 + at.x * .9 + at.z * .5 + transformed.y * 1.4) * k; transformed.z += cos(uTime * 1.1 + at.z * .8 + transformed.y) * k * .7; }` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 q = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          q = instanceMatrix * q;
        #endif
        vSea = (modelMatrix * q).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vSea; uniform float uTime, uDay; uniform vec3 uDark; uniform vec4 uPool[${POOLS}]; uniform vec3 uHue[${POOLS}];
        float net(vec2 p, float t) {
          // Bright lines of light where the waves above gather it.
          vec2 q = p; float a = 0.; for (int i = 0; i < 3; i++) { q += vec2(sin(q.y * 1.7 + t + float(i) * 1.9), cos(q.x * 1.6 - t * .8 + float(i) * 2.3)) * .42; a += abs(sin(q.x * 1.45 + q.y * 1.15)); }
          return pow(clamp(1.25 - a * .62, 0., 1.), 3.);
        }`)
      .replace('#include <opaque_fragment>', `{
          float sum = 0.; vec3 hue = vec3(0.);
          for (int i = 0; i < ${POOLS}; i++) { vec2 d = vSea.xz - uPool[i].xy; float k = uPool[i].w * exp(-dot(d, d) / (uPool[i].z * uPool[i].z)); sum += k; hue += uHue[i] * k; }
          // Lights that overlap grow softer, so that a coiled eel does not burn a hole into the picture.
          float near = 1. - exp(-sum), lit = min(1., uDay + near * .86); hue *= near / max(sum, .001);
          float grey = dot(outgoingLight, vec3(.3, .5, .2));
          vec3 dim = mix(vec3(grey), outgoingLight, .42) * uDark * 1.25;
          ${floor ? 'outgoingLight *= .74 + net(vSea.xz * .62, uTime * .7) * .7 * lit;' : ''}
          outgoingLight = mix(dim, outgoingLight * mix(vec3(1.), hue / max(near, .001), near * .45), lit) + outgoingLight * hue * ${floor ? '.2' : '.34'};
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `dusk-${sway}-${floor}-${was}`;
  return m;
}

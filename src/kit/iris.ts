/** The dark ring that closes round the hero when one place ends and opens again in the next. */
import * as THREE from 'three';
import type { Stage } from '../engine/stage';

export class Iris extends THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  /** 0 = open, 1 = shut. */
  shut = 0;
  private readonly spot = new THREE.Vector3();
  constructor(color = '#070b26') {
    super(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, uniforms: { uAt: { value: new THREE.Vector2() }, uR: { value: 9 }, uA: { value: 1 }, uInk: { value: new THREE.Color(color).convertLinearToSRGB() } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'varying vec2 vP; uniform vec2 uAt; uniform float uR, uA; uniform vec3 uInk; void main() { vec2 d = (vP - uAt) * vec2(uA, 1.); float r = length(d); vec3 c = mix(vec3(1., .82, .42), uInk, smoothstep(.0, .035, r - uR)); gl_FragColor = vec4(c, smoothstep(-.006, .006, r - uR)); }',
    }));
    this.frustumCulled = false; this.renderOrder = 99; this.visible = false;
  }
  /** Call after the camera has its place for this picture. */
  at(stage: Stage, x: number, y: number, z = 0) {
    this.visible = this.shut > 0; if (!this.visible) return;
    const u = this.material.uniforms, p = this.spot.set(x, y, z).project(stage.camera);
    u.uAt.value.set(p.x, p.y); u.uA.value = stage.width / stage.height; u.uR.value = this.shut >= 1 ? -1 : (1 - this.shut) ** 1.6 * 2.6;
  }
}

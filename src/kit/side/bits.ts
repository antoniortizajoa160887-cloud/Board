/** Splinters of what breaks, and the light of a world. */
import * as THREE from 'three';
import type { Stage } from '../../engine/stage';
import { Swarm } from '../swarm';
import type { WorldLook } from './look';

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; a: number; b: number; t: number; s: number }

export class Splinters extends Swarm {
  private readonly list: Bit[] = [];
  constructor(geo: THREE.BufferGeometry = new THREE.BoxGeometry(0.42, 0.13, 0.16), private readonly skin = new THREE.MeshStandardMaterial({ color: '#b9783f', roughness: 0.6 })) { super(geo, skin, 60); this.castShadow = true; }
  dye(color: string) { this.skin.color.set(color); }
  /** `push` = how fast the one who broke it was going. */
  split(x: number, y: number, push = 0, n = 9, size = 1) {
    for (let i = 0; i < n && this.list.length < 58; i++) { const a = Math.random() * 6.3; this.list.push({ x: x + Math.cos(a) * 0.3, y: y + Math.sin(a) * 0.3, z: Math.random() * 0.8 - 0.2, vx: Math.cos(a) * 3 + push * 0.3, vy: 3.5 + Math.random() * 4, vz: Math.random() * 3 - 0.6, a, b: Math.random() * 6, t: 0, s: size * (0.7 + Math.random() * 0.7) }); }
  }
  sweep() { this.list.length = 0; }
  tick(dt: number) {
    const { list } = this; this.begin();
    for (let i = list.length - 1; i >= 0; i--) { const c = list[i]; c.t += dt; if (c.t > 1.1) { list.splice(i, 1); continue; } c.vy -= 24 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.a += dt * 9; c.b += dt * 7; this.put(0, c.x, c.y, c.z, { s: c.s * Math.min(1, (1.1 - c.t) * 4), rx: c.b, rz: c.a }); }
    this.done();
  }
}

/** Sun (or moon), the light from behind, and what sky and ground send back. */
export function sunlight(stage: Stage, { sun }: WorldLook) {
  stage.keyFrom.set(...sun.from); stage.key.color.set(sun.color); stage.key.intensity = sun.power; stage.rim.color.set(sun.rim); stage.rim.intensity = sun.back; stage.rim.position.set(4, 6, -7);
  stage.fill.color.set(sun.sky); stage.fill.groundColor.set(sun.under); stage.fill.intensity = sun.fill;
}

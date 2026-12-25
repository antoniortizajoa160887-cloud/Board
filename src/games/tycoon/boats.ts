/** The players' boats: a little hull in their colour with their face on the sail. The bow points to +x. */
import * as THREE from 'three';
import type { CharacterId } from '../../engine/assets';
import { easeInOut, linear, type Scope } from '../../engine/clock';
import { Forge } from '../../kit/forge';
import { gold, paint } from '../../kit/paint';
import type { P2 } from '../../kit/shapes';
import { TEAM } from '../race/lagoon';

const hullPath = (l: number, b: number): P2[] => {
  const s = new THREE.Shape(), h = l / 2, w = b / 2; s.moveTo(-h, -w * 0.72); s.quadraticCurveTo(-h * 0.3, -w * 1.18, h * 0.3, -w * 0.86); s.quadraticCurveTo(h * 0.8, -w * 0.5, h, 0); s.quadraticCurveTo(h * 0.8, w * 0.5, h * 0.3, w * 0.86); s.quadraticCurveTo(-h * 0.3, w * 1.18, -h, w * 0.72); s.lineTo(-h, -w * 0.72);
  return s.getPoints(8).slice(0, -1).map(p => [p.x, p.y]);
};
const tone = (c: string, k: number) => `#${new THREE.Color(c).multiplyScalar(k).getHexString()}`;

export class Boat extends THREE.Group {
  private readonly hull = new THREE.Group();
  private readonly sail = new THREE.Group();
  private readonly beat = Math.random() * 7;
  private yaw = 0;
  constructor(readonly who: CharacterId, face: HTMLImageElement, tilt: number) {
    super();
    const color = TEAM[who], f = new Forge();
    f.slab(hullPath(0.32, 0.14), 0.07, tone(color, 0.55), -0.035, 0.01).slab(hullPath(0.36, 0.17), 0.014, '#ffe2a0', 0.032, 0.004, { glow: 0.15 }).slab(hullPath(0.38, 0.19), 0.036, color, 0.048, 0.01).slab(hullPath(0.29, 0.11), 0.01, '#f3dcb2', 0.081)
      .box(0.045, 0.02, 0.11, tone(color, 0.7), -0.085, 0.088, 0, 0.006).box(0.03, 0.016, 0.075, tone(color, 0.7), 0.085, 0.088, 0, 0.005);
    this.hull.add(f.mesh());
    const m = new Forge(); m.rod(0.008, 0.011, 0.36, '#6e4426', 0, 0.06, -0.012).ball(0.016, '#ffd98a', 0, 0.43, -0.012, { glow: 0.7 }).pipe(0.007, 0.3, '#8a5a34', 0, 0.397, -0.006);
    const cloth = new THREE.PlaneGeometry(0.29, 0.285, 8, 8), at = cloth.getAttribute('position'); for (let i = 0; i < at.count; i++) { const x = at.getX(i) / 0.145, y = at.getY(i) / 0.1425; at.setZ(i, 0.035 * (1 - x * x) * (1 - y * y * 0.5)); } cloth.computeVertexNormals();
    const flag = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ map: this.cloth(face, color), roughness: 0.75, side: THREE.DoubleSide, alphaTest: 0.5, emissive: '#ffffff', emissiveIntensity: 0.12 })); (flag.material as THREE.MeshStandardMaterial).emissiveMap = (flag.material as THREE.MeshStandardMaterial).map;
    flag.position.set(0, 0.252, 0.004); flag.castShadow = true; this.sail.add(m.mesh(), flag); this.sail.rotation.x = -tilt * 0.42; this.add(this.hull, this.sail);
  }
  private cloth(face: HTMLImageElement, color: string) {
    return paint(192, 190, (g, w, h) => {
      g.beginPath(); g.moveTo(8, 6); g.quadraticCurveTo(w / 2, 0, w - 8, 6); g.quadraticCurveTo(w + 2, h / 2, w - 4, h - 6); g.quadraticCurveTo(w / 2, h + 2, 4, h - 6); g.quadraticCurveTo(-2, h / 2, 8, 6); g.closePath(); g.save(); g.clip();
      const q = g.createRadialGradient(w / 2, h * 0.42, 10, w / 2, h / 2, w * 0.72); q.addColorStop(0, '#fffaf0'); q.addColorStop(1, '#ecd3ac'); g.fillStyle = q; g.fillRect(0, 0, w, h);
      g.fillStyle = color; g.fillRect(0, h - 30, w, 30); g.fillRect(0, 0, w, 16); g.drawImage(face, 14, 10, w - 28, w - 28); g.restore(); g.lineWidth = 5; g.strokeStyle = gold(g, 0, 0, w, h); g.stroke();
    });
  }
  /** Turns the bow; the shorter way round. */
  head(dx: number, dz: number) { if (dx || dz) this.hull.rotation.y = this.yaw = Math.atan2(-dz, dx); }
  private aim(dx: number, dz: number) { let a = Math.atan2(-dz, dx); while (a - this.yaw > Math.PI) a -= Math.PI * 2; while (a - this.yaw < -Math.PI) a += Math.PI * 2; return a; }
  /** Sails along points on the water. */
  async sailTo(scope: Scope, way: P2[], each: number, step?: (k: number) => void) {
    for (let k = 0; k < way.length; k++) {
      const [x, z] = way[k], fx = this.position.x, fz = this.position.z, from = this.yaw, to = this.aim(x - fx, z - fz), last = k === way.length - 1; step?.(k);
      await scope.tween(last ? each * 1.35 : each, t => { this.position.x = fx + (x - fx) * t; this.position.z = fz + (z - fz) * t; this.hull.rotation.y = from + (to - from) * Math.min(1, t * 2.4); this.hull.rotation.x = Math.sin(t * Math.PI) * 0.12 * (k % 2 ? 1 : -1); }, last ? easeInOut : linear); this.yaw = to;
    }
  }
  /** Jumps through the air, for the whirlpool and other surprises. */
  async hop(scope: Scope, x: number, z: number, ms = 800) { const fx = this.position.x, fz = this.position.z, from = this.yaw; await scope.tween(ms, t => { this.position.set(fx + (x - fx) * t, Math.sin(t * Math.PI) * 0.9, fz + (z - fz) * t); this.hull.rotation.y = from + t * Math.PI * 4; }, easeInOut); this.position.y = 0; this.hull.rotation.y = from; }
  flow(now: number) { const t = now * 0.0016 + this.beat; this.hull.position.y = this.sail.position.y = Math.sin(t) * 0.007 + 0.004; this.sail.rotation.z = Math.sin(t * 0.8) * 0.035; }
}

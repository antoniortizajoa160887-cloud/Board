/** A small raft of logs, tied with rope: dice are thrown on it. */
import * as THREE from 'three';
import { box, sweep, wood } from './shapes';

/** The grain of a log runs along it. */
const along = (g: THREE.BufferGeometry) => { const uv = g.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 0.7, uv.getX(i) * 0.8); return g; };

/** Its top is at y = 0, `w` wide and `d` deep. */
export function raft(w: number, d: number): THREE.Group {
  const g = new THREE.Group(), n = Math.round(w / 0.3), log = w / n, rope = new THREE.MeshStandardMaterial({ color: '#d8b67c', roughness: 0.88 });
  const put = (o: THREE.Mesh) => { o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  for (let i = 0; i < n; i++) {
    const b = put(new THREE.Mesh(along(new THREE.CylinderGeometry(0.105, 0.105, d + (i % 2 ? 0.05 : -0.02), 14, 1)), wood(i % 3 ? '#9a6a3c' : '#87572f', '#4a2a14', 0.6)));
    b.rotation.x = Math.PI / 2; b.scale.x = (log / 0.21) * 1.02; b.position.set((i - (n - 1) / 2) * log, -0.105, 0);
  }
  for (const z of [-0.39, 0.39]) { const band = put(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, w, 8), rope)); band.castShadow = false; band.rotation.z = Math.PI / 2; band.position.set(0, 0.004, z * d); }
  put(new THREE.Mesh(sweep(box(w + 0.02, d + 0.02, 0.12, 5), [[-0.02, 0], [0, 0.05], [0.035, 0.06], [0.05, 0.02], [0.04, -0.06]]), rope));
  return g;
}

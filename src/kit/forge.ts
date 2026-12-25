/** Puts simple shapes together into one coloured mesh: small models built in code, each drawn in one go. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { shared } from '../engine/stage';
import type { P2 } from './shapes';

export interface Turn { rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number; /** Shines by itself, 0 … 1 and more. */ glow?: number }

let paint: THREE.MeshStandardMaterial | null = null;
/** The material of all these models: colours come from the shapes. */
export function clay() { return (paint ??= shared(glowing(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.16 })))); }
export function glowing<T extends THREE.MeshStandardMaterial>(m: T): T {
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow;');
  };
  m.customProgramCacheKey = () => 'forge';
  return m;
}

export class Forge {
  private readonly parts: THREE.BufferGeometry[] = [];

  add(geo: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, t: Turn = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new THREE.Color(color), rgb = new Float32Array(n * 3);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n).fill(t.glow ?? 0), 1));
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0, 'YXZ')), new THREE.Vector3(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1)));
    this.parts.push(g);
    return this;
  }
  /** `y` is the bottom of the box; `r` rounds its edges. */
  box(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, r = 0, t: Turn = {}) {
    return this.add(r ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, t);
  }
  /** An upright round post, `y` is its bottom. */
  rod(top: number, bottom: number, h: number, color: string, x = 0, y = 0, z = 0, t: Turn = {}, sides = 14) { return this.add(new THREE.CylinderGeometry(top, bottom, h, sides), color, x, y + h / 2, z, t); }
  /** A round post lying along x. */
  pipe(r: number, l: number, color: string, x = 0, y = 0, z = 0, t: Turn = {}) { return this.add(new THREE.CylinderGeometry(r, r, l, 10).rotateZ(Math.PI / 2), color, x, y, z, t); }
  ball(r: number, color: string, x = 0, y = 0, z = 0, t: Turn = {}) { return this.add(new THREE.SphereGeometry(r, 14, 10), color, x, y, z, t); }
  /** An outline (x, z) that rises by `h` from `y`, with a soft upper edge. */
  slab(path: P2[], h: number, color: string, y = 0, bevel = 0, t: Turn = {}) {
    const s = new THREE.Shape(path.map(([x, z]) => new THREE.Vector2(x, -z)));
    const g = new THREE.ExtrudeGeometry(s, { depth: h - bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 }).rotateX(-Math.PI / 2);
    return this.add(g, color, 0, y, 0, t);
  }
  build() { const g = mergeGeometries(this.parts)!; for (const p of this.parts) p.dispose(); this.parts.length = 0; return g; }
  mesh(material: THREE.Material = clay()) { const m = new THREE.Mesh(this.build(), material); m.castShadow = m.receiveShadow = true; return m; }
}

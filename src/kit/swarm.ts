/**
 * Many small solid things drawn in one go, each with its own place, turn, picture cell, tint and glow.
 * The list is filled anew for every picture: begin(), put() for each one, done().
 */
import * as THREE from 'three';

export interface Put { s?: number; sx?: number; sy?: number; sz?: number; rx?: number; ry?: number; rz?: number; color?: THREE.Color; glow?: number }

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), WHITE = new THREE.Color('#fff');

/** Lets a material read the picture cell and glow of each thing. A shared material is copied first, its patch with it. */
function patch(mat: THREE.Material, cols: number, rows: number) {
  const m = mat.userData.shared ? mat.clone() : mat;
  if (m !== mat) { m.userData = {}; m.onBeforeCompile = mat.onBeforeCompile; m.customProgramCacheKey = mat.customProgramCacheKey; }
  const before = m.onBeforeCompile, was = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    before.call(m, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCell; attribute float aShine; varying float vShine;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vShine = aShine;
        #ifdef USE_MAP
          vMapUv = (uv + aCell) / vec2(${cols.toFixed(1)}, ${rows.toFixed(1)});
        #endif
        #ifdef USE_EMISSIVEMAP
          vEmissiveMapUv = vMapUv;
        #endif`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShine;');
    shader.fragmentShader = shader.fragmentShader.includes('#include <emissivemap_fragment>')
      ? shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vShine;')
      : shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= 1. + vShine;');
  };
  m.customProgramCacheKey = () => `swarm-${cols}x${rows}-${was}`;
  return m;
}

export class Swarm extends THREE.InstancedMesh {
  private readonly cell: THREE.InstancedBufferAttribute;
  private readonly glow: THREE.InstancedBufferAttribute;
  private readonly most: number;

  /** The picture holds `cols` × `rows` cells; cell 0 is at its top left. */
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, max: number, private readonly cols = 1, private readonly tall = 1) {
    super(geo, patch(mat, cols, tall), max);
    this.most = max; this.count = 0; this.frustumCulled = false;
    this.cell = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); this.cell.setUsage(THREE.DynamicDrawUsage);
    this.glow = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); this.glow.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aCell', this.cell); geo.setAttribute('aShine', this.glow);
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.setColorAt(0, WHITE); this.instanceColor!.setUsage(THREE.DynamicDrawUsage);
  }
  begin() { this.count = 0; return this; }
  put(cell: number, x: number, y: number, z: number, o: Put = {}) {
    const i = this.count;
    if (i >= this.most) return;
    const s = o.s ?? 1;
    P.set(x, y, z); S.set(s * (o.sx ?? 1), s * (o.sy ?? 1), s * (o.sz ?? 1)); E.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ'); Q.setFromEuler(E);
    this.setMatrixAt(i, M.compose(P, Q, S)); this.setColorAt(i, o.color ?? WHITE);
    this.cell.setXY(i, cell % this.cols, this.tall - 1 - Math.floor(cell / this.cols)); this.glow.setX(i, o.glow ?? 0);
    this.count = i + 1;
  }
  done() { this.instanceMatrix.needsUpdate = this.instanceColor!.needsUpdate = this.cell.needsUpdate = this.glow.needsUpdate = true; }
}

/** Many flat pictures from one sheet, drawn in one go: slot symbols, bubbles, bricks, sparkles. */
import * as THREE from 'three';
import { picture } from '../engine/assets';
import { canvas, type G } from './paint';

/** A picture below public/art, or something to paint in a square of `size`. */
export type Drawing = string | ((g: G, size: number) => void);

export class Sheet {
  readonly texture: THREE.CanvasTexture;
  readonly names: string[];
  readonly cols: number;
  readonly rows: number;
  private constructor(names: string[], cols: number, rows: number, c: HTMLCanvasElement) {
    this.names = names; this.cols = cols; this.rows = rows;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    this.texture = t;
  }

  /** Puts all drawings on one sheet, `size` pixels each. */
  static async make(list: Record<string, Drawing>, size = 256, pad = 0.035): Promise<Sheet> {
    const names = Object.keys(list), cols = Math.ceil(Math.sqrt(names.length)), rows = Math.ceil(names.length / cols);
    const [c, g] = canvas(cols * size, rows * size);
    const pics = await Promise.all(names.map(n => { const d = list[n]; return typeof d === 'string' ? picture(d) : d; }));
    pics.forEach((d, i) => {
      const inner = size * (1 - pad * 2);
      g.save();
      g.translate((i % cols) * size + size * pad, Math.floor(i / cols) * size + size * pad);
      if (typeof d === 'function') d(g, inner);
      else {
        const k = inner / Math.max(d.naturalWidth, d.naturalHeight), w = d.naturalWidth * k, h = d.naturalHeight * k, x = (inner - w) / 2, y = (inner - h) / 2;
        // A faint copy all around keeps the edge from turning dark when the picture is scaled.
        g.globalAlpha = 0.05;
        for (let a = 0; a < 8; a++) g.drawImage(d, x + Math.cos((a * Math.PI) / 4) * 1.6, y + Math.sin((a * Math.PI) / 4) * 1.6, w, h);
        g.globalAlpha = 1;
        g.drawImage(d, x, y, w, h);
      }
      g.restore();
    });
    return new Sheet(names, cols, rows, c);
  }

  index(name: string) { return this.names.indexOf(name); }
  /** Left, bottom, width and height of a drawing on the sheet, 0 to 1. */
  cell(name: string, out = new THREE.Vector4()) {
    const i = Math.max(0, this.names.indexOf(name)), e = 0.004;
    return out.set((i % this.cols + e) / this.cols, 1 - (Math.floor(i / this.cols) + 1 - e) / this.rows, (1 - 2 * e) / this.cols, (1 - 2 * e) / this.rows);
  }
}

export interface Sprite {
  x: number; y: number; z: number;
  w: number; h: number;
  /** Radians, against the clock. */
  turn: number;
  cell: string;
  alpha: number;
  /** 0 as painted, above brighter, below darker. */
  light: number;
}

const VERTEX = /* glsl */`
attribute vec4 iPos; attribute vec4 iSize; attribute vec4 iCell;
varying vec2 vAt; varying vec2 vLook;
void main() {
  float c = cos(iPos.w), s = sin(iPos.w);
  vec2 p = position.xy * iSize.xy;
  vAt = iCell.xy + uv * iCell.zw;
  vLook = iSize.zw;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x * c - p.y * s + iPos.x, p.x * s + p.y * c + iPos.y, iPos.z, 1.);
}`;
const FRAGMENT = /* glsl */`
uniform sampler2D map;
varying vec2 vAt; varying vec2 vLook;
void main() {
  vec4 c = texture2D(map, vAt);
  gl_FragColor = vec4(c.rgb * (1. + vLook.y), c.a * vLook.x);
  if (gl_FragColor.a < .004) discard;
  #include <colorspace_fragment>
}`;

/** The pictures are drawn in the order of `list`; change them freely, the next picture shows it. */
export class Sprites extends THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> {
  readonly list: Sprite[] = [];
  private readonly at: THREE.InstancedBufferAttribute;
  private readonly size: THREE.InstancedBufferAttribute;
  private readonly cells: THREE.InstancedBufferAttribute;

  constructor(readonly sheet: Sheet, private readonly max = 128, glow = false) {
    const g = new THREE.InstancedBufferGeometry(), base = new THREE.PlaneGeometry(1, 1);
    g.index = base.index;
    g.setAttribute('position', base.getAttribute('position'));
    g.setAttribute('uv', base.getAttribute('uv'));
    const attr = (name: string) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    const at = attr('iPos'), size = attr('iSize'), cells = attr('iCell');
    super(g, new THREE.ShaderMaterial({
      uniforms: { map: { value: sheet.texture } }, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      transparent: true, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    }));
    this.at = at; this.size = size; this.cells = cells;
    this.frustumCulled = false;
  }

  put(cell: string, x: number, y: number, size: number, more: Partial<Sprite> = {}): Sprite {
    const s: Sprite = { x, y, z: 0, w: size, h: size, turn: 0, cell, alpha: 1, light: 0, ...more };
    this.list.push(s);
    return s;
  }
  drop(s: Sprite) { const i = this.list.indexOf(s); if (i >= 0) this.list.splice(i, 1); }
  empty() { this.list.length = 0; }

  override updateMatrixWorld(force?: boolean) { this.flush(); super.updateMatrixWorld(force); }

  private flush() {
    const n = Math.min(this.max, this.list.length);
    for (let i = 0; i < n; i++) {
      const s = this.list[i];
      this.at.setXYZW(i, s.x, s.y, s.z, s.turn);
      this.size.setXYZW(i, s.w, s.h, s.alpha, s.light);
      this.sheet.cell(s.cell, tmp);
      this.cells.setXYZW(i, tmp.x, tmp.y, tmp.z, tmp.w);
    }
    this.geometry.instanceCount = n;
    this.visible = n > 0;
    this.at.needsUpdate = this.size.needsUpdate = this.cells.needsUpdate = true;
  }
}
const tmp = new THREE.Vector4();

/** A soft round light, for glows. */
export const glowDot = (color = '255,255,255') => (g: G, s: number) => {
  const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  r.addColorStop(0, `rgba(${color},1)`); r.addColorStop(0.18, `rgba(${color},.72)`); r.addColorStop(0.45, `rgba(${color},.2)`); r.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = r; g.fillRect(0, 0, s, s);
};

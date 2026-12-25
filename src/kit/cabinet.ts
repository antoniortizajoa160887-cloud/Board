/** A slot machine: the painted cabinet with its windows cut out, its lamps, and the lit sign on top. */
import * as THREE from 'three';
import { picture, texture } from '../engine/assets';
import type { Ctx } from '../games/registry';
import { calm } from '../platform';
import LOOKS from './cabinets.json';
import { canvas, DISPLAY, FONT, paint, type G } from './paint';

export type CabinetId = keyof typeof LOOKS;
export type Lamps = 'idle' | 'spin' | 'win' | 'jackpot';
interface Rect { x: number; y: number; w: number; h: number }
interface Look { size: number[]; window: number[]; sign?: number[]; bulbs: number[][] }

/** Pixels of the painting per unit of the scene. */
const PX = 300;

const LIT: Record<CabinetId, string> = { nights: '#ffd48a', classic: '#ffe1a0', reef: '#9ffff0', poker: '#b8ffd6', wheel: '#ffdf9a' };

export class Cabinet extends THREE.Group {
  readonly w: number;
  readonly h: number;
  /** The opening the game is played in: its middle and its size. The machine stands on y = 0. */
  readonly window: Rect;
  readonly sign: Sign | null = null;
  lamps: Lamps = 'idle';
  private readonly bulbs: THREE.Points | null = null;
  private readonly around: number[] = [];
  private time = 0;

  /** `resting` is a machine that only stands there: a little darker, with its curtain down. */
  static async make(ctx: Ctx, id: CabinetId, resting = false): Promise<Cabinet> {
    const c = new Cabinet(ctx, id, await texture(`cabinets/${id}.webp`), resting);
    if (resting) {
      const w = c.window, curtain = new THREE.Mesh(new THREE.PlaneGeometry(w.w * 1.02, w.h * 1.02), new THREE.MeshBasicMaterial({ map: velvet(), color: '#9a90b8', toneMapped: false }));
      curtain.position.set(w.x, w.y, -0.05);
      c.add(curtain);
      c.sign?.say('LUCKY LAGOON');
    }
    return c;
  }

  private constructor(ctx: Ctx, readonly kind: CabinetId, front: THREE.Texture, private readonly resting: boolean) {
    super();
    const look = LOOKS[kind] as Look, [pw, ph] = look.size;
    this.w = pw / PX; this.h = ph / PX;
    const rect = ([x0, y0, x1, y1]: number[]): Rect => ({ x: ((x0 + x1) / 2 - pw / 2) / PX, y: (ph - (y0 + y1) / 2) / PX, w: (x1 - x0) / PX, h: (y1 - y0) / PX });
    this.window = rect(look.window);
    const face = new THREE.PlaneGeometry(this.w, this.h);
    face.translate(0, this.h / 2, 0);
    const picture = new THREE.Mesh(face, new THREE.MeshBasicMaterial({ map: front, transparent: true, toneMapped: false, depthWrite: false, color: resting ? '#a49cc2' : '#ffffff' }));
    picture.renderOrder = resting ? -2 : 4;
    this.add(picture);
    // Dark copies behind it give the machine its thickness when the view sways.
    const side = new THREE.MeshBasicMaterial({ map: front, color: '#1d1232', alphaTest: 0.6, toneMapped: false });
    for (const z of [-0.07, -0.14, -0.21]) { const b = new THREE.Mesh(face, side); b.position.z = z; this.add(b); }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(this.w * 1.25, 1.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadow(), transparent: true, depthWrite: false, toneMapped: false }));
    floor.position.set(0, 0.005, -0.1);
    this.add(floor);
    if (look.sign) {
      const r = rect(look.sign);
      this.sign = new Sign(r.w + 0.04, r.h + 0.04, ctx);
      this.sign.position.set(r.x, r.y, -0.04);
      this.add(this.sign);
    }
    if (look.bulbs.length) {
      const g = new THREE.BufferGeometry(), w = this.window;
      const at = look.bulbs.map(([x, y]) => [(x - pw / 2) / PX, (ph - y) / PX]).sort((a, b) => Math.atan2(a[0] - w.x, a[1] - w.y) - Math.atan2(b[0] - w.x, b[1] - w.y));
      g.setAttribute('position', new THREE.Float32BufferAttribute(at.flatMap(([x, y]) => [x, y, 0.03]), 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(at.length * 3), 3));
      this.around = at.map(([x, y]) => Math.atan2(x - w.x, y - w.y));
      this.bulbs = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.34, map: spark(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      this.bulbs.renderOrder = resting ? -1 : 6;
      this.add(this.bulbs);
      this.light(0);
    }
    ctx.scope.frame(dt => this.light(dt), true);
  }

  private light(dt: number) {
    this.time += dt / 1000;
    const { time: t, bulbs, lamps } = this;
    if (bulbs) {
      const c = bulbs.geometry.getAttribute('color') as THREE.BufferAttribute, lit = tmp.set(LIT[this.kind]), n = this.around.length;
      for (let i = 0; i < n; i++) {
        let k = 0.34 + 0.2 * Math.sin(t * 1.5 + this.around[i] * 3);
        if (lamps === 'spin') k = (((i - Math.floor(t * 14)) % 5) + 5) % 5 === 0 ? 1.15 : 0.22;
        else if (lamps === 'win') k = (i + Math.floor(t * 6)) % 2 ? 1.2 : 0.3;
        else if (lamps === 'jackpot') k = 0.5 + 0.9 * Math.max(0, Math.sin(t * 9 + i * 1.7));
        c.setXYZ(i, lit.r * k, lit.g * k, lit.b * k);
      }
      c.needsUpdate = true;
    }
    if (!calm() && !this.resting) this.rotation.y = Math.sin(t * 0.42) * 0.028;
  }
}

/** The lit sign: a line of words, or a small word with a big number that can count. */
export class Sign extends THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  private readonly g: G;
  private words = ['', ''];
  private shown = 0;
  private wide: number;
  private high: number;
  private run = 0;
  /** The part of its width the words may fill. */
  room = 0.9;

  constructor(w: number, h: number, private readonly ctx: Ctx, high = 168) {
    const wide = Math.round((high * w) / h), [c, g] = canvas(wide, high);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    super(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
    this.g = g; this.wide = wide; this.high = high;
    this.draw();
  }

  /** `small` stands in front of `big`. */
  say(big: string, small = '') { this.run++; this.words = [small, big]; this.draw(); }
  /** Counts up to a number. */
  countTo(to: number, small: string, format: (n: number) => string, ms = 700, from = this.shown) {
    const id = ++this.run;
    return this.ctx.scope.tween(ms, k => {
      if (id !== this.run) return;
      const v = Math.round(from + (to - from) * k), text = format(v);
      this.shown = v;
      if (text === this.words[1] && small === this.words[0]) return;
      this.words = [small, text];
      this.draw();
    });
  }

  private draw() {
    const { g, wide: w, high: h } = this, [small, big] = this.words;
    const back = g.createLinearGradient(0, 0, 0, h);
    back.addColorStop(0, '#0a0b2a'); back.addColorStop(0.5, '#1a1c5c'); back.addColorStop(1, '#0a0b2a');
    g.fillStyle = back; g.fillRect(0, 0, w, h);
    g.textBaseline = 'middle';
    let size = h * 0.66;
    const side = small ? h * 0.26 : 0;
    g.font = `600 ${side || 10}px ${FONT}`;
    const a = small ? g.measureText(small).width + h * 0.16 : 0;
    g.font = `${size}px ${DISPLAY}`;
    let b = g.measureText(big).width;
    if (a + b > w * this.room) { size *= (w * this.room - a) / b; g.font = `${size}px ${DISPLAY}`; b = g.measureText(big).width; }
    const x = (w - a - b) / 2, y = h * 0.52;
    if (small) { g.font = `600 ${side}px ${FONT}`; g.fillStyle = '#7ff4e4'; g.textAlign = 'left'; g.shadowColor = '#19d8c4'; g.shadowBlur = 12; g.fillText(small, x, y); }
    g.font = `${size}px ${DISPLAY}`;
    g.textAlign = 'left';
    const fill = g.createLinearGradient(0, y - size / 2, 0, y + size / 2);
    fill.addColorStop(0, '#fff6d6'); fill.addColorStop(0.45, '#ffd676'); fill.addColorStop(1, '#f39a2c');
    g.shadowColor = '#ff9a2e'; g.shadowBlur = 22; g.fillStyle = fill; g.fillText(big, x + a, y);
    g.shadowBlur = 0;
    // The mesh of a real lamp board.
    g.fillStyle = 'rgba(4, 4, 24, .2)';
    for (let i = 0; i < h; i += 4) g.fillRect(0, i, w, 1);
    this.material.map!.needsUpdate = true;
    this.ctx.stage.dirty();
  }
}

const tmp = new THREE.Color();
let sparkTexture: THREE.Texture | null = null, shadowTexture: THREE.Texture | null = null;
export const spark = () => (sparkTexture ??= paint(64, 64, (g, w) => {
  const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.16, 'rgba(255,255,255,.65)'); r.addColorStop(0.42, 'rgba(255,255,255,.16)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, w);
}, { keep: true }));
const velvet = () => paint(256, 256, (g, w, h) => {
  for (let x = 0; x < w; x++) { const k = 0.5 + 0.5 * Math.sin((x / w) * Math.PI * 14); g.fillStyle = `rgb(${50 + 92 * k}, ${8 + 14 * k}, ${34 + 36 * k})`; g.fillRect(x, 0, 1, h); }
  const q = g.createLinearGradient(0, 0, 0, h);
  q.addColorStop(0, 'rgba(6,2,20,.75)'); q.addColorStop(0.3, 'rgba(6,2,20,.1)'); q.addColorStop(1, 'rgba(6,2,20,.45)');
  g.fillStyle = q; g.fillRect(0, 0, w, h);
});
const shadow = () => (shadowTexture ??= paint(128, 64, (g, w, h) => {
  g.scale(1, h / w);
  const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  r.addColorStop(0, 'rgba(0,0,8,.85)'); r.addColorStop(0.6, 'rgba(0,0,8,.5)'); r.addColorStop(1, 'rgba(0,0,8,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, w);
}, { keep: true }));

/** A painted picture cut to fill a place, for the back wall of a window. */
export async function backdropOf(path: string, w: number, h: number, focus: [number, number] = [0.5, 0.5]) {
  const im = await picture(path);
  return paint(w, h, g => {
    const k = Math.max(w / im.naturalWidth, h / im.naturalHeight), iw = im.naturalWidth * k, ih = im.naturalHeight * k;
    g.drawImage(im, (w - iw) * focus[0], (h - ih) * focus[1], iw, ih);
  });
}

/** The glass of a window: the frame's shadow all around and two faint streaks of light. */
export const glassOver = (w: number, h: number) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, map: paint(256, Math.round((256 * h) / w), (g, a, b) => {
    const rim = (x0: number, y0: number, x1: number, y1: number, k: number) => { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, `rgba(2,6,24,${k})`); q.addColorStop(1, 'rgba(2,6,24,0)'); g.fillStyle = q; g.fillRect(0, 0, a, b); };
    rim(0, 0, 0, b * 0.13, 0.75); rim(0, 0, a * 0.07, 0, 0.6); rim(a, 0, a * 0.93, 0, 0.6); rim(0, b, 0, b * 0.95, 0.5);
    g.fillStyle = 'rgba(255,255,255,.05)';
    for (const [x, d] of [[0.1, 0.13], [0.27, 0.03]]) { g.beginPath(); g.moveTo(a * x, 0); g.lineTo(a * (x + d), 0); g.lineTo(a * (x + d + 0.5), b); g.lineTo(a * (x + 0.5), b); g.fill(); }
  }) }));
  m.renderOrder = 3;
  return m;
};

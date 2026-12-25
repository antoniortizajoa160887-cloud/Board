/** Casino chips: stacks that are built from an amount, and slide between the player, the bets and the house. */
import * as THREE from 'three';
import { easeInOut, easeOut, type Scope } from '../engine/clock';
import { shared } from '../engine/stage';
import { sfx } from '../engine/audio';
import { num } from '../lang';
import { FONT, gold, paint, type G } from './paint';

export interface ChipKind { value: number; main: string; dark: string; mark: string; ink: string }

export const CHIPS: ChipKind[] = [
  { value: 1, main: '#e9edf7', dark: '#a9b3cc', mark: '#2f62c9', ink: '#1b2a5a' },
  { value: 5, main: '#d8273f', dark: '#8d1024', mark: '#fff4e2', ink: '#fff4e2' },
  { value: 25, main: '#12996a', dark: '#0a5b3f', mark: '#fff4e2', ink: '#fff4e2' },
  { value: 100, main: '#1d2247', dark: '#0b0e26', mark: '#f6cf74', ink: '#f6cf74' },
  { value: 500, main: '#7a3fe0', dark: '#46209a', mark: '#ffe3f4', ink: '#fff' },
  { value: 1000, main: '#f0a81f', dark: '#a7680a', mark: '#5a1230', ink: '#4a1024' },
  { value: 5000, main: '#ff4f91', dark: '#a81c57', mark: '#fff', ink: '#fff' },
  { value: 25000, main: '#27c4d6', dark: '#0d7288', mark: '#0b1030', ink: '#07202c' },
];
export const chipOf = (v: number) => CHIPS.find(c => c.value === v) ?? CHIPS[0];
export const chipLabel = (v: number) => (v >= 1000 ? `${v / 1000}K` : String(v));

export const CHIP_R = 0.2;
export const CHIP_H = 0.048;

/** The top of a chip, drawn in a square. Used on the table and on the buttons. */
export function drawChip(g: G, c: ChipKind, size: number, x = 0, y = 0) {
  const r = size / 2;
  g.save();
  g.translate(x + r, y + r);
  g.fillStyle = c.main; g.beginPath(); g.arc(0, 0, r, 0, 6.29); g.fill();
  g.fillStyle = c.mark;
  for (let i = 0; i < 8; i++) {
    g.save(); g.rotate((i * Math.PI) / 4); g.beginPath(); g.moveTo(-r * 0.15, -r); g.lineTo(r * 0.15, -r); g.lineTo(r * 0.115, -r * 0.76); g.lineTo(-r * 0.115, -r * 0.76); g.closePath(); g.fill(); g.restore();
  }
  g.lineWidth = r * 0.035; g.strokeStyle = c.dark; g.beginPath(); g.arc(0, 0, r * 0.985, 0, 6.29); g.stroke();
  g.fillStyle = c.dark; g.beginPath(); g.arc(0, 0, r * 0.74, 0, 6.29); g.fill();
  const q = g.createRadialGradient(-r * 0.2, -r * 0.25, 0, 0, 0, r * 0.7);
  q.addColorStop(0, c.main); q.addColorStop(1, c.dark);
  g.fillStyle = q; g.beginPath(); g.arc(0, 0, r * 0.7, 0, 6.29); g.fill();
  g.strokeStyle = gold(g, -r * 0.7, -r * 0.7, r * 0.7, r * 0.7); g.lineWidth = r * 0.055; g.beginPath(); g.arc(0, 0, r * 0.71, 0, 6.29); g.stroke();
  g.globalAlpha = 0.5; g.lineWidth = r * 0.02; g.beginPath(); g.arc(0, 0, r * 0.6, 0, 6.29); g.stroke(); g.globalAlpha = 1;
  const text = chipLabel(c.value);
  g.fillStyle = c.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 ${r * (text.length > 3 ? 0.44 : text.length > 2 ? 0.54 : 0.7)}px ${FONT}`;
  g.fillText(text, 0, r * 0.045);
  g.restore();
}

const mats = new Map<number, THREE.MeshStandardMaterial>();
/** One picture per chip: its top on the left, the stripes of its side on the right. */
function material(c: ChipKind) {
  let m = mats.get(c.value);
  if (!m) {
    const map = paint(256, 128, g => {
      g.fillStyle = c.dark; g.fillRect(0, 0, 256, 128);
      drawChip(g, c, 126, 1, 1);
      g.fillStyle = c.main; g.fillRect(128, 0, 128, 128);
      g.fillStyle = c.mark;
      for (let i = 0; i < 8; i++) g.fillRect(128 + i * 16 + 5.6, 0, 4.8, 128);
      g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(128, 0, 128, 14); g.fillRect(128, 114, 128, 14);
    }, { keep: true });
    m = shared(new THREE.MeshStandardMaterial({ map, roughness: 0.36, metalness: 0.05 }));
    mats.set(c.value, m);
  }
  return m;
}

const shapes = new Map<number, THREE.BufferGeometry>();
/** `n` chips on top of each other as one shape, a little crooked as a hand would leave them. */
function stackShape(n: number) {
  let g = shapes.get(n);
  if (g) return g;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], S = 28, b = 0.007;
  for (let i = 0; i < n; i++) {
    const y0 = i * CHIP_H, y1 = y0 + CHIP_H * 0.985, turn = i * 1.7, ox = Math.sin(i * 7.3) * 0.006, oz = Math.cos(i * 5.1) * 0.006;
    const rings: [number, number, number, number, number][] = [[CHIP_R, y0, 1, 0, 0], [CHIP_R, y1 - b, 1, 0, 0.9], [CHIP_R - b, y1, 0.7, 0.7, 1]];
    const s = pos.length / 3;
    for (const [r, y, nr, ny, v] of rings) for (let k = 0; k <= S; k++) {
      const a = (k / S) * Math.PI * 2 + turn;
      pos.push(ox + Math.cos(a) * r, y, oz + Math.sin(a) * r);
      nor.push(Math.cos(a) * nr, ny, Math.sin(a) * nr);
      uv.push(0.502 + (k / S) * 0.496, v);
    }
    for (let q = 0; q < 2; q++) for (let k = 0; k < S; k++) { const a = s + q * (S + 1) + k, c = a + S + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
    const t = pos.length / 3;
    pos.push(ox, y1, oz); nor.push(0, 1, 0); uv.push(0.25, 0.5);
    for (let k = 0; k <= S; k++) {
      const a = (k / S) * Math.PI * 2 + turn;
      pos.push(ox + Math.cos(a) * (CHIP_R - b), y1, oz + Math.sin(a) * (CHIP_R - b));
      nor.push(0, 1, 0);
      uv.push(0.25 + Math.cos(a) * 0.243, 0.5 - Math.sin(a) * 0.486);
    }
    for (let k = 0; k < S; k++) idx.push(t, t + k + 2, t + k + 1);
  }
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  shapes.set(n, shared(g));
  return g;
}

/** The fewest chips for an amount, largest first. */
export function breakUp(amount: number): [number, number][] {
  const out: [number, number][] = [];
  let left = Math.floor(amount);
  for (let i = CHIPS.length - 1; i >= 0; i--) {
    const n = Math.floor(left / CHIPS[i].value);
    if (n > 0) { out.push([CHIPS[i].value, n]); left -= n * CHIPS[i].value; }
  }
  return out;
}

/** A stack of chips worth `amount`. Many chips make several columns side by side. */
export class ChipStack extends THREE.Group {
  amount = 0;
  height = 0;
  constructor(amount = 0, private readonly max = 12) { super(); this.set(amount); }

  set(amount: number) {
    this.amount = amount;
    this.clear();
    this.height = 0;
    let parts = breakUp(amount);
    // Nobody wants to see forty chips: a very large amount shows its biggest ones.
    let budget = this.max * 3;
    parts = parts.map(([v, n]) => { const k = Math.min(n, budget); budget -= k; return [v, k] as [number, number]; }).filter(([, n]) => n > 0);
    const columns: [number, number][][] = [[]];
    let h = 0;
    for (const [v, n] of parts) {
      let left = n;
      while (left > 0) {
        const k = Math.min(left, this.max - h);
        columns[columns.length - 1].push([v, k]);
        left -= k; h += k;
        if (h >= this.max && (left > 0 || v !== parts[parts.length - 1][0])) { columns.push([]); h = 0; }
      }
    }
    const cols = columns.filter(c => c.length);
    cols.forEach((col, i) => {
      let y = 0;
      const a = cols.length > 1 ? (i / cols.length) * Math.PI * 2 + 0.5 : 0, r = cols.length > 1 ? CHIP_R * (cols.length === 2 ? 1.05 : 1.2) : 0;
      for (const [v, n] of col) {
        const m = new THREE.Mesh(stackShape(n), material(chipOf(v)));
        m.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        // A little out of line, like stacks put down by hand, but the value stays readable.
        m.rotation.y = (((i * 5 + n * 3) % 7) - 3) * 0.075;
        m.castShadow = m.receiveShadow = true;
        this.add(m);
        y += n * CHIP_H;
      }
      this.height = Math.max(this.height, y);
    });
    return this;
  }
}

export interface Slide { x: number; z: number; y?: number }

/** Pushes a stack across the table in a low arc. */
export async function slideChips(scope: Scope, s: THREE.Object3D, to: Slide, ms = 420, o: { lift?: number; sound?: string | null; delay?: number } = {}) {
  const from = s.position.clone(), y = to.y ?? 0, lift = o.lift ?? 0.28;
  await scope.tween(ms, k => {
    const e = easeInOut(k);
    s.position.set(from.x + (to.x - from.x) * e, from.y + (y - from.y) * e + Math.sin(Math.PI * k) * lift, from.z + (to.z - from.z) * e);
  }, k => k, o.delay ?? 0);
  s.position.set(to.x, y, to.z);
  if (o.sound !== null) sfx(o.sound ?? 'chip');
}

/** Drops a chip or stack onto a spot from above. */
export async function dropChips(scope: Scope, s: THREE.Object3D, ms = 240) {
  const y = s.position.y;
  await scope.tween(ms, k => { s.position.y = y + (1 - k) * 0.5; }, easeOut);
  sfx('chip');
}

const urls = new Map<number, string>();
/** A picture of a chip for buttons. */
export function chipUrl(value: number): string {
  let u = urls.get(value);
  if (!u) {
    const c = document.createElement('canvas');
    c.width = c.height = 144;
    drawChip(c.getContext('2d')!, chipOf(value), 140, 2, 2);
    u = c.toDataURL('image/webp', 0.92);
    urls.set(value, u);
  }
  return u;
}
export const chipText = (n: number) => num(n);

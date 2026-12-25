/** Pictures drawn by code: card faces, chips, felt prints, signs. */
import * as THREE from 'three';
import type { Suit } from '../rules/cards';
import { shared } from '../engine/stage';

export type G = CanvasRenderingContext2D;

export const FONT = "'Jost', 'Segoe UI', sans-serif";
export const DISPLAY = "'Limelight', 'Georgia', serif";

export function canvas(w: number, h: number): [HTMLCanvasElement, G] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

export interface TexOptions { color?: boolean; mip?: boolean; repeat?: boolean; keep?: boolean }

/** A texture painted by `draw`. With `keep` it lives on after the game that made it is left. */
export function paint(w: number, h: number, draw: (g: G, w: number, h: number) => void, o: TexOptions = {}): THREE.CanvasTexture {
  const [c, g] = canvas(w, h);
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = o.color === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (o.mip === false) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return o.keep ? shared(t) : t;
}

export function rounded(g: G, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

/** The metal of every gold line and letter. */
export function gold(g: G, x0: number, y0: number, x1: number, y1: number) {
  const q = g.createLinearGradient(x0, y0, x1, y1);
  q.addColorStop(0, '#fff0b8'); q.addColorStop(0.35, '#f1c55c'); q.addColorStop(0.6, '#c98f2e'); q.addColorStop(0.8, '#f4d27a'); q.addColorStop(1, '#a8701f');
  return q;
}

/** Suits in a 100 by 100 square. */
export const SUIT_SHAPE: Record<Suit, string> = {
  H: 'M50 93C22 68 5 50 5 30C5 15 16 6 28 6C38 6 46 12 50 21C54 12 62 6 72 6C84 6 95 15 95 30C95 50 78 68 50 93Z',
  D: 'M50 3C60 21 74 37 89 50C74 63 60 79 50 97C40 79 26 63 11 50C26 37 40 21 50 3Z',
  S: 'M50 3C62 24 95 41 95 63C95 77 85 84 75 84C67 84 60 80 55.5 73C56.5 85 61 92 69 97L31 97C39 92 43.500 85 44.500 73C40 80 33 84 25 84C15 84 5 77 5 63C5 41 38 24 50 3Z',
  C: 'M50 4A21.500 21.500 0 0 1 67 38.600A21.500 21.500 0 1 1 56 71C57 84 61 92 69 97L31 97C39 92 43 84 44 71A21.500 21.500 0 1 1 33 38.600A21.500 21.500 0 0 1 50 4Z',
};
export const INK: Record<Suit, string> = { S: '#141a45', C: '#141a45', H: '#cf1433', D: '#cf1433' };

const paths = new Map<string, Path2D>();
export function shape(d: string): Path2D {
  let p = paths.get(d);
  if (!p) paths.set(d, (p = new Path2D(d)));
  return p;
}

/** Draws a 100 by 100 shape centred on a point. */
export function stamp(g: G, d: string, x: number, y: number, size: number, fill: string | CanvasGradient, turn = 0) {
  g.save();
  g.translate(x, y);
  if (turn) g.rotate(turn);
  g.scale(size / 100, size / 100);
  g.translate(-50, -50);
  g.fillStyle = fill;
  g.fill(shape(d));
  g.restore();
}

/** Text on an arc, for felt prints. `mid` is the angle of its middle (0 = right, clockwise). */
export function arcText(g: G, text: string, cx: number, cy: number, r: number, mid: number, spacing = 1, inside = false) {
  const widths = [...text].map(ch => g.measureText(ch).width * spacing);
  const total = widths.reduce((a, b) => a + b, 0) / r;
  let a = inside ? mid + total / 2 : mid - total / 2;
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  [...text].forEach((ch, i) => {
    const half = widths[i] / r / 2;
    a += inside ? -half : half;
    g.save();
    g.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    g.rotate(a + (inside ? -Math.PI / 2 : Math.PI / 2));
    g.fillText(ch, 0, 0);
    g.restore();
    a += inside ? -half : half;
  });
  g.restore();
}

/** The largest font size at which the text fits the width. */
export function fit(g: G, text: string, width: number, size: number, weight = 600, family = FONT) {
  g.font = `${weight} ${size}px ${family}`;
  const w = g.measureText(text).width;
  if (w > width) g.font = `${weight} ${Math.floor((size * width) / w)}px ${family}`;
}

/** A fan of thin rays, the house pattern. */
export function fan(g: G, cx: number, cy: number, r0: number, r1: number, from: number, to: number, n: number) {
  for (let i = 0; i <= n; i++) {
    const a = from + ((to - from) * i) / n;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    g.stroke();
  }
}

/** Between two hex colours; 0 is the first. */
export function mix(a: string, b: string, k: number): string {
  const n = (h: string) => { const v = parseInt(h.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; }, p = n(a), q = n(b);
  return `#${p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
}

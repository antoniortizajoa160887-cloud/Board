/** What a world seen from the side is made of: ground, trims, light, water, far hills and everything that grows or stands there. */
import type { LandLook, Ribbon } from '../land';
import { fan, type G } from '../paint';
import type { Thing, VistaLook } from '../vista';
import { makeRng } from '../../rules/rng';

export interface WorldLook {
  ground: string; land: Omit<LandLook, 'ground'>; vista: VistaLook;
  sun: { color: string; power: number; from: [number, number, number]; rim: string; back: number; sky: string; under: string; fill: number };
  /** Things behind the path (one every so many tiles), and small ones before it. */
  behind: Thing[]; every: number; before: Thing[];
  /** Colours: boards, posts and frames, thorns, dust under the feet, and what a floor that moves is. */
  board: [string, string]; post: string; thorn: [string, string]; dust: string; lift: 'turtle' | 'crystal' | 'slab' | 'disc'; accent: string; /** Light round Zip in the dark worlds. */ halo: number;
}

/** Draws something three times, a picture's length apart, so that the ribbon has no seam. */
export const loop = (g: G, w: number, draw: () => void) => { for (const dx of [-w, 0, w]) { g.save(); g.translate(dx, 0); draw(); g.restore(); } };
export const blade = (g: G, x: number, y: number, tall: number, lean: number, thick: number, color: string) => {
  g.fillStyle = color; g.beginPath(); g.moveTo(x - thick, y); g.quadraticCurveTo(x - thick * 0.4 + lean * 0.3, y - tall * 0.6, x + lean, y - tall); g.quadraticCurveTo(x + thick * 0.8 + lean * 0.3, y - tall * 0.5, x + thick, y); g.fill();
};
/** A soft lower rim made of round drops. */
export const drops = (g: G, w: number, top: number, n: number, depth: (i: number) => number) => {
  g.beginPath(); g.moveTo(0, top);
  for (let i = 0; i < n; i++) { const x0 = (i / n) * w, x1 = ((i + 1) / n) * w, d = depth(i); g.lineTo(x0, top + 6); g.bezierCurveTo(x0 + (x1 - x0) * 0.08, top + d * 1.25, x1 - (x1 - x0) * 0.08, top + d * 1.25, x1, top + 6); }
  g.lineTo(w, top); g.closePath();
};

/** Grass from its light tips to its deep roots: colours of the turf, of the hanging blades and of the standing ones. */
export const turf = (sod: [string, string, string], hanging: [string, string, string], standing: [string, string, string, string], shadow: string): Ribbon => ({ up: 0.3, down: 0.5, long: 4, draw(g, w, _h, t) {
  const r = makeRng(5), y = 0.3 * t, deep = Array.from({ length: 13 }, () => (0.16 + r() * 0.26) * t);
  g.save(); g.shadowColor = shadow; g.shadowBlur = 9; g.shadowOffsetY = 5;
  const fill = g.createLinearGradient(0, y - 8, 0, y + 0.44 * t); fill.addColorStop(0, sod[0]); fill.addColorStop(0.3, sod[1]); fill.addColorStop(1, sod[2]); g.fillStyle = fill;
  drops(g, w, y - 5, 13, i => deep[i]); g.fill(); g.restore();
  const long = Array.from({ length: 70 }, () => [r() * w, r(), r(), r()]), tall = Array.from({ length: 120 }, () => [r() * w, r(), r(), r()]);
  loop(g, w, () => {
    for (const [x, a, b, c] of long) blade(g, x, y + (0.02 + a * 0.12) * t, -(0.12 + b * 0.2) * t, (c - 0.5) * 12, 3, hanging[Math.floor(a * 3)]);
    for (const [x, a, b, c] of tall) blade(g, x, y + 4, (0.1 + b * 0.2) * t, (c - 0.5) * 16, 2.6, standing[Math.floor(a * 4)]);
  });
} });
export const GRASS = turf(['#a4e34f', '#62bf3a', '#2a7d35'], ['#4fae36', '#3a9438', '#7fd045'], ['#57b53a', '#8fdc4a', '#b9ee66', '#6cc640'], 'rgba(70,35,10,.55)');

export const MOSS: Ribbon = { up: 0.12, down: 0.62, long: 4, glow: 0.42, draw(g, w, _h, t) {
  const r = makeRng(11), y = 0.12 * t, deep = Array.from({ length: 15 }, () => (0.12 + r() * 0.3) * t), hairs = Array.from({ length: 26 }, () => [r() * w, r(), r()]), dots = Array.from({ length: 60 }, () => [r() * w, r(), r()]);
  const s = g.createLinearGradient(0, 0, 0, 0.5 * t); s.addColorStop(0, '#8ffff0'); s.addColorStop(0.18, '#35d3c6'); s.addColorStop(0.55, '#15808f'); s.addColorStop(1, '#0c4a63');
  g.save(); g.shadowColor = 'rgba(40,240,230,.6)'; g.shadowBlur = 14; g.fillStyle = s; drops(g, w, y - 7, 15, i => deep[i]); g.fill(); g.restore();
  loop(g, w, () => {
    g.lineWidth = 2; g.strokeStyle = 'rgba(80,226,214,.75)';
    for (const [x, a, b] of hairs) { const l = (0.24 + a * 0.32) * t; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (b - 0.5) * 14, y + l * 0.5, x + (b - 0.5) * 8, y + l); g.stroke(); g.fillStyle = '#c9fff6'; g.beginPath(); g.arc(x + (b - 0.5) * 8, y + l, 2.6, 0, 7); g.fill(); }
    for (const [x, a, b] of dots) { g.fillStyle = b < 0.3 ? '#fff' : '#9ffff0'; g.globalAlpha = 0.5 + b * 0.5; g.beginPath(); g.arc(x, y + a * 0.2 * t, 1 + b * 2, 0, 7); g.fill(); } g.globalAlpha = 1;
  });
} };
/** Pointed stones under every ceiling. */
export const FANGS: Ribbon = { up: 0.95, down: 0.2, long: 5, draw(g, w, h, t) {
  const r = makeRng(23), y = 0.95 * t, list = Array.from({ length: 17 }, (_, i) => ({ x: ((i + r() * 0.7) / 17) * w, tall: (0.16 + r() ** 2 * 0.72) * t, wide: (0.1 + r() * 0.12) * t, k: r() })).sort((a, b) => b.tall - a.tall);
  const base = g.createLinearGradient(0, y - 14, 0, h); base.addColorStop(0, '#2b2a62'); base.addColorStop(0.5, '#4b4a90'); base.addColorStop(1, 'rgba(75,74,144,0)'); g.fillStyle = base; g.fillRect(0, y - 14, w, h - y + 14);
  loop(g, w, () => { for (const f of list) { const s = g.createLinearGradient(f.x - f.wide, 0, f.x + f.wide, 0); s.addColorStop(0, '#6f73c4'); s.addColorStop(0.45, '#4a4a94'); s.addColorStop(1, '#25235a'); blade(g, f.x, y + 4, f.tall, (f.k - 0.5) * 10, f.wide, '#25235a'); g.fillStyle = s; g.beginPath(); g.moveTo(f.x - f.wide, y + 4); g.quadraticCurveTo(f.x - f.wide * 0.35, y - f.tall * 0.5, f.x + (f.k - 0.5) * 10, y - f.tall); g.quadraticCurveTo(f.x + f.wide * 0.3, y - f.tall * 0.45, f.x + f.wide, y + 4); g.fill(); } });
} };

export const CORNICE: Ribbon = { up: 0.04, down: 0.5, long: 3, draw(g, w, h, t) {
  const y = 0.04 * t, r = makeRng(31), line = (at: number, tall: number, a: string, b: string) => { const s = g.createLinearGradient(0, at, 0, at + tall); s.addColorStop(0, a); s.addColorStop(1, b); g.fillStyle = s; g.fillRect(0, at, w, tall); };
  const under = g.createLinearGradient(0, 0.3 * t, 0, h); under.addColorStop(0, 'rgba(70,26,8,.65)'); under.addColorStop(1, 'rgba(70,26,8,0)'); g.fillStyle = under; g.fillRect(0, 0.3 * t, w, h);
  line(0, 0.1 * t, '#fff2bd', '#f0be5c'); line(0.1 * t, 0.04 * t, '#8a4a1c', '#a5622a'); line(0.14 * t, 0.17 * t, '#f3cd77', '#d99a40'); line(0.31 * t, 0.05 * t, '#ffe59b', '#b8742c');
  g.lineWidth = 1.6; const n = 9;
  for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n) * w; g.strokeStyle = '#9a5a22'; fan(g, x, 0.305 * t, 3, 0.15 * t, Math.PI, Math.PI * 2, 6); g.beginPath(); g.arc(x, 0.305 * t, 0.15 * t, Math.PI, Math.PI * 2); g.stroke(); }
  // Ivy grows over it here and there.
  const vines = Array.from({ length: 5 }, () => [r() * w, r()]);
  loop(g, w, () => { for (const [x, a] of vines) for (let k = 0; k < 9; k++) { const px = x + Math.sin(k * 1.7 + a * 6) * 8, py = y + k * 0.05 * t; g.fillStyle = ['#4f8a34', '#6da544', '#3b6e2e'][k % 3]; g.beginPath(); g.ellipse(px, py, 7.5 - k * 0.35, 4.6, a * 3 + k, 0, 7); g.fill(); } });
} };

export const PARAPET: Ribbon = { up: 0.05, down: 0.72, long: 4, glow: 0.14, draw(g, w, h, t) {
  const line = (at: number, tall: number, a: string, b: string) => { const s = g.createLinearGradient(0, at, 0, at + tall); s.addColorStop(0, a); s.addColorStop(1, b); g.fillStyle = s; g.fillRect(0, at, w, tall); };
  const under = g.createLinearGradient(0, 0.26 * t, 0, h); under.addColorStop(0, 'rgba(6,8,34,.8)'); under.addColorStop(1, 'rgba(6,8,34,0)'); g.fillStyle = under; g.fillRect(0, 0.26 * t, w, h);
  line(0, 0.1 * t, '#fbf3ff', '#cdbff0'); line(0.1 * t, 0.035 * t, '#ffe9a8', '#c98d33'); line(0.135 * t, 0.13 * t, '#8f86c9', '#5a5299'); line(0.265 * t, 0.03 * t, '#ffe9a8', '#a8702a');
  g.fillStyle = '#3d3778'; for (let i = 0; i < 16; i++) { const x = ((i + 0.5) / 16) * w; g.beginPath(); g.moveTo(x - 6, 0.25 * t); g.lineTo(x, 0.155 * t); g.lineTo(x + 6, 0.25 * t); g.fill(); }
  // Light of the tube below.
  const glow = g.createLinearGradient(0, 0.27 * t, 0, 0.66 * t); glow.addColorStop(0, 'rgba(190,170,255,0)'); glow.addColorStop(0.45, 'rgba(210,190,255,.5)'); glow.addColorStop(1, 'rgba(150,130,255,0)'); g.fillStyle = glow; g.fillRect(0, 0.27 * t, w, 0.4 * t);
} };

/** Things that shine, and the light they throw on the ground. */
export const SHINE: Record<string, [string, number]> = { crystals: ['#8f7bff', 3.4], mushroom: ['#c77bff', 3], 'blue-shrooms': ['#3fd0ff', 2.8], 'neon-palm': ['#ff5fc8', 3.4], 'neon-shell': ['#ff8a5f', 3], 'neon-arrow': ['#4ff0ff', 3], skylight: ['#ffd27a', 2.6], torch: ['#ff9a3c', 3.6], alarm: ['#ff4a3a', 2.8] };

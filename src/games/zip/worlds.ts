/** How the four worlds of Zip look: ground, trims, light, water, far hills and everything that grows or stands there. */
import type { LandLook, Ribbon } from '../../kit/land';
import { fan, type G } from '../../kit/paint';
import type { Thing, VistaLook } from '../../kit/vista';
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
const loop = (g: G, w: number, draw: () => void) => { for (const dx of [-w, 0, w]) { g.save(); g.translate(dx, 0); draw(); g.restore(); } };
const blade = (g: G, x: number, y: number, tall: number, lean: number, thick: number, color: string) => {
  g.fillStyle = color; g.beginPath(); g.moveTo(x - thick, y); g.quadraticCurveTo(x - thick * 0.4 + lean * 0.3, y - tall * 0.6, x + lean, y - tall); g.quadraticCurveTo(x + thick * 0.8 + lean * 0.3, y - tall * 0.5, x + thick, y); g.fill();
};
/** A soft lower rim made of round drops. */
const drops = (g: G, w: number, top: number, n: number, depth: (i: number) => number) => {
  g.beginPath(); g.moveTo(0, top);
  for (let i = 0; i < n; i++) { const x0 = (i / n) * w, x1 = ((i + 1) / n) * w, d = depth(i); g.lineTo(x0, top + 6); g.bezierCurveTo(x0 + (x1 - x0) * 0.08, top + d * 1.25, x1 - (x1 - x0) * 0.08, top + d * 1.25, x1, top + 6); }
  g.lineTo(w, top); g.closePath();
};

const GRASS: Ribbon = { up: 0.3, down: 0.5, long: 4, draw(g, w, _h, t) {
  const r = makeRng(5), y = 0.3 * t, deep = Array.from({ length: 13 }, () => (0.16 + r() * 0.26) * t);
  g.save(); g.shadowColor = 'rgba(70,35,10,.55)'; g.shadowBlur = 9; g.shadowOffsetY = 5;
  const turf = g.createLinearGradient(0, y - 8, 0, y + 0.44 * t); turf.addColorStop(0, '#a4e34f'); turf.addColorStop(0.3, '#62bf3a'); turf.addColorStop(1, '#2a7d35'); g.fillStyle = turf;
  drops(g, w, y - 5, 13, i => deep[i]); g.fill(); g.restore();
  const long = Array.from({ length: 70 }, () => [r() * w, r(), r(), r()]), tall = Array.from({ length: 120 }, () => [r() * w, r(), r(), r()]);
  loop(g, w, () => {
    for (const [x, a, b, c] of long) blade(g, x, y + (0.02 + a * 0.12) * t, -(0.12 + b * 0.2) * t, (c - 0.5) * 12, 3, ['#4fae36', '#3a9438', '#7fd045'][Math.floor(a * 3)]);
    for (const [x, a, b, c] of tall) blade(g, x, y + 4, (0.1 + b * 0.2) * t, (c - 0.5) * 16, 2.6, ['#57b53a', '#8fdc4a', '#b9ee66', '#6cc640'][Math.floor(a * 4)]);
  });
} };

const MOSS: Ribbon = { up: 0.12, down: 0.62, long: 4, glow: 0.42, draw(g, w, _h, t) {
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
const FANGS: Ribbon = { up: 0.95, down: 0.2, long: 5, draw(g, w, h, t) {
  const r = makeRng(23), y = 0.95 * t, list = Array.from({ length: 17 }, (_, i) => ({ x: ((i + r() * 0.7) / 17) * w, tall: (0.16 + r() ** 2 * 0.72) * t, wide: (0.1 + r() * 0.12) * t, k: r() })).sort((a, b) => b.tall - a.tall);
  const base = g.createLinearGradient(0, y - 14, 0, h); base.addColorStop(0, '#2b2a62'); base.addColorStop(0.5, '#4b4a90'); base.addColorStop(1, 'rgba(75,74,144,0)'); g.fillStyle = base; g.fillRect(0, y - 14, w, h - y + 14);
  loop(g, w, () => { for (const f of list) { const s = g.createLinearGradient(f.x - f.wide, 0, f.x + f.wide, 0); s.addColorStop(0, '#6f73c4'); s.addColorStop(0.45, '#4a4a94'); s.addColorStop(1, '#25235a'); blade(g, f.x, y + 4, f.tall, (f.k - 0.5) * 10, f.wide, '#25235a'); g.fillStyle = s; g.beginPath(); g.moveTo(f.x - f.wide, y + 4); g.quadraticCurveTo(f.x - f.wide * 0.35, y - f.tall * 0.5, f.x + (f.k - 0.5) * 10, y - f.tall); g.quadraticCurveTo(f.x + f.wide * 0.3, y - f.tall * 0.45, f.x + f.wide, y + 4); g.fill(); } });
} };

const CORNICE: Ribbon = { up: 0.04, down: 0.5, long: 3, draw(g, w, h, t) {
  const y = 0.04 * t, r = makeRng(31), line = (at: number, tall: number, a: string, b: string) => { const s = g.createLinearGradient(0, at, 0, at + tall); s.addColorStop(0, a); s.addColorStop(1, b); g.fillStyle = s; g.fillRect(0, at, w, tall); };
  const under = g.createLinearGradient(0, 0.3 * t, 0, h); under.addColorStop(0, 'rgba(70,26,8,.65)'); under.addColorStop(1, 'rgba(70,26,8,0)'); g.fillStyle = under; g.fillRect(0, 0.3 * t, w, h);
  line(0, 0.1 * t, '#fff2bd', '#f0be5c'); line(0.1 * t, 0.04 * t, '#8a4a1c', '#a5622a'); line(0.14 * t, 0.17 * t, '#f3cd77', '#d99a40'); line(0.31 * t, 0.05 * t, '#ffe59b', '#b8742c');
  g.lineWidth = 1.6; const n = 9;
  for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n) * w; g.strokeStyle = '#9a5a22'; fan(g, x, 0.305 * t, 3, 0.15 * t, Math.PI, Math.PI * 2, 6); g.beginPath(); g.arc(x, 0.305 * t, 0.15 * t, Math.PI, Math.PI * 2); g.stroke(); }
  // Ivy grows over it here and there.
  const vines = Array.from({ length: 5 }, () => [r() * w, r()]);
  loop(g, w, () => { for (const [x, a] of vines) for (let k = 0; k < 9; k++) { const px = x + Math.sin(k * 1.7 + a * 6) * 8, py = y + k * 0.05 * t; g.fillStyle = ['#4f8a34', '#6da544', '#3b6e2e'][k % 3]; g.beginPath(); g.ellipse(px, py, 7.5 - k * 0.35, 4.6, a * 3 + k, 0, 7); g.fill(); } });
} };

const PARAPET: Ribbon = { up: 0.05, down: 0.72, long: 4, glow: 0.14, draw(g, w, h, t) {
  const line = (at: number, tall: number, a: string, b: string) => { const s = g.createLinearGradient(0, at, 0, at + tall); s.addColorStop(0, a); s.addColorStop(1, b); g.fillStyle = s; g.fillRect(0, at, w, tall); };
  const under = g.createLinearGradient(0, 0.26 * t, 0, h); under.addColorStop(0, 'rgba(6,8,34,.8)'); under.addColorStop(1, 'rgba(6,8,34,0)'); g.fillStyle = under; g.fillRect(0, 0.26 * t, w, h);
  line(0, 0.1 * t, '#fbf3ff', '#cdbff0'); line(0.1 * t, 0.035 * t, '#ffe9a8', '#c98d33'); line(0.135 * t, 0.13 * t, '#8f86c9', '#5a5299'); line(0.265 * t, 0.03 * t, '#ffe9a8', '#a8702a');
  g.fillStyle = '#3d3778'; for (let i = 0; i < 16; i++) { const x = ((i + 0.5) / 16) * w; g.beginPath(); g.moveTo(x - 6, 0.25 * t); g.lineTo(x, 0.155 * t); g.lineTo(x + 6, 0.25 * t); g.fill(); }
  // Light of the tube below.
  const glow = g.createLinearGradient(0, 0.27 * t, 0, 0.66 * t); glow.addColorStop(0, 'rgba(190,170,255,0)'); glow.addColorStop(0.45, 'rgba(210,190,255,.5)'); glow.addColorStop(1, 'rgba(150,130,255,0)'); g.fillStyle = glow; g.fillRect(0, 0.27 * t, w, 0.4 * t);
} };

export const LOOKS: WorldLook[] = [
  { // Sunny Shore
    ground: 'ground/sand', halo: 0, accent: '#ffb84a', dust: '#f2dcae', board: ['#d99a5b', '#8a5227'], post: '#a8693a', thorn: ['#7d2b4a', '#ff7a6b'], lift: 'turtle',
    land: { tile: 6, tint: '#ffe9cf', deep: '#7a4326', dark: 0.72, trim: { top: '#6cc243', lip: '#a4e34f', thick: 0.07, edge: GRASS } },
    sun: { color: '#fff0d2', power: 2.5, from: [-4, 9, 8], rim: '#8fe4ff', back: 1.1, sky: '#d8f4ff', under: '#d9a565', fill: 0.95 },
    behind: [['palm', 3.4, 4, 0.03, 0.03], ['fern', 1, 3], ['banana', 2.4, 2, 0.05, 0.025], ['hibiscus', 1.15, 3, 0.08], ['umbrella', 2, 1, 0.04]], every: 3.2,
    before: [['grass', 0.55, 5, 0.12, 0.05], ['shells', 0.42, 2, 0.15], ['hibiscus', 0.75, 1, 0.12]],
    vista: {
      painting: 'worlds/lagoon', horizon: 0.4, at: 0.45, sky: '#dcd2bb', zenith: '#6fb9d8', floor: '#2aa9a6', haze: '#a9d3c6',
      water: { near: '#12aeb0', far: '#79d9d0', light: '#ffffff', soil: '#7d5a2c', deep: '#07617f' },
      ridges: [
        { z: -10, pace: 0.46, rise: 0.4, swing: 1.9, haze: 0.46, lip: '#a9cf86', dark: 0.95, every: 5, things: [['palm', 3.6, 3], ['fern', 1.4, 2], ['banana', 2.8, 2]] },
        { z: -5.2, pace: 0.74, rise: -0.9, swing: 1.5, haze: 0.15, lip: '#8fd05a', dark: 0.9, every: 4, things: [['palm', 4, 4, 0.05, 0.02], ['fern', 1.3, 3], ['banana', 2.8, 2], ['hibiscus', 1.3, 2], ['boat', 1.7, 0.6]] },
      ],
    },
  },
  { // Crystal Caves
    ground: 'ground/rock', halo: 0.2, accent: '#5fe6ff', dust: '#a9b6ff', board: ['#8b7bd0', '#3d3478'], post: '#6d62b8', thorn: ['#3a1f78', '#ff5fc8'], lift: 'crystal',
    land: { tile: 5, tint: '#c9ccff', deep: '#140f38', dark: 0.8, trim: { top: '#1c8f97', lip: '#5ff0e0', thick: 0.06, edge: MOSS, hang: FANGS } },
    sun: { color: '#cfe4ff', power: 2.1, from: [-3, 9, 8], rim: '#c06bff', back: 1.7, sky: '#8fc0ff', under: '#3a2a8a', fill: 0.85 },
    behind: [['crystals', 1.5, 4, 0.08], ['mushroom', 1.7, 3, 0.06], ['blue-shrooms', 1.2, 3, 0.08], ['stalagmite', 2, 3, 0.05]], every: 3.4,
    before: [['blue-shrooms', 0.6, 3, 0.12], ['crystals', 0.6, 2, 0.14]],
    vista: {
      painting: 'worlds/cave', horizon: 0.3, at: 0.36, sky: '#0a1222', zenith: '#050714', floor: '#0f2038', haze: '#1d3566',
      water: { near: '#0c4d86', far: '#2b6aa8', light: '#8fe6ff', foam: '#9fe8ff', soil: '#1c2f5e', deep: '#071d47' },
      ridges: [
        { z: -10, pace: 0.46, rise: 0.2, swing: 1.8, haze: 0.5, lip: '#3f78b8', dark: 0.85, every: 5, things: [['stalagmite', 2.6, 3], ['crystals', 2, 2], ['mushroom', 2.2, 1]] },
        { z: -5.2, pace: 0.74, rise: -0.9, swing: 1.5, haze: 0.2, lip: '#35a5b8', dark: 0.8, every: 4, things: [['stalagmite', 2.4, 3], ['crystals', 1.9, 3], ['mushroom', 2.1, 2], ['blue-shrooms', 1.4, 2]] },
        { z: -7.4, pace: 0.6, rise: 11, swing: 1.6, haze: 0.5, lip: '#2f4f92', dark: 0.7, every: 3, over: true, things: [['stalagmite', 2.4, 3], ['stalagmite', 1.4, 3]] },
      ],
    },
  },
  { // Golden Ruins
    ground: 'ground/gold', halo: 0, accent: '#ffd05a', dust: '#f6d9a0', board: ['#e0a860', '#8f5424'], post: '#c98b3e', thorn: ['#7a2030', '#ff7f50'], lift: 'slab',
    land: { tile: 6, tint: '#ffe2b0', deep: '#6b2c1c', dark: 0.7, trim: { top: '#f3cd7c', lip: '#fff0bb', thick: 0.05, rough: 0.5, metal: 0.12, edge: CORNICE } },
    sun: { color: '#ffd9a0', power: 2.6, from: [-5, 7, 8], rim: '#ff6f8f', back: 1.5, sky: '#ffc9b0', under: '#8a3a4a', fill: 0.8 },
    behind: [['column', 3.1, 4, 0.02], ['arch', 3.5, 2, 0.02], ['urn', 1.05, 3, 0.04], ['ruin', 2.7, 2, 0.03], ['fern', 1, 3], ['seahorse', 2.1, 1, 0.03], ['hibiscus', 1.1, 2, 0.08]], every: 3.4,
    before: [['fern', 0.6, 3, 0.12], ['grass', 0.45, 2, 0.12]],
    vista: {
      painting: 'worlds/palace', horizon: 0.3, at: 0.38, sky: '#ac5c5b', zenith: '#43245f', floor: '#7d3d2d', haze: '#d98a62',
      water: { near: '#a8482f', far: '#e79a5c', light: '#ffe2a0', foam: '#ffe9c0', soil: '#8f5320', deep: '#5a1f38' },
      ridges: [
        { z: -10, pace: 0.46, rise: 0.4, swing: 1.8, haze: 0.46, lip: '#f0b878', dark: 0.9, every: 5, things: [['column', 3.6, 3], ['ruin', 3.2, 2], ['arch', 4, 2], ['palm', 3.4, 1]] },
        { z: -5.2, pace: 0.74, rise: -0.9, swing: 1.5, haze: 0.16, lip: '#f5cf86', dark: 0.85, every: 4, things: [['column', 3.8, 3], ['ruin', 3.2, 2], ['arch', 4, 2], ['fern', 1.4, 2], ['seahorse', 2.6, 1]] },
      ],
    },
  },
  { // Neon Roofs
    ground: 'ground/neon', halo: 0.16, accent: '#ff6fd8', dust: '#b9b4ff', board: ['#b9b0ea', '#4a4290'], post: '#7a72c0', thorn: ['#2a2468', '#ff4fb0'], lift: 'disc',
    land: { tile: 5, tint: '#d6dcff', deep: '#10133c', dark: 0.42, trim: { top: '#5a5299', lip: '#efe6ff', thick: 0.05, rough: 0.45, metal: 0.15, edge: PARAPET, tubes: { colors: ['#39f0ff', '#ff4fc4', '#ffc24a'], at: 0.44, r: 0.036 } } },
    sun: { color: '#dfe6ff', power: 2.1, from: [-3, 8, 9], rim: '#ff4fc0', back: 2, sky: '#8fa8ff', under: '#5a2a8a', fill: 0.85 },
    behind: [['water-tank', 3, 2, 0.02], ['spire', 3.8, 2, 0.02], ['vent', 1.15, 3, 0.04], ['pot-palm', 1.8, 3, 0.03], ['neon-palm', 2.5, 2, 0.02], ['neon-shell', 1.9, 1.6, 0.02], ['neon-arrow', 1.7, 1.2, 0.02], ['skylight', 1.05, 2, 0.05], ['lounger', 1, 1.5, 0.06]], every: 3.3,
    before: [],
    vista: {
      painting: 'worlds/neon', horizon: 0.27, at: 0.36, sky: '#121e3a', zenith: '#060920', floor: '#0d1730', haze: '#26356e',
      water: { near: '#0b1c4a', far: '#25408a', light: '#ff9fe0', foam: '#8fb8ff', soil: '#2b2560', deep: '#070d2c' },
      ridges: [
        { z: -10, pace: 0.46, rise: 0.8, swing: 2.4, haze: 0.42, lip: '#7a74c8', dark: 0.8, every: 5, block: 4.5, things: [['spire', 4, 3], ['water-tank', 3, 2], ['neon-palm', 3, 1]] },
        { z: -5.2, pace: 0.74, rise: -0.8, swing: 2, haze: 0.12, lip: '#a49be8', dark: 0.75, every: 4, block: 3.8, things: [['water-tank', 3.2, 3], ['spire', 4, 2], ['neon-palm', 2.8, 1.4], ['neon-shell', 2.2, 1], ['vent', 1.3, 2], ['pot-palm', 2, 1]] },
      ],
    },
  },
];
/** Things that shine, and the light they throw on the ground. */
export const SHINE: Record<string, [string, number]> = { crystals: ['#8f7bff', 3.4], mushroom: ['#c77bff', 3], 'blue-shrooms': ['#3fd0ff', 2.8], 'neon-palm': ['#ff5fc8', 3.4], 'neon-shell': ['#ff8a5f', 3], 'neon-arrow': ['#4ff0ff', 3], skylight: ['#ffd27a', 2.6] };

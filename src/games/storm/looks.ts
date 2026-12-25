/** The four places of Storm Fort: jungle, old fort, storm rig and the captain's ship, all under one long thunderstorm. */
import type { Ribbon } from '../../kit/land';
import { blade, drops, loop, turf, type WorldLook } from '../../kit/side/look';
import type { G } from '../../kit/paint';
import { makeRng } from '../../rules/rng';

export type LookName = 'jungle' | 'fort' | 'rig' | 'cabin';

const band = (g: G, w: number, at: number, tall: number, a: string, b: string) => { const s = g.createLinearGradient(0, at, 0, at + tall); s.addColorStop(0, a); s.addColorStop(1, b); g.fillStyle = s; g.fillRect(0, at, w, tall); };
const under = (g: G, w: number, from: number, to: number, rgb: string) => band(g, w, from, to - from, `rgba(${rgb},.7)`, `rgba(${rgb},0)`);

/** Wet leaves and grass at night. */
const BRUSH = turf(['#8fd97a', '#3c9a5a', '#175243'], ['#2f8a55', '#1f6b4c', '#58b56a'], ['#3b9c5b', '#6fc873', '#9fe08a', '#4fae62'], 'rgba(8,10,28,.7)');

/** A stone kerb with moss growing over it. */
const KERB: Ribbon = { up: 0.12, down: 0.56, long: 5, draw(g, w, h, t) {
  const r = makeRng(17), y = 0.12 * t, cuts = Array.from({ length: 6 }, (_, i) => ((i + 0.2 + r() * 0.6) / 6) * w), moss = Array.from({ length: 9 }, () => [r() * w, r(), r()]), tufts = Array.from({ length: 46 }, () => [r() * w, r(), r(), r()]);
  under(g, w, y + 0.24 * t, h, '8,10,26'); band(g, w, y - 3, 0.09 * t, '#eef2e2', '#b9c3b4'); band(g, w, y + 0.08 * t, 0.17 * t, '#98a497', '#66736e'); band(g, w, y + 0.24 * t, 0.03 * t, '#3b4648', '#2b3338');
  g.strokeStyle = 'rgba(30,38,44,.75)'; g.lineWidth = 2.5; for (const x of cuts) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 2, y + 0.25 * t); g.stroke(); }
  loop(g, w, () => {
    for (const [x, a, b] of moss) for (let k = 0; k < 11; k++) { const px = x + (k - 5) * (5 + b * 4), d = (1 - Math.abs(k - 5) / 6) * (0.1 + a * 0.3) * t; g.fillStyle = ['#4d8f4a', '#6fb455', '#38703f'][k % 3]; g.beginPath(); g.ellipse(px, y + d * 0.45, 7, 3 + d * 0.55, 0, 0, 7); g.fill(); }
    for (const [x, a, b, c] of tufts) blade(g, x, y + 3, (0.05 + b * 0.09) * t, (c - 0.5) * 12, 2.2, ['#5da84f', '#8ccb62', '#3f8648'][Math.floor(a * 3)]);
  });
} };

/** A steel edge with warning stripes. */
const HAZARD: Ribbon = { up: 0.05, down: 0.58, long: 3, draw(g, w, h, t) {
  const y = 0.05 * t; under(g, w, y + 0.3 * t, h, '2,16,20'); band(g, w, 0, y + 0.07 * t, '#e6fbff', '#8fb6be'); band(g, w, y + 0.07 * t, 0.2 * t, '#ffd04a', '#d28a1c');
  g.save(); g.beginPath(); g.rect(0, y + 0.07 * t, w, 0.2 * t); g.clip(); g.fillStyle = '#1b2a30'; const n = 9, s = w / n; for (let i = -1; i <= n; i++) { const x = i * s; g.beginPath(); g.moveTo(x, y + 0.27 * t); g.lineTo(x + s * 0.5, y + 0.27 * t); g.lineTo(x + s * 0.5 + 0.2 * t, y + 0.07 * t); g.lineTo(x + 0.2 * t, y + 0.07 * t); g.fill(); }
  g.restore(); band(g, w, y + 0.27 * t, 0.05 * t, '#c9e2e6', '#4d6f78'); g.fillStyle = '#e9fbff'; for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(((i + 0.5) / 12) * w, y + 0.295 * t, 2.6, 0, 7); g.fill(); }
} };

/** The ship's side: a rounded wooden rail, a line of brass and a rope under it. */
const GUNWALE: Ribbon = { up: 0.05, down: 0.6, long: 3, draw(g, w, h, t) {
  const y = 0.05 * t; under(g, w, y + 0.32 * t, h, '20,8,6'); band(g, w, 0, y + 0.1 * t, '#f0bd80', '#a86a38'); band(g, w, y + 0.1 * t, 0.05 * t, '#fff0b8', '#c08a34'); band(g, w, y + 0.15 * t, 0.17 * t, '#7d4a26', '#4a2814');
  const n = 26, c = y + 0.35 * t; for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n) * w, s = g.createLinearGradient(x - 6, c - 6, x + 6, c + 7); s.addColorStop(0, '#f1dcab'); s.addColorStop(1, '#8d6a3c'); g.fillStyle = s; g.beginPath(); g.ellipse(x, c, 8.6, 4.4, 0.75, 0, 7); g.fill(); }
  g.fillStyle = '#ffe7a0'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(((i + 0.5) / 6) * w, y + 0.235 * t, 4, 0, 7); g.fill(); }
} };
/** Roots and drops under wet ceilings. */
const ROOTS: Ribbon = { up: 0.5, down: 0.12, long: 4, draw(g, w, h, t) {
  const r = makeRng(41), y = 0.5 * t, list = Array.from({ length: 22 }, () => [r() * w, r(), r(), r()]);
  band(g, w, y - 8, h - y + 8, 'rgba(24,24,38,.9)', 'rgba(24,24,38,0)'); drops(g, w, y - 8, 1, () => 0);
  loop(g, w, () => { for (const [x, a, b, c] of list) blade(g, x, y + 4, (0.1 + a * 0.36) * t, (b - 0.5) * 26, 2 + c * 3, ['#3b3440', '#4b4148', '#2a2a3a'][Math.floor(c * 3)]); });
} };

const NIGHT = { color: '#dfe6ff', power: 2.15, from: [-4, 8, 8] as [number, number, number], rim: '#9b7bff', back: 2, sky: '#93a6ff', under: '#33265e', fill: 0.86 };

export const LOOKS: Record<LookName, WorldLook> = {
  jungle: {
    ground: 'ground/jungle', halo: 0.2, accent: '#ffb347', dust: '#b9a68c', board: ['#a26d3e', '#55331c'], post: '#8f5f38', thorn: ['#5a3a1c', '#ffcf7a'], lift: 'slab',
    land: { tile: 6, tint: '#dfe4f2', deep: '#10142b', dark: 0.72, trim: { grain: 'grass', top: '#3f9d5b', lip: '#8fdf82', thick: 0.07, edge: BRUSH, hang: ROOTS } }, sun: NIGHT,
    behind: [['banana', 2.3, 4, 0.04, 0.05], ['fern', 1.1, 3, 0.07, 0.05], ['palm', 4.2, 1.6, 0.03, 0.03], ['tower', 4.4, 1.3, 0.02], ['torch', 1.9, 1.6, 0.02], ['hibiscus', 1.1, 1.6, 0.08, 0.04], ['ruin', 2.5, 1.1, 0.03], ['sandbags', 0.95, 1.4, 0.05]], every: 3.3,
    before: [['fern', 0.62, 3, 0.12, 0.07], ['grass', 0.5, 3, 0.12, 0.08]],
    vista: {
      painting: 'worlds/jungle', horizon: 0.44, at: 0.46, sky: '#2f384b', zenith: '#161b30', floor: '#131b1f', haze: '#4a5676',
      water: { near: '#1c4d5e', far: '#4d7d96', light: '#b9ccff', foam: '#dbe6ff', soil: '#2a3432', deep: '#0b2233' },
      ridges: [
        { z: -10, pace: 0.46, rise: 0.2, swing: 1.7, haze: 0.5, lip: '#5f8a86', dark: 0.85, every: 4.4, things: [['palm', 4.4, 3, 0.05, 0.03], ['tower', 4.2, 1.4, 0.02], ['banana', 2.6, 3, 0.05, 0.04]] },
        { z: -5.2, pace: 0.74, rise: -0.9, swing: 1.5, haze: 0.22, lip: '#4f9a72', dark: 0.72, every: 3.6, things: [['banana', 2.6, 4, 0.05, 0.05], ['palm', 4.4, 2, 0.04, 0.03], ['fern', 1.4, 3, 0.08, 0.05], ['ruin', 2.8, 1, 0.03]] },
      ],
    },
  },
  fort: {
    ground: 'ground/fort', halo: 0.2, accent: '#ffb347', dust: '#c3c8bf', board: ['#a26d3e', '#55331c'], post: '#8f5f38', thorn: ['#3c434d', '#dfe8f2'], lift: 'slab',
    land: { tile: 6, tint: '#dfe6f4', deep: '#12162c', dark: 0.72, trim: { grain: 'stone', top: '#aab5a6', lip: '#e9eedd', thick: 0.06, edge: KERB, hang: ROOTS } }, sun: NIGHT,
    behind: [['torch', 1.9, 4, 0.02], ['sandbags', 0.95, 2.6, 0.05], ['ruin', 2.6, 2, 0.03], ['barricade', 1.5, 1.8, 0.04], ['arch', 3.4, 1.3, 0.02], ['banana', 2.2, 1.6, 0.04, 0.05], ['urn', 1.05, 1, 0.04]], every: 3.5,
    before: [['grass', 0.45, 3, 0.12, 0.08], ['fern', 0.55, 2, 0.12, 0.07]],
    vista: {
      painting: 'worlds/fort', horizon: 0.46, at: 0.47, sky: '#313853', zenith: '#161b33', floor: '#151b22', haze: '#525c80',
      water: { near: '#1c4d5e', far: '#4d7d96', light: '#b9ccff', foam: '#dbe6ff', soil: '#3a4240', deep: '#0b2233' },
      ridges: [
        { z: -10, pace: 0.46, rise: 0.5, swing: 1.9, haze: 0.48, lip: '#8a96a6', dark: 0.85, every: 4.6, block: 4.6, things: [['tower', 4.2, 2, 0.02], ['palm', 4.4, 2, 0.05, 0.03], ['ruin', 3, 2, 0.03]] },
        { z: -5.2, pace: 0.74, rise: -0.9, swing: 1.6, haze: 0.2, lip: '#8fa092', dark: 0.72, every: 3.8, block: 3.6, things: [['ruin', 2.9, 3, 0.03], ['arch', 3.8, 2, 0.02], ['banana', 2.4, 2, 0.05, 0.05], ['sandbags', 1, 1, 0.05]] },
      ],
    },
  },
  rig: {
    ground: 'ground/steel', halo: 0.2, accent: '#ffd04a', dust: '#bfe3ea', board: ['#7f9ba4', '#38525b'], post: '#6d8a94', thorn: ['#233840', '#ff6a4a'], lift: 'disc',
    land: { tile: 5, tint: '#e2f3f7', deep: '#062027', dark: 0.62, rough: 0.55, trim: { grain: 'plate', top: '#587c86', lip: '#c4e4ea', thick: 0.05, rough: 0.4, metal: 0.25, edge: HAZARD } },
    sun: { ...NIGHT, color: '#dff4ff', rim: '#4ff0e0', sky: '#8fd6ff', under: '#123a4a' },
    behind: [['pipe', 1.9, 3, 0.03], ['steel-crate', 1.5, 2.6, 0.04], ['barrel', 1.25, 3, 0.04], ['alarm', 1.4, 2.4, 0.02], ['vent', 1.25, 1.6, 0.04], ['water-tank', 3, 1, 0.02]], every: 3.4, before: [],
    vista: {
      painting: 'worlds/storm', horizon: 0.42, at: 0.44, sky: '#172d3a', zenith: '#08161f', floor: '#06141b', haze: '#33606e',
      water: { near: '#0f4f59', far: '#3a828e', light: '#b8f4ff', foam: '#e2fbff', soil: '#1b444b', deep: '#052630' },
      ridges: [
        { z: -10, pace: 0.46, rise: 0.4, swing: 2.2, haze: 0.5, lip: '#6d98a2', dark: 0.8, every: 5, block: 4.4, things: [['water-tank', 3, 2, 0.02], ['pipe', 2.2, 2, 0.03], ['alarm', 1.8, 1, 0.02]] },
        { z: -5.2, pace: 0.74, rise: -0.9, swing: 1.9, haze: 0.2, lip: '#86b0b8', dark: 0.72, every: 4, block: 3.6, things: [['steel-crate', 1.6, 3, 0.04], ['pipe', 2.1, 3, 0.03], ['water-tank', 3, 1.4, 0.02], ['barrel', 1.3, 2, 0.04], ['vent', 1.4, 1, 0.04]] },
      ],
    },
  },
  cabin: {
    ground: 'ground/hull', halo: 0.2, accent: '#ffcf5a', dust: '#d9b98c', board: ['#b27c46', '#5a351d'], post: '#a86f3c', thorn: ['#4a2a18', '#ffd98a'], lift: 'slab',
    land: { tile: 6, tint: '#f2e6da', deep: '#1a0f12', dark: 0.68, trim: { grain: 'plank', top: '#c08850', lip: '#f3c88f', thick: 0.06, rough: 0.6, edge: GUNWALE } },
    sun: { ...NIGHT, color: '#ffeeda', rim: '#7f9bff', sky: '#9fb2ff', under: '#4a2a3a' },
    behind: [['barrel', 1.25, 3, 0.04], ['chest', 1.15, 2, 0.05], ['torch', 1.9, 3, 0.02], ['bubble-crate', 1.4, 1.6, 0.04], ['sandbags', 0.95, 1.2, 0.05], ['barricade', 1.5, 1, 0.04]], every: 3.7, before: [],
    vista: {
      painting: 'worlds/ship', horizon: 0.58, at: 0.52, sky: '#282d39', zenith: '#11141f', floor: '#1b2530', haze: '#41485c',
      water: { near: '#17384c', far: '#4a6a82', light: '#c3d8ff', foam: '#e6eeff', soil: '#4a3524', deep: '#0b1c2c' },
      ridges: [{ z: -5.2, pace: 0.74, rise: -1.2, swing: 1.2, haze: 0.24, lip: '#b98550', dark: 0.7, every: 4.4, block: 5, things: [['barrel', 1.3, 3, 0.04], ['chest', 1.2, 1.6, 0.05], ['torch', 2, 2, 0.02], ['steel-crate', 1.4, 1, 0.04]] }],
    },
  },
};

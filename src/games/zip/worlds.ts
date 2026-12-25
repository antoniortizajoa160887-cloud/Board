/** How the four worlds of Zip look. */
import { CORNICE, FANGS, GRASS, MOSS, PARAPET, type WorldLook } from '../../kit/side/look';

export const LOOKS: WorldLook[] = [
  { // Sunny Shore
    ground: 'ground/sand', halo: 0, accent: '#ffb84a', dust: '#f2dcae', board: ['#d99a5b', '#8a5227'], post: '#a8693a', thorn: ['#7d2b4a', '#ff7a6b'], lift: 'turtle',
    land: { tile: 6, tint: '#ffe9cf', deep: '#7a4326', dark: 0.72, trim: { grain: 'grass', top: '#6cc243', lip: '#a4e34f', thick: 0.07, edge: GRASS } },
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
    land: { tile: 5, tint: '#c9ccff', deep: '#140f38', dark: 0.8, trim: { grain: 'grass', top: '#1c8f97', lip: '#5ff0e0', thick: 0.06, edge: MOSS, hang: FANGS } },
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
    land: { tile: 6, tint: '#ffe2b0', deep: '#6b2c1c', dark: 0.7, trim: { grain: 'stone', top: '#f3cd7c', lip: '#fff0bb', thick: 0.05, rough: 0.5, metal: 0.12, edge: CORNICE } },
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

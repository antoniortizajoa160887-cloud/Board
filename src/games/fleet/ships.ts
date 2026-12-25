/** The five ships, built in code. One square of the sea is one unit long; bows point to +x. */
import * as THREE from 'three';
import { Forge } from '../../kit/forge';
import type { P2 } from '../../kit/shapes';
import { SHIPS } from '../../rules/fleet';

const HULL = '#3c55ae', RED = '#a2263a', DECK = '#c3935a', IVORY = '#f3ead6', GOLD = '#e2a94c', DARK = '#1c2550', CORAL = '#d9492f', GLASS = '#8ff0ff';

/** Seen from above: a round stern and a sharp bow. `k` makes it narrower, for bands and decks. */
function outline(l: number, b: number, inset = 0): P2[] {
  const s = new THREE.Shape(), h = l / 2 - inset, w = b / 2 - inset, m = h - Math.min(1.25, l * 0.34);
  s.moveTo(-h + 0.14, -w); s.lineTo(m, -w); s.quadraticCurveTo(h - 0.18, -w * 0.72, h, 0); s.quadraticCurveTo(h - 0.18, w * 0.72, m, w); s.lineTo(-h + 0.14, w); s.quadraticCurveTo(-h, w, -h, w * 0.45); s.lineTo(-h, -w * 0.45); s.quadraticCurveTo(-h, -w, -h + 0.14, -w);
  return s.getPoints(7).slice(0, -1).map(p => [p.x, p.y]);
}
function hull(f: Forge, l: number, b: number) {
  f.slab(outline(l * 0.97, b * 0.9), 0.1, RED, -0.06).slab(outline(l, b), 0.24, HULL, 0.03, 0.05).slab(outline(l + 0.02, b + 0.02), 0.035, GOLD, 0.13, 0, { glow: 0.12 }).slab(outline(l, b, 0.06), 0.02, DECK, 0.262);
}
/** A gun house with two barrels that point to the bow (or the stern). */
function gun(f: Forge, x: number, y: number, s = 1, back = false) {
  const k = back ? -1 : 1;
  f.rod(0.115 * s, 0.14 * s, 0.05 * s, GOLD, x, y, 0, { glow: 0.1 }).box(0.24 * s, 0.11 * s, 0.22 * s, IVORY, x, y + 0.04 * s, 0, 0.035 * s);
  for (const z of [-0.055, 0.055]) f.pipe(0.022 * s, 0.26 * s, DARK, x + k * 0.22 * s, y + 0.1 * s, z * s);
}
function funnel(f: Forge, x: number, y: number, s = 1) {
  f.rod(0.085 * s, 0.1 * s, 0.3 * s, CORAL, x, y, 0, { rz: 0.12 }).rod(0.093 * s, 0.095 * s, 0.05 * s, GOLD, x - 0.013, y + 0.15 * s, 0, { rz: 0.12, glow: 0.12 }).rod(0.088 * s, 0.086 * s, 0.045 * s, DARK, x - 0.036 * s, y + 0.28 * s, 0, { rz: 0.12 });
}
function house(f: Forge, x: number, y: number, w: number, d: number, h: number) {
  f.box(w, h, d, IVORY, x, y, 0, Math.min(0.05, h / 3)).box(w + 0.012, h * 0.3, d + 0.012, GLASS, x, y + h * 0.46, 0, 0, { glow: 0.5 }).box(w + 0.05, 0.025, d + 0.05, GOLD, x, y + h - 0.01, 0, 0, { glow: 0.12 });
}
function mast(f: Forge, x: number, y: number, h: number) { f.rod(0.013, 0.02, h, DARK, x, y).ball(0.03, '#ffd98a', x, y + h, 0, { glow: 0.9 }).box(0.02, 0.02, 0.22, GOLD, x, y + h * 0.66); }

const BUILD: ((f: Forge, l: number) => void)[] = [
  // The flagship: a flat deck for three sea planes.
  (f, l) => {
    f.slab(outline(l * 0.97, 0.56), 0.1, RED, -0.06).slab(outline(l, 0.62), 0.26, HULL, 0.03, 0.05).slab(outline(l + 0.02, 0.64), 0.035, GOLD, 0.14, 0, { glow: 0.12 });
    f.box(l * 0.86, 0.045, 0.74, '#b7834f', -0.1, 0.29, 0, 0.02).box(l * 0.8, 0.006, 0.02, IVORY, -0.1, 0.334, -0.1);
    for (let i = 0; i < 6; i++) f.box(0.2, 0.006, 0.026, '#ffd46a', -l * 0.36 + i * l * 0.145, 0.334, 0.06, 0, { glow: 0.3 });
    house(f, 0.45, 0.33, 0.5, 0.17, 0.17); f.box(0.24, 0.12, 0.14, IVORY, 0.47, 0.5, 0, 0.03); mast(f, 0.47, 0.6, 0.24);
    // The tower stands at the edge of the deck.
    for (const [x, z, a] of [[-1.55, 0.05, 0.5], [-0.85, 0.05, 0.5], [1.55, 0.02, 0]] as const) f.pipe(0.035, 0.27, '#fbf5e8', x, 0.385, z, { ry: a }).box(0.09, 0.014, 0.42, CORAL, x + 0.02, 0.385, z, 0, { ry: a }).ball(0.034, GLASS, x + 0.05, 0.415, z, { glow: 0.5 });
  },
  // The battleship: steps, two funnels, three gun houses.
  (f, l) => { hull(f, l, 0.66); house(f, -0.05, 0.27, 1.25, 0.4, 0.13); house(f, 0.2, 0.4, 0.55, 0.3, 0.14); funnel(f, -0.2, 0.4); funnel(f, -0.5, 0.4); mast(f, 0.3, 0.54, 0.3); gun(f, 1.05, 0.27, 1.1); gun(f, 0.72, 0.38, 0.9); f.rod(0.13, 0.15, 0.11, IVORY, 0.72, 0.27); gun(f, -1.05, 0.27, 1.1, true); },
  // The submarine: a long round body with a tower.
  (f, l) => {
    f.add(new THREE.CapsuleGeometry(0.24, l - 0.62, 6, 16).rotateZ(Math.PI / 2), '#2d6f78', 0, 0.09, 0, { sy: 0.9 }).add(new THREE.TorusGeometry(0.243, 0.016, 6, 22).rotateY(Math.PI / 2), GOLD, 0.62, 0.09, 0, { sy: 0.9, glow: 0.12 }).add(new THREE.TorusGeometry(0.243, 0.016, 6, 22).rotateY(Math.PI / 2), GOLD, -0.62, 0.09, 0, { sy: 0.9, glow: 0.12 });
    f.box(1.6, 0.03, 0.17, DECK, 0, 0.295, 0, 0.01).add(new THREE.CapsuleGeometry(0.11, 0.24, 4, 12).rotateZ(Math.PI / 2), IVORY, 0.12, 0.38, 0, { sy: 1.5 }).box(0.12, 0.05, 0.2, GLASS, 0.32, 0.4, 0, 0.015, { glow: 0.6 });
    f.rod(0.014, 0.014, 0.26, GOLD, 0.06, 0.48).pipe(0.018, 0.09, GOLD, 0.1, 0.74).box(0.26, 0.018, 0.6, GOLD, -1.2, 0.1).box(0.24, 0.42, 0.018, GOLD, -1.22, -0.05).box(0.16, 0.016, 0.46, GOLD, 0.95, 0.12);
  },
  // The destroyer: slim, one funnel, tubes on deck.
  (f, l) => { hull(f, l, 0.54); house(f, 0.28, 0.27, 0.5, 0.3, 0.16); funnel(f, -0.12, 0.28, 0.95); mast(f, 0.22, 0.43, 0.26); gun(f, 0.8, 0.27, 0.92); for (const z of [-0.07, 0, 0.07]) f.pipe(0.032, 0.42, GOLD, -0.6, 0.33, z, { ry: 0.5, glow: 0.1 }); f.rod(0.1, 0.12, 0.05, DARK, -0.6, 0.27); gun(f, -1.05, 0.27, 0.75, true); },
  // The patrol boat.
  (f, l) => { hull(f, l, 0.52); house(f, 0.02, 0.27, 0.46, 0.28, 0.17); mast(f, -0.1, 0.44, 0.24); gun(f, 0.52, 0.27, 0.8); f.box(0.2, 0.12, 0.015, CORAL, -0.74, 0.42, 0).rod(0.01, 0.01, 0.28, GOLD, -0.64, 0.27); },
];
const forms = new Map<number, THREE.BufferGeometry>();
export function shipForm(kind: number) {
  let g = forms.get(kind);
  if (!g) { const f = new Forge(); BUILD[kind](f, SHIPS[kind] - 0.2); g = f.build(); g.userData.shared = true; forms.set(kind, g); }
  return g;
}

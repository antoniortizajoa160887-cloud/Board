/** The signs of the gifts: once as small solid things for the picture, once as medals for the bar and the help page. */
import type * as THREE from 'three';
import { Forge } from '../../kit/forge';
import { flat, TREATS } from '../../kit/treats';
import type { Gift, Weapon } from '../../rules/storm';

type P = [number, number];
const FISH: P[] = [...Array.from({ length: 19 }, (_, i): P => { const a = -2.62 + (i / 18) * 5.24; return [0.06 + Math.cos(a) * 0.25, Math.sin(a) * 0.16]; }), [-0.34, 0.17], [-0.27, 0], [-0.34, -0.17]];
const ARROW: P[] = [[-0.31, 0.075], [0.03, 0.075], [0.03, 0.21], [0.33, 0], [0.03, -0.21], [0.03, -0.075], [-0.31, -0.075]];
const CREST: P[] = [[-0.33, -0.2], [-0.25, -0.08], [-0.15, 0.07], [-0.02, 0.18], [0.13, 0.21], [0.26, 0.14], [0.31, 0.02], [0.25, -0.02], [0.19, 0.06], [0.1, 0.06], [0.06, -0.03], [0.12, -0.11], [0.33, -0.13], [0.33, -0.2]];

/** Glass round it, light of it. */
export const TINT: Record<Gift | Weapon, [string, string]> = { bubble: ['#1d7d9f', '#8fe6ff'], fan: ['#96600c', '#ffd35c'], big: ['#4d2ca6', '#b995ff'], seek: ['#96245f', '#ff8ac8'], jet: ['#13509a', '#5fb8ff'], heart: ['#c2264f', '#ff6f91'], shield: ['#1d5f9c', '#c4ecff'], wave: ['#0b6f70', '#4ff0d8'] };

export const SIGNS: Record<Gift, () => THREE.BufferGeometry> = {
  heart: TREATS.heart, shield: TREATS.shield,
  fan: () => new Forge().ball(0.12, '#ffd84a', 0.16, 0.17, 0, { glow: 0.5 }).ball(0.12, '#ffd84a', 0.21, -0.03, 0, { glow: 0.5 }).ball(0.12, '#ffd84a', 0.1, -0.21, 0, { glow: 0.5 }).ball(0.08, '#fff4c8', -0.05, 0.09, 0, { glow: 0.5 }).ball(0.08, '#fff4c8', -0.05, -0.1, 0, { glow: 0.5 }).ball(0.07, '#fff4c8', -0.22, 0, 0, { glow: 0.6 }).build(),
  big: () => new Forge().ball(0.27, '#c6a8ff', 0, 0, 0, { glow: 0.4 }).ball(0.07, '#ffffff', -0.1, 0.12, 0.2, { glow: 1 }).build(),
  seek: () => flat(FISH, 0.1, '#ff8ac8', 0.5).ball(0.04, '#3a0c2a', 0.18, 0.04, 0.08).build(),
  jet: () => flat(ARROW, 0.1, '#7fd0ff', 0.55).build(),
  wave: () => flat(CREST, 0.12, '#5ff5dc', 0.5).build(),
};

const line = (path: P[]) => path.map(([x, y], i) => `${i ? 'L' : 'M'}${(27 + x * 52).toFixed(1)} ${(27 - y * 52).toFixed(1)}`).join('') + 'Z';
const HEART = 'M27 41.5 15.4 29.8C11 25.3 13.8 18 19.8 18c3 0 5.4 1.5 7.2 4.4C28.8 19.5 31.2 18 34.2 18c6 0 8.8 7.3 4.4 11.8Z', BADGE = 'M27 13.5 38.5 17.5v9c0 7.2-4.8 12.6-11.5 15.2-6.7-2.6-11.5-8-11.5-15.2v-9Z';
/** Round and gold-rimmed, for the bar and the help page. */
export function Medal({ gift, size = 54 }: { gift: Gift | Weapon; size?: number }) {
  const [color] = TINT[gift], c = '#fff6dc';
  return <svg width={size} height={size} viewBox="0 0 54 54" style={{ flex: 'none' }} aria-hidden="true">
    <circle cx="27" cy="27" r="26" fill={color} stroke="#ffdf96" stroke-width="2" />
    {gift === 'heart' && <path d={HEART} fill={c} />}{gift === 'shield' && <path d={BADGE} fill={c} />}
    {gift === 'seek' && <path d={line(FISH)} fill={c} />}{gift === 'seek' && <circle cx="36" cy="25" r="2.2" fill={color} />}{gift === 'jet' && <path d={line(ARROW)} fill={c} stroke={c} stroke-width="2" stroke-linejoin="round" />}{gift === 'wave' && <path d={line(CREST)} fill={c} stroke={c} stroke-width="1.5" stroke-linejoin="round" />}
    {gift === 'fan' && [[36, 18, 5.5], [39, 28.5, 5.5], [33, 38, 5.5], [24, 22, 3.8], [24, 32, 3.8], [15.5, 27, 3.2]].map(([x, y, r]) => <circle cx={x} cy={y} r={r} fill={c} />)}
    {gift === 'big' && <><circle cx="27" cy="27" r="13.5" fill={c} opacity="0.9" /><path d="M19 25a9 9 0 0 1 7-7" stroke={color} stroke-width="3" fill="none" stroke-linecap="round" /></>}
    {gift === 'bubble' && <><circle cx="27" cy="27" r="9.5" fill="none" stroke={c} stroke-width="3.4" /><circle cx="23.5" cy="23.5" r="2" fill={c} /></>}
  </svg>;
}

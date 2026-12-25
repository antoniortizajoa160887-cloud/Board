/** Where everybody sits and where things lie, for the round table on phones and the long one on computers. */
import type { View } from '../../engine/stage';
import type { Seat as Chair } from '../../kit/host';
import { ellipse, type P2 } from '../../kit/shapes';
import type { CharacterId } from '../../engine/assets';
import type { Two } from '../../lang';
import { STYLES, type Style } from '../../rules/holdem';

type P3 = [x: number, y: number, z: number];

export interface Friend { who: CharacterId; name: string; style: Style; size: number; about: Two; allin: Two; thanks: Two; bye: Two }

/** Clockwise from the player's left hand. */
export const CREW: Friend[] = [
  { who: 'moe', name: 'Moe', style: STYLES.rock, size: 1.56, about: ['I only play good cards.', 'Solo juego cartas buenas.'], allin: ['Now I mean it. All in!', 'Ahora va en serio. ¡Todo!'], thanks: ['Patience pays.', 'La paciencia paga.'], bye: ['I should have waited…', 'Debí esperar…'] },
  { who: 'pip', name: 'Pip', style: STYLES.curious, size: 1.36, about: ['I just want to see the next card!', '¡Solo quiero ver la próxima carta!'], allin: ['Everything! Wheee!', '¡Todo! ¡Yupi!'], thanks: ['I won? I won!', '¿Gané? ¡Gané!'], bye: ['All gone. That was fun!', 'Me quedé sin nada. ¡Qué divertido!'] },
  { who: 'coral', name: 'Coral', style: STYLES.steady, size: 1.5, about: ['First I count, then I bet.', 'Primero cuento, luego apuesto.'], allin: ['The numbers say: all in.', 'Las cuentas dicen: todo.'], thanks: ['Just as I counted.', 'Justo como lo calculé.'], bye: ['That was not in my numbers.', 'Eso no salía en mis cuentas.'] },
  { who: 'zip', name: 'Zip', style: STYLES.daring, size: 1.44, about: ['Who needs good cards?', '¿Quién necesita buenas cartas?'], allin: ['All in! Catch me!', '¡Todo! ¡Atrápame!'], thanks: ['Too fast for you!', '¡Demasiado rápido!'], bye: ['Next time I win.', 'La próxima gano yo.'] },
];

export interface Spot {
  chair: Chair | null;
  plate: P3;
  note: P3;
  /** Both cards lie side by side: closed in front of the player, and open for everybody. */
  cards: { x: number; z: number; turn: number; scale: number; gap: number };
  open: { x: number; z: number; turn: number; scale: number; gap: number };
  bet: P2;
  /** Where chips come from and go to. */
  home: P2;
  /** The name of the hand at the end. */
  hand: P3;
}

export interface Plan {
  wide: boolean;
  shape: P2[];
  dealer: Chair;
  deck: { x: number; z: number; scale: number };
  spots: Spot[];
  /** How far the ornament at the edge reaches in. */
  band: number;
  board: { z: number; gap: number; scale: number };
  pot: { x: number; z: number; tag: P3 };
  /** The dealer's disc in front of the player. */
  disc: P2;
  title: { size: number; r: number; z: number };
  /** Where the result is written across the table. */
  banner: number;
  view: View;
  shadow: [half: number, x: number, z: number];
}

const RAD = Math.PI / 180;

/** `squat` (0 to 1) spreads the friends on short phones, where the names would cover each other. */
export function plan(wide: boolean, squat = 0): Plan {
  // The friends sit at these angles from the far side; places for the inner and the outer ones are given for the right half.
  const far = 33.5 + 8.5 * squat, near = 13.5 + 3 * squat;
  const o = wide
    ? { rx: 4.2, rz: 2.05, cz: 0.62, at: [-62, -31, 31, 62], out: 1, grow: 1.42, back: 0.5, sink: 0.81, cards: -0.5, scale: 0.68, lean: 30, plate: 0.3, note: 0.61, bets: [[2.2, -0.14], [2.74, 0.3]], open: [[2.0, -0.78], [3.1, -0.2]], big: 0.83, gap: 0.46, under: 0.5 }
    : { rx: 2.2, rz: 2.2, cz: 1.0, at: [-far, -near, near, far], out: 1.24 - 0.2 * squat, grow: 1.1, back: 0.42, sink: 0.56, cards: -0.43, scale: 0.6, lean: 32, plate: 0.34, note: 0.68, bets: [[0.27, -0.2], [0.77, -0.03]], open: [[0.53 + 0.06 * squat, -0.54], [1.27 + 0.1 * squat, -0.34]], big: 0.68, gap: 0.29, under: 0.37 };
  /** A place at an angle from the far side, `d` outside the edge of the cloth. */
  const ring = (deg: number, d: number): P2 => [(o.rx + d) * Math.sin(deg * RAD), o.cz - (o.rz + d) * Math.cos(deg * RAD)];
  const me: Spot = wide
    ? { chair: null, plate: [0, 0, 0], note: [0, 0, 0], cards: { x: 0, z: 1.86, turn: 0, scale: 1.16, gap: 0.56 }, open: { x: 0, z: 1.86, turn: 0, scale: 1.16, gap: 0.76 }, bet: [1.1, 1.5], home: [0.6, 3.4], hand: [0, 0, 2.55] }
    : { chair: null, plate: [0, 0, 0], note: [0, 0, 0], cards: { x: 0, z: 2.18, turn: 0, scale: 1.3, gap: 0.6 }, open: { x: 0, z: 2.18, turn: 0, scale: 1.3, gap: 0.84 }, bet: [1.14, 1.86], home: [0.6, 3.7], hand: [0, 0, 2.95] };
  const spots = [me, ...CREW.map((c, i): Spot => {
    const a = o.at[i], side = Math.sign(a), outer = i % 3 ? 0 : 1, [x, z] = ring(a, o.back), [px, pz] = ring(a, 0.2), ca = a * o.out, [cx, cz] = ring(ca, o.cards), [ox, oz] = o.open[outer], [bx, bz] = o.bets[outer];
    return {
      chair: { x, z, turn: -a * 0.72, size: c.size * o.grow, sink: o.sink * (c.size / 1.45), lean: o.lean, bubble: wide ? [side * 0.86, 0.95] : [-side * 0.5, 1.3] },
      plate: [px, o.plate, pz],
      note: [px, o.plate + o.note, pz],
      cards: { x: cx, z: cz, turn: -ca * RAD * 0.8, scale: o.scale, gap: 0.24 },
      open: { x: side * ox, z: oz, turn: -a * RAD * 0.22, scale: o.big, gap: o.gap },
      bet: [side * bx, bz],
      home: ring(a, 0.1),
      hand: [side * ox, 0, oz + o.under],
    };
  })];
  return wide
    ? {
      wide, shape: ellipse(o.rx, o.rz, 96, 0, o.cz), spots,
      band: 0.36, dealer: { x: 0, z: -2.0, size: 2.2, sink: 1.06, lean: 26, bubble: [1.0, 0.92] },
      deck: { x: 0, z: -1.02, scale: 0.66 }, board: { z: 0.28, gap: 0.76, scale: 1.08 }, pot: { x: -0.5, z: 1.05, tag: [0.14, 0, 1.05] }, disc: [-1.1, 1.62], title: { size: 0.2, r: 5.1, z: -0.44 }, banner: 1.05,
      view: { pitch: 58, fov: 30, see: [[-4.6, 0, 0.6], [4.6, 0, 0.6], [0, 0.95, -2.9], [0, 0, 2.85]], align: 0.3, pad: 0.01 }, shadow: [4.7, 0, 0.4],
    }
    : {
      wide, shape: ellipse(o.rx, o.rz, 96, 0, o.cz), spots,
      band: 0.34, dealer: { x: 0, z: -1.86, size: 1.95, sink: 0.98, lean: 27, bubble: [0.92, 0.95] },
      deck: { x: 0, z: -0.82, scale: 0.56 }, board: { z: 0.67, gap: 0.665, scale: 1 }, pot: { x: -0.5, z: 1.36, tag: [0.14, 0, 1.36] }, disc: [-1.16, 1.9], title: { size: 0.17, r: 5.5, z: -0.12 }, banner: 1.36,
      view: { pitch: 62, fov: 32, see: [[-1.72, 0, 2.1], [1.72, 0, 2.1], [0, 1.0, -1.98], [0, 0, 3.12]], align: 0.1, pad: 0.01 }, shadow: [3.4, 0, 0.6],
    };
}

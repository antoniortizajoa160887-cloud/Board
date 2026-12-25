import { duelGame } from '../../kit/duel';
import { tr } from '../../lang';
import type { How } from '../registry';
import { Four } from './play';

/** A little frame with discs: 1 yours, 2 the friend's, 3 the place to look at. */
function Mini({ rows }: { rows: string[] }) {
  const s = 17, w = rows[0].length;
  return (
    <svg width={w * s + 8} height={rows.length * s + 8} viewBox={`0 0 ${w * s + 8} ${rows.length * s + 8}`} aria-hidden="true">
      <rect x="1" y="1" width={w * s + 6} height={rows.length * s + 6} rx="5" fill="#cf9a48" stroke="#8a5a1e" />
      {rows.flatMap((r, y) => [...r].map((k, x) => <circle key={`${x}-${y}`} cx={x * s + 4 + s / 2} cy={y * s + 4 + s / 2} r="6.7" fill={k === '1' ? '#19b3a6' : k === '2' ? '#f0525c' : '#1a1838'} stroke={k === '3' ? '#fff0b8' : '#8a5a1e'} stroke-width={k === '3' ? 2.4 : 1} stroke-dasharray={k === '3' ? '3 2.4' : undefined} />))}
    </svg>
  );
}

const how = (): How => ({
  goal: tr('Be the first with four of your discs in a line: across, up and down, or on the slant.', 'Sé el primero con cuatro discos tuyos en línea: a lo ancho, de arriba abajo o en diagonal.'),
  steps: [
    [tr('Drop a disc', 'Suelta un disco'), tr('Tap a column, or slide your finger to it and let go. The disc falls to the lowest free place, and a ring shows where that is.', 'Toca una columna, o desliza el dedo hasta ella y suelta. El disco cae al lugar libre más bajo, y un aro muestra dónde.')],
    [tr('Take turns', 'Por turnos'), tr('You play teal with a star, your friend plays coral with a shell. Who starts changes with every game.', 'Tú juegas turquesa con estrella, tu amigo coral con concha. Quien empieza cambia en cada partida.')],
    [tr('Stop your friend', 'Detén a tu amigo'), tr('Three in a line with a free place at the end? Put your disc there before your friend does.', '¿Tres en línea con un lugar libre al final? Pon tu disco ahí antes que tu amigo.')],
    [tr('A draw', 'Empate'), tr('When all 42 places are full and nobody has four, it is a draw.', 'Si los 42 lugares se llenan y nadie tiene cuatro, es empate.')],
  ],
  things: {
    title: tr('Four in a line', 'Cuatro en línea'), rows: true,
    list: [
      [<Mini rows={['000000', '021111', '012212']} />, tr('Across', 'A lo ancho'), tr('Side by side in one row.', 'Uno al lado del otro en una fila.')],
      [<Mini rows={['001000', '001000', '001200', '021220']} />, tr('Up and down', 'De arriba abajo'), tr('One on top of the other.', 'Uno encima del otro.')],
      [<Mini rows={['000010', '000120', '001210', '012220']} />, tr('On the slant', 'En diagonal'), tr('Like stairs. These are the easiest to miss.', 'Como una escalera. Son las más fáciles de no ver.')],
      [<Mini rows={['000000', '000000', '311130', '122210']} />, tr('Two ends open', 'Dos extremos libres'), tr('Three with a free place on both sides: only one can be stopped, so you win.', 'Tres con lugar libre a ambos lados: solo se puede tapar uno, así que ganas.')],
    ],
  },
  tips: [
    tr('The middle column is part of the most lines. Fill it early.', 'La columna del medio está en más líneas. Llénala pronto.'),
    tr('Before you drop, look at the place above yours: does it help your friend?', 'Antes de soltar, mira el lugar de encima: ¿le sirve a tu amigo?'),
    tr('Try to make two threats at once.', 'Intenta crear dos amenazas a la vez.'),
  ],
});

export default duelGame(how, ctx => new Four(ctx), () => ({ dots: ['#19b3a6', '#f0525c'] }));

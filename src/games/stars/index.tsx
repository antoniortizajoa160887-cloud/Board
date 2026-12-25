import { duelGame } from '../../kit/duel';
import { tr } from '../../lang';
import { Segment } from '../../ui/parts';
import type { How } from '../registry';
import { GLASS } from './board';
import { Stars } from './play';

/** A few holes in rows, every second row half a hole further: 1 yours, 2 a friend's, 3 where it can go. A line shows the way. */
function Holes({ rows, way }: { rows: string[]; way?: [number, number][] }) {
  const s = 24, h = 21, at = (x: number, y: number) => [x * s + 14 + (y % 2) * (s / 2), y * h + 14];
  return (
    <svg width={rows[0].length * s + 16} height={rows.length * h + 8} viewBox={`0 0 ${rows[0].length * s + 16} ${rows.length * h + 8}`} aria-hidden="true">
      <rect x="1" y="1" width={rows[0].length * s + 14} height={rows.length * h + 6} rx="7" fill="#6b3418" stroke="#d9a452" />
      {rows.flatMap((r, y) => [...r].map((k, x) => { const [cx, cy] = at(x, y); return <circle key={`${x}-${y}`} cx={cx} cy={cy} r={k === '.' || k === '3' ? 6 : 8.5} fill={k === '1' ? GLASS[0] : k === '2' ? GLASS[1] : k === '3' ? '#ffe08a' : '#1c0b05'} stroke={k === '3' ? '#fff3cf' : '#d9a452'} />; }))}
      {way && <path d={way.map(([x, y], i) => { const [a, b] = at(x, y); if (!i) return `M${a} ${b}`; const [p, q] = at(...way[i - 1]); return `Q${(a + p) / 2} ${(b + q) / 2 - 24} ${a} ${b}`; }).join('')} fill="none" stroke="#7dfff0" stroke-width="2.5" stroke-linecap="round" />}
    </svg>
  );
}

const how = (): How => ({
  goal: tr('Bring all your marbles into the point of the star across from you, before your friend does it.', 'Lleva todas tus canicas a la punta de la estrella que está enfrente, antes que tu amigo.'),
  steps: [
    [tr('Move one marble each turn', 'Mueve una canica por turno'), tr('Tap one of your green marbles: every hole it can reach lights up. Tap a hole. You can also drag the marble there.', 'Toca una de tus canicas verdes: se iluminan los huecos a los que puede ir. Toca uno. También puedes arrastrarla.')],
    [tr('Step or jump', 'Paso o salto'), tr('A marble steps to a free hole beside it. Or it jumps over one marble, yours or not, into the free hole right behind it.', 'Una canica da un paso a un hueco libre de al lado. O salta sobre una canica, tuya o no, al hueco libre justo detrás.')],
    [tr('Jump again and again', 'Salta una y otra vez'), tr('After a jump the same marble may jump again, in any direction. A good row of marbles is a ladder across the whole board.', 'Después de un salto, la misma canica puede volver a saltar en cualquier dirección. Una buena fila es una escalera por todo el tablero.')],
    [tr('Nothing is taken', 'Nadie captura'), tr('All marbles stay on the board, also the ones that were jumped over.', 'Todas las canicas se quedan en el tablero, también las saltadas.')],
  ],
  things: { title: tr('Ways to move', 'Formas de mover'), rows: true, list: [
    [<Holes rows={['.3...', '31...', '33...']} />, tr('One step', 'Un paso'), tr('To any free hole beside it.', 'A cualquier hueco libre de al lado.')],
    [<Holes rows={['.....', '12.2.', '.....']} way={[[0, 1], [2, 1], [4, 1]]} />, tr('Two jumps', 'Dos saltos'), tr('Marble, free hole, marble, free hole: like stairs.', 'Canica, hueco, canica, hueco: como una escalera.')],
    [<Holes rows={['.....', '122..', '.....']} />, tr('No jump', 'No se puede'), tr('Two marbles side by side close the way.', 'Dos canicas juntas cierran el camino.')],
  ] },
  tips: [
    tr('Move the marbles at the back early. The last one has the longest way.', 'Mueve pronto las canicas de atrás. La última tiene el camino más largo.'),
    tr('Stay near the middle line: there are more marbles to jump over.', 'Quédate cerca de la línea del medio: hay más canicas para saltar.'),
    tr('Your friend\'s marbles are a ladder for you too.', 'Las canicas de tu amigo también te sirven de escalera.'),
    tr('If somebody leaves marbles in your far point, you win as soon as it is full and most of them are yours.', 'Si alguien deja canicas en tu punta de llegada, ganas cuando está llena y la mayoría son tuyas.'),
  ],
});

export default duelGame(how, ctx => new Stars(ctx), g => ({
  dots: [GLASS[0], GLASS[1]],
  third: g.home.value && g.trio ? { who: 'moe', name: 'Moe', count: `${g.home.value[2]}/${g.size}`, dot: GLASS[2], on: g.who.value === 2 } : undefined,
  options: (
    <>
      <Segment<number> label={tr('Players', 'Jugadores')} value={g.players.value} options={[[2, tr('Two', 'Dos')], [3, tr('Three, with Moe', 'Tres, con Moe')]]} onChange={v => { g.players.value = v; }} />
      <Segment<number> label={tr('Marbles', 'Canicas')} value={g.marbles.value} options={[[10, tr('Ten', 'Diez')], [6, tr('Six, a short game', 'Seis, juego corto')]]} onChange={v => { g.marbles.value = v; }} />
    </>
  ),
}));

import { duelGame } from '../../kit/duel';
import { tr } from '../../lang';
import type { How } from '../registry';
import { Flip } from './play';

/** A row of five squares with discs: w = white, b = black, * = here. */
const Row = ({ s }: { s: string }) => (
  <svg width="120" height="28" viewBox="0 0 200 46" aria-hidden="true">
    {[...s].map((x, i) => <g key={i} transform={`translate(${i * 40} 3)`}><rect width="40" height="40" fill="#5a2a5c" stroke="#d9a552" stroke-width="2" />{(x === 'w' || x === 'b') && <circle cx="20" cy="20" r="15" fill={x === 'w' ? '#f6eedd' : '#15121c'} stroke="#e0ab55" stroke-width="2" />}{x === '*' && <circle cx="20" cy="20" r="6" fill="#ffe7a6" />}</g>)}
  </svg>
);
const how = (): How => ({
  goal: tr('When nobody can go on, have more white discs on the board than black ones.', 'Cuando nadie pueda seguir, ten más discos blancos que negros en el tablero.'),
  steps: [
    [tr('Trap a line', 'Atrapa una línea'), tr('You are white. Put a disc so that one or more black discs lie between it and another white one, straight or on the slant.', 'Tú eres el blanco. Pon un disco de modo que queden discos negros entre él y otro blanco, en línea recta o en diagonal.')],
    [tr('They turn over', 'Se voltean'), tr('All trapped discs turn white. One disc can trap lines in several directions at once.', 'Todos los discos atrapados se vuelven blancos. Un solo disco puede atrapar líneas en varias direcciones.')],
    [tr('Gold dots', 'Puntos dorados'), tr('They show where you may put a disc. No dot? Then your friend goes again.', 'Muestran dónde puedes poner un disco. ¿No hay puntos? Entonces repite tu amigo.')],
    [tr('The end', 'El final'), tr('The game is over when the board is full or nobody can move. The discs are counted.', 'El juego termina cuando el tablero está lleno o nadie puede mover. Se cuentan los discos.')],
  ],
  things: {
    title: tr('An example', 'Un ejemplo'), rows: true,
    list: [
      [<Row s="wbbb*" />, tr('Before', 'Antes'), tr('Three black discs, a white one at the end, and a free square.', 'Tres discos negros, uno blanco en la punta y una casilla libre.')],
      [<Row s="wwwww" />, tr('After', 'Después'), tr('Your disc closes the line. All three turn white.', 'Tu disco cierra la línea. Los tres se vuelven blancos.')],
    ],
  },
  tips: [
    tr('Corners can never be turned back. Take one whenever you can.', 'Las esquinas ya nadie las voltea. Toma una siempre que puedas.'),
    tr('Stay away from the squares right beside a free corner: they open it for your friend.', 'Evita las casillas junto a una esquina libre: se la abres a tu amigo.'),
    tr('Many discs early in the game are not a good sign. Few discs, many choices!', 'Tener muchos discos al principio no es buena señal. ¡Pocos discos, muchas opciones!'),
  ],
});

export default duelGame(how, ctx => new Flip(ctx), () => ({ dots: ['#f6eedd', '#15121c'] }));

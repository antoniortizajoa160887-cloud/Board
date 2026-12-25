import { duelGame } from '../../kit/duel';
import { tr } from '../../lang';
import type { How } from '../registry';
import { Checkers } from './play';

/** Small drawings of the pieces for the instructions. */
const Disc = ({ king = false, color = '#d8392c' }) => (
  <svg width="56" height="50" viewBox="0 0 112 100" aria-hidden="true">
    {king && <g><ellipse cx="56" cy="74" rx="46" ry="20" fill="#7c1a12" /><path d="M10 62v12a46 20 0 0 0 92 0V62z" fill="#a8271c" /></g>}
    <path d={king ? 'M10 48v12a46 20 0 0 0 92 0V48z' : 'M10 56v14a46 20 0 0 0 92 0V56z'} fill="#a8271c" /><ellipse cx="56" cy={king ? 48 : 56} rx="46" ry="20" fill={color} /><ellipse cx="56" cy={king ? 48 : 56} rx="38" ry="15" fill="none" stroke="#f5bf52" stroke-width="3" />
    {king && <path d="M32 46l-6-30 16 12 14-20 14 20 16-12-6 30q-24 10-48 0z" fill="#f5bf52" stroke="#8a5310" stroke-width="3" stroke-linejoin="round" />}
  </svg>
);
const how = (): How => ({
  goal: tr('Take all pieces of your friend, or leave them with no move.', 'Captura todas las piezas de tu amigo, o déjalo sin jugadas.'),
  steps: [
    [tr('Move', 'Mueve'), tr('You have the red pieces. Tap one, then tap a gold dot, or drag it there. Pieces go one square forward, always on the slant.', 'Tus piezas son las rojas. Toca una y luego un punto dorado, o arrástrala. Avanzan una casilla, siempre en diagonal.')],
    [tr('Jump', 'Salta'), tr('Is a cream piece right in front of you with a free square behind it? Jump over it and it is yours.', '¿Hay una pieza crema justo delante y una casilla libre detrás? Salta por encima y es tuya.')],
    [tr('Jumping is a must', 'Saltar es obligatorio'), tr('If you can jump, you have to. The pieces that can are lit. After a jump the same piece jumps on if it can.', 'Si puedes saltar, tienes que hacerlo. Brillan las piezas que pueden. Tras un salto, la misma pieza sigue si puede.')],
    [tr('Get a crown', 'Gana una corona'), tr('Reach the last row and your piece becomes a king.', 'Llega a la última fila y tu pieza se vuelve dama.')],
  ],
  things: {
    title: tr('The pieces', 'Las piezas'), rows: true,
    list: [
      [<Disc />, tr('Piece', 'Pieza'), tr('Moves and jumps forward only.', 'Mueve y salta solo hacia adelante.')],
      [<Disc king />, tr('King', 'Dama'), tr('Moves and jumps forward and back, one square at a time.', 'Mueve y salta hacia adelante y hacia atrás, de una en una.')],
    ],
  },
  tips: [
    tr('Keep your pieces side by side. A piece with a friend behind it can\'t be jumped.', 'Mantén tus piezas juntas. A una pieza con otra detrás no la pueden saltar.'),
    tr('Leave your back row at home as long as you can: then nobody gets a crown.', 'Deja tu última fila en casa todo lo que puedas: así nadie se corona.'),
    tr('Give one piece away if you get two back.', 'Regala una pieza si a cambio ganas dos.'),
  ],
});

export default duelGame(how, ctx => new Checkers(ctx), () => ({ dots: ['#d8392c', '#f3e3c0'] }));

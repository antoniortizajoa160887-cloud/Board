import { duelGame } from '../../kit/duel';
import { tr } from '../../lang';
import { BISHOP, Chess as Game, KING, KNIGHT, PAWN, promoOf, QUEEN, ROOK } from '../../rules/chess';
import { Segment } from '../../ui/parts';
import type { How } from '../registry';
import { outlineOf } from './pieces';
import { Chess, nameOfPiece, POINTS, type Want } from './play';

/** A piece as a flat picture. */
export function PieceIcon({ kind, white = true, size = 40 }: { kind: number; white?: boolean; size?: number }) {
  const [body, ...trim] = outlineOf(kind), knight = kind === KNIGHT;
  return (
    <svg width={size} height={size * 1.2} viewBox={knight ? '-8 -6 126 152' : '0 0 100 120'} aria-hidden="true">
      {knight && <path d={trim[0]} fill="#e0a94e" stroke="#7a4a12" stroke-width="2" stroke-linejoin="round" />}
      <path d={body} fill={white ? '#f4ead4' : '#2a2740'} stroke={white ? '#8a5a1e' : '#e0a94e'} stroke-width="3" stroke-linejoin="round" />
      {!knight && trim.map((d, i) => <path key={i} d={d} fill={kind === ROOK ? (white ? '#f4ead4' : '#2a2740') : '#e0a94e'} stroke={kind === ROOK ? (white ? '#8a5a1e' : '#e0a94e') : '#8a5a1e'} stroke-width="2" />)}
      {knight && <circle cx="51" cy="42" r="5" fill="#e0a94e" />}
    </svg>
  );
}

/** Where a piece may go from the middle of an empty board. */
function Ways({ kind }: { kind: number }) {
  // A pawn shows its step and the two squares where it takes; the others stand alone in the middle.
  const c = new Game(kind === PAWN ? '8/8/8/2p1p3/3P4/8/8/8 w - - 0 1' : '8/8/8/8/8/8/8/8 w - - 0 1'); if (kind !== PAWN) c.b[35] = kind;
  const to = new Set(c.wild([]).map(m => (m >> 6) & 63)), n = 7, s = 17, at = (r: number, q: number) => (r + 1) * 8 + q;
  return (
    <svg width="126" height="126" viewBox={`0 0 ${n * s} ${n * s}`} aria-hidden="true" style={{ borderRadius: '8px' }}>
      {Array.from({ length: n * n }, (_, i) => {
        const r = Math.floor(i / n), q = i % n, cell = at(r, q), x = q * s, y = r * s, on = to.has(cell), foe = c.b[cell] < 0;
        return <g key={i}><rect x={x} y={y} width={s} height={s} fill={(r + q) % 2 ? '#b9ab9b' : '#4a5688'} />{foe && <circle cx={x + s / 2} cy={y + s / 2} r="5" fill="#2a2740" stroke="#e0a94e" />}{on && (foe ? <rect x={x + 1.5} y={y + 1.5} width={s - 3} height={s - 3} fill="none" stroke="#ff6a4d" stroke-width="2.4" /> : <circle cx={x + s / 2} cy={y + s / 2} r="3.6" fill="#ffe7a6" stroke="#6b4a12" />)}</g>;
      })}
      <g transform={`translate(${3 * s - 1} ${3 * s - 4})`}><PieceIcon kind={kind} size={19} /></g>
    </svg>
  );
}

const how = (): How => {
  const line = (kind: number, text: string): [preact.JSX.Element, string, string] => [<Ways kind={kind} />, `${nameOfPiece(kind)[0].toUpperCase()}${nameOfPiece(kind).slice(1)}${POINTS[kind] ? ` · ${POINTS[kind]}` : ''}`, text];
  return {
    goal: tr("Attack your friend's king so that he can't get away. That is checkmate, and you win.", 'Ataca al rey de tu amigo de modo que no pueda escapar. Eso es jaque mate, y ganas.'),
    steps: [
      [tr('One move each', 'Una jugada cada uno'), tr('Tap a piece: gold dots show where it may go, red frames what it can take. Then tap the square, or drag the piece there.', 'Toca una pieza: los puntos dorados muestran a dónde va y los marcos rojos lo que puede tomar. Luego toca la casilla o arrastra la pieza.')],
      [tr('Taking', 'Tomar'), tr('Land on a piece of your friend to take it off the board. The number beside each name counts the points taken.', 'Cae en una pieza de tu amigo para sacarla del tablero. El número junto a cada nombre cuenta los puntos tomados.')],
      [tr('Check', 'Jaque'), tr('A king under attack is in check. He must get out of it at once: move away, block the way, or take the attacker.', 'Un rey atacado está en jaque. Debe salir enseguida: moverse, tapar el camino o tomar al atacante.')],
      [tr('Castling', 'Enroque'), tr('Once a game the king may go two squares toward a rook, and the rook jumps over him. Neither may have moved, and nothing may stand between them.', 'Una vez por partida el rey puede ir dos casillas hacia una torre, y la torre salta por encima. Ninguno debe haberse movido y no puede haber nada en medio.')],
      [tr('A pawn at the far side', 'Un peón al otro lado'), tr('It turns into a queen, rook, bishop or knight: your choice.', 'Se convierte en dama, torre, alfil o caballo: tú eliges.')],
      [tr('Taking in passing', 'Tomar al paso'), tr('When a pawn runs two squares and lands beside your pawn, you may take it as if it had gone only one, right away.', 'Si un peón avanza dos casillas y queda junto al tuyo, puedes tomarlo enseguida como si hubiera avanzado solo una.')],
      [tr('A draw', 'Empate'), tr('Nobody can win any more, the same position comes three times, or someone has no move but is not in check.', 'Nadie puede ganar ya, la misma posición sale tres veces, o alguien no tiene jugada pero no está en jaque.')],
    ],
    things: {
      title: tr('How the pieces move, and their points', 'Cómo se mueven las piezas y sus puntos'), rows: true,
      list: [
        line(PAWN, tr('One square forward, two from its first place. It takes on the slant.', 'Una casilla al frente, dos desde su primer lugar. Toma en diagonal.')),
        line(KNIGHT, tr('Two squares and one to the side. Only the knight jumps over others.', 'Dos casillas y una al lado. Solo el caballo salta sobre otras.')),
        line(BISHOP, tr('On the slant, as far as it likes. It stays on its color.', 'En diagonal, tan lejos como quiera. Nunca cambia de color.')),
        line(ROOK, tr('Straight ahead or sideways, as far as it likes.', 'Recto o de lado, tan lejos como quiera.')),
        line(QUEEN, tr('Every direction, as far as she likes. Your strongest piece.', 'En toda dirección, tan lejos como quiera. Tu pieza más fuerte.')),
        line(KING, tr('One square in any direction, never into an attack.', 'Una casilla en cualquier dirección, nunca hacia un ataque.')),
      ],
    },
    tips: [
      tr('Start with the middle pawns, then bring out knights and bishops.', 'Empieza con los peones del centro y luego saca caballos y alfiles.'),
      tr('Castle early. A king in the corner sleeps well.', 'Enroca pronto. Un rey en la esquina duerme tranquilo.'),
      tr('Before every move ask: what can my friend take now?', 'Antes de cada jugada pregúntate: ¿qué puede tomar ahora mi amigo?'),
      tr('The bulb shows a good move, and the arrow takes one back.', 'El foco muestra una buena jugada y la flecha deshace una.'),
    ],
  };
};

export default duelGame(how, ctx => new Chess(ctx), g => ({
  dots: g.me.value > 0 ? ['#f4ead4', '#2a2740'] : ['#2a2740', '#f4ead4'],
  options: <Segment<Want> label={tr('Your pieces', 'Tus piezas')} value={g.want.value} options={[['white', tr('White', 'Blancas')], ['black', tr('Black', 'Negras')], ['turn', tr('In turns', 'Por turnos')]]} onChange={v => { g.want.value = v; }} />,
  children: g.choice.value && (
    <div class="ch-pick">
      {g.choice.value.map(m => <button key={m} type="button" class="btn glass" aria-label={nameOfPiece(promoOf(m))} onClick={() => g.become(m)}><PieceIcon kind={promoOf(m)} white={g.me.value > 0} size={38} /></button>)}
    </div>
  ),
}));

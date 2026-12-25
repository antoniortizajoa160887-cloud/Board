import { tr } from '../../lang';
import { BoardGrid, HallDock, HallMenu } from '../../kit/boards';
import { ShoutBox } from '../../kit/casino';
import { Btn } from '../../ui/parts';
import { LETTERS, letterOf, numberOf } from '../../rules/bingo';
import type { GameModule, How } from '../registry';
import { Bingo, COLUMN } from './play';

const how = (): How => ({
  goal: tr('Cover numbers on your card faster than your friends.', 'Marca los números de tu cartón más rápido que tus amigos.'),
  steps: [
    [tr('Take your cards', 'Toma tus cartones'), tr('Play with one to four cards. More cards cost more and win more often.', 'Juega con uno a cuatro cartones. Más cartones cuestan más y ganan más veces.')],
    [tr('Friends join in', 'Los amigos se suman'), tr('Tap a friend to invite them or send them home. Everybody pays into three pots.', 'Toca a un amigo para invitarlo o mandarlo a casa. Todos ponen fichas en tres pozos.')],
    [tr('Ollie calls the balls', 'Ollie canta las bolas'), tr('B is 1 to 15, I is 16 to 30, N is 31 to 45, G is 46 to 60 and O is 61 to 75. Tap the number on your card, or let it be covered for you.', 'B va del 1 al 15, I del 16 al 30, N del 31 al 45, G del 46 al 60 y O del 61 al 75. Toca el número en tu cartón o deja que se marque solo.')],
    [tr('Win the pots', 'Gana los pozos'), tr('The first to finish a pattern takes its pot. The game ends with the first full card.', 'El primero que completa una figura se lleva su pozo. El juego termina con el primer cartón lleno.')],
  ],
  table: {
    title: tr('The three pots', 'Los tres pozos'),
    rows: [
      [tr('Line', 'Línea'), tr('A row, a column or a diagonal', 'Una fila, una columna o una diagonal')],
      [tr('Corners', 'Esquinas'), tr('The four corners', 'Las cuatro esquinas')],
      [tr('Full card', 'Cartón lleno'), tr('Every number', 'Todos los números')],
    ],
  },
  tips: [
    tr('The star in the middle is free: lines through it need only four numbers.', 'La estrella del centro es gratis: las líneas que pasan por ella solo necesitan cuatro números.'),
    tr('Players who finish on the same ball share the pot.', 'Quienes terminan con la misma bola se reparten el pozo.'),
    tr('If you leave early, your friends finish the game and you still get what your cards win.', 'Si te vas antes, tus amigos terminan la partida y recibes lo que ganen tus cartones.'),
  ],
});

const module: GameModule = {
  how,
  async open(ctx) {
    const t = new Bingo(ctx, 'bingo');
    await t.open();
    const head = <div class="bingo-head">{[...LETTERS].map((l, i) => <i key={l} style={{ '--c': COLUMN[i] }}>{l}</i>)}</div>;
    const Hud = () => (
      <>
        <ShoutBox t={t} />
        <HallDock t={t} unit={t.unit()}
          pick={<Btn kind="glass" size="big" icon="again" sound={null} onClick={() => { if (t.phase.value === 'over') t.again(); t.freshBoards(); }}>{tr('New cards', 'Otros')}</Btn>}
          board={(b, i) => (
            <BoardGrid key={i} t={t} board={b} index={i} side={5} class="bingo" head={head}
              read={id => `${letterOf(numberOf(id))} ${numberOf(id)}`} face={id => (id ? <span>{numberOf(id)}</span> : <Star />)} />
          )} />
      </>
    );
    return { Hud, menu: () => <HallMenu t={t} />, test: t };
  },
};
const Star = () => <svg viewBox="0 0 24 24" width="62%" aria-hidden="true"><path fill="#fff" d="M12 2.6l2.8 6 6.6.7-4.9 4.4 1.4 6.5L12 16.9l-5.9 3.3 1.4-6.5L2.6 9.3l6.6-.7z" /></svg>;
export default module;

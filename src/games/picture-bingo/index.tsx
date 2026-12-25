import { art } from '../../engine/assets';
import { lang, tr, two } from '../../lang';
import { BoardGrid, HallDock, HallMenu } from '../../kit/boards';
import { ShoutBox } from '../../kit/casino';
import { picName } from '../../rules/pictures';
import { Btn } from '../../ui/parts';
import type { GameModule, How } from '../registry';
import { PictureBingo } from './play';

const how = (): How => ({
  goal: tr('Cover the painted pictures on your board before your friends do.', 'Marca los dibujos de tu tabla antes que tus amigos.'),
  steps: [
    [tr('Take your boards', 'Toma tus tablas'), tr('Each board has 16 of the 36 pictures. Play with one to four boards; “New boards” swaps them.', 'Cada tabla tiene 16 de los 36 dibujos. Juega con una a cuatro tablas; «Otras» las cambia.')],
    [tr('Fill two pots', 'Llena dos pozos'), tr('Every board at the table pays the same into both pots.', 'Cada tabla de la mesa pone lo mismo en los dos pozos.')],
    [tr('Ollie turns a card', 'Ollie voltea una carta'), tr('He says what it shows. Tap that picture on your board, or let it be covered for you.', 'Él dice qué es. Toca ese dibujo en tu tabla, o deja que se marque solo.')],
    [tr('Win the pots', 'Gana los pozos'), tr('The first with four in a row takes the Line. The first with a full board takes the big pot and ends the game.', 'El primero con cuatro en línea se lleva la Línea. El primero con la tabla llena se lleva el otro pozo y termina el juego.')],
  ],
  table: {
    title: tr('The two pots', 'Los dos pozos'),
    rows: [
      [tr('Line', 'Línea'), tr('Four across, down or diagonal', 'Cuatro en fila, columna o diagonal')],
      [tr('Full board', 'Tabla llena'), tr('All 16 pictures', 'Los 16 dibujos')],
    ],
  },
  tips: [
    tr('It is a nice way to learn the words: switch the language and play again.', 'Es una buena forma de aprender palabras: cambia el idioma y juega otra vez.'),
    tr('Players who finish on the same card share the pot.', 'Quienes terminan con la misma carta se reparten el pozo.'),
  ],
});

const module: GameModule = {
  how,
  async open(ctx) {
    const t = new PictureBingo(ctx, 'pics');
    await t.open();
    const name = (id: string) => two(picName(id));
    /** On a board only the word itself has room: "Beach umbrella" is "Umbrella", "Caña de pescar" is "Caña". */
    const word = (id: string) => {
      const words = name(id).split(' ').slice(1), all = words.join(' ');
      const w = all.length <= 11 ? all : lang.value === 'es' ? words[0] : words[words.length - 1];
      return w[0].toUpperCase() + w.slice(1);
    };
    const Hud = () => {
      const big = t.mine.value.length === 1;
      return (
        <>
          <ShoutBox t={t} />
          <HallDock t={t} unit={tr('Card', 'Carta')} each={tr('Each board', 'Cada tabla')}
            pick={<Btn kind="glass" size="big" icon="again" sound={null} onClick={() => { if (t.phase.value === 'over') t.again(); t.freshBoards(); }}>{tr('New boards', 'Otras')}</Btn>}
            board={(b, i) => (
              <BoardGrid key={i} t={t} board={b} index={i} side={4} class={`pics ${big ? 'big' : ''}`} read={name}
                face={id => <><img src={art(`pics/${id}.webp`)} alt="" />{big && <small>{word(id)}</small>}</>} />
            )} />
        </>
      );
    };
    return { Hud, menu: () => <HallMenu t={t} />, test: t };
  },
};
export default module;

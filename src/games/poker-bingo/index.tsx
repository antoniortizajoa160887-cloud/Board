import { tr } from '../../lang';
import { BoardGrid, HallDock, HallMenu } from '../../kit/boards';
import { ShoutBox } from '../../kit/casino';
import { handWords } from '../../kit/words';
import { cardOf } from '../../rules/pokerBingo';
import { Btn } from '../../ui/parts';
import { Face, MiniCard } from '../../ui/pips';
import type { GameModule, How } from '../registry';
import { Maker, Picker } from './sheets';
import { boardTitle, cardName, PokerBingo } from './play';

const how = (): How => ({
  goal: tr('Bingo with playing cards: cover cards on your board and win the four pots.', 'Bingo con cartas de póquer: marca las cartas de tu tabla y gana los cuatro pozos.'),
  steps: [
    [tr('Choose your boards', 'Elige tus tablas'), tr('There are 24 numbered boards and they never change. Play with one to four of them, or make boards of your own.', 'Hay 24 tablas numeradas que nunca cambian. Juega con una a cuatro, o crea tus propias tablas.')],
    [tr('Fill the pots', 'Llena los pozos'), tr('Every board at the table pays the same into each of the four pots.', 'Cada tabla de la mesa pone lo mismo en cada uno de los cuatro pozos.')],
    [tr('Ollie turns the cards', 'Ollie voltea las cartas'), tr('When a card is on your board, it gets a chip. The first to finish a pattern takes its pot.', 'Si la carta está en tu tabla, se marca con una ficha. El primero que completa una figura se lleva su pozo.')],
    [tr('The poker hand', 'La mano de póquer'), tr('After five in a row nobody covers any more. Everybody gets five cards from a new deck, and the best poker hand takes the last pot.', 'Después de cinco en línea ya no se marca. Todos reciben cinco cartas de otra baraja, y la mejor mano de póquer se lleva el último pozo.')],
  ],
  table: {
    title: tr('The four pots', 'Los cuatro pozos'),
    rows: [
      [tr('Center', 'Centro'), tr('The card in the middle', 'La carta del centro')],
      [tr('Corners', 'Esquinas'), tr('The four corners of one board', 'Las cuatro esquinas de una tabla')],
      [tr('Line', 'Línea'), tr('Five across, down or diagonal', 'Cinco en fila, columna o diagonal')],
      [tr('Poker', 'Póquer'), tr('The best five cards', 'Las mejores cinco cartas')],
    ],
  },
  tips: [
    tr('Poker hands from best to worst: straight flush, four of a kind, full house, flush, straight, three of a kind, two pair, pair, high card.', 'Manos de mejor a peor: escalera de color, póquer, full, color, escalera, trío, doble pareja, pareja, carta alta.'),
    tr('A pot nobody won is added to the poker pot.', 'Un pozo que nadie ganó se suma al pozo de póquer.'),
    tr('You have printed boards at home? Copy them with “My boards” and play them here.', '¿Tienes tablas de cartón en casa? Cópialas en «Mis tablas» y juega con ellas aquí.'),
  ],
});

/** Who holds what when the last pot is played for. */
function Hands({ t }: { t: PokerBingo }) {
  return (
    <div class="hands">
      {t.hands.value.map(h => (
        <div key={h.seat} class={`hand ${h.won ? 'won' : ''} ${h.up ? 'up' : ''}`}>
          <span class="tell"><b>{t.nameOf(h.seat)}</b><small>{h.up ? handWords(h.score, true) : ' '}</small></span>
          <span class="five" aria-label={h.up ? h.cards.map(c => cardName(`${c.rank}${c.suit}`)).join(', ') : ''}>{h.cards.map((c, i) => <MiniCard key={i} card={c} up={h.up} delay={i * 70} />)}</span>
        </div>
      ))}
    </div>
  );
}

const module: GameModule = {
  how,
  async open(ctx) {
    const t = new PokerBingo(ctx, 'pb');
    await t.open();
    const board = (b: readonly string[], i: number) => (
      <BoardGrid key={t.picked.value[i] ?? i} t={t} board={b} index={i} side={5} class="poker"
        head={<div class="board-name">{boardTitle(t.picked.value[i] ?? '')}</div>}
        read={cardName} face={id => <Face card={cardOf(id)} />} />
    );
    const Hud = () => {
      const mine = t.mine.value, hands = t.hands.value.length > 0;
      return (
        <>
          <ShoutBox t={t} />
          <HallDock t={t} unit={tr('Card', 'Carta')} each={tr('Each board', 'Cada tabla')} board={board}
            instead={hands ? <div class="scroll after"><Hands t={t} /><div class={`boards n${mine.length}`}>{mine.map(board)}</div></div> : undefined}
            pick={<Btn kind="glass" size="big" icon="cards" onClick={() => { if (t.phase.value === 'over') t.again(); t.sheet.value = 'pick'; }}>{tr('Boards', 'Tablas')}</Btn>} />
          {t.sheet.value === 'pick' && <Picker t={t} />}
          {t.sheet.value === 'make' && <Maker t={t} />}
        </>
      );
    };
    return {
      Hud, menu: () => <HallMenu t={t} />, test: t,
      onBack: () => { if (!t.sheet.value) return false; if (t.sheet.value === 'make') t.sheet.value = 'pick'; else t.donePicking(); return true; },
    };
  },
};
export default module;

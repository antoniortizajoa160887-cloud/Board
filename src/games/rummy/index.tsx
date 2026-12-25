import { rowUrl } from '../../kit/cards';
import { ShoutBox } from '../../kit/casino';
import { LoungeDock } from '../../kit/lounge';
import { tr } from '../../lang';
import type { Card } from '../../rules/cards';
import { Btn, IconBtn, Row } from '../../ui/parts';
import { MiniCard } from '../../ui/pips';
import type { GameModule, How } from '../registry';
import { Rummy } from './play';

const c = (rank: number, suit: Card['suit']): Card => ({ rank, suit });

const how = (): How => ({
  goal: tr('Be the first to get rid of all your cards by laying down groups that belong together.', 'Sé el primero en quedarte sin cartas bajando grupos que van juntos.'),
  things: {
    title: tr('What belongs together', 'Qué va junto'), rows: true,
    list: [
      [rowUrl([c(8, 'S'), c(8, 'H'), c(8, 'D')]), tr('A set', 'Un grupo'), tr('Three or four cards of the same number.', 'Tres o cuatro cartas del mismo número.')],
      [rowUrl([c(4, 'H'), c(5, 'H'), c(6, 'H'), c(7, 'H')]), tr('A run', 'Una escalera'), tr('Three or more in a row of the same suit. The ace comes before the 2.', 'Tres o más seguidas del mismo palo. El as va antes del 2.')],
    ],
  },
  steps: [
    [tr('Draw', 'Roba'), tr('Start your turn with one card: a closed one from the deck, or the open one beside it.', 'Empieza tu turno con una carta: una cerrada del mazo o la abierta de al lado.')],
    [tr('Lay down', 'Baja'), tr('Tap the cards of a set or a run and press “Lay down”. They glow gold when they belong together.', 'Toca las cartas de un grupo o una escalera y pulsa “Bajar”. Brillan en dorado cuando van juntas.')],
    [tr('Add to the table', 'Agrega a la mesa'), tr('Your cards may join any group on the table, also one of a friend.', 'Tus cartas pueden unirse a cualquier grupo de la mesa, también al de un amigo.')],
    [tr('Discard', 'Descarta'), tr('End your turn by putting one card on the open pile. Whoever has no cards left wins.', 'Termina tu turno dejando una carta en la pila abierta. Gana quien se quede sin cartas.')],
  ],
  tips: [
    tr('The bulb shows you a good step at any time.', 'El foco te muestra un buen paso cuando quieras.'),
    tr('Face cards count 10 and the ace 1. The winner gets chips for every point left in the other hands.', 'Las figuras valen 10 y el as 1. El ganador recibe fichas por cada punto que quede en las otras manos.'),
    tr('If you take the open card you have to discard a different one.', 'Si tomas la carta abierta tienes que descartar otra distinta.'),
  ],
});

function Controls({ g }: { g: Rummy }) {
  const step = g.step.value, can = g.can.value, top = g.top.value;
  const sort = <IconBtn icon={g.sorting.value === 'suit' ? 'cards' : 'up'} label={g.sorting.value === 'suit' ? tr('Sort by number', 'Ordenar por número') : tr('Sort by suit', 'Ordenar por palo')} onClick={() => g.sort()} />;
  const bulb = <IconBtn icon="hint" label={tr('Show me a good step', 'Muéstrame un buen paso')} disabled={step === 'wait'} onClick={() => g.hint()} />;
  if (step === 'draw') {
    return (
      <Row class="rum">
        {sort}
        <Btn kind="gold" size="big" icon="cards" sound={null} onClick={() => g.draw(false)}>{tr('Deck', 'Mazo')}</Btn>
        <Btn kind="aqua" size="big" sound={null} disabled={!top} onClick={() => g.draw(true)}>{tr('Take', 'Tomar')}{top && <MiniCard card={top} />}</Btn>
        {bulb}
      </Row>
    );
  }
  return (
    <Row class="rum">
      {sort}
      <Btn kind="gold" size="big" sound={null} disabled={!can.lay} onClick={() => g.layDown()}>{can.lay === 'add' ? tr('Add', 'Agregar') : tr('Lay down', 'Bajar')}</Btn>
      <Btn kind="coral" size="big" sound={null} disabled={!can.drop} onClick={() => g.discard()}>{tr('Discard', 'Descartar')}</Btn>
      {bulb}
    </Row>
  );
}

export default {
  how,
  async open(ctx) {
    const g = new Rummy(ctx);
    await g.open();
    return { Hud: () => <><ShoutBox t={g} /><LoungeDock t={g} play={<Controls g={g} />} /></>, test: g };
  },
} satisfies GameModule;

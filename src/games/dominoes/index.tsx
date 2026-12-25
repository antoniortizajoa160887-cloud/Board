import { useState } from 'preact/hooks';
import { ShoutBox } from '../../kit/casino';
import { LoungeDock } from '../../kit/lounge';
import { tr } from '../../lang';
import type { DomMode } from '../../rules/dominoes';
import { Btn, IconBtn, Row, Segment, Sheet } from '../../ui/parts';
import type { GameModule, How } from '../registry';
import { Dominoes, MATCH } from './play';
import { tileUrl } from './tiles';

const how = (): How => ({
  goal: tr('Be the first to put all your tiles on the table.', 'Sé el primero en poner todas tus fichas en la mesa.'),
  things: {
    title: tr('The tiles', 'Las fichas'), rows: true,
    list: [
      [tileUrl([[2, 5], [5, 5], [5, 1]]), tr('Equal ends touch', 'Se juntan los números iguales'), tr('A tile has two halves with 0 to 6 dots. A 5 goes next to a 5. Every number has its own color.', 'Una ficha tiene dos mitades con 0 a 6 puntos. Un 5 va junto a un 5. Cada número tiene su color.')],
      [tileUrl([[6, 6]]), tr('Doubles', 'Dobles'), tr('Both halves are the same. They lie across the line.', 'Las dos mitades son iguales. Se ponen atravesados.')],
    ],
  },
  steps: [
    [tr('The start', 'La salida'), tr('Everybody gets 7 tiles. Whoever has the highest double opens with it.', 'Cada uno recibe 7 fichas. Quien tenga el doble más alto sale con él.')],
    [tr('Your turn', 'Tu turno'), tr('Tiles that fit stand higher. Tap one, or drag it to the table. If it fits both ends, tap the end you want.', 'Las fichas que encajan están más arriba. Toca una o arrástrala a la mesa. Si encaja en los dos lados, toca el que quieras.')],
    [tr('Nothing fits', 'Nada encaja'), tr('Take tiles from the pile until one fits. When the pile is empty, or in a game without drawing, you pass.', 'Toma fichas del montón hasta que una encaje. Si el montón se acaba, o si se juega sin robar, pasas.')],
    [tr('The end', 'El final'), tr('The first empty hand wins. If nobody can go on, the hand with the fewest dots wins.', 'Gana la primera mano vacía. Si nadie puede seguir, gana la mano con menos puntos.')],
  ],
  tips: [
    tr('Get rid of heavy tiles early: if you lose, their dots count for the winner.', 'Suelta pronto las fichas pesadas: si pierdes, sus puntos cuentan para quien gana.'),
    tr('Keep many different numbers in your hand, then something will always fit.', 'Guarda números distintos en la mano y siempre tendrás algo que encaje.'),
    tr('Watch what a friend passes on. They have nothing with those numbers.', 'Fíjate con qué números pasa un amigo: no tiene ninguno.'),
    tr('In a game of Fives you score at once when both free ends add up to 5, 10, 15 or 20.', 'En el juego de Cincos sumas al momento cuando las dos puntas dan 5, 10, 15 o 20.'),
  ],
});

const MODES: [DomMode, () => string, () => string][] = [
  ['draw', () => tr('Draw', 'Robar'), () => tr('Nothing fits? Take tiles from the pile until one does.', '¿Nada encaja? Toma fichas del montón hasta que una sirva.')],
  ['block', () => tr('Block', 'Cerrado'), () => tr('Nothing fits? You pass. The pile stays closed.', '¿Nada encaja? Pasas. El montón no se toca.')],
  ['fives', () => tr('Fives', 'Cincos'), () => tr('Like Draw, and you score whenever the two free ends add up to 5, 10, 15 or 20. A double counts with both halves. The most points win.', 'Como Robar, y sumas cuando las dos puntas dan 5, 10, 15 o 20. Un doble cuenta con sus dos mitades. Gana quien tenga más puntos.')],
];

function Rules({ g, on, close }: { g: Dominoes; on: boolean; close: () => void }) {
  if (!on) return null;
  const mode = g.mode.value, match = g.match.value;
  return (
    <Sheet title={tr('Way of playing', 'Modo de juego')} onClose={close} foot={<Btn kind="gold" wide onClick={close}>{tr('Done', 'Listo')}</Btn>}>
      <Segment value={mode} label={tr('Rules', 'Reglas')} options={MODES.map(([m, name]) => [m, name()] as [DomMode, string])} onChange={m => g.setMode(m)} />
      <p class="sheet-note">{MODES.find(m => m[0] === mode)![2]()}</p>
      <Segment value={match ? 1 : 0} label={tr('Length', 'Duración')} options={[[0, tr('One round', 'Una ronda')], [1, tr(`To ${MATCH} points`, `A ${MATCH} puntos`)]]} onChange={v => g.setMatch(v === 1)} />
      <p class="sheet-note">{match ? tr('Round after round. The winner of each round gets the dots left in the other hands.', 'Ronda tras ronda. Quien gana cada una recibe los puntos que quedan en las otras manos.') : tr('A quick game: one round decides.', 'Partida rápida: una ronda decide.')}</p>
    </Sheet>
  );
}

function Controls({ g }: { g: Dominoes }) {
  const can = g.can.value, pile = g.pile.value, draws = g.mode.value !== 'block' && pile > 0;
  if (can === 'next') return <Btn kind="gold" size="big" wide sound={null} onClick={() => g.next()}>{tr('Next round', 'Siguiente ronda')}</Btn>;
  return (
    <Row class="rum">
      {(g.match.value || g.mode.value === 'fives') && <span class="my-points"><b>{g.mine.value}</b>{tr('points', 'puntos')}</span>}
      {draws
        ? <Btn kind="gold" size="big" sound={null} class={can === 'draw' ? 'tip' : ''} disabled={can !== 'draw'} onClick={() => g.draw()}>{tr('Take from the pile', 'Tomar del montón')}</Btn>
        : <Btn kind="gold" size="big" sound={null} class={can === 'pass' ? 'tip' : ''} disabled={can !== 'pass'} onClick={() => g.pass()}>{tr('Pass', 'Pasar')}</Btn>}
      <IconBtn icon="hint" label={tr('Show me a good tile', 'Muéstrame una buena ficha')} disabled={can !== 'play' && can !== 'side'} onClick={() => g.hint()} />
    </Row>
  );
}

function Hud({ g }: { g: Dominoes }) {
  const [rules, open] = useState(false), name = MODES.find(m => m[0] === g.mode.value)![1]();
  return (
    <>
      <ShoutBox t={g} />
      <LoungeDock t={g} play={<Controls g={g} />} setup={<Btn kind="glass" icon="gear" onClick={() => open(true)}>{`${name} · ${g.match.value ? tr(`to ${MATCH}`, `a ${MATCH}`) : tr('1 round', '1 ronda')}`}</Btn>} />
      <Rules g={g} on={rules} close={() => open(false)} />
    </>
  );
}

export default {
  how,
  async open(ctx) {
    const g = new Dominoes(ctx);
    await g.open();
    return { Hud: () => <Hud g={g} />, test: g };
  },
} satisfies GameModule;

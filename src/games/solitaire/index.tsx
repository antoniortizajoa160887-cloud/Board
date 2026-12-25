import { num, tr } from '../../lang';
import { rowUrl } from '../../kit/cards';
import { ShoutBox } from '../../kit/casino';
import type { Card } from '../../rules/cards';
import { Btn, Dock, EndCard, IconBtn, Row, Segment, Sheet, Toggle } from '../../ui/parts';
import type { GameModule, How } from '../registry';
import { Solitaire } from './play';

const cards = (text: string): Card[] => text.split(' ').map(t => ({ rank: +t.slice(0, -1), suit: t.slice(-1) as Card['suit'] }));

const how = (): How => ({
  goal: tr('Bring all 52 cards home: four piles, one for each suit, from the ace up to the king.', 'Lleva las 52 cartas a casa: cuatro montones, uno por palo, del as al rey.'),
  steps: [
    [tr('Build the rows downwards', 'Forma las columnas hacia abajo'), tr('Put a card on one that is one higher and of the other color: a red 7 goes on a black 8. You may move several cards that lie in order together.', 'Pon una carta sobre otra que valga uno más y sea del otro color: un 7 rojo va sobre un 8 negro. Puedes mover juntas varias cartas que estén en orden.')],
    [tr('Turn cards over', 'Descubre cartas'), tr('When you take the last open card of a row away, the one below turns over. An empty row takes only a king.', 'Cuando quitas la última carta abierta de una columna, la de abajo se voltea. Una columna vacía solo acepta un rey.')],
    [tr('Use the stock', 'Usa el mazo'), tr('No move left? Tap the stock for more cards. When it is empty, tap its place to go through it again.', '¿No hay jugada? Toca el mazo para sacar más cartas. Cuando se acabe, toca su lugar para pasarlo otra vez.')],
    [tr('Send cards home', 'Manda cartas a casa'), tr('Aces start the four piles, then 2, 3, 4 and so on in the same suit. Finish all four and you win.', 'Los ases empiezan los cuatro montones; luego 2, 3, 4… del mismo palo. Completa los cuatro y ganas.')],
  ],
  things: {
    title: tr('What fits', 'Qué encaja'), rows: true,
    list: [
      [rowUrl(cards('10S 9H 8C 7D')), tr('A row', 'Una columna'), tr('Going down, red and black in turn.', 'Hacia abajo, rojo y negro por turnos.')],
      [rowUrl(cards('14H 2H 3H 4H')), tr('A home pile', 'Un montón de casa'), tr('Going up from the ace, one suit.', 'Hacia arriba desde el as, un solo palo.')],
    ],
  },
  tips: [
    tr('Tap a card and it goes where it fits best. Or pull it with your finger.', 'Toca una carta y se va adonde mejor encaja. O llévala con el dedo.'),
    tr('Turning over the longest rows first gives you the most new cards.', 'Descubre primero las columnas más largas: te dan más cartas nuevas.'),
    tr('Do not empty a row unless you have a king for it.', 'No vacíes una columna si no tienes un rey para ella.'),
  ],
});

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function NewGame({ g }: { g: Solitaire }) {
  return (
    <Sheet title={tr('New game', 'Juego nuevo')} onClose={() => { g.sheet.value = false; }} foot={<Btn kind="gold" wide size="big" icon="again" onClick={() => { void g.again(); }}>{tr('Deal', 'Repartir')}</Btn>}>
      <div class="opts">
        <p class="opt-name">{tr('Cards from the stock', 'Cartas del mazo')}</p>
        <Segment label={tr('Cards from the stock', 'Cartas del mazo')} value={g.draw.value} options={[[1, tr('One, easier', 'Una, más fácil')], [3, tr('Three, harder', 'Tres, más difícil')]]} onChange={v => { g.draw.value = v; }} />
      </div>
      <Toggle label={tr('Every deal can be won', 'Siempre se puede ganar')} note={tr('Off: the cards fall as they fall.', 'Apagado: las cartas salen como salgan.')} value={g.sure.value} onChange={v => { g.sure.value = v; }} />
      <Toggle label={tr('Large numbers', 'Números grandes')} note={tr('Easier to read on a small screen.', 'Más fáciles de leer en una pantalla pequeña.')} value={g.large.value} onChange={v => g.setLarge(v)} />
      <dl class="facts">
        <div><dt>{tr('Games won', 'Juegos ganados')}</dt><dd>{tr(`${num(g.won)} of ${num(g.games)}`, `${num(g.won)} de ${num(g.games)}`)}</dd></div>
        <div><dt>{tr('Best time', 'Mejor tiempo')}</dt><dd>{g.record ? clock(g.record) : tr('None yet', 'Aún no')}</dd></div>
      </dl>
    </Sheet>
  );
}

function End({ g }: { g: Solitaire }) {
  const best = g.record === g.seconds.value;
  return (
    <EndCard title={tr('All at home!', '¡Todas en casa!')} who="coral" mood="cheer" text={best ? tr('That is your fastest game so far.', 'Es tu juego más rápido hasta ahora.') : tr('Not one card left on the table.', 'No quedó ni una carta en la mesa.')}
      lines={[[tr('Time', 'Tiempo'), clock(g.seconds.value)], [tr('Moves', 'Jugadas'), num(g.moves.value)], [tr('Best time', 'Mejor tiempo'), clock(g.record)], [tr('Chips won', 'Fichas ganadas'), `+${num(g.gain.value)}`]]}>
      <Btn kind="gold" size="big" icon="again" onClick={() => { void g.again(); }}>{tr('New game', 'Juego nuevo')}</Btn>
    </EndCard>
  );
}

function Hud({ g }: { g: Solitaire }) {
  const on = g.phase.value === 'play', moves = g.moves.value;
  return (
    <>
      <ShoutBox t={g} />
      <Dock class="sol">
        <Row class="fit">
          <IconBtn icon="undo" class="tall" label={tr('Take back', 'Deshacer')} disabled={!on || !g.past.value} onClick={() => g.undo()} />
          <IconBtn icon="hint" class="tall" label={tr('Hint', 'Pista')} disabled={!on} onClick={() => g.hint()} />
          <p class="sol-facts"><b>{clock(g.seconds.value)}</b><span>{moves === 1 ? tr('1 move', '1 jugada') : tr(`${num(moves)} moves`, `${num(moves)} jugadas`)}</span></p>
          {g.ready.value && on
            ? <Btn kind="gold" class="tip" icon="bolt" onClick={() => { void g.finish(); }}>{tr('Finish', 'Terminar')}</Btn>
            : <Btn kind="glass" icon="again" disabled={!on} onClick={() => { g.sheet.value = true; }}>{tr('New', 'Nuevo')}</Btn>}
        </Row>
      </Dock>
      {g.sheet.value && <NewGame g={g} />}
      {g.phase.value === 'over' && <End g={g} />}
    </>
  );
}

const game: GameModule = {
  how,
  async open(ctx) {
    const g = new Solitaire(ctx);
    await g.open();
    return { Hud: () => <Hud g={g} />, onBack: () => { if (!g.sheet.value) return false; g.sheet.value = false; return true; }, test: g };
  },
};
export default game;

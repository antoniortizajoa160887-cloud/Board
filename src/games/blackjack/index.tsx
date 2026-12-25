import { num, tr } from '../../lang';
import { chips } from '../../state/save';
import { Btn, ChipTray, Dock, IconBtn, Row, Segment } from '../../ui/parts';
import type { GameModule } from '../registry';
import { Blackjack } from './play';

const game: GameModule = {
  how: () => ({
    goal: tr('Get closer to 21 than Ollie without going over.', 'Acércate a 21 más que Ollie sin pasarte.'),
    steps: [
      [tr('Bet', 'Apuesta'), tr('Tap the chips to build your bet, then Deal. You can play one, two or three hands at once.', 'Toca las fichas para armar tu apuesta y luego Repartir. Puedes jugar una, dos o tres manos a la vez.')],
      [tr('Count your cards', 'Cuenta tus cartas'), tr('Number cards count their number. J, Q and K count 10. An ace counts 11, or 1 when 11 would be too much.', 'Las cartas con número valen su número. J, Q y K valen 10. El as vale 11, o 1 cuando 11 sería demasiado.')],
      [tr('Hit or stand', 'Pedir o plantarse'), tr('Hit gives you one more card. Stand keeps what you have. Over 21 you lose at once.', 'Pedir te da una carta más. Plantarse deja la mano como está. Si pasas de 21 pierdes en el acto.')],
      [tr("Ollie's turn", 'El turno de Ollie'), tr('Ollie takes cards until he has 17 or more. If he goes over 21, you win.', 'Ollie pide cartas hasta tener 17 o más. Si se pasa de 21, ganas tú.')],
      [tr('Double', 'Doblar'), tr('Double your bet and get exactly one more card. Good with 10 or 11.', 'Dobla tu apuesta y recibe exactamente una carta más. Va bien con 10 u 11.')],
      [tr('Split', 'Dividir'), tr('Two cards of the same value can become two hands, each with its own bet.', 'Dos cartas del mismo valor pueden convertirse en dos manos, cada una con su apuesta.')],
    ],
    table: { title: tr('What it pays', 'Cuánto paga'), rows: [
      [tr('Blackjack (ace + 10, J, Q or K)', 'Blackjack (as + 10, J, Q o K)'), '3 : 2'], [tr('A better hand than Ollie', 'Mejor mano que Ollie'), '1 : 1'],
      [tr('Insurance, when Ollie has blackjack', 'Seguro, cuando Ollie tiene blackjack'), '2 : 1'], [tr('A tie', 'Empate'), tr('bet back', 'recuperas la apuesta')],
    ] },
    tips: [
      tr('Turn on the light bulb and the best button glows on every turn.', 'Enciende la bombilla y en cada turno brillará el mejor botón.'),
      tr('With 12 to 16, stand when Ollie shows 2 to 6: he often goes over.', 'Con 12 a 16, plántate si Ollie muestra de 2 a 6: suele pasarse.'),
      tr('Always split aces and eights. Never split tens.', 'Divide siempre ases y ochos. Nunca dividas dieces.'),
    ],
  }),
  async open(ctx) {
    const bj = new Blackjack(ctx);
    await bj.open();
    return { Hud: () => <Hud g={bj} />, test: bj };
  },
};
export default game;

const TRAY = [5, 25, 100, 500, 1000, 5000];

function Hud({ g }: { g: Blackjack }) {
  const s = g.ui.value, total = g.bets.total.value;
  const act = (id: string) => () => g.reply(id);
  const tip = (id: string) => (s.tip === id ? 'tip' : '');
  return (
    <>
      {s.shout && <div class="shout" key={s.shout.text + s.shout.sub}><b>{s.shout.text}</b><small>{s.shout.sub}</small></div>}
      <Dock>
        {s.phase === 'bet' && (
          <>
            <ChipTray add options={TRAY} each={g.seats.value} onPick={v => g.addChip(v)} />
            <Row>
              <Segment label={tr('Hands', 'Manos')} value={g.seats.value} options={[[1, '1'], [2, '2'], [3, '3']]} onChange={n => g.setSeats(n)} />
              <IconBtn icon="undo" label={tr('Take the bet back', 'Retirar la apuesta')} disabled={!total} onClick={() => g.clear()} />
              <Btn kind="gold" size="big" disabled={!total} onClick={() => g.deal()}>{total ? tr(`Deal ${num(total)}`, `Repartir ${num(total)}`) : tr('Bet first', 'Apuesta primero')}</Btn>
            </Row>
          </>
        )}
        {s.phase === 'insure' && (
          <>
            <p class="hint-line">{tr('Ollie shows an ace. Insure your bet for', 'Ollie muestra un as. ¿Aseguras tu apuesta por')} <b>{num(s.insurance)}</b>{tr('?', '?')}</p>
            <Row><Btn size="big" onClick={act('no')}>{tr('No, thanks', 'No, gracias')}</Btn><Btn kind="aqua" size="big" disabled={chips.value < s.insurance} onClick={act('yes')}>{tr('Insure', 'Asegurar')}</Btn></Row>
          </>
        )}
        {(s.phase === 'play' || s.phase === 'busy') && (
          <>
            <Row>
              <Btn size="big" kind="aqua" icon="plus" class={tip('hit')} disabled={s.phase === 'busy'} sound={null} onClick={act('hit')}>{tr('Hit', 'Pedir')}</Btn>
              <Btn size="big" kind="coral" icon="check" class={tip('stand')} disabled={s.phase === 'busy'} sound={null} onClick={act('stand')}>{tr('Stand', 'Plantarse')}</Btn>
            </Row>
            <Row>
              <Btn class={tip('double')} disabled={s.phase === 'busy' || !s.can.double} sound={null} onClick={act('double')}>{tr('Double', 'Doblar')}</Btn>
              <Btn class={tip('split')} disabled={s.phase === 'busy' || !s.can.split} sound={null} onClick={act('split')}>{tr('Split', 'Dividir')}</Btn>
              <IconBtn icon="hint" class={`tall ${g.hints.value ? 'on' : ''}`} label={tr('Show the best move', 'Mostrar la mejor jugada')} onClick={() => g.toggleHints()} />
            </Row>
          </>
        )}
      </Dock>
    </>
  );
}

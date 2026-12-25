import { num, tr } from '../../lang';
import { ShoutBox } from '../../kit/casino';
import { Party } from '../../kit/machine';
import { chips } from '../../state/save';
import { Btn, Dock, IconBtn, Row, Segment } from '../../ui/parts';
import type { GameModule } from '../registry';
import { Holdem, STAKES } from './play';

const game: GameModule = {
  how: () => ({
    goal: tr('Win chips from the other players by having the best five cards, or by making everybody else fold.', 'Gana fichas a los demás con las mejores cinco cartas, o haciendo que todos se retiren.'),
    steps: [
      [tr('Your two cards', 'Tus dos cartas'), tr('Everybody gets two cards that only they can see. Two players put in the first chips, called the blinds, so there is always something to win.', 'Cada quien recibe dos cartas que solo él puede ver. Dos jugadores ponen las primeras fichas, llamadas ciegas, para que siempre haya algo que ganar.')],
      [tr('Five shared cards', 'Cinco cartas para todos'), tr('Cards open in the middle for everybody: first three, then one, then one more. There is a round of betting before each step and one at the end.', 'En el centro se abren cartas para todos: primero tres, luego una y luego otra. Hay una ronda de apuestas antes de cada paso y una al final.')],
      [tr('Your turn', 'Tu turno'), tr('Check: stay in for free. Call: pay what the others put in. Raise: put in more. Fold: give up this hand and lose nothing more.', 'Pasar: sigues gratis. Igualar: pagas lo que pusieron los demás. Subir: pones más. Retirarse: dejas esta mano y no pierdes nada más.')],
      [tr('Your best five', 'Tus mejores cinco'), tr('Your hand is the best five cards out of your two and the five in the middle. The game always tells you what you have.', 'Tu mano son las mejores cinco cartas entre tus dos y las cinco del centro. El juego siempre te dice qué tienes.')],
      [tr('Showdown', 'Las cartas a la vista'), tr('If more than one player is left at the end, everybody opens their cards. The best hand takes the pot; equal hands share it.', 'Si al final queda más de un jugador, todos muestran sus cartas. La mejor mano se lleva el bote; si son iguales, se reparte.')],
      [tr('Win the table', 'Gana la mesa'), tr('Your friends keep what they win and lose. Take all their chips for a trophy.', 'Tus amigos conservan lo que ganan y pierden. Quítales todas las fichas y ganas un trofeo.')],
    ],
    table: { title: tr('Hands, the best one first', 'Las manos, de mejor a peor'), rows: [
      [tr('Royal flush: 10 to ace of one suit', 'Escalera real: del 10 al as de un palo'), 'A K Q J 10'],
      [tr('Straight flush: five in a row, one suit', 'Escalera de color: cinco seguidas del mismo palo'), '9 8 7 6 5'],
      [tr('Four of a kind', 'Póker: cuatro iguales'), 'Q Q Q Q 4'],
      [tr('Full house: three and two', 'Full: tres y dos'), 'K K K 8 8'],
      [tr('Flush: five of one suit', 'Color: cinco del mismo palo'), '♥ ♥ ♥ ♥ ♥'],
      [tr('Straight: five in a row', 'Escalera: cinco seguidas'), '8 7 6 5 4'],
      [tr('Three of a kind', 'Trío: tres iguales'), 'J J J 6 2'],
      [tr('Two pair', 'Doble pareja'), 'A A 9 9 5'],
      [tr('Pair', 'Pareja'), '10 10 K 7 3'],
      [tr('High card', 'Carta alta'), 'A Q 9 6 4'],
    ] },
    tips: [
      tr('Fold most weak starting cards. Play pairs, two high cards, and neighbours of the same suit.', 'Retírate con la mayoría de las cartas débiles. Juega parejas, dos cartas altas y vecinas del mismo palo.'),
      tr('Turn on the light bulb to see your chance of winning and which button makes sense.', 'Enciende la bombilla para ver tu probabilidad de ganar y qué botón tiene sentido.'),
      tr('Get to know your friends. Moe only bets with good cards, Pip stays in with almost anything, Coral counts, and Zip loves to bluff.', 'Conoce a tus amigos. Moe solo apuesta con buenas cartas, Pip se queda con casi todo, Coral calcula y a Zip le encanta farolear.'),
      tr('Tap a friend and they tell you how they like to play.', 'Toca a un amigo y te cuenta cómo le gusta jugar.'),
    ],
  }),
  async open(ctx) {
    const g = new Holdem(ctx);
    await g.open();
    return { Hud: () => <Hud g={g} />, onBack: () => g.onBack(), test: g };
  },
};
export default game;

const small = (n: number) => (n < 1000 ? `${n}` : `${n / 1000}k`);
const blinds = (bb: number) => `${small(bb / 2)}/${small(bb)}`;

function Hud({ g }: { g: Holdem }) {
  return (
    <>
      <ShoutBox t={g} />
      <Party m={g} />
      <Buttons g={g} />
    </>
  );
}

/** A word with its amount below. */
const Two = ({ word, n }: { word: string; n: number }) => <span class="two"><i>{word}</i>{num(n)}</span>;

function Buttons({ g }: { g: Holdem }) {
  const s = g.ui.value, bulb = <IconBtn icon="hint" class={`tall ${g.hints.value ? 'on' : ''}`} label={tr('Show my chances', 'Mostrar mis probabilidades')} onClick={() => g.toggleHints()} />;

  if (s.phase === 'bet') return (
    <Dock class="he-dock">
      <div class="he-line"><Segment label={tr('Blinds', 'Ciegas')} value={g.stake.value} options={STAKES.map((bb, i) => [i, blinds(bb)])} onChange={k => g.setStake(k)} /></div>
      <Row>
        <Btn kind="gold" size="big" icon="cards" disabled={chips.value < g.bb} onClick={() => g.deal()}>{g.played.value ? tr('Next hand', 'Siguiente mano') : tr('Deal', 'Repartir')}</Btn>
      </Row>
    </Dock>
  );

  const r = s.range, my = s.phase === 'turn';
  if (my && r && s.raise !== null) {
    const v = s.raise, k = g.sliderAt(v), all = v >= r.max;
    return (
      <Dock class="he-dock">
        <div class="he-line slide">
          <button type="button" class="step" aria-label={tr('Less', 'Menos')} disabled={v <= r.min} onClick={() => g.setRaise(v - g.bb)}>−</button>
          <input type="range" min={0} max={1000} value={Math.round(k * 1000)} style={{ '--v': `${Math.round(k * 100)}%` }} aria-label={tr('How much', 'Cuánto')} onInput={e => g.setRaise(g.amountAt(Number(e.currentTarget.value) / 1000))} />
          <button type="button" class="step" aria-label={tr('More', 'Más')} disabled={all} onClick={() => g.setRaise(v + g.bb)}>+</button>
        </div>
        <Row class="raise">
          <IconBtn icon="back" label={tr('Back', 'Volver')} onClick={() => g.openRaise(false)} />
          <Btn size="small" onClick={() => g.potRaise(0.5)}>½ {tr('pot', 'bote')}</Btn>
          <Btn size="small" onClick={() => g.potRaise(1)}>{tr('Pot', 'Bote')}</Btn>
          <Btn size="small" onClick={() => g.setRaise(r.max)}>{tr('All', 'Todo')}</Btn>
          <Btn kind="gold" size="big" sound={null} onClick={() => g.confirm()}><Two word={all ? tr('All in', 'Todo') : s.call ? tr('Raise to', 'Subir a') : tr('Bet', 'Apostar')} n={v} /></Btn>
        </Row>
      </Dock>
    );
  }

  const tip = s.tip, glow = (id: string) => (my && tip?.do === id ? 'tip' : '');
  return (
    <Dock class="he-dock">
      <p class="he-line hint-line" aria-live="polite">
        {my
          ? tip ? <>{tr('Chance to win', 'Probabilidad de ganar')} <b>{Math.round(tip.win * 100)} %</b></> : s.call ? <>{tr('Your turn.', 'Te toca.')} <b>{num(s.call)}</b> {tr('to stay in', 'para seguir')}</> : tr('Your turn. Checking is free.', 'Te toca. Pasar es gratis.')
          : s.folded ? tr('You are out of this hand.', 'Estás fuera de esta mano.') : s.who ? tr(`${s.who} is thinking…`, `${s.who} está pensando…`) : tr('Tap the table to go faster', 'Toca la mesa para ir más rápido')}
      </p>
      {s.folded
        ? <Row><Btn size="big" icon="next" onClick={() => g.skip()}>{tr('Skip to the end', 'Ir al final')}</Btn></Row>
        : (
          <Row class="turn">
            <Btn size="big" kind="coral" class={glow('fold')} disabled={!my} sound={null} onClick={() => g.fold()}>{tr('Fold', 'Retirarse')}</Btn>
            <Btn size="big" kind="aqua" class={glow(s.call ? 'call' : 'check')} disabled={!my} sound={null} onClick={() => g.stay()}>{my && s.call ? <Two word={s.call >= chips.value ? tr('All in', 'Todo') : tr('Call', 'Igualar')} n={s.call} /> : tr('Check', 'Pasar')}</Btn>
            <Btn size="big" kind="gold" class={glow('raise')} disabled={!my || !r} sound={null} onClick={() => (r && r.min === r.max ? (g.openRaise(true), g.confirm()) : g.openRaise(true))}>{my && r && r.min === r.max ? tr('All in', 'Todo') : my && !s.call ? tr('Bet', 'Apostar') : tr('Raise', 'Subir')}</Btn>
            {bulb}
          </Row>
        )}
    </Dock>
  );
}

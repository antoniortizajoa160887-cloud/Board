import { num, tr, two } from '../../lang';
import { ShoutBox } from '../../kit/casino';
import { stars } from '../../rules/memory';
import { Icon } from '../../ui/icons';
import { Btn, Dock, EndCard, Face, Row, Segment, Sheet, Toggle } from '../../ui/parts';
import type { GameModule, How } from '../registry';
import { COUNTS, Memory, RIVALS, type Rival } from './play';

const how = (): How => ({
  goal: tr('Every picture lies on the mat twice. Find the two cards that go together.', 'Cada dibujo está dos veces en la estera. Encuentra las dos cartas iguales.'),
  steps: [
    [tr('Turn two cards over', 'Voltea dos cartas'), tr('Tap one card, then another. If they show the same picture, the pair is yours. If not, they turn back.', 'Toca una carta y luego otra. Si muestran el mismo dibujo, la pareja es tuya. Si no, se vuelven a tapar.')],
    [tr('Remember', 'Recuerda'), tr('Look well at every card that is turned over, also when your friend does it.', 'Mira bien cada carta que se voltea, también cuando lo hace tu amigo.')],
    [tr('A pair gives you another turn', 'Una pareja te da otro turno'), tr('Against a friend, whoever finds more pairs wins. Alone, you earn one to three stars: the fewer turns, the more stars.', 'Contra un amigo gana quien encuentre más parejas. A solas ganas de una a tres estrellas: menos turnos, más estrellas.')],
    [tr('Mind the tide', 'Cuidado con la marea'), tr('After a few turns without a pair a wave rolls over the mat, and two cards trade places. They glow, so you can follow them.', 'Tras algunos turnos sube una ola sobre la estera y dos cartas cambian de lugar. Brillan, así que puedes seguirlas.')],
  ],
  tips: [
    tr('Turn over a card you do not know first. If you have seen its partner, you know where to go next.', 'Voltea primero una carta que no conoces. Si ya viste su pareja, sabes adónde ir después.'),
    tr('Say the names of the pictures in your head. Pictures with names are easier to remember.', 'Di en tu mente el nombre de cada dibujo. Con nombre se recuerda mejor.'),
    tr('In “New game” you choose how many cards, who plays with you, and if the tide comes.', 'En «Juego nuevo» eliges cuántas cartas, contra quién juegas y si sube la marea.'),
  ],
});

function NewGame({ g }: { g: Memory }) {
  const r = g.rival.value;
  return (
    <Sheet title={tr('New game', 'Juego nuevo')} onClose={() => { g.sheet.value = false; }}
      foot={<Btn kind="gold" wide size="big" icon="cards" onClick={() => { void g.start(); }}>{tr('Lay the cards out', 'Poner las cartas')}</Btn>}>
      <div class="opts">
        <p class="opt-name">{tr('Who plays with you', 'Con quién juegas')}</p>
        <div class="rivals" role="radiogroup" aria-label={tr('Who plays with you', 'Con quién juegas')}>
          {(Object.keys(RIVALS) as Rival[]).map(id => (
            <button key={id} role="radio" aria-checked={r === id} class={r === id ? 'on' : ''} onClick={() => { g.rival.value = id; }}>
              <Face who={RIVALS[id].who} mood={r === id ? 'glad' : 'bust'} size={64} /><span>{id === 'alone' ? tr('Alone', 'A solas') : RIVALS[id].name}</span>
            </button>
          ))}
        </div>
        <p class="note">{two(RIVALS[r].note)}</p>
      </div>
      <div class="opts">
        <p class="opt-name">{tr('Cards', 'Cartas')}</p>
        <Segment label={tr('Cards', 'Cartas')} value={g.count.value} options={COUNTS.map(n => [n, String(n)])} onChange={v => { g.count.value = v; }} />
      </div>
      <Toggle label={tr('The tide comes', 'Sube la marea')} note={tr('A wave trades two cards now and then.', 'De vez en cuando una ola cambia dos cartas de lugar.')} value={g.waves.value} onChange={v => { g.waves.value = v; }} />
    </Sheet>
  );
}

const Stars = ({ n }: { n: number }) => <span class="stars" role="img" aria-label={tr(`${n} of 3 stars`, `${n} de 3 estrellas`)}>{[1, 2, 3].map(k => <span key={k} class={k <= n ? 'on' : ''}><Icon name="star" size={34} /></span>)}</span>;

function End({ g }: { g: Memory }) {
  const vs = g.against !== 'alone', [a, b] = g.pairs.value, r = RIVALS[g.against], won = !vs || a > b, s = stars(g.size / 2, g.turns.value);
  const title = !vs ? tr('All pairs found!', '¡Todas las parejas!') : a > b ? tr('You win!', '¡Ganaste!') : a === b ? tr('A tie', 'Empate') : tr(`${r.name} wins`, `Gana ${r.name}`);
  const lines: [string, string][] = vs
    ? [[tr('Your pairs', 'Tus parejas'), num(a)], [tr(`${r.name}'s pairs`, `Parejas de ${r.name}`), num(b)], ...(g.gain.value ? [[tr('Chips', 'Fichas'), `+${num(g.gain.value)}`] as [string, string]] : [])]
    : [[tr('Turns', 'Turnos'), num(g.turns.value)], [tr('Best with these cards', 'Récord con estas cartas'), num(g.best)], [tr('Chips', 'Fichas'), `+${num(g.gain.value)}`]];
  return (
    <EndCard title={title} who={r.who} mood={!vs ? 'cheer' : won ? 'glad' : 'cheer'} tone={won ? 'good' : a === b ? 'even' : 'bad'} lines={lines}
      text={vs ? (won ? tr(`${r.name}: “Well remembered!”`, `${r.name}: «¡Qué buena memoria!»`) : a === b ? tr('Same number of pairs. Once more?', 'Las mismas parejas. ¿Otra vez?') : b - a <= 2 ? tr('So close! One more pair and it was yours.', '¡Casi! Por una pareja no fue tuyo.') : tr('Look well at every card, also on your friend’s turn.', 'Mira bien cada carta, también en el turno de tu amigo.')) : undefined}>
      {!vs && <Stars n={s} />}
      <Btn kind="gold" size="big" icon="again" onClick={() => { void g.start(); }}>{tr('Play again', 'Jugar otra vez')}</Btn>
      <Btn kind="plain" onClick={() => { g.sheet.value = true; }}>{tr('Change the game', 'Cambiar el juego')}</Btn>
    </EndCard>
  );
}

function Hud({ g }: { g: Memory }) {
  const vs = g.against !== 'alone', turns = g.turns.value, left = g.size / 2 - g.pairs.value[0] - g.pairs.value[1], mine = g.turn.value === 0;
  return (
    <>
      <ShoutBox t={g} />
      <Dock class="sol">
        <Row class="fit">
          <p class="sol-facts start"><b>{vs ? (mine ? tr('Your turn', 'Tu turno') : tr(`${RIVALS[g.against].name}'s turn`, `Turno de ${RIVALS[g.against].name}`)) : tr('Find the pairs', 'Busca las parejas')}</b>
            <span>{tr(`${left} ${left === 1 ? 'pair' : 'pairs'} left`, `${left === 1 ? 'Queda 1 pareja' : `Quedan ${left} parejas`}`)}{!vs && ` · ${turns} ${turns === 1 ? tr('turn', 'turno') : tr('turns', 'turnos')}`}</span></p>
          <Btn kind="glass" icon="again" onClick={() => { g.sheet.value = true; }}>{tr('New', 'Nuevo')}</Btn>
        </Row>
      </Dock>
      {g.phase.value === 'over' && !g.sheet.value && <End g={g} />}
      {g.sheet.value && <NewGame g={g} />}
    </>
  );
}

const game: GameModule = {
  how,
  async open(ctx) {
    const g = new Memory(ctx);
    await g.open();
    return { Hud: () => <Hud g={g} />, onBack: () => { if (!g.sheet.value) return false; g.sheet.value = false; return true; }, test: g };
  },
};
export default game;

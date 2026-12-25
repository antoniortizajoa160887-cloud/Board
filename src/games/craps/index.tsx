import { num, tr } from '../../lang';
import { BetDock } from '../../kit/casino';
import type { DiceBet } from '../../rules/craps';
import type { GameModule } from '../registry';
import { betName, Craps, pays } from './play';

const game: GameModule = {
  how: () => ({
    goal: tr('Bet on what two dice will show, then throw them yourself.', 'Apuesta a lo que saldrá en dos dados y tíralos tú.'),
    steps: [
      [tr('Start with the pass line', 'Empieza con la línea de pase'), tr('Pick a chip and tap the big box at the front. It is the simplest bet and one of the fairest.', 'Elige una ficha y toca la casilla grande de delante. Es la apuesta más sencilla y una de las más justas.')],
      [tr('The first roll', 'El primer tiro'), tr('7 or 11 wins at once. 2, 3 or 12 loses. Any other number becomes the point.', 'Con 7 u 11 ganas en el acto. Con 2, 3 o 12 pierdes. Cualquier otro número es el punto.')],
      [tr('The point', 'El punto'), tr('A white ON disc marks it. Keep rolling: if the point comes again before a 7, you win. If the 7 comes first, you lose.', 'Un disco blanco ON lo marca. Sigue tirando: si el punto sale otra vez antes que un 7, ganas. Si sale antes el 7, pierdes.')],
      [tr('Odds', 'Odds'), tr('Once there is a point you can add odds to your pass bet, up to three times as much. They pay exactly what they are worth.', 'Cuando hay punto puedes añadir odds a tu apuesta de pase, hasta tres veces más. Pagan justo lo que valen.')],
      [tr('Numbers', 'Números'), tr('Tap 4, 5, 6, 8, 9 or 10 to bet that it comes before a 7. Each time it comes you are paid, and the bet stays. Numbers rest while there is no point.', 'Toca 4, 5, 6, 8, 9 o 10 para apostar a que sale antes que un 7. Cada vez que sale cobras y la apuesta se queda. Los números descansan mientras no hay punto.')],
      [tr('Doubles', 'Dobles'), tr('The boxes with two dice win when that number comes as a double, like 3 + 3, before it comes any other way or a 7 comes.', 'Las casillas con dos dados ganan si ese número sale con dobles, como 3 + 3, antes de salir de otra forma o de que salga un 7.')],
      [tr('Throw', 'Tira'), tr('Press Roll, or pick up the dice with your finger and throw them.', 'Pulsa Tirar, o coge los dados con el dedo y lánzalos.')],
    ],
    table: { title: tr('What it pays', 'Cuánto paga'), rows: [
      [tr("Pass, don't pass", 'Pase, no pase'), '1 : 1'], [tr('Odds on 4 or 10', 'Odds con 4 o 10'), '2 : 1'], [tr('Odds on 5 or 9', 'Odds con 5 o 9'), '3 : 2'], [tr('Odds on 6 or 8', 'Odds con 6 u 8'), '6 : 5'],
      [tr('Number 4 or 10', 'Número 4 o 10'), '9 : 5'], [tr('Number 5 or 9', 'Número 5 o 9'), '7 : 5'], [tr('Number 6 or 8', 'Número 6 u 8'), '7 : 6'],
      [tr('Field: 3, 4, 9, 10, 11', 'Campo: 3, 4, 9, 10, 11'), '1 : 1'], [tr('Field: 2 or 12', 'Campo: 2 o 12'), '2 : 1'],
      [tr('4 or 10 as a double', '4 o 10 con dobles'), '7 : 1'], [tr('6 or 8 as a double', '6 u 8 con dobles'), '9 : 1'],
      [tr('A seven on the next roll', 'Un siete en el próximo tiro'), '4 : 1'], [tr('2, 3 or 12 on the next roll', '2, 3 o 12 en el próximo tiro'), '7 : 1'],
    ] },
    tips: [
      tr("Don't pass is the opposite of pass. A 12 on the first roll is a tie there.", 'No pase es lo contrario de pase. Ahí, un 12 en el primer tiro es empate.'),
      tr('7 comes most often: six of the 36 ways the dice can fall.', 'El 7 es el que más sale: seis de las 36 formas en que caen los dados.'),
    ],
  }),
  async open(ctx) {
    const g = new Craps(ctx);
    await g.open();
    return { Hud: () => <Hud g={g} />, test: g };
  },
};
export default game;

const tone = (n: number) => (n === 7 ? 'red' : n === 11 ? 'gold' : [2, 3, 12].includes(n) ? 'black' : 'navy');

function Hud({ g }: { g: Craps }) {
  const r = g.result.value, aim = g.aim.value as DiceBet | null, now = aim ? g.bets.get(aim) : 0, point = g.point.value;
  return (
    <>
      <div class={`past ${aim ? 'dim' : ''}`} data-edge="top" aria-label={tr('Last rolls', 'Últimos tiros')}>
        {g.history.value.slice(0, 9).map((n, i) => <i class={`no ${tone(n)} ${i ? '' : 'new'}`} key={g.rolls - i}>{n}</i>)}
      </div>
      {aim && g.phase.value === 'bet' && <p class="aim"><b>{betName(aim)}</b>{pays(aim, point) && <span>{tr('pays', 'paga')} {pays(aim, point)}</span>}{now > 0 && <i>{num(now)}</i>}</p>}
      {r && <div class={`landed ${r.kind === 'seven-out' ? 'red' : r.kind === 'craps' ? 'black' : 'green'}`} key={g.rolls}><b>{r.sum}</b><span>{r.text}</span>{r.gain > 0 && <strong>+{num(r.gain)}</strong>}</div>}
      <BetDock t={g} go={tr('Roll', 'Tirar')}>
        <p class="hint-line">{point
          ? tr(`The point is ${point}: pass wins if it comes before a 7.`, `El punto es ${point}: pase gana si sale antes que un 7.`)
          : tr('First roll: pass wins with 7 or 11, loses with 2, 3 or 12.', 'Primer tiro: pase gana con 7 u 11, pierde con 2, 3 o 12.')}</p>
      </BetDock>
    </>
  );
}

import { tr } from '../../lang';
import { BetDock, ShoutBox } from '../../kit/casino';
import { Btn, Dock, Segment } from '../../ui/parts';
import type { GameModule } from '../registry';
import { Baccarat } from './play';

const game: GameModule = {
  how: () => ({
    goal: tr('Guess which side ends closer to 9: Player or Banker.', 'Adivina qué lado queda más cerca de 9: jugador o banca.'),
    steps: [
      [tr('Two sides, and you choose', 'Dos lados, y tú eliges'), tr('Player and Banker are just the names of two hands. You bet on either one, whoever you are. After that you have nothing to decide.', 'Jugador y banca son solo los nombres de dos manos. Puedes apostar a cualquiera de las dos. Después ya no tienes que decidir nada.')],
      [tr('Count the points', 'Cuenta los puntos'), tr('An ace is 1. Cards 2 to 9 count their number. Tens and pictures are 0.', 'El as vale 1. Del 2 al 9 valen su número. Los dieces y las figuras valen 0.')],
      [tr('Only the last digit counts', 'Solo cuenta la última cifra'), tr('7 and 8 make 15, so that hand is worth 5. The best hand is 9.', '7 y 8 suman 15, así que esa mano vale 5. La mejor mano es 9.')],
      [tr('A third card', 'Una tercera carta'), tr('Low hands get one more card by fixed rules. Ollie knows them and deals it by himself.', 'Las manos bajas reciben una carta más según reglas fijas. Ollie las conoce y la reparte solo.')],
      [tr('Peel your card', 'Abre tu carta'), tr('Cards of the side you bet on come to you face down. Drag the edge up slowly to see the symbols one by one. You can also turn it over at once.', 'Las cartas del lado al que apuestas llegan a ti boca abajo. Arrastra el borde hacia arriba, despacio, para ver los símbolos uno a uno. También puedes darle la vuelta de golpe.')],
    ],
    table: { title: tr('What it pays', 'Cuánto paga'), rows: [
      [tr('Player', 'Jugador'), '1 : 1'], [tr('Banker (the house keeps 5%)', 'Banca (la casa se queda el 5%)'), '0.95 : 1'], [tr('Tie', 'Empate'), '8 : 1'],
      [tr('Pair: the first two cards of a side are equal', 'Par: las dos primeras cartas de un lado son iguales'), '11 : 1'],
    ] },
    tips: [
      tr('On a tie, your chips on Player and Banker come back.', 'Si hay empate, recuperas las fichas de jugador y banca.'),
      tr('Banker wins a little more often. The tie pays well, but it is rare.', 'La banca gana un poco más a menudo. El empate paga bien, pero sale poco.'),
    ],
  }),
  async open(ctx) {
    const g = new Baccarat(ctx);
    await g.open();
    return { Hud: () => <Hud g={g} />, test: g };
  },
};
export default game;

const LETTER = { P: ['P', 'J'], B: ['B', 'B'], T: ['T', 'E'] } as const;

function Hud({ g }: { g: Baccarat }) {
  const road = g.road.value, columns = Math.max(8, Math.ceil(road.length / 6));
  return (
    <>
      {road.length > 0 && (
        <div class="road" style={{ gridTemplateColumns: `repeat(${columns}, auto)` }} aria-label={tr('Results so far', 'Resultados hasta ahora')}>
          {Array.from({ length: columns * 6 }, (_, i) => { const b = road[i]; return <i class={b ?? ''} key={i}>{b && tr(LETTER[b][0], LETTER[b][1])}</i>; })}
        </div>
      )}
      <ShoutBox t={g} />
      {g.phase.value === 'peek'
        ? <Dock><p class="hint-line">{tr('Drag the card up to peek under it', 'Arrastra la carta hacia arriba para espiar')}</p><Btn kind="gold" size="big" wide onClick={() => g.turnOver()}>{tr('Turn it over', 'Dale la vuelta')}</Btn></Dock>
        : (
          <BetDock t={g} go={tr('Deal', 'Repartir')} hint={tr('Tap a field on the table to bet', 'Toca una casilla de la mesa para apostar')}>
            <Segment label={tr('Your cards', 'Tus cartas')} value={g.slow.value ? 1 : 0} options={[[1, tr('Peel my cards', 'Abrir mis cartas')], [0, tr('Quick', 'Rápido')]]} onChange={v => g.toggleSlow(v === 1)} />
          </BetDock>
        )}
    </>
  );
}

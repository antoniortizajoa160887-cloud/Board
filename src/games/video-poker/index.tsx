import { num, tr } from '../../lang';
import { Party, SpinDock } from '../../kit/machine';
import { DUELS, TABLES } from '../../rules/videoPoker';
import { Btn, Segment, Toggle } from '../../ui/parts';
import type { GameModule } from '../registry';
import { rankName, VARIANTS, variantName, VideoPoker } from './play';

const game: GameModule = {
  how: () => ({
    goal: tr('Make the best hand of five cards. A pair of jacks already brings your bet back; better hands pay more.', 'Forma la mejor mano de cinco cartas. Una pareja de jotas ya devuelve tu apuesta; las manos mejores pagan más.'),
    steps: [
      [tr('Deal', 'Reparte'), tr('Choose your bet and press Deal. Five cards turn over.', 'Elige tu apuesta y pulsa Repartir. Se abren cinco cartas.')],
      [tr('Keep the good ones', 'Guarda las buenas'), tr('Tap the cards you want to keep. They glow. Not sure? The Hint button shows the best choice.', 'Toca las cartas que quieres guardar. Brillan. ¿Tienes dudas? El botón Pista muestra la mejor elección.')],
      [tr('Draw', 'Cambia'), tr('The other cards are changed once, and the lit line on the screen is what you win.', 'Las demás cartas se cambian una vez, y la línea iluminada de la pantalla es lo que ganas.')],
      [tr('Three games', 'Tres juegos'), tr('Use the golden arrows on the sign. In Deuces Wild every 2 stands for any card you need. Bonus Poker pays more for four alike.', 'Usa las flechas doradas del letrero. En Doses Salvajes cada 2 vale por la carta que necesites. Póquer Bonus paga más por cuatro iguales.')],
      [tr('Double or nothing', 'Doble o nada'), tr(`After a win you may put it at stake: pick a card higher than the open one and the win doubles. Up to ${DUELS} times in a row.`, `Después de ganar puedes jugarte el premio: elige una carta más alta que la abierta y se duplica. Hasta ${DUELS} veces seguidas.`)],
    ],
    table: { title: tr('Jacks or Better, times your bet', 'Jotas o Mejor, por tu apuesta'), rows: TABLES.jacks.map(([r, pay]) => [rankName(r, 'jacks'), num(pay)] as [string, string]) },
    tips: [
      tr('Keep every pair. With nothing at all, keep jacks, queens, kings and aces.', 'Guarda siempre una pareja. Si no tienes nada, guarda jotas, reinas, reyes y ases.'),
      tr('Four cards of one suit? Keep them and hope for the fifth.', '¿Cuatro cartas del mismo palo? Guárdalas y espera la quinta.'),
    ],
  }),
  async open(ctx) {
    const g = new VideoPoker(ctx);
    await g.open();
    return {
      Hud: () => <Hud g={g} />,
      menu: () => (
        <>
          <Segment label={tr('Game', 'Juego')} value={g.variant.value} options={VARIANTS.map(v => [v, variantName(v)])} onChange={v => g.setVariant(v)} />
          <Toggle value={g.helped.value} onChange={on => g.setHelped(on)} label={tr('Hold the best cards for me', 'Guardar por mí las mejores cartas')} note={tr('You can still change them before you draw.', 'Puedes cambiarlas antes de pedir.')} />
        </>
      ),
      test: g,
    };
  },
};
export default game;

function Hud({ g }: { g: VideoPoker }) {
  const phase = g.phase.value, held = g.held.value, stake = g.stake.value;
  return (
    <>
      <Party m={g} />
      <SpinDock m={g} still={phase === 'pick'} hint={tr('Choose your bet and deal', 'Elige tu apuesta y reparte')} go={phase === 'hold' ? ['turn', tr('Draw', 'Cambiar')] : ['cards', tr('Deal', 'Repartir')]}
        side={stake > 0 && phase === 'bet'
          ? <Btn kind="violet" onClick={() => g.double()}>{tr('Double', 'Doblar')} {num(stake)}</Btn>
          : <Btn icon="hint" disabled={phase !== 'hold'} onClick={() => g.hint()}>{tr('Hint', 'Pista')}</Btn>}>
        <div class="holds five">
          {held.map((on, i) => (
            <button key={i} type="button" class={on ? 'on' : ''} aria-pressed={phase === 'hold' ? on : undefined} disabled={phase !== 'hold' && (phase !== 'pick' || !i)} onClick={() => g.touch(i)}>
              {phase === 'pick' ? (i ? tr('Pick', 'Elegir') : '') : on ? tr('Held', 'Queda') : tr('Hold', 'Guardar')}
            </button>
          ))}
        </div>
      </SpinDock>
    </>
  );
}

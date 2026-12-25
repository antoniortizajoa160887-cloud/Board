import { num, tr } from '../../lang';
import { Party, SpinDock } from '../../kit/machine';
import { ANCHORS, ANY_BARS, FRUIT_PAYS, TWO_CHERRIES, type Fruit } from '../../rules/anchor';
import type { GameModule } from '../registry';
import { picture, Sevens } from './play';

const NAMES: Record<Fruit, [string, string]> = {
  cherry: ['Cherries', 'Cerezas'], melon: ['Melon', 'Sandía'], bell: ['Bell', 'Campana'], bar1: ['Single bar', 'Un lingote'], bar2: ['Double bar', 'Dos lingotes'], bar3: ['Triple bar', 'Tres lingotes'], seven: ['Seven', 'Siete'], diamond: ['Diamond', 'Diamante'], anchor: ['Anchor', 'Ancla'],
};

const game: GameModule = {
  how: () => ({
    goal: tr('Get three alike on one of five lines: the three rows and the two diagonals.', 'Consigue tres iguales en una de las cinco líneas: las tres filas y las dos diagonales.'),
    steps: [
      [tr('Choose your bet', 'Elige tu apuesta'), tr('The total covers all five lines, a fifth on each.', 'El total cubre las cinco líneas, una quinta parte en cada una.')],
      [tr('Spin', 'Gira'), tr('Press the big button or tap the reels.', 'Pulsa el botón grande o toca los rodillos.')],
      [tr('Anchors', 'Anclas'), tr('An anchor stands for any symbol and doubles the win. Two anchors make it four times as much.', 'Un ancla vale por cualquier símbolo y duplica el premio. Dos anclas lo multiplican por cuatro.')],
      [tr('Hold', 'Retener'), tr('Sometimes, after a spin without a win, you may hold reels. The held ones stay where they are and only the others turn. The best reels are already chosen; tap a button to change that.', 'A veces, después de un giro sin premio, puedes retener rodillos. Los retenidos se quedan como están y solo giran los demás. Los mejores ya están elegidos; toca un botón para cambiarlo.')],
      [tr('Jackpot', 'Jackpot'), tr('Three anchors on the middle row win the whole jackpot, which Lagoon Nights helps to fill.', 'Tres anclas en la fila del medio se llevan todo el jackpot, que también se llena en Noches de la Laguna.')],
    ],
    table: { title: tr('Three alike, times the line bet', 'Tres iguales, por la apuesta de línea'), rows: [
      [tr(...NAMES.anchor), num(ANCHORS), picture('anchor')],
      ...(Object.keys(FRUIT_PAYS) as (keyof typeof FRUIT_PAYS)[]).map(s => [tr(...NAMES[s]), num(FRUIT_PAYS[s]), picture(s)] as [string, string, string]),
      [tr('Any three bars', 'Tres lingotes distintos'), num(ANY_BARS), picture('bar2')],
      [tr('Cherries on the first two reels', 'Cerezas en los dos primeros rodillos'), num(TWO_CHERRIES), picture('cherry')],
    ] },
  }),
  async open(ctx) {
    const g = new Sevens(ctx);
    await g.open();
    return {
      Hud: () => {
        const h = g.holds.value;
        return (
          <>
            <Party m={g} />
            <SpinDock m={g} hint={tr('Five lines, three alike', 'Cinco líneas, tres iguales')}>
              {h && <div class="holds">{h.map((on, r) => <button key={r} type="button" class={on ? 'on' : ''} aria-pressed={on} onClick={() => g.hold(r)}>{on ? tr('Held', 'Retenido') : tr('Hold', 'Retener')}</button>)}</div>}
            </SpinDock>
          </>
        );
      },
      test: g,
    };
  },
};
export default game;

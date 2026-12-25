import { num, tr } from '../../lang';
import { Party, SpinDock } from '../../kit/machine';
import { MOON_PAY, MOON_SPINS, PAYTABLE, type Sym } from '../../rules/slots';
import type { GameModule } from '../registry';
import { Nights, picture } from './play';

const NAMES: Record<Sym, [string, string]> = {
  jackpot: ['Otter coin', 'Moneda de nutria'], wild: ['Lightning, wild', 'Rayo, comodín'], seven: ['Seven', 'Siete'], bar: ['Gold bars', 'Lingotes'], bell: ['Bell', 'Campana'], shell: ['Shell', 'Concha'], star: ['Star', 'Estrella'], pearl: ['Pearl', 'Perla'], moon: ['Moon', 'Luna'],
};

const game: GameModule = {
  how: () => ({
    goal: tr('Line up the same symbols from left to right on any of ten lines.', 'Junta símbolos iguales de izquierda a derecha en cualquiera de las diez líneas.'),
    steps: [
      [tr('Choose your bet', 'Elige tu apuesta'), tr('Use − and +. The total covers all ten lines, a tenth on each.', 'Usa − y +. El total cubre las diez líneas, una décima parte en cada una.')],
      [tr('Spin', 'Gira'), tr('Press the big button or tap the reels. Press again while they turn to stop them sooner.', 'Pulsa el botón grande o toca los rodillos. Púlsalo otra vez mientras giran para pararlos antes.')],
      [tr('Lines', 'Líneas'), tr('Three, four or five alike in a row pay, starting on the first reel. Every line that wins lights up.', 'Tres, cuatro o cinco iguales seguidos pagan, desde el primer rodillo. Cada línea que gana se ilumina.')],
      [tr('The lightning is wild', 'El rayo es comodín'), tr('It stands for any symbol but the moon and the otter coin.', 'Vale por cualquier símbolo menos la luna y la moneda de nutria.')],
      [tr('Moons', 'Lunas'), tr('Three or more anywhere give free spins, and every win in them counts double. More moons give more spins.', 'Tres o más en cualquier lugar dan giros gratis, y en ellos cada premio vale el doble. Más lunas dan más giros.')],
      [tr('Jackpot', 'Jackpot'), tr('A small part of every bet goes into it, here and in Anchor Sevens. Five otter coins on the middle line win all of it, and a bigger bet gives a better chance.', 'Una pequeña parte de cada apuesta va al jackpot, aquí y en Sietes y Anclas. Cinco monedas de nutria en la línea del medio se lo llevan entero, y una apuesta mayor da más posibilidades.')],
    ],
    table: { title: tr('3, 4 or 5 in a row, times the line bet', '3, 4 o 5 seguidos, por la apuesta de línea'), rows: [
      ...(['jackpot', 'wild', 'seven', 'bar', 'bell', 'shell', 'star', 'pearl'] as const).map(s => [tr(...NAMES[s]), PAYTABLE[s].map((n, i) => (s === 'jackpot' && i === 2 ? 'Jackpot' : num(n))).join(' · '), picture(s)] as [string, string, string]),
      [tr('Moons, times the whole bet', 'Lunas, por la apuesta total'), MOON_PAY.slice(3).join(' · '), picture('moon')],
      [tr('Free spins', 'Giros gratis'), MOON_SPINS.slice(3).join(' · '), picture('moon')],
    ] },
  }),
  async open(ctx) {
    const g = new Nights(ctx);
    await g.open();
    return {
      Hud: () => {
        const f = g.free.value;
        return <><Party m={g} /><SpinDock m={g} hint={f ? undefined : tr('Ten lines, from left to right', 'Diez líneas, de izquierda a derecha')} /></>;
      },
      test: g,
    };
  },
};
export default game;

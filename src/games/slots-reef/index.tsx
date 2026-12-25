import { tr } from '../../lang';
import { Party, SpinDock } from '../../kit/machine';
import { CHEST_PAY, CHEST_SPINS, ORBS, SEA_PAYS, type Paying, type Sea } from '../../rules/cascade';
import type { GameModule } from '../registry';
import { picture, ReefGame } from './play';

const NAMES: Record<Sea, [string, string]> = {
  horse: ['Seahorse', 'Caballito de mar'], turtle: ['Turtle', 'Tortuga'], crystal: ['Crystal', 'Cristal'], jelly: ['Jellyfish', 'Medusa'], star: ['Starfish', 'Estrella de mar'], shell: ['Shell', 'Concha'], drop: ['Drop', 'Gota'], orb: ['Pearl', 'Perla'], chest: ['Chest', 'Cofre'],
};

const game: GameModule = {
  how: () => ({
    goal: tr('Get eight or more alike anywhere in the window. They do not have to touch.', 'Consigue ocho o más iguales en cualquier lugar de la ventana. No hace falta que se toquen.'),
    steps: [
      [tr('Drop', 'Suelta'), tr('Choose your bet and press the big button. Thirty symbols fall in.', 'Elige tu apuesta y pulsa el botón grande. Caen treinta símbolos.')],
      [tr('Burst', 'Estallido'), tr('Winners pay and burst into bubbles. What lies above falls down, new ones come in from the top, and it can win again, for the same bet.', 'Los ganadores pagan y estallan en burbujas. Lo de arriba baja, entran nuevos y puedes ganar otra vez con la misma apuesta.')],
      [tr('Pearls', 'Perlas'), tr('A pearl shows a number. When a drop has paid, all pearls that lie there are added up and multiply the whole win.', 'Una perla muestra un número. Cuando una caída ha pagado, todas las perlas presentes se suman y multiplican el premio entero.')],
      [tr('Chests', 'Cofres'), tr('Four or more chests open free spins. In them the pearls keep adding up from one spin to the next.', 'Cuatro cofres o más abren giros gratis. En ellos las perlas se van sumando de un giro al siguiente.')],
    ],
    table: { title: tr('8–9, 10–11, 12 or more alike, times the bet', '8–9, 10–11, 12 o más iguales, por la apuesta'), rows: [
      ...(Object.keys(SEA_PAYS) as Paying[]).map(s => [tr(...NAMES[s]), SEA_PAYS[s].join(' · '), picture(s)] as [string, string, string]),
      [tr('4, 5, 6 chests, times the bet', '4, 5, 6 cofres, por la apuesta'), CHEST_PAY.slice(4).join(' · '), picture('chest')],
      [tr('Free spins', 'Giros gratis'), CHEST_SPINS.slice(4).join(' · '), picture('chest')],
      [tr('Pearls', 'Perlas'), `×${ORBS[0][0]} – ×${ORBS.at(-1)![0]}`, picture('orb')],
    ] },
  }),
  async open(ctx) {
    const g = new ReefGame(ctx);
    await g.open();
    return { Hud: () => <><Party m={g} /><SpinDock m={g} hint={tr('Eight alike anywhere win', 'Ocho iguales en cualquier lugar ganan')} /></>, test: g };
  },
};
export default game;

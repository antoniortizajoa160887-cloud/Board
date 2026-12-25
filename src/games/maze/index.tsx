import { arcadeGame, Count, Hearts, Pads, ScoreBar, type ArcadeParts } from '../../kit/arcade';
import { tr } from '../../lang';
import { setPref } from '../../state/save';
import { Segment } from '../../ui/parts';
import type { How } from '../registry';
import { Maze } from './play';

/** A small picture of an air bubble. */
const Air = () => <svg viewBox="0 0 54 54" width="54" height="54" style={{ flex: 'none' }} aria-hidden="true"><circle cx="27" cy="27" r="19" fill="rgba(143,244,255,.2)" stroke="#8ff4ff" stroke-width="2.5" /><path d="M15 25q1-9 9-11" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" /><circle cx="38" cy="36" r="2.6" fill="#fff" /></svg>;

const how = (): How => ({
  goal: tr('Swim through the hedges and collect every pearl. Then the golden gate at the top opens: swim through it to reach the next garden.', 'Nada entre los setos y recoge todas las perlas. Entonces se abre el portón dorado de arriba: crúzalo para llegar al siguiente jardín.'),
  steps: [
    [tr('Swim', 'Nada'), tr('Slide your finger where you want to go, or use the round stick. The pufferfish keeps swimming and turns at the next opening.', 'Desliza el dedo hacia donde quieras ir, o usa la palanca redonda. El pez globo sigue nadando y gira en la siguiente abertura.')],
    [tr('Puff up', 'Ínflate'), tr('Hold the golden button to become big and round. Jellyfish that you touch now fly home. It uses up air, so do not hold it for too long.', 'Mantén el botón dorado para volverte grande y redondo. Las medusas que toques salen volando a su casa. Gasta aire, así que no lo mantengas demasiado.')],
    [tr('Stay clear of the jellyfish', 'Evita a las medusas'), tr('When you are not puffed up, a touch costs a heart. You begin with three.', 'Si no estás inflado, un toque te cuesta un corazón. Empiezas con tres.')],
    [tr('Whirlpools and golden doors', 'Remolinos y puertas doradas'), tr('From garden 2, a whirlpool in the left hedge leads to one in the right hedge. From garden 3, golden doors open and close every few seconds.', 'Desde el jardín 2, un remolino en el seto izquierdo lleva a otro en el derecho. Desde el jardín 3, las puertas doradas se abren y cierran cada pocos segundos.')],
  ],
  things: {
    title: tr('Know your jellyfish', 'Conoce a las medusas'),
    list: [
      ['how/jelly-pink.webp', tr('Pink: drifts', 'Rosa: va sin rumbo'), tr('Goes this way and that and hardly looks.', 'Va de aquí para allá y casi no mira.')],
      ['how/jelly-gold.webp', tr('Gold: guards', 'Dorada: vigila'), tr('Stays near its own corner.', 'Se queda cerca de su rincón.')],
      ['how/jelly-violet.webp', tr('Violet: follows', 'Violeta: persigue'), tr('Comes after you for a while when it sees you.', 'Te sigue un rato cuando te ve.')],
      ['how/jelly-teal.webp', tr('Green: dashes', 'Verde: se lanza'), tr('Shoots straight at you, then has to rest.', 'Se lanza derecho hacia ti y luego descansa.')],
      [<Air />, tr('Air bubble', 'Burbuja de aire'), tr('Fills up your air at once. Stars give points, a heart gives one more life.', 'Te llena de aire al instante. Las estrellas dan puntos y un corazón da una vida más.')],
    ],
  },
  tips: [
    tr('Bump several jellyfish with one breath: each one counts double.', 'Empuja varias medusas con una sola inflada: cada una vale el doble.'),
    tr('A jellyfish shows a "!" when it has seen you. Turn a corner and it soon gives up.', 'La medusa muestra un "!" cuando te vio. Da vuelta en una esquina y pronto se rinde.'),
    tr('Choose "Calm" for slower jellyfish.', 'Elige "Tranquilo" para medusas más lentas.'),
  ],
});

const parts = (g: Maze): ArcadeParts => ({
  bar: <ScoreBar g={g} left={<><Hearts n={g.lives.value} of={Math.max(3, g.lives.value)} /><span class="keys-only"><Count k={tr('Air', 'Aire')} v="" part={g.air.value} /></span></>} right={<Count k={tr('Garden', 'Jardín')} v={g.level.value} part={g.part.value} />} />,
  pads: <Pads g={g} stick groups={[[{ press: 'a', icon: 'puff', label: tr('Puff up', 'Inflarse'), look: 'gold', off: g.air.value < 0.12, ring: g.air.value }]]} keys={[['← ↑ → ↓', tr('swim', 'nadar')], [tr('Space', 'Espacio'), tr('hold to puff up', 'mantén para inflarte')], ['P', tr('pause', 'pausa')]]} />,
  start: {
    title: tr('Collect every pearl', 'Recoge todas las perlas'), text: tr('How wild should the jellyfish be?', '¿Qué tan traviesas son las medusas?'),
    children: <Segment label={tr('Jellyfish', 'Medusas')} value={g.speed.value} options={[[0, tr('Calm', 'Tranquilas')], [1, tr('Normal', 'Normales')], [2, tr('Wild', 'Bravas')]]} onChange={v => { g.setSpeed(v); setPref('maze.speed', v); }} />,
  },
});

export default arcadeGame(how, ctx => new Maze(ctx), parts);

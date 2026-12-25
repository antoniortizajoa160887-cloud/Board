import { arcadeGame, Count, Hearts, Pads, ScoreBar, type ArcadeParts } from '../../kit/arcade';
import { tr } from '../../lang';
import { setPref } from '../../state/save';
import { Segment } from '../../ui/parts';
import type { How } from '../registry';
import { ElectricEel } from './play';

/** A small picture of the idea: an eel around a lamp. */
const Ring = () => (
  <svg viewBox="0 0 64 64" width="54" height="54" style={{ flex: 'none' }} aria-hidden="true">
    <circle cx="32" cy="34" r="19" fill="rgba(110,230,255,.18)" /><path d="M33 13a21 21 0 1 0 16 9" fill="none" stroke="#4fd6f2" stroke-width="8" stroke-linecap="round" /><path d="M34 13q9 1 15 10" fill="none" stroke="#d9fbff" stroke-width="3" stroke-dasharray="4 5" />
    <circle cx="32" cy="34" r="8" fill="#ffd35c" /><circle cx="29.5" cy="31.5" r="2.6" fill="#fff6d8" /><circle cx="35" cy="12" r="2.4" fill="#0b1030" />
  </svg>
);

const how = (): How => ({
  goal: tr('The reef is dark. Swim rings around the lamps with your electric eel. When every lamp shines, the next reef opens.', 'El arrecife está a oscuras. Nada en círculos alrededor de las lámparas con tu anguila eléctrica. Cuando todas brillen, se abre el siguiente arrecife.'),
  steps: [
    [tr('Eat pearls', 'Come perlas'), tr('Every pearl makes the eel longer. A long eel can swim bigger rings.', 'Cada perla hace más larga a la anguila. Una anguila larga puede formar anillos más grandes.')],
    [tr('Close a ring', 'Cierra un anillo'), tr('Swim in a circle until your head crosses your own body. Lightning runs through everything inside. Your own body never hurts you.', 'Nada en círculo hasta que tu cabeza cruce tu propio cuerpo. Un rayo recorre todo lo que quede dentro. Tu propio cuerpo nunca te hace daño.')],
    [tr('Light the lamps', 'Enciende las lámparas'), tr('A lamp inside a ring lights up. Golden arrows around your head show where the dark ones are. Lamps with a chain must be in the same ring.', 'Una lámpara dentro de un anillo se enciende. Las flechas doradas junto a tu cabeza muestran dónde están las apagadas. Las lámparas unidas por una cadena deben estar en el mismo anillo.')],
    [tr('Mind your head', 'Cuida tu cabeza'), tr('Dangers glow red below. If your head touches one, you lose a heart and some length. You begin with three hearts.', 'Los peligros tienen un brillo rojo debajo. Si tu cabeza toca uno, pierdes un corazón y algo de largo. Empiezas con tres corazones.')],
  ],
  things: {
    title: tr('Who and what you will meet', 'Lo que vas a encontrar'),
    list: [
      [<Ring />, tr('Your ring', 'Tu anillo'), tr('Pearls inside count double and dangers turn into pearls.', 'Las perlas de dentro valen el doble y los peligros se vuelven perlas.')],
      ['how/urchin.webp', tr('Urchins and jellyfish', 'Erizos y medusas'), tr('Urchins stand still, jellyfish drift around.', 'Los erizos no se mueven, las medusas flotan por ahí.')],
      ['how/puffer.webp', tr('Pufferfish', 'Peces globo'), tr('They swim to the end of your tail and bite off a piece.', 'Nadan hacia la punta de tu cola y arrancan un pedazo.')],
      ['how/moray.webp', tr('Morays', 'Morenas'), tr('Long hunters, from reef 5. Do not touch them with your head, but ring them for many points.', 'Cazadoras largas, desde el arrecife 5. No las toques con la cabeza, pero rodéalas y ganarás muchos puntos.')],
      ['how/gift.webp', tr('Bubbles with a gift', 'Burbujas con regalo'), tr('A shield saves you once, a magnet pulls pearls, a bolt gives full power, a heart is one more life.', 'El escudo te salva una vez, el imán atrae perlas, el rayo te da toda la potencia y el corazón es una vida más.')],
    ],
  },
  tips: [
    tr('Hold the golden button to dash. It uses up your charge, which comes back by itself.', 'Mantén el botón dorado para acelerar. Gasta tu carga, que vuelve sola.'),
    tr('Catch several dangers in one ring: each one counts more than the last.', 'Atrapa varios peligros en un anillo: cada uno vale más que el anterior.'),
    tr('Too short for the ring? Eat a few pearls first.', '¿Muy corta para el anillo? Come antes unas perlas.'),
  ],
});

const parts = (g: ElectricEel): ArcadeParts => {
  const [lit, all] = g.lamps.value;
  return {
    bar: <ScoreBar g={g} left={<><Hearts n={g.lives.value} of={Math.max(3, g.lives.value)} /><span class="keys-only"><Count k={tr('Charge', 'Carga')} v="" part={g.charge.value} /></span></>} right={<Count k={tr('Lamps', 'Lámparas')} v={`${lit}/${all}`} part={lit / all} />} />,
    pads: <Pads g={g} stick groups={[[{ press: 'a', icon: 'bolt', label: tr('Dash', 'Acelerar'), look: 'gold', off: g.charge.value < 0.18, ring: g.charge.value }]]} keys={[[tr('Mouse', 'Ratón'), tr('or arrows: swim', 'o flechas: nadar')], [tr('Space', 'Espacio'), tr('or mouse button: dash', 'o botón del ratón: acelerar')], ['P', tr('pause', 'pausa')]]} />,
    start: {
      title: tr('Light up the dark reef', 'Ilumina el arrecife'), text: tr('Swim a ring around each lamp. How fast should the eel be?', 'Nada en círculo alrededor de cada lámpara. ¿Qué tan rápida es la anguila?'),
      children: <Segment label={tr('Speed', 'Velocidad')} value={g.speed.value} options={[[0, tr('Calm', 'Tranquila')], [1, tr('Normal', 'Normal')], [2, tr('Fast', 'Rápida')]]} onChange={v => { g.setSpeed(v); setPref('eel.speed', v); }} />,
    },
  };
};

export default arcadeGame(how, ctx => new ElectricEel(ctx), parts);

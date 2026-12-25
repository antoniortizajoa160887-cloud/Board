import { arcadeGame, Pads, type ArcadeParts } from '../../kit/arcade';
import { tr, two } from '../../lang';
import type { How } from '../registry';
import { StormBar, StormDone, StormMap, StormRest } from './map';
import { Storm } from './play';
import { Medal } from './signs';

const how = (): How => ({
  goal: tr('Toy soldiers have caught the turtles of the lagoon. Take Zip and his bubble blaster through four missions and beat the giant captain at the end of each one.', 'Unos soldados de juguete atraparon a las tortugas de la laguna. Lleva a Zip y su lanzaburbujas por cuatro misiones y vence al capitán gigante al final de cada una.'),
  steps: [
    [tr('Run and aim', 'Corre y apunta'), tr('The stick on the left moves Zip and points the blaster, in eight directions. Down makes him duck. On a keyboard use the arrow keys or W A S D.', 'La palanca de la izquierda mueve a Zip y apunta en ocho direcciones. Hacia abajo se agacha. Con teclado, usa las flechas o W A S D.')],
    [tr('Shoot', 'Dispara'), tr('Hold the red button (or X). With help switched on, Zip also shoots by himself as soon as he sees a toy soldier.', 'Mantén el botón rojo (o X). Con la ayuda activada, Zip también dispara solo en cuanto ve un soldado de juguete.')],
    [tr('Jump', 'Salta'), tr('The golden button (or the space bar). Press it again in the air for a jet jump.', 'El botón dorado (o la barra espaciadora). Púlsalo otra vez en el aire para el salto turbo.')],
    [tr('Giant wave', 'Ola gigante'), tr('The blue button (or E) washes away everything around you. The number shows how many you have left.', 'El botón azul (o E) barre todo lo que te rodea. El número dice cuántas te quedan.')],
    [tr('Hearts', 'Corazones'), tr('You have four. Without hearts you go back to the last lantern with four new ones. You cannot lose for good.', 'Tienes cuatro. Sin corazones vuelves a la última linterna con cuatro nuevos. Nunca pierdes del todo.')],
    [tr('Stars', 'Estrellas'), tr('One for beating the captain, one for freeing all three turtles, one for never running out of hearts. Each new star brings 100 chips.', 'Una por vencer al capitán, otra por liberar a las tres tortugas y otra por no quedarte nunca sin corazones. Cada estrella nueva da 100 fichas.')],
  ],
  things: {
    title: tr('What you meet on the way', 'Lo que encuentras en el camino'),
    list: [
      ['how/toy-crate.webp', tr('Toy crate', 'Caja de juguetes'), tr('Shoot it open and catch the gift.', 'Ábrela a tiros y atrapa el regalo.')],
      [<Medal gift="fan" />, tr('Fan shot', 'Tiro abanico'), tr('Several bubbles side by side. The same gift again makes any weapon stronger, up to three times.', 'Varias burbujas a la vez. Repetir el mismo regalo hace más fuerte el arma, hasta tres veces.')],
      [<Medal gift="big" />, tr('Giant bubble', 'Burbuja gigante'), tr('Slow, but it goes through everything.', 'Lenta, pero lo atraviesa todo.')],
      [<Medal gift="seek" />, tr('Homing pearls', 'Perlas guiadas'), tr('They find their target alone.', 'Encuentran solas su objetivo.')],
      [<Medal gift="jet" />, tr('Water jet', 'Chorro de agua'), tr('Very fast and strong, but short.', 'Muy rápido y fuerte, pero corto.')],
      ['how/toy-cage.webp', tr('Turtle cage', 'Jaula de tortuga'), tr('Three in every mission. Shoot the lock.', 'Tres en cada misión. Dispara al candado.')],
      ['how/toy-lock.webp', tr('Gate lock', 'Candado de la puerta'), tr('Break it and the gate goes up.', 'Rómpelo y la puerta sube.')],
      ['how/toy-crab.webp', tr('Wind-up crab', 'Cangrejo de cuerda'), tr('Marches on until its spring runs down. Then it stands still for a moment.', 'Avanza hasta que se le acaba la cuerda. Entonces se para un momento.')],
      ['how/toy-turret.webp', tr('Turret', 'Torreta'), tr('Turns towards you and lights up before it shoots.', 'Gira hacia ti y se ilumina antes de disparar.')],
      ['how/toy-barrel.webp', tr('Barrel', 'Barril'), tr('Throws nuts in a high arc. Run underneath.', 'Lanza tuercas en arco alto. Pasa por debajo.')],
      ['how/cap-octo.webp', tr('Captains', 'Capitanes'), tr('Learn their tricks. When they see stars, every hit counts double.', 'Aprende sus trucos. Cuando ven estrellas, cada golpe vale doble.')],
    ],
  },
  tips: [
    tr('Knock over many toys without being hit: the points count up to five times.', 'Vence a muchos juguetes sin recibir golpes: los puntos valen hasta cinco veces.'),
    tr('A hit makes your weapon weaker. Keep moving.', 'Un golpe debilita tu arma. No te quedes quieto.'),
    tr('You can also jump on the heads of the small ones.', 'También puedes saltar sobre la cabeza de los pequeños.'),
  ],
});

const parts = (g: Storm): ArcadeParts => {
  const phase = g.phase.value, playing = phase === 'play' || phase === 'pause' || phase === 'busy', hint = g.guide.hint.value, waves = g.waves.value;
  return {
    bar: <StormBar g={g} />,
    pads: playing ? <Pads g={g} stick class="storm-pads" groups={[[{ press: 'c', icon: 'wave', label: tr('Giant wave', 'Ola gigante'), look: 'aqua', off: !waves, badge: waves }], [{ press: 'b', icon: 'puff', label: tr('Shoot', 'Disparar'), look: 'coral' }, { press: 'a', icon: 'up', label: tr('Jump', 'Saltar'), look: 'gold' }]]} keys={[['← → ↑ ↓', tr('run and aim', 'correr y apuntar')], [tr('Space', 'Espacio'), tr('jump', 'saltar')], ['X', tr('shoot', 'disparar')], ['E', tr('giant wave', 'ola gigante')], ['P', tr('pause', 'pausa')]]} /> : undefined,
    first: <StormMap g={g} />, last: <StormDone g={g} />, rest: <StormRest g={g} />,
    over: hint && phase === 'play' ? <p class="zip-hint" role="status">{two(hint)}</p> : undefined,
  };
};

export default arcadeGame(how, ctx => new Storm(ctx), parts);

import { arcadeGame, Pads, type ArcadeParts } from '../../kit/arcade';
import { medal } from './medal';
import { tr, two } from '../../lang';
import type { How } from '../registry';
import { Zip } from './play';
import { SunShell, ZipBar, ZipDone, ZipMap, ZipRest } from './map';
import { Icon } from '../../ui/icons';

const Sign = ({ name, color }: { name: string; color: string }) => <span style={{ display: 'grid', placeItems: 'center', width: 54, height: 54, flex: 'none', borderRadius: '50%', background: color, color: '#fff' }}><Icon name={name} size={28} /></span>;

const how = (): How => ({
  goal: tr('Run Zip the otter to the golden shell at the end of every level. There are sixteen levels in four worlds.', 'Lleva a Zip, la nutria, hasta la concha dorada al final de cada nivel. Hay dieciséis niveles en cuatro mundos.'),
  steps: [
    [tr('Run', 'Corre'), tr('Hold the left or right arrow button. On a keyboard use the arrow keys or A and D.', 'Mantén el botón de flecha izquierda o derecha. Con teclado, usa las flechas o A y D.')],
    [tr('Jump', 'Salta'), tr('Press the golden button (or the space bar). Hold it longer to jump higher.', 'Pulsa el botón dorado (o la barra espaciadora). Mantenlo más tiempo para saltar más alto.')],
    [tr('Jet jump', 'Salto turbo'), tr('Jump again in the air: the red sneakers fire and lift Zip higher. Keep holding while he falls and he glides for a moment.', 'Salta otra vez en el aire: los tenis rojos se encienden y suben a Zip. Si lo mantienes mientras cae, planea un momento.')],
    [tr('Turbo', 'Turbo'), tr('The blue button (or X) shoots Zip forward. That breaks crates, knocks creatures out and carries him over gaps.', 'El botón azul (o X) lanza a Zip hacia adelante. Así rompe cajas, tumba criaturas y cruza huecos.')],
    [tr('Hearts', 'Corazones'), tr('A sting or a fall costs one of three hearts. Without hearts you start again at the last lantern with three new ones. You cannot lose for good.', 'Un golpe o una caída cuesta uno de tus tres corazones. Sin corazones vuelves a la última linterna con tres nuevos. Nunca pierdes del todo.')],
    [tr('Stars', 'Estrellas'), tr('One for reaching the shell, one for all three hidden sun shells, one for not losing a heart. Each new star brings 50 chips, every pearl 2.', 'Una por llegar a la concha, otra por las tres conchas de sol escondidas y otra por no perder ningún corazón. Cada estrella nueva da 50 fichas y cada perla 2.')],
  ],
  things: {
    title: tr('What you meet on the way', 'Lo que encuentras en el camino'),
    list: [
      ['how/crab.webp', tr('Crab', 'Cangrejo'), tr('Land on top of it, never touch it from the side.', 'Cae encima; nunca lo toques de lado.')],
      ['how/jelly.webp', tr('Jellyfish', 'Medusa'), tr('Drifts up and down. Bounce off its top.', 'Sube y baja. Rebota en su cabeza.')],
      ['how/puffer.webp', tr('Pufferfish', 'Pez globo'), tr('Blows itself up. While it is big only turbo helps.', 'Se infla. Cuando está grande, solo sirve el turbo.')],
      ['how/bot.webp', tr('Roof robot', 'Robot de azotea'), tr('Shakes, then charges at you. Jump on it.', 'Tiembla y luego embiste. Salta encima.')],
      [<SunShell on size={54} />, tr('Sun shell', 'Concha de sol'), tr('Three in every level, often off the main path.', 'Tres en cada nivel, casi siempre fuera del camino.')],
      [<Sign name="flag" color="#c9761a" />, tr('Lantern', 'Linterna'), tr('Light it and you come back here.', 'Enciéndela y volverás aquí.')],
      [medal('magnet'), tr('Pearl magnet', 'Imán de perlas'), tr('Pearls fly to Zip for a while.', 'Las perlas vuelan hacia Zip por un rato.')],
      [medal('shield'), tr('Bubble shield', 'Escudo burbuja'), tr('Takes one hit for you.', 'Recibe un golpe por ti.')],
      [medal('star'), tr('Turbo star', 'Estrella turbo'), tr('Nothing can hurt Zip, and he knocks everything over.', 'Nada le hace daño a Zip y lo tumba todo.')],
    ],
  },
  tips: [
    tr('After jumping on a creature you get your jet jump back.', 'Al saltar sobre una criatura recuperas el salto turbo.'),
    tr('Hit the ? crates from below: five pearls each.', 'Golpea las cajas ? desde abajo: cinco perlas cada una.'),
    tr('Turbo works in the air too, once until you land.', 'El turbo también sirve en el aire, una vez hasta caer.'),
  ],
});

const parts = (g: Zip): ArcadeParts => {
  const phase = g.phase.value, playing = phase === 'play' || phase === 'pause' || (phase === 'busy' && !!g.game), hint = g.guide.hint.value;
  return {
    bar: (
      <>
        <ZipBar g={g} />
        {playing && <div class="arc-powers zip-powers" aria-hidden="true">{g.powers.value.map(([p, k]) => <span key={p} style={{ '--k': k }}>{medal(p, 32)}</span>)}</div>}
      </>
    ),
    pads: playing ? <Pads g={g} groups={[[{ press: 'left', icon: 'left', label: tr('Left', 'Izquierda') }, { press: 'right', icon: 'right', label: tr('Right', 'Derecha') }], [{ press: 'b', icon: 'bolt', label: tr('Turbo', 'Turbo'), look: 'aqua', ring: g.charge.value }, { press: 'a', icon: 'up', label: tr('Jump', 'Saltar'), look: 'gold' }]]} keys={[['← →', tr('run', 'correr')], [tr('Space', 'Espacio'), tr('jump, again for the jets', 'saltar, otra vez: turbo')], ['X', tr('turbo', 'turbo')], ['P', tr('pause', 'pausa')]]} /> : undefined,
    first: <ZipMap g={g} />, last: <ZipDone g={g} />, rest: <ZipRest g={g} />,
    over: hint && phase === 'play' ? <p class="zip-hint" role="status">{two(hint)}</p> : undefined,
  };
};

export default arcadeGame(how, ctx => new Zip(ctx), parts);

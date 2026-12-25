import { arcadeGame, Count, Hearts, Pads, ScoreBar, type ArcadeParts } from '../../kit/arcade';
import { num, tr, two } from '../../lang';
import type { Power } from '../../rules/breaker';
import { Icon } from '../../ui/icons';
import { Segment } from '../../ui/parts';
import type { How } from '../registry';
import { Breaker, POWER_NAMES } from './play';
import { medalUrl, tileUrl } from './wall';

const Pic = ({ src }: { src: string }) => <img src={src} alt="" width="44" height="44" style={{ width: '44px', height: '44px', borderRadius: '6px' }} />;
const power = (p: Power, text: string): [preact.JSX.Element, string, string] => [<Pic src={medalUrl(p)} />, two(POWER_NAMES[p]), text];

const how = (): How => ({
  goal: tr('Keep the burning ball in the air with your paddle and break every tile of the glass wall.', 'Mantén la bola de fuego en el aire con tu paleta y rompe todas las piezas del muro de cristal.'),
  steps: [
    [tr('Move', 'Mueve'), tr('Slide your finger anywhere and the paddle follows. With a mouse, just move it. The arrow keys work too.', 'Desliza el dedo por donde quieras y la paleta te sigue. Con el ratón, solo muévelo. También sirven las flechas.')],
    [tr('Throw', 'Lanza'), tr('A dotted line swings above the ball. Let go, click or press Space when it points where you want.', 'Una línea de puntos se mueve sobre la bola. Suelta, haz clic o pulsa Espacio cuando apunte a donde quieres.')],
    [tr('Aim', 'Apunta'), tr('The place where the ball lands on the paddle decides its way: the middle sends it straight up, the ends send it to the side.', 'El lugar donde la bola toca la paleta decide su camino: el centro la manda recto, las puntas la mandan de lado.')],
    [tr('Catch the medals', 'Atrapa las medallas'), tr('Tiles with a star drop a medal. Catch it with the paddle to use its power.', 'Las piezas con estrella sueltan una medalla. Atrápala con la paleta para usar su poder.')],
    [tr('Three hearts', 'Tres corazones'), tr('A ball that falls past the paddle costs a heart, unless another ball is still in play.', 'Si la bola cae bajo la paleta pierdes un corazón, a menos que quede otra bola en juego.')],
  ],
  things: {
    title: tr('Medals and tiles', 'Medallas y piezas'), rows: true,
    list: [
      power('wide', tr('The paddle grows.', 'La paleta crece.')), power('three', tr('Every ball becomes three.', 'Cada bola se vuelve tres.')), power('fire', tr('Burns straight through the glass.', 'Atraviesa el cristal quemándolo.')),
      power('slow', tr('More time to get there.', 'Más tiempo para llegar.')), power('catch', tr('The ball sticks to the paddle until you throw it.', 'La bola se queda en la paleta hasta que la lances.')), power('cannon', tr('The paddle shoots stars by itself.', 'La paleta dispara estrellas sola.')),
      power('net', tr('Saves one ball that got past you.', 'Salva una bola que se te escapó.')), power('heart', tr('One heart more.', 'Un corazón más.')), power('small', tr('The dark one: let it fall! The paddle shrinks for a while.', '¡La oscura: déjala caer! La paleta se encoge un rato.')),
      [<Pic src={tileUrl(1, 'thick')} />, tr('Thick glass', 'Cristal grueso'), tr('Cracks first, breaks on the next hit.', 'Primero se agrieta; al siguiente golpe se rompe.')],
      [<Pic src={tileUrl(4, 'bomb')} />, tr('Ember glass', 'Cristal de brasa'), tr('Bursts and takes its neighbors along.', 'Estalla y se lleva a sus vecinos.')],
      [<Pic src={tileUrl(0, 'steel')} />, tr('Steel', 'Acero'), tr('Never breaks and does not have to.', 'No se rompe ni hace falta romperlo.')],
    ],
  },
  tips: [
    tr('Tiles broken without touching the paddle in between are worth more and more.', 'Las piezas que rompes sin volver a tocar la paleta valen cada vez más.'),
    tr('Open a gap at the side and send the ball up behind the wall.', 'Abre un hueco a un lado y manda la bola por detrás del muro.'),
    tr('Every third wall stays open as a new starting place.', 'Cada tercer muro queda abierto como nuevo punto de partida.'),
  ],
});

const parts = (g: Breaker): ArcadeParts => {
  const last = g.open3, side = g.side.value;
  return {
    bar: (
      <>
        <ScoreBar g={g} left={<Hearts n={g.lives.value} />} right={<Count k={tr('Wall', 'Muro')} v={g.level.value} part={g.broken.value} />} />
        <div class={`arc-powers ${side.tall ? 'tall' : ''}`} style={{ left: `${side.x}px`, top: `${side.y}px` }} aria-hidden="true">{g.running.value.map(([p, k]) => <span key={p} class={p === 'small' ? 'bad' : ''} style={{ '--k': k }}><img src={medalUrl(p)} alt="" /></span>)}</div>
      </>
    ),
    pads: <><div class="arc-rail" aria-hidden="true"><Icon name="left" size={18} /><span><i style={g.slider} /></span><Icon name="right" size={18} /></div><Pads g={g} groups={[]} keys={[[tr('Mouse', 'Ratón'), tr('move', 'mover')], [tr('Click', 'Clic'), tr('throw', 'lanzar')], ['← →', tr('move', 'mover')], [tr('Space', 'Espacio'), tr('throw', 'lanzar')], ['P', tr('pause', 'pausa')]]} /></>,
    start: {
      title: tr('Break the wall', 'Rompe el muro'), text: tr('How fast should the ball fly?', '¿Qué tan rápido vuela la bola?'),
      children: (
        <>
          <Segment label={tr('Speed', 'Velocidad')} value={g.speed.value} options={[[0, tr('Calm', 'Tranquila')], [1, tr('Normal', 'Normal')], [2, tr('Fast', 'Rápida')]]} onChange={v => g.pace(v)} />
          {last > 1 && <Segment label={tr('Start at', 'Empezar en')} value={g.from.value} options={[[1, tr('Wall 1', 'Muro 1')], [last, `${tr('Wall', 'Muro')} ${num(last)}`]]} onChange={v => g.startAt(v)} />}
        </>
      ),
    },
    who: 'ollie',
  };
};

export default arcadeGame(how, ctx => new Breaker(ctx), parts);

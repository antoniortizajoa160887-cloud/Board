import { arcadeGame, Count, Hearts, Pads, ScoreBar, type ArcadeParts } from '../../kit/arcade';
import { num, tr } from '../../lang';
import { Segment } from '../../ui/parts';
import type { How } from '../registry';
import { ballUrl, CELLS } from './arch';
import { Bubbles } from './play';

const Pic = ({ cell }: { cell: number }) => <img src={ballUrl(cell)} alt="" width="44" height="44" style={{ width: '44px', height: '44px', borderRadius: '50%' }} />;

const how = (): How => ({
  goal: tr('Baby turtles are caught in the bubbles. Burst the glass around them until every turtle is free.', 'Hay tortuguitas atrapadas en las burbujas. Revienta el cristal que las rodea hasta liberarlas a todas.'),
  steps: [
    [tr('Aim', 'Apunta'), tr('Point with your finger or the mouse: the dotted line shows where the bubble will go. It bounces off the sides.', 'Señala con el dedo o el ratón: la línea de puntos muestra a dónde irá la burbuja. Rebota en los lados.')],
    [tr('Shoot', 'Lanza'), tr('Let go or click. Three or more touching bubbles of one color burst.', 'Suelta o haz clic. Tres o más burbujas juntas del mismo color se revientan.')],
    [tr('Let them fall', 'Haz que caigan'), tr('Bubbles that no longer hang from the arch fall into the water, and those are worth the most.', 'Las burbujas que ya no cuelgan del arco caen al agua, y esas valen más.')],
    [tr('Free the turtles', 'Libera a las tortugas'), tr('A turtle swims off when something bursts right beside it, or when its bubble falls.', 'Una tortuga se va nadando cuando algo revienta justo a su lado o cuando su burbuja cae.')],
    [tr('Mind the lamps', 'Cuida las luces'), tr('Each shot that bursts nothing puts out a lamp on the crown. When all are out, the crown sinks. Bubbles below the line cost a heart.', 'Cada tiro que no revienta nada apaga una luz de la corona. Cuando se apagan todas, la corona baja. Las burbujas bajo la línea cuestan un corazón.')],
  ],
  things: {
    title: tr('Special bubbles', 'Burbujas especiales'), rows: true,
    list: [
      [<Pic cell={CELLS.rainbow} />, tr('Rainbow', 'Arcoíris'), tr('Fits every color it touches.', 'Combina con todos los colores que toca.')],
      [<Pic cell={CELLS.blast} />, tr('Firework', 'Cohete'), tr('Clears everything around the place it hits.', 'Limpia todo alrededor de donde pega.')],
      [<Pic cell={CELLS.bolt} />, tr('Lightning', 'Rayo'), tr('Clears the whole row it lands in.', 'Limpia toda la fila donde llega.')],
      [<Pic cell={CELLS.spark} />, tr('Spark', 'Chispa'), tr('Hangs in the arch. Burst something beside it and its row goes too.', 'Cuelga en el arco. Revienta algo a su lado y se lleva su fila.')],
      [<Pic cell={CELLS.stone} />, tr('Stone', 'Piedra'), tr('Has no color. It only falls, or goes with a special bubble.', 'No tiene color. Solo cae o se va con una burbuja especial.')],
    ],
  },
  tips: [
    tr('Tap the cannon to swap it with the bubble that waits beside it.', 'Toca el cañón para cambiar su burbuja por la que espera al lado.'),
    tr('Every bubble you burst fills the ring of lamps at the right. A full ring gives you a special bubble.', 'Cada burbuja que revientas llena el aro de luces de la derecha. Con el aro lleno recibes una burbuja especial.'),
    tr('On a phone you can also slide your finger below the arch to aim very finely.', 'En el teléfono también puedes deslizar el dedo debajo del arco para apuntar con precisión.'),
    tr('Every third level stays open as a new starting place.', 'Cada tercer nivel queda abierto como nuevo punto de partida.'),
  ],
});

const parts = (g: Bubbles): ArcadeParts => {
  const last = g.open3, { n, all } = g.freed.value;
  return {
    bar: <ScoreBar g={g} left={<Hearts n={g.lives.value} />} right={<Count k={tr('Turtles', 'Tortugas')} v={`${n}/${all}`} part={all ? n / all : 0} />} />,
    pads: <Pads g={g} groups={[[], [{ press: 'b', icon: 'turn', label: tr('Swap', 'Cambiar'), look: 'aqua' }]]} keys={[[tr('Mouse', 'Ratón'), tr('aim', 'apuntar')], [tr('Click', 'Clic'), tr('shoot', 'lanzar')], ['← →', tr('aim', 'apuntar')], [tr('Space', 'Espacio'), tr('shoot', 'lanzar')], ['X', tr('swap', 'cambiar')]]} />,
    start: {
      title: tr('Free the baby turtles', 'Libera a las tortuguitas'), text: tr('How many misses may you have before the arch sinks?', '¿Cuántas veces puedes fallar antes de que baje el arco?'),
      children: (
        <>
          <Segment label={tr('Pace', 'Ritmo')} value={g.speed.value} options={[[0, tr('Calm: 8', 'Tranquilo: 8')], [1, tr('Normal: 6', 'Normal: 6')], [2, tr('Wild: 4', 'Loco: 4')]]} onChange={v => g.pace(v)} />
          {last > 1 && <Segment label={tr('Start at', 'Empezar en')} value={g.from.value} options={[[1, tr('Level 1', 'Nivel 1')], [last, `${tr('Level', 'Nivel')} ${num(last)}`]]} onChange={v => g.startAt(v)} />}
        </>
      ),
    },
    who: 'moe',
  };
};

export default arcadeGame(how, ctx => new Bubbles(ctx), parts);

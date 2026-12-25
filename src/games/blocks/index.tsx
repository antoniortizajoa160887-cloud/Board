import { arcadeGame, Count, Pads, ScoreBar, type ArcadeParts } from '../../kit/arcade';
import { tr } from '../../lang';
import { cellsOf, FORMS, ROWS_PER_LEVEL, TIDE } from '../../rules/reefBlocks';
import { setPref } from '../../state/save';
import { Segment } from '../../ui/parts';
import type { How } from '../registry';
import { Blocks } from './play';
import { blockUrl } from './tank';

/** A piece as a small picture. */
function Mini({ form, s = 15 }: { form: number; s?: number }) {
  const c = cellsOf(form, 0), x0 = Math.min(...c.map(k => k[0])), y0 = Math.min(...c.map(k => k[1])), w = Math.max(...c.map(k => k[0])) - x0 + 1, h = Math.max(...c.map(k => k[1])) - y0 + 1, url = blockUrl(FORMS[form].hue);
  return <span class="bk-mini" style={{ width: `${w * s}px`, height: `${h * s}px` }}>{c.map(([x, y]) => <img key={`${x}-${y}`} src={url} alt="" style={{ width: `${s}px`, height: `${s}px`, left: `${(x - x0) * s}px`, top: `${(h - 1 - (y - y0)) * s}px` }} />)}</span>;
}
const Wide = ({ forms }: { forms: number[] }) => <span class="bk-row">{forms.map((f, i) => <Mini key={i} form={f} s={10} />)}</span>;

const how = (): How => ({
  goal: tr('Pieces of coral glass sink into the tank. Fill whole rows from side to side: a full row turns to bubbles. Do not let the tank fill up.', 'Piezas de cristal de coral se hunden en el tanque. Llena filas completas de lado a lado: una fila llena se vuelve burbujas. No dejes que el tanque se llene.'),
  steps: [
    [tr('Move and turn', 'Mueve y gira'), tr('Slide your finger left or right to move the piece. Tap the tank to turn it. The buttons do the same.', 'Desliza el dedo a la izquierda o derecha para mover la pieza. Toca el tanque para girarla. Los botones hacen lo mismo.')],
    [tr('Let it sink', 'Déjala hundirse'), tr('Golden outlines show where the piece will rest. Flick down and it goes there at once.', 'Los contornos dorados muestran dónde va a quedar. Desliza rápido hacia abajo y llega de una vez.')],
    [tr('Loose lumps sink too', 'Lo suelto también se hunde'), tr('When a row is gone, everything that lost its hold sinks further. If that fills another row, it is a chain and counts double, then triple.', 'Cuando una fila desaparece, todo lo que quedó suelto se hunde más. Si eso llena otra fila, es una cadena y vale el doble, luego el triple.')],
    [tr('Collect pearls for the tide', 'Junta perlas para la marea'), tr(`Some blocks hold a pearl. ${TIDE} pearls from full rows make the tide ready: it washes away the three lowest rows.`, `Algunos bloques traen una perla. Con ${TIDE} perlas de filas llenas la marea está lista: se lleva las tres filas de abajo.`)],
    [tr('Keep one for later', 'Guarda una para después'), tr('Tap the box at the top left to put a piece on the shelf, or to swap it for the one there.', 'Toca la caja de arriba a la izquierda para guardar una pieza o cambiarla por la guardada.')],
  ],
  things: {
    title: tr('Pieces with three to five blocks', 'Piezas de tres a cinco bloques'), rows: true,
    list: [
      [<Wide forms={[0, 1]} />, tr('Small ones', 'Pequeñas'), tr('Three blocks. Good for filling gaps.', 'Tres bloques. Buenas para rellenar huecos.')],
      [<Wide forms={[2, 3, 6]} />, tr('Four blocks', 'Cuatro bloques'), tr('The long one can finish several rows at once.', 'La larga puede completar varias filas a la vez.')],
      [<Wide forms={[9, 11]} />, tr('Big ones', 'Grandes'), tr('Cups, stars and corners join from level 3.', 'Copas, estrellas y esquinas llegan desde el nivel 3.')],
    ],
  },
  table: { title: tr('Points for rows at once', 'Puntos por filas a la vez'), rows: [[tr('1 row', '1 fila'), '100'], [tr('2 rows', '2 filas'), '250'], [tr('3 rows', '3 filas'), '450'], [tr('4 rows', '4 filas'), '700'], [tr('5 rows', '5 filas'), '1,000']] },
  tips: [
    tr(`Every ${ROWS_PER_LEVEL} rows bring a new level: more points, and faster water.`, `Cada ${ROWS_PER_LEVEL} filas traen un nivel nuevo: más puntos y agua más rápida.`),
    tr('Keep the top of your stack flat, so every piece finds a place.', 'Mantén pareja la parte de arriba para que cada pieza tenga lugar.'),
    tr('Choose "Calm" to play without hurry.', 'Elige "Tranquilo" para jugar sin prisa.'),
  ],
});

const parts = (g: Blocks): ArcadeParts => {
  const kept = g.kept.value, tide = g.tide.value;
  return {
    bar: (
      <ScoreBar g={g} class="bk-bar"
        left={<><button type="button" class="arc-box" aria-label={tr('Shelf: keep this piece for later', 'Repisa: guarda esta pieza')} onClick={() => g.keep()}><small>{tr('Keep', 'Guardar')}</small>{kept >= 0 && <Mini form={kept} s={13} />}</button><Count k={tr('Level', 'Nivel')} v={g.level.value} part={(g.rows.value % ROWS_PER_LEVEL) / ROWS_PER_LEVEL} /></>}
        right={<span class="arc-box bk-next"><small>{tr('Next', 'Sigue')}</small>{g.nexts.value.map((f, i) => <Mini key={`${i}-${f}`} form={f} s={i ? 9 : 13} />)}</span>} />
    ),
    pads: (
      <Pads g={g} class="wide-row" groups={[
        [{ press: 'left', icon: 'left', label: tr('Left', 'Izquierda') }, { press: 'right', icon: 'right', label: tr('Right', 'Derecha') }],
        [{ press: 'up', icon: 'turn', label: tr('Turn', 'Girar'), look: 'aqua' }], [{ press: 'a', icon: 'drop', label: tr('Drop', 'Soltar'), look: 'gold' }],
        [{ press: 'b', icon: 'wave', label: tr('Tide', 'Marea'), look: 'coral', off: tide < TIDE, badge: `${tide}/${TIDE}` }],
      ]} keys={[['← →', tr('move', 'mover')], ['↑', tr('turn', 'girar')], ['↓', tr('faster', 'más rápido')], [tr('Space', 'Espacio'), tr('drop', 'soltar')], ['C', tr('keep', 'guardar')], ['X', `${tr('tide', 'marea')} ${tide}/${TIDE}`]]} />
    ),
    start: {
      title: tr('Fill the rows', 'Llena las filas'), text: tr('How fast should the pieces sink?', '¿Qué tan rápido se hunden las piezas?'),
      children: <Segment label={tr('Speed', 'Velocidad')} value={g.speed.value} options={[[0, tr('Calm', 'Tranquilo')], [1, tr('Normal', 'Normal')], [2, tr('Fast', 'Rápido')]]} onChange={v => { g.speed.value = v; setPref('blocks.speed', v); }} />,
    },
  };
};

export default arcadeGame(how, ctx => new Blocks(ctx), parts);

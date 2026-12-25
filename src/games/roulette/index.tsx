import { num, tr } from '../../lang';
import { BetDock } from '../../kit/casino';
import { colorOf, parseKey, ratio } from '../../rules/roulette';
import type { GameModule } from '../registry';
import { betName, Roulette } from './play';

const game: GameModule = {
  how: () => ({
    goal: tr('Guess where the ball will land.', 'Adivina dónde caerá la bola.'),
    steps: [
      [tr('Pick a chip', 'Elige una ficha'), tr('The chips at the bottom show how much each tap on the table bets.', 'Las fichas de abajo indican cuánto apuesta cada toque en la mesa.')],
      [tr('Place your bets', 'Haz tus apuestas'), tr('Tap a number, a colour, or any box around the numbers. Tap again to add more. You can bet on many things at once.', 'Toca un número, un color o cualquier casilla de alrededor. Toca otra vez para añadir más. Puedes apostar a muchas cosas a la vez.')],
      [tr('Lines and corners', 'Líneas y esquinas'), tr('A chip on the line between two numbers bets on both. On a corner it bets on four. Press and slide your finger: the numbers that would win light up.', 'Una ficha en la línea entre dos números apuesta a los dos. En una esquina apuesta a cuatro. Mantén pulsado y desliza el dedo: se iluminan los números que ganarían.')],
      [tr('Spin', 'Gira'), tr('Ollie rolls the ball. When it rests in a pocket, that number wins and Ollie pays you.', 'Ollie lanza la bola. Cuando se queda en una casilla, gana ese número y Ollie te paga.')],
      [tr('Watch the zero', 'Cuidado con el cero'), tr('The zero is green. When it comes, colours, odd, even, dozens and columns all lose.', 'El cero es verde. Cuando sale, pierden los colores, par, impar, docenas y columnas.')],
    ],
    table: { title: tr('What it pays', 'Cuánto paga'), rows: [
      [tr('One number', 'Un número'), '35 : 1'], [tr('Two numbers (a line)', 'Dos números (una línea)'), '17 : 1'], [tr('Three numbers (left edge of a row)', 'Tres números (borde izquierdo de una fila)'), '11 : 1'],
      [tr('Four numbers (a corner)', 'Cuatro números (una esquina)'), '8 : 1'], [tr('Six numbers (edge between two rows)', 'Seis números (borde entre dos filas)'), '5 : 1'],
      [tr('A dozen or a column', 'Una docena o una columna'), '2 : 1'], [tr('Red, black, odd, even, 1–18, 19–36', 'Rojo, negro, par, impar, 1–18, 19–36'), '1 : 1'],
    ] },
    tips: [
      tr('Red or black wins almost half of the time. It is a calm way to start.', 'Rojo o negro gana casi la mitad de las veces. Es una forma tranquila de empezar.'),
      tr('Every number has the same chance on every spin, whatever came before.', 'Cada número tiene la misma probabilidad en cada giro, sin importar lo que salió antes.'),
    ],
  }),
  async open(ctx) {
    const g = new Roulette(ctx);
    await g.open();
    return { Hud: () => <Hud g={g} />, test: g };
  },
};
export default game;

function Hud({ g }: { g: Roulette }) {
  const r = g.result.value, aim = g.aim.value, now = aim ? g.bets.get(aim) : 0;
  return (
    <>
      <div class={`past ${aim ? 'dim' : ''}`} data-edge="top" aria-label={tr('Last numbers', 'Últimos números')}>
        {g.history.value.slice(0, 9).map((n, i) => <i class={`no ${colorOf(n)} ${i ? '' : 'new'}`} key={g.spins - i}>{n}</i>)}
      </div>
      {aim && g.phase.value === 'bet' && <p class="aim"><b>{betName(aim)}</b><span>{tr('pays', 'paga')} {ratio(parseKey(aim))} : 1</span>{now > 0 && <i>{num(now)}</i>}</p>}
      {r && <div class={`landed ${colorOf(r.n)}`} key={r.n}><b>{r.n}</b><span>{r.text}</span>{r.gain > 0 && <strong>+{num(r.gain)}</strong>}</div>}
      <BetDock t={g} go={tr('Spin', 'Girar')} hint={tr('Tap a number or a box. Tap a line for both sides.', 'Toca un número o una casilla. Toca una línea para los dos lados.')} />
    </>
  );
}

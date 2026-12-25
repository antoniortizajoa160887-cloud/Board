import type { ComponentChildren } from 'preact';
import { duelGame } from '../../kit/duel';
import { tr } from '../../lang';
import { CARRIER, SHIPS, SPECIALS, type Special } from '../../rules/fleet';
import { Btn, Segment, Toggle } from '../../ui/parts';
import type { How } from '../registry';
import { Fleet, type Mode } from './play';

/** A ship from the side, with one dot for each of its squares. */
function Side({ n, gone = false }: { n: number; gone?: boolean }) {
  const w = n * 13 + 6;
  return (
    <svg class={gone ? 'gone' : ''} width={w} height="19" viewBox={`0 0 ${w} 19`} aria-hidden="true">
      <path d={`M1 9.5H${w - 1}L${w - 6} 18H6Z`} fill="currentColor" /><path d={`M${w * 0.3} 9.5V5.5H${w * 0.62}V9.5Z M${w * 0.4} 5.5V1H${w * 0.4 + 4}V5.5Z`} fill="currentColor" opacity=".75" />
      {Array.from({ length: n }, (_, i) => <circle key={i} cx={(w / n) * (i + 0.5)} cy="13.2" r="1.7" fill="#0b1030" />)}
      {gone && <path d={`M3 17L${w - 3} 2`} stroke="#ffd9d2" stroke-width="2" stroke-linecap="round" />}
    </svg>
  );
}
const SIGNS: Record<Special, ComponentChildren> = {
  sonar: <><circle cx="12" cy="12" r="2.4" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="10" opacity=".6" /></>,
  torpedo: <><path d="M6 8.5h10c3.4 0 5.6 1.6 5.6 3.5S19.400 15.500 16 15.500H6z" fill="currentColor" stroke="none" /><path d="M6 12H2M6 8.500 3 5.500M6 15.500l-3 3" /></>,
  barrage: <g fill="currentColor" stroke="none"><circle cx="12" cy="12" r="3" /><circle cx="12" cy="4.200" r="3" /><circle cx="12" cy="19.800" r="3" /><circle cx="4.200" cy="12" r="3" /><circle cx="19.800" cy="12" r="3" /></g>,
};
const Sign = ({ k, size = 24 }: { k: Special; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">{SIGNS[k]}</svg>;
const called = (k: Special) => ({ sonar: 'Sonar', torpedo: 'Torpedo', barrage: tr('Barrage', 'Ráfaga') })[k];

function Deck({ g }: { g: Fleet }) {
  const play = g.phase.value === 'play', mine = play && g.mine.value;
  if (g.step.value === 'setup') return (
    <div class="row">
      <Btn kind="glass" icon="again" disabled={!play} onClick={() => g.mix()}>{tr('Mix them', 'Mezclar')}</Btn>
      <Btn kind="gold" disabled={!play} onClick={() => g.ready()}>{tr('Ready!', '¡Listo!')}</Btn>
    </div>
  );
  return (
    <div class="fl-deck">
      <div class="fl-left" role="img" aria-label={tr(`Ships to find: ${g.gone.value.filter(x => !x).length}`, `Barcos por hallar: ${g.gone.value.filter(x => !x).length}`)}>
        {SHIPS.map((n, k) => <Side key={k} n={n} gone={g.gone.value[k]} />)}
        {g.salvo && g.mine.value && <span class="balls">{SHIPS.map((_, i) => <i key={i} class={i < g.balls.value ? '' : 'off'} />)}</span>}
      </div>
      {g.extras && <div class="row fl-special">{SPECIALS.map(k => (
        <Btn key={k} kind={g.special.value === k ? 'gold' : 'glass'} disabled={!mine || !g.own.value.includes(k)} onClick={() => g.choose(k)}><Sign k={k} />{called(k)}</Btn>
      ))}</div>}
    </div>
  );
}

const Peg = ({ a, b }: { a: string; b: string }) => <div class="how-peg" style={{ background: `radial-gradient(circle at 34% 30%, #fff, ${a} 42%, ${b})` }} />;
const how = (): How => ({
  goal: tr('Find and sink the five hidden ships of your friend before your own fleet goes down.', 'Encuentra y hunde los cinco barcos escondidos de tu amigo antes de que se hunda tu flota.'),
  steps: [
    [tr('Place your ships', 'Coloca tus barcos'), tr('Drag a ship to move it and tap it to turn it. Ships are straight and never touch each other, not even at a corner. Then press "Ready!".', 'Arrastra un barco para moverlo y tócalo para girarlo. Los barcos son rectos y nunca se tocan, ni en las esquinas. Luego pulsa "¡Listo!".')],
    [tr('Fire', 'Dispara'), tr('Press on the green screen, slide to a square and let go. A white pearl is water, a red ruby is a hit.', 'Presiona la pantalla verde, desliza hasta una casilla y suelta. Una perla blanca es agua, un rubí rojo es un golpe.')],
    [tr('Fire again', 'Dispara otra vez'), tr('After a hit you fire again. When all squares of a ship are hit, it sinks and shows on the screen.', 'Si aciertas, disparas otra vez. Cuando todas las casillas de un barco están tocadas, se hunde y aparece en la pantalla.')],
    [tr('Win', 'Gana'), tr('Sink all five ships: 5, 4, 3, 3 and 2 squares long. The small ships above the buttons show which ones are left.', 'Hunde los cinco: de 5, 4, 3, 3 y 2 casillas. Los barquitos sobre los botones muestran cuáles faltan.')],
  ],
  things: {
    title: tr('What the colors mean', 'Qué significan los colores'), rows: true,
    list: [
      [<Peg a="#eaf4ff" b="#8fa6c4" />, tr('White pearl', 'Perla blanca'), tr('A shot into the water.', 'Un disparo al agua.')],
      [<Peg a="#ff4a5c" b="#8d0a1d" />, tr('Red ruby', 'Rubí rojo'), tr('A hit. The rest of the ship lies next to it.', 'Un golpe. El resto del barco está al lado.')],
      [<Peg a="#4ec4c2" b="#17686c" />, tr('Small green dot', 'Punto verde'), tr('No ship can be here, so save your shot.', 'Aquí no puede haber un barco: guarda tu disparo.')],
      ...SPECIALS.map(k => [<span style={{ color: '#8ffff0' }}><Sign k={k} size={34} /></span>, called(k), {
        sonar: tr(`Counts the squares with a ship in a field of nine. Your submarine (${SHIPS[CARRIER.sonar]} squares) carries it.`, `Cuenta las casillas con barco en un campo de nueve. Lo lleva tu submarino (${SHIPS[CARRIER.sonar]} casillas).`),
        torpedo: tr('Runs along a whole row from the left and hits the first ship it meets. Your destroyer carries it.', 'Recorre una fila entera desde la izquierda y golpea al primer barco. Lo lleva tu destructor.'),
        barrage: tr('Five shots at once in the shape of a plus. Your battleship carries it.', 'Cinco disparos a la vez en forma de cruz. La lleva tu acorazado.'),
      }[k]] as [ComponentChildren, string, string]),
    ],
  },
  tips: [
    tr('Each special shot works once and ends your turn. When the ship that carries it sinks, the shot is lost.', 'Cada disparo especial sirve una vez y termina tu turno. Si se hunde el barco que lo lleva, se pierde.'),
    tr('Look for ships on every second square, like on a chessboard: even the smallest ship covers two.', 'Busca en una casilla sí y otra no, como en un tablero de ajedrez: hasta el barco más pequeño ocupa dos.'),
    tr('In a new game you can choose "Salvo": every ship you still have gives you one shot per turn.', 'En un juego nuevo puedes elegir "Salva": cada barco que te queda te da un disparo por turno.'),
  ],
});

export default duelGame(how, ctx => new Fleet(ctx), g => ({
  hint: true, children: <Deck g={g} />,
  options: (
    <>
      <Segment<Mode> value={g.mode.value} options={[['classic', tr('Classic', 'Clásico')], ['salvo', tr('Salvo', 'Salva')]]} onChange={v => { g.mode.value = v; }} label={tr('Way of playing', 'Forma de jugar')} />
      <p class="note">{g.mode.value === 'classic' ? tr('One shot each. After a hit you fire again.', 'Un disparo cada uno. Si aciertas, disparas otra vez.') : tr('One shot for every ship you still have.', 'Un disparo por cada barco que te queda.')}</p>
      <Toggle value={g.extra.value} onChange={v => { g.extra.value = v; }} label={tr('Special shots', 'Disparos especiales')} note={tr('Sonar, torpedo and barrage, once each.', 'Sonar, torpedo y ráfaga, una vez cada uno.')} />
    </>
  ),
}));

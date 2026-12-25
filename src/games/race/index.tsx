import { DOTS } from '../../kit/dice';
import { duelGame } from '../../kit/duel';
import { tr } from '../../lang';
import { BONUS } from '../../rules/race';
import { Btn, Face, Segment } from '../../ui/parts';
import type { How } from '../registry';
import { TEAM } from './lagoon';
import { TurtleRace } from './play';

/** A die, or the ten stones you win. */
function DieFace({ n, color }: { n: number; color: string }) {
  if (n === BONUS) return <svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="url(#coin)" stroke="#8a5a1e" stroke-width="2" /><circle cx="24" cy="24" r="16.5" fill="none" stroke="#fff3cf" stroke-opacity=".7" stroke-width="1.6" /><text x="24" y="31" text-anchor="middle" font-family="Jost" font-weight="700" font-size="18" fill="#4a2508">+10</text><defs><linearGradient id="coin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9ae" /><stop offset="1" stop-color="#e0a03c" /></linearGradient></defs></svg>;
  return <svg viewBox="0 0 48 48" aria-hidden="true"><rect x="2" y="2" width="44" height="44" rx="10" fill={color} stroke="#fff" stroke-opacity=".35" stroke-width="2" />{DOTS[n].map(([x, y], i) => <circle key={i} cx={x * 44 + 2} cy={y * 44 + 2} r="4.4" fill="#fff8e4" />)}</svg>;
}

function Racers({ g }: { g: TurtleRace }) {
  const list = g.racers.value;
  return (
    <div class="racers" style={{ '--n': list.length }}>
      {list.map((r, p) => (
        <div key={r.who} class={`racer ${g.now.value === p ? 'on' : ''}`} style={{ '--team': TEAM[r.who] }} aria-label={`${r.name}: ${r.home}/${g.herd.value}`}>
          <Face who={r.who} mood={g.now.value === p ? 'glad' : 'bust'} size={40} />
          <div><span>{r.name}</span><i>{Array.from({ length: g.length }, (_, k) => <u key={k} class={k < r.home ? 'in' : ''} />)}</i></div>
        </div>
      ))}
    </div>
  );
}

function Controls({ g }: { g: TurtleRace }) {
  const ask = g.ask.value, now = g.racers.value[g.now.value], color = now ? TEAM[now.who] : '#0fae9e';
  if (ask === 'roll') return <div class="race-act"><Btn kind="gold" size="big" wide icon="dice" onClick={() => g.press()}>{tr('Roll', 'Tirar')}</Btn></div>;
  return (
    <div class="race-act" role="group" aria-label={tr('Your dice', 'Tus dados')}>
      {g.slots.value.map((s, i) => (
        <button key={i} class={`die-btn ${s.used ? 'used' : ''} ${g.chosen.value === i ? 'on' : ''}`} disabled={ask !== 'move' || !s.can} aria-pressed={g.chosen.value === i} aria-label={tr(`Move ${s.n}`, `Mover ${s.n}`)} onClick={() => g.pick(i)}><DieFace n={s.n} color={color} /></button>
      ))}
    </div>
  );
}

/** Small pictures for the rules. */
const Stone = ({ kind }: { kind: 'start' | 'pad' | 'whirl' | 'tower' }) => (
  <svg width="66" height="52" viewBox="0 0 66 52" aria-hidden="true">
    <rect width="66" height="52" rx="8" fill="#0f8f98" />
    {kind === 'pad' ? <path d="M33 26 L55 17 A24 17 0 1 0 55 35 Z" fill="#3f9d4d" stroke="#2a7a3a" stroke-width="2" /> : <ellipse cx="33" cy="28" rx="21" ry="16" fill={kind === 'whirl' ? '#1d6fb8' : kind === 'start' ? '#0fae9e' : '#d8ccba'} stroke="#cf9a48" stroke-width="3" />}
    {kind === 'start' && <path d="M33 17 l3.4 7 7.6 .9 -5.6 5.2 1.5 7.5 -6.9 -3.7 -6.9 3.7 1.5 -7.5 -5.6 -5.2 7.6 -.9 Z" fill="#fff3cf" />}
    {kind === 'whirl' && <path d="M33 28 c0-3 5-3 5 1 s-9 6 -11 -1 s8 -11 15 -4 s1 14 -9 14" fill="none" stroke="#d6fbff" stroke-width="3" stroke-linecap="round" />}
    {kind === 'tower' && [[33, 27], [33, 18]].map(([x, y]) => <g key={y}><ellipse cx={x} cy={y} rx="12" ry="7" fill="#f4513f" stroke="#8f2116" stroke-width="1.5" /><circle cx={x + 14} cy={y + 1} r="4" fill="#ff9486" stroke="#8f2116" stroke-width="1.5" /></g>)}
  </svg>
);

const how = (): How => ({
  goal: tr('Swim all your turtles once around the lagoon and up to the pearl in the middle, before your friends do.', 'Lleva a todas tus tortugas alrededor de la laguna y hasta la perla del centro, antes que tus amigos.'),
  steps: [
    [tr('Roll the dice', 'Tira los dados'), tr('Two dice are thrown. Each die moves one turtle that many stones. You may use both for the same turtle.', 'Se tiran dos dados. Cada dado mueve una tortuga ese número de piedras. Puedes usar los dos en la misma.')],
    [tr('Choose a turtle', 'Elige una tortuga'), tr('Choose a die below, then tap a glowing turtle or the ring where it would land.', 'Elige un dado abajo y toca una tortuga que brilla, o el aro donde caería.')],
    [tr('Leave the beach', 'Sal de la playa'), tr('One turtle of each player starts in the water. The others wait on the beach until a die shows 5 or 6.', 'Una tortuga de cada jugador empieza en el agua. Las demás esperan en la playa hasta que salga un 5 o un 6.')],
    [tr('Bump!', '¡Empujón!'), tr('Land on a stone with one turtle of a friend, and it goes back to its beach. You get 10 stones more to move.', 'Si caes en una piedra con una sola tortuga de un amigo, vuelve a su playa. Tú ganas 10 piedras más.')],
    [tr('The pearl', 'La perla'), tr('After the whole round your turtles leave the ring over the stones in your color. Too many steps are fine. Every turtle that arrives brings 10 stones more.', 'Tras toda la vuelta, tus tortugas dejan el círculo por las piedras de tu color. No importa si sobran pasos. Cada una que llega trae 10 piedras más.')],
    [tr('Doubles', 'Dobles'), tr('Two equal dice: you roll again after your moves, at most twice in a row.', 'Dos dados iguales: tiras otra vez después de mover, como mucho dos veces seguidas.')],
  ],
  things: {
    title: tr('Special stones', 'Piedras especiales'), rows: true,
    list: [
      [<Stone kind="start" />, tr('Star', 'Estrella'), tr('Where a turtle comes into the water. Nobody is bumped here.', 'Donde una tortuga entra al agua. Aquí no hay empujones.')],
      [<Stone kind="pad" />, tr('Lily pad', 'Hoja de lirio'), tr('A safe place: turtles of all colors may rest here together.', 'Lugar seguro: aquí descansan juntas tortugas de todos los colores.')],
      [<Stone kind="whirl" />, tr('Whirl', 'Remolino'), tr('The current carries your turtle 4 stones on.', 'La corriente lleva a tu tortuga 4 piedras más allá.')],
      [<Stone kind="tower" />, tr('Tower', 'Torre'), tr('Two turtles of one color on a stone: nobody else can land there.', 'Dos tortugas de un color en una piedra: nadie más puede caer ahí.')],
    ],
  },
  tips: [
    tr('A turtle alone, a few stones in front of a friend, is easy to bump.', 'Una tortuga sola, a pocas piedras por delante de un amigo, es fácil de empujar.'),
    tr('End your turn on lily pads and stars, or build a tower.', 'Termina tu turno en hojas y estrellas, o forma una torre.'),
    tr('Count to the next whirl: it is worth 4 stones.', 'Cuenta hasta el próximo remolino: vale 4 piedras.'),
  ],
});

export default duelGame(how, ctx => new TurtleRace(ctx), g => ({
  line: <Racers g={g} />, children: <Controls g={g} />,
  options: (
    <>
      <div class="opts"><p class="opt-name">{tr('How many race?', '¿Cuántos corren?')}</p><Segment label={tr('How many race?', '¿Cuántos corren?')} value={g.players.value} options={[[2, tr('Two', 'Dos')], [3, tr('Three', 'Tres')], [4, tr('Four', 'Cuatro')]]} onChange={v => { g.players.value = v; }} /></div>
      <div class="opts"><p class="opt-name">{tr('Turtles for each', 'Tortugas para cada uno')}</p><Segment label={tr('Turtles for each', 'Tortugas para cada uno')} value={g.herd.value} options={[[3, tr('3, quick', '3, rápido')], [4, tr('4, long', '4, largo')]]} onChange={v => { g.herd.value = v; }} /></div>
    </>
  ),
}));

import { ShoutBox } from '../../kit/casino';
import { DOTS } from '../../kit/dice';
import { RivalPick } from '../../kit/rivals';
import { num, tr, two, type Two } from '../../lang';
import { bonus, boxScore, total, UPPER, upperSum, type Box, type Sheet as Card } from '../../rules/dice';
import { Btn, EndCard, IconBtn, Sheet } from '../../ui/parts';
import type { GameModule, How } from '../registry';
import { FiveDice, RIVALS } from './play';

/** Name in the score card, longer name for reading aloud and the help page. */
const NAME: Record<Box, [Two, Two]> = {
  ones: [['Ones', 'Unos'], ['Ones', 'Unos']], twos: [['Twos', 'Doses'], ['Twos', 'Doses']], threes: [['Threes', 'Treses'], ['Threes', 'Treses']],
  fours: [['Fours', 'Cuatros'], ['Fours', 'Cuatros']], fives: [['Fives', 'Cincos'], ['Fives', 'Cincos']], sixes: [['Sixes', 'Seises'], ['Sixes', 'Seises']],
  three: [['3 alike', '3 iguales'], ['Three alike', 'Tres iguales']], four: [['4 alike', '4 iguales'], ['Four alike', 'Cuatro iguales']],
  full: [['Full house', 'Full'], ['Full house (3 + 2)', 'Full (3 + 2)']], small: [['Short run', 'Esc. corta'], ['Short run (4 in a row)', 'Escalera corta (4 seguidos)']],
  large: [['Long run', 'Esc. larga'], ['Long run (5 in a row)', 'Escalera larga (5 seguidos)']], five: [['5 alike', '5 iguales'], ['Five alike', 'Cinco iguales']],
  chance: [['Chance', 'Suerte'], ['Chance', 'Suerte']],
};
const LOWER: Box[] = ['three', 'four', 'full', 'small', 'large', 'five', 'chance'];

/** A small flat die. */
const Pips = ({ n }: { n: number }) => (
  <svg class="pips" viewBox="-0.03 -0.03 1.06 1.06" aria-hidden="true">
    <rect width="1" height="1" rx="0.2" />
    {DOTS[n].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="0.095" />)}
  </svg>
);
const Hand = ({ d }: { d: number[] }) => <span class="pip-row">{d.map((n, i) => <Pips key={i} n={n} />)}</span>;

const how = (): How => ({
  goal: tr('Fill all 13 boxes of your score card. The highest total wins.', 'Llena las 13 casillas de tu hoja. Gana el total más alto.'),
  steps: [
    [tr('Throw', 'Tira'), tr('Tap the cup or the gold button. You may throw up to three times in a turn.', 'Toca el vaso o el botón dorado. Puedes tirar hasta tres veces por turno.')],
    [tr('Keep the good dice', 'Guarda los buenos'), tr('Tap a die and it slides out of the tray: it stays. Tap it again to put it back. The others go back into the cup.', 'Toca un dado y sale de la bandeja: se queda. Tócalo otra vez para devolverlo. Los demás vuelven al vaso.')],
    [tr('Choose a box', 'Elige una casilla'), tr('The pale numbers show what your dice bring in each box. Tap a box, then "Score". Every box is used once, so sometimes you must write a 0.', 'Los números claros muestran cuánto valen tus dados en cada casilla. Toca una casilla y luego "Anotar". Cada casilla se usa una vez, así que a veces toca anotar un 0.')],
    [tr('The bonus', 'El premio'), tr('Ones to Sixes count only the dice of that number. Together 63 or more bring 35 extra points. Three of each number is exactly 63.', 'De Unos a Seises solo cuentan los dados de ese número. Si juntas 63 o más, ganas 35 puntos extra. Tres de cada número son justo 63.')],
  ],
  things: {
    title: tr('What the boxes on the right bring', 'Cuánto valen las casillas de la derecha'), rows: true,
    list: [
      [<Hand d={[4, 4, 4, 2, 6]} />, two(NAME.three[1]), tr('All five dice added up: 20 here.', 'La suma de los cinco dados: aquí 20.')],
      [<Hand d={[3, 3, 3, 3, 5]} />, two(NAME.four[1]), tr('All five dice added up: 17 here.', 'La suma de los cinco dados: aquí 17.')],
      [<Hand d={[2, 2, 5, 5, 5]} />, two(NAME.full[1]), tr('25 points.', '25 puntos.')],
      [<Hand d={[2, 3, 4, 5, 5]} />, two(NAME.small[1]), tr('30 points.', '30 puntos.')],
      [<Hand d={[2, 3, 4, 5, 6]} />, two(NAME.large[1]), tr('40 points.', '40 puntos.')],
      [<Hand d={[6, 6, 6, 6, 6]} />, two(NAME.five[1]), tr('50 points, and 100 more for every other one after that.', '50 puntos, y 100 más por cada otro después.')],
      [<Hand d={[1, 3, 4, 6, 6]} />, two(NAME.chance[1]), tr('Any dice, added up. Keep it for a bad turn.', 'Cualquier dado, sumado. Guárdala para un mal turno.')],
    ],
  },
  tips: [
    tr('Early in the game keep three or more of the same number, best of all fours, fives and sixes.', 'Al principio guarda tres o más del mismo número, sobre todo cuatros, cincos y seises.'),
    tr('The bulb shows which dice to keep, or the best box.', 'El foco te muestra qué dados guardar, o la mejor casilla.'),
    tr('A 0 hurts least in Ones.', 'Un 0 duele menos en Unos.'),
  ],
});

function NewGame({ g }: { g: FiveDice }) {
  const going = g.phase.value !== 'over' && Object.keys(g.cards.value[0]).length > 0;
  return (
    <Sheet title={tr('New game', 'Nuevo juego')} onClose={() => { g.sheet.value = false; }} foot={<Btn kind="gold" size="big" wide onClick={() => g.start()}>{tr('Play', 'Jugar')}</Btn>}>
      <RivalPick list={RIVALS} value={g.rival.value} onChange={v => { g.rival.value = v; }} label={tr('Who plays with you?', '¿Quién juega contigo?')} />
      <p class="note">{g.rival.value === 'alone' ? tr('Alone you win half your points in chips.', 'A solas ganas la mitad de tus puntos en fichas.') : tr(`If you win: ${RIVALS[g.rival.value].pay} chips.`, `Si ganas: ${RIVALS[g.rival.value].pay} fichas.`)}</p>
      {going && <p class="note">{tr('The game you are playing ends.', 'El juego de ahora termina.')}</p>}
    </Sheet>
  );
}

function End({ g }: { g: FiveDice }) {
  const vs = g.against !== 'alone', [a, b] = g.cards.value.map(total), r = RIVALS[g.against], name = two(r.name), won = !vs || a > b;
  const title = !vs ? tr(`${a} points`, `${a} puntos`) : a > b ? tr('You win!', '¡Ganaste!') : a === b ? tr('A tie', 'Empate') : tr(`${name} wins`, `Gana ${name}`);
  const lines: [string, string][] = [
    ...(vs ? [[tr('You', 'Tú'), num(a)], [name, num(b)]] as [string, string][] : []),
    [tr('Your best game', 'Tu mejor juego'), num(g.best)],
    ...(g.gain.value ? [[tr('Chips', 'Fichas'), `+${num(g.gain.value)}`] as [string, string]] : []),
  ];
  const text = a >= g.best ? tr('That is your best game so far!', '¡Es tu mejor juego hasta ahora!')
    : !vs ? (a >= 200 ? tr('A strong game.', 'Un juego muy bueno.') : tr('200 points and more is a strong game.', '200 puntos o más es un juego muy bueno.'))
    : won ? tr(`${name}: “The dice like you today.”`, `${name}: «Hoy los dados te quieren.»`) : tr('The dice owe you one. Again?', 'Los dados te deben una. ¿Otra vez?');
  return (
    <EndCard title={title} who={r.who} mood={!vs || !won ? 'cheer' : 'glad'} tone={won ? 'good' : a === b ? 'even' : 'bad'} lines={lines} text={text}>
      <Btn kind="gold" size="big" icon="again" onClick={() => g.start()}>{tr('Play again', 'Jugar otra vez')}</Btn>
      <Btn kind="plain" onClick={() => { g.sheet.value = true; }}>{tr('Change the game', 'Cambiar el juego')}</Btn>
    </EndCard>
  );
}

function Hud({ g }: { g: FiveDice }) {
  const cards = g.cards.value, vs = g.against !== 'alone', side = g.turn.value, phase = g.phase.value, dice = g.dice.value, left = g.left.value, pick = g.pick.value, mine = side === 0;
  const name = two(RIVALS[g.against].name), turn = Math.min(13, Object.keys(cards[0]).filter(k => k !== 'extra').length + (mine && phase !== 'over' ? 1 : 0));
  const cell = (b: Box, k: 0 | 1, s: Card) => {
    const v = s[b], ghost = v === undefined && dice && side === k && (k === 0 ? phase === 'play' : pick === b);
    return <span class={`v ${k ? 'his' : 'me'} ${ghost ? 'ghost' : ''} ${g.fresh.value === `${k}${b}` ? 'fresh' : ''}`}>{v ?? (ghost ? boxScore(b, dice!) : '')}</span>;
  };
  const row = (b: Box) => {
    const open = mine && phase === 'play' && !!dice && cards[0][b] === undefined;
    return (
      <button key={b} id={`fd-${b}`} class={`fd-row ${pick === b ? 'on' : ''} ${pick === b && !mine ? 'his' : ''}`} disabled={!open} onClick={() => g.choose(b)}
        aria-label={`${two(NAME[b][1])}: ${cards[0][b] ?? (open ? tr(`would bring ${boxScore(b, dice!)}`, `valdría ${boxScore(b, dice!)}`) : tr('empty', 'vacía'))}`}>
        {UPPER.includes(b) ? <><Pips n={UPPER.indexOf(b) + 1} /><span class="n">{two(NAME[b][0])}</span></> : <span class="n">{two(NAME[b][0])}</span>}
        {cell(b, 0, cards[0])}{vs && cell(b, 1, cards[1])}
      </button>
    );
  };
  const up = upperSum(cards[0]), hisUp = upperSum(cards[1]);
  const waiting = phase === 'busy' && !mine;
  return (
    <>
      <ShoutBox t={g} />
      <div class="dock fd-dock" data-edge="bottom">
        <div class="dock-in">
          <div class="fd-top">
            <span class="me"><i>{tr('You', 'Tú')}</i><b>{total(cards[0])}</b></span>
            <span class={`mid ${g.note.value ? 'on' : ''}`}>{g.note.value ? g.note.value : waiting ? tr(`${name} throws`, `Tira ${name}`) : tr(`Turn ${turn} of 13`, `Turno ${turn} de 13`)}</span>
            {vs ? <span class="his"><b>{total(cards[1])}</b><i>{name}</i></span> : <span class="his"><b>{num(g.best)}</b><i>{tr('Best', 'Récord')}</i></span>}
          </div>
          <div class={`fd-card ${vs ? '' : 'solo'}`}>
            <div class="fd-col">
              {UPPER.map(row)}
              <div class="fd-row bonus"><span class="n">{bonus(cards[0]) ? tr('Bonus', 'Premio') : tr('Bonus at 63', 'Premio 63')}</span><span class="v me">{bonus(cards[0]) ? '+35' : up}</span>{vs && <span class="v his">{bonus(cards[1]) ? '+35' : hisUp}</span>}<span class="fill" style={{ width: `${Math.min(100, (up / 63) * 100)}%` }} /></div>
            </div>
            <div class="fd-col">{LOWER.map(row)}</div>
          </div>
          <div class="row fd-act">
            <IconBtn icon="hint" label={tr('Best move', 'Mejor jugada')} class="tall" disabled={phase !== 'play' || !dice} onClick={() => g.help()} />
            <Btn kind={(pick && dice) || !left ? 'glass' : 'gold'} size="big" disabled={phase !== 'play' || !left} label={!dice ? tr('Throw the dice', 'Tirar los dados') : tr(`Throw again, ${left} left`, `Tirar otra vez, quedan ${left}`)} onClick={() => g.roll()}>
              {dice ? tr('Again', 'Otra vez') : tr('Throw', 'Tirar')}{mine && dice && <span class="throws">{[1, 2].map(k => <i key={k} class={k <= left ? 'on' : ''} />)}</span>}</Btn>
            {dice && mine && <Btn kind="gold" size="big" disabled={phase !== 'play' || !pick} onClick={() => g.take()}>{pick ? tr(`Score ${boxScore(pick, dice)}`, `Anotar ${boxScore(pick, dice)}`) : tr('Pick a box', 'Elige casilla')}</Btn>}
          </div>
        </div>
      </div>
      {phase === 'over' && !g.sheet.value && <End g={g} />}
      {g.sheet.value && <NewGame g={g} />}
    </>
  );
}

const game: GameModule = {
  how,
  async open(ctx) {
    const g = new FiveDice(ctx);
    await g.open();
    return {
      Hud: () => <Hud g={g} />,
      menu: () => <Btn kind="glass" wide icon="again" onClick={() => { g.sheet.value = true; }}>{tr('New game', 'Nuevo juego')}</Btn>,
      onBack: () => { if (!g.sheet.value) return false; g.sheet.value = false; return true; }, test: g,
    };
  },
};
export default game;

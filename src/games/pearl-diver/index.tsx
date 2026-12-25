import { ShoutBox } from '../../kit/casino';
import { RivalPick } from '../../kit/rivals';
import { num, tr, two } from '../../lang';
import { GOAL } from '../../rules/pearls';
import { Btn, EndCard, Face, IconBtn, Segment, Sheet } from '../../ui/parts';
import type { GameModule, How } from '../registry';
import { PearlDiver, RIVALS } from './play';

const how = (): How => ({
  goal: tr(`Dive for pearls. The first diver with ${GOAL} pearls in the jar wins.`, `Bucea por perlas. Gana quien junte primero ${GOAL} perlas en su frasco.`),
  steps: [
    [tr('Dive', 'Bucea'), tr('Tap "Dive". The die shows how many pearls you catch on the way down: a 5 brings five pearls into your net.', 'Toca "Bucear". El dado dice cuántas perlas recoges al bajar: un 5 mete cinco perlas en tu red.')],
    [tr('Go on, or come up', 'Sigue, o sube'), tr('You may dive deeper as often as you like. Pearls in the net are not safe yet.', 'Puedes bajar más las veces que quieras. Las perlas de la red aún no están a salvo.')],
    [tr('Watch out for a 1', 'Cuidado con el 1'), tr('With a 1 the puffer fish scares you. All pearls in the net are gone and your turn ends.', 'Con un 1 te asusta el pez globo. Pierdes todas las perlas de la red y termina tu turno.')],
    [tr('Fill the jar', 'Llena el frasco'), tr('Tap "Come up" and your pearls go into the jar. Nobody can take those away. Then your friend dives.', 'Toca "Subir" y tus perlas van al frasco. Esas ya nadie te las quita. Luego bucea tu amigo.')],
  ],
  things: {
    title: tr('In the deep', 'En lo profundo'), rows: true,
    list: [
      [<Clam />, tr('Gold clams', 'Almejas de oro'), tr('They wait at 20, 40 and 60 pearls. Each one adds 5 pearls.', 'Esperan en 20, 40 y 60 perlas. Cada una suma 5 perlas.')],
      [<TwoDice a={4} b={4} />, tr('Two dice: doubles', 'Dos dados: dobles'), tr('Two equal numbers count twice: 16 pearls here.', 'Dos números iguales valen el doble: aquí 16 perlas.')],
      [<TwoDice a={1} b={1} />, tr('Two dice: two 1s', 'Dos dados: dos 1'), tr('The puffer fish also empties your jar. Any single 1 only empties the net.', 'El pez globo también vacía tu frasco. Un solo 1 vacía nada más la red.')],
    ],
  },
  tips: [
    tr('About 20 pearls is a good moment to come up.', 'Con unas 20 perlas es buen momento para subir.'),
    tr('When your friend is close to 100, take more risks.', 'Cuando tu amigo esté cerca de 100, arriesga más.'),
    tr('The bulb tells you what the best divers would do.', 'El foco te dice qué harían los mejores buzos.'),
  ],
});
const PIPS: Record<number, [number, number][]> = { 1: [[50, 50]], 4: [[27, 27], [73, 27], [27, 73], [73, 73]] };
const TwoDice = ({ a, b }: { a: number; b: number }) => (
  <svg width="76" height="38" viewBox="0 0 210 104" aria-hidden="true">
    {[a, b].map((n, i) => <g key={i} transform={`translate(${2 + i * 106} 2)`}><rect width="100" height="100" rx="20" fill="#fdf6e4" />{PIPS[n].map(([x, y], k) => <circle key={k} cx={x} cy={y} r="10" fill="#1b2258" />)}</g>)}
  </svg>
);
const Clam = () => (
  <svg width="60" height="46" viewBox="0 0 120 92" aria-hidden="true">
    <path d="M10 46C6 18 34 4 60 4s54 14 50 42q-12 10-50 10T10 46z" fill="#e8a63a" stroke="#8a4f12" stroke-width="4" /><path d="M20 44c0-20 20-30 40-30s40 10 40 30q-14 6-40 6t-40-6z" fill="#ffd9de" />
    <path d="M8 58q52 16 104 0-6 30-52 30T8 58z" fill="#f2bd52" stroke="#8a4f12" stroke-width="4" /><circle cx="60" cy="50" r="15" fill="#ffd257" stroke="#b06a10" stroke-width="3" /><circle cx="55" cy="45" r="4.500" fill="#fff8dc" />
  </svg>
);
const Pearl = () => <svg class="pearl" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="#f3e9f4" /><circle cx="10" cy="10" r="9" fill="none" stroke="#a9c9e6" stroke-width="1.600" /><circle cx="7" cy="6.600" r="2.600" fill="#fff" /></svg>;

function NewGame({ g }: { g: PearlDiver }) {
  const going = g.phase.value !== 'over' && (g.dives.value > 0 || g.net.value > 0);
  return (
    <Sheet title={tr('New game', 'Nuevo juego')} onClose={() => { g.sheet.value = false; }} foot={<Btn kind="gold" size="big" wide onClick={() => g.start()}>{tr('Play', 'Jugar')}</Btn>}>
      <RivalPick list={RIVALS} value={g.rival.value} onChange={v => { g.rival.value = v; }} label={tr('Who dives with you?', '¿Quién bucea contigo?')} />
      <div class="opts">
        <p class="opt-name">{tr('How many dice?', '¿Cuántos dados?')}</p>
        <Segment value={g.count.value} options={[[1, tr('One die', 'Un dado')], [2, tr('Two dice', 'Dos dados')]]} onChange={v => { g.count.value = v; }} label={tr('How many dice?', '¿Cuántos dados?')} />
        <p class="note">{g.count.value === 2 ? tr('Faster and wilder: doubles count twice, two 1s empty the jar.', 'Más rápido y más loco: los dobles valen el doble, dos 1 vacían el frasco.') : tr('The easy way: only a 1 is dangerous.', 'Lo fácil: solo el 1 es peligroso.')}</p>
      </div>
      <p class="note">{g.rival.value === 'alone' ? tr('The fewer dives you need, the more chips you get.', 'Cuantas menos inmersiones uses, más fichas ganas.') : tr(`If you win: ${RIVALS[g.rival.value].pay} chips.`, `Si ganas: ${RIVALS[g.rival.value].pay} fichas.`)}</p>
      {going && <p class="note">{tr('The game you are playing ends.', 'El juego de ahora termina.')}</p>}
    </Sheet>
  );
}

function End({ g }: { g: PearlDiver }) {
  const vs = g.against !== 'alone', [a, b] = g.bank.value, r = RIVALS[g.against], name = two(r.name), won = g.game.winner === 0, n = g.dives.value;
  const lines: [string, string][] = [
    ...(vs ? [[tr('You', 'Tú'), num(Math.min(GOAL, a))], [name, num(Math.min(GOAL, b))]] as [string, string][] : [[tr('Your best game', 'Tu mejor juego'), tr(`${g.best} dives`, `${g.best} inmersiones`)] as [string, string]]),
    ...(g.gain.value ? [[tr('Chips', 'Fichas'), `+${num(g.gain.value)}`] as [string, string]] : []),
  ];
  const text = !vs ? (n <= g.best ? tr('Your best game so far!', '¡Tu mejor juego hasta ahora!') : tr('Fewer than eight dives is a strong game.', 'Menos de ocho inmersiones es un juego muy bueno.'))
    : won ? tr(`${name}: “What lungs you have!”`, `${name}: «¡Qué pulmones tienes!»`) : tr('The sea has more pearls. Again?', 'El mar tiene más perlas. ¿Otra vez?');
  return (
    <EndCard title={!vs ? tr(`Full in ${n} dives`, `Lleno en ${n} inmersiones`) : won ? tr('You win!', '¡Ganaste!') : tr(`${name} wins`, `Gana ${name}`)} who={won ? 'zip' : r.who} mood="cheer" tone={won ? 'good' : 'bad'} lines={lines} text={text}>
      <Btn kind="gold" size="big" icon="again" onClick={() => g.start()}>{tr('Play again', 'Jugar otra vez')}</Btn>
      <Btn kind="plain" onClick={() => { g.sheet.value = true; }}>{tr('Change the game', 'Cambiar el juego')}</Btn>
    </EndCard>
  );
}

function Hud({ g }: { g: PearlDiver }) {
  const phase = g.phase.value, [a, b] = g.bank.value, vs = g.against !== 'alone', mine = g.turn.value === 0, net = g.net.value, r = RIVALS[g.against], hint = g.hint.value, last = GOAL - (mine ? a : b ?? 0);
  const side = (who: typeof r.who | 'zip', label: string, n: number, on: boolean, cls: string) => (
    <div class={`pd-side ${cls} ${on ? 'on' : ''}`}><Face who={who} mood="bust" size={44} /><div><span>{label}</span><b>{n}</b><i><u style={{ width: `${Math.min(100, n)}%` }} /></i></div></div>
  );
  return (
    <>
      <ShoutBox t={g} />
      <div class="dock pd-dock" data-edge="bottom">
        <div class="dock-in">
          <div class="pd-top">
            {side('zip', tr('You', 'Tú'), a, mine, 'me')}
            <div class="pd-net" aria-live="polite"><span>{tr('In the net', 'En la red')}</span><b><Pearl />{net}</b></div>
            {vs ? side(r.who, two(r.name), b, !mine, 'his') : <div class="pd-side his"><div><span>{tr('Dives', 'Inmersiones')}</span><b>{g.dives.value}</b></div></div>}
          </div>
          <div class="row pd-act">
            <IconBtn icon="hint" label={tr('Best move', 'Mejor jugada')} class="tall" disabled={phase !== 'play'} onClick={() => g.help()} />
            <Btn kind="gold" size="big" class={hint === 'dive' ? 'tip' : ''} icon="down" disabled={phase !== 'play'} onClick={() => g.go()}>{net ? tr('Deeper', 'Más hondo') : tr('Dive', 'Bucear')}</Btn>
            <Btn kind="aqua" size="big" class={hint === 'up' ? 'tip' : ''} icon="up" disabled={phase !== 'play' || !net} onClick={() => g.up()}>{net ? tr(`Up with ${net}`, `Subir con ${net}`) : tr('Come up', 'Subir')}</Btn>
          </div>
          <p class="hint-line">{g.note.value ? g.note.value : net ? tr(`${Math.max(1, last - net)} more to win. A 1 empties the net.`, `Faltan ${Math.max(1, last - net)} para ganar. Un 1 vacía la red.`) : tr('Each point on the die is a pearl.', 'Cada punto del dado es una perla.')}</p>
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
    const g = new PearlDiver(ctx);
    await g.open();
    return {
      Hud: () => <Hud g={g} />,
      menu: () => <Btn kind="glass" wide icon="again" onClick={() => { g.sheet.value = true; }}>{tr('New game', 'Nuevo juego')}</Btn>,
      onBack: () => { if (!g.sheet.value) return false; g.sheet.value = false; return true; }, test: g,
    };
  },
};
export default game;

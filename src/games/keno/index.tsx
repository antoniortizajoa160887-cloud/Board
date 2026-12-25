import { KENO_DRAW, KENO_PAYS } from '../../rules/keno';
import { num, tr } from '../../lang';
import { ShoutBox } from '../../kit/casino';
import { BetStepper, Btn, Dock, Row, Toggle } from '../../ui/parts';
import type { GameModule, How } from '../registry';
import { BAND, bandOf, BETS, Keno, MOST } from './play';

const how = (): How => ({
  goal: tr('Guess which of the 80 numbers come out of the machine. Twenty do.', 'Adivina cuáles de los 80 números salen de la máquina. Salen veinte.'),
  steps: [
    [tr('Pick your numbers', 'Elige tus números'), tr('Tap one to ten numbers, or tap 4, 6, 8 or 10 next to “Quick pick” and let luck choose.', 'Toca de uno a diez números, o toca 4, 6, 8 o 10 junto a «Al azar» y que elija la suerte.')],
    [tr('Look at the pay row', 'Mira la fila de pagos'), tr('Under the board you see what each number of hits pays for your bet. It changes with how many numbers you pick.', 'Debajo del tablero ves cuánto paga cada cantidad de aciertos con tu apuesta. Cambia según cuántos números elijas.')],
    [tr('Play', 'Juega'), tr('Twenty balls come out one by one. Yours turn gold on the board. Tap anywhere to hurry them.', 'Salen veinte bolas, una por una. Las tuyas se ponen doradas en el tablero. Toca en cualquier lugar para ir más rápido.')],
    [tr('Wait for the gold ball', 'Espera la bola de oro'), tr('The last ball is gold. If it shows one of your numbers, your win counts double.', 'La última bola es de oro. Si trae uno de tus números, tu premio vale doble.')],
  ],
  table: {
    title: tr('Pay for a bet of 1, by numbers picked', 'Pago por apuesta de 1, según los números elegidos'),
    rows: Object.entries(KENO_PAYS).map(([picks, pays]) => [
      tr(`${picks} ${picks === '1' ? 'number' : 'numbers'}`, `${picks} ${picks === '1' ? 'número' : 'números'}`),
      Object.entries(pays).map(([h, m]) => `${h}: ${num(m)}`).join('  ·  '),
    ]),
  },
  tips: [
    tr('Six to eight numbers give a good mix of small wins and a big dream.', 'De seis a ocho números dan una buena mezcla de premios pequeños y un gran sueño.'),
    tr('Your numbers stay marked for the next game. Tap one again to take it back.', 'Tus números quedan marcados para el siguiente juego. Toca uno otra vez para quitarlo.'),
  ],
});

function Tiles({ g }: { g: Keno }) {
  const mine = g.picks.value, out = g.drawn.value, gold = g.gold.value;
  return (
    <div class="tiles" role="group" aria-label={tr('Numbers 1 to 80', 'Números del 1 al 80')}>
      {Array.from({ length: 80 }, (_, i) => i + 1).map(n => {
        const picked = mine.includes(n), drawn = out.has(n);
        return (
          <button key={n} class={`${picked ? 'mine' : ''} ${drawn ? 'out' : ''} ${n === gold ? 'gold' : ''}`} style={{ '--band': BAND[bandOf(n)] }}
            aria-pressed={picked} disabled={g.phase.value === 'draw'} onClick={() => g.toggle(n)}>{n}</button>
        );
      })}
    </div>
  );
}

/** 250,000 is "250K" and 2,500,000 "2.5M" here, so that every step of the row has room. */
const brief = (n: number, tight: boolean) => n >= 1000000 ? `${Math.floor(n / 100000) / 10}M`
  : n >= 100000 || (tight && n >= 10000 && n % 1000 === 0) ? `${num(Math.floor(n / 1000))}K` : num(n);

function Ladder({ g }: { g: Keno }) {
  const many = g.picks.value.length, hits = g.phase.value === 'pick' ? -1 : g.hits, twice = g.result.value?.double ? 2 : 1;
  if (!many) return <p class="hint-line keno-hint">{tr('Tap up to ten numbers.', 'Toca hasta diez números.')}</p>;
  const pays = Object.entries(KENO_PAYS[many]);
  return (
    <div class={`pay-row n${pays.length}`}>
      {pays.map(([h, m]) => {
        const now = hits === +h, past = hits > +h;
        return (
          <div key={h} class={`${now ? 'now' : ''} ${past ? 'past' : ''}`}>
            <span>{+h === 1 ? tr('1 hit', '1 acierto') : tr(`${h} hits`, pays.length > 4 ? `${h} ac.` : `${h} aciertos`)}</span>
            <b>{brief(Math.floor(m * g.bet) * (now ? twice : 1), pays.length > 5)}</b>
          </div>
        );
      })}
    </div>
  );
}

function Controls({ g }: { g: Keno }) {
  const phase = g.phase.value, many = g.picks.value.length;
  if (phase === 'draw') {
    const hits = g.hits, next = Object.entries(KENO_PAYS[many]).find(([h]) => +h > hits);
    return (
      <div class="keno-now">
        <div class="hits" key={hits}><b>{hits}</b><span>{hits === 1 ? tr('hit', 'acierto') : tr('hits', 'aciertos')}</span></div>
        <div>
          <b>{tr(`Ball ${g.drawn.value.size} of ${KENO_DRAW}`, `Bola ${g.drawn.value.size} de ${KENO_DRAW}`)}</b>
          {next && <span>{+next[0] - hits === 1
            ? tr(`One more pays ${num(Math.floor(next[1] * g.bet))}`, `Uno más paga ${num(Math.floor(next[1] * g.bet))}`)
            : tr(`${+next[0] - hits} more pay ${num(Math.floor(next[1] * g.bet))}`, `${+next[0] - hits} más pagan ${num(Math.floor(next[1] * g.bet))}`)}</span>}
        </div>
      </div>
    );
  }
  const r = g.result.value;
  return (
    <>
      <div class="lucky">
        {r ? (
          <p class="keno-won" role="status">{r.got > 0
            ? <>{tr('You won', 'Ganaste')} <b>{num(r.got)}</b>{r.double && <small>{tr('doubled by the gold ball', 'doble por la bola de oro')}</small>}</>
            : r.hits === 1 ? tr('1 hit, no win this time', '1 acierto, esta vez no hubo premio') : tr(`${r.hits} hits, no win this time`, `${r.hits} aciertos, esta vez no hubo premio`)}</p>
        ) : <span>{tr('Quick pick', 'Al azar')}</span>}
        {!r && [4, 6, 8, 10].map(n => <Btn key={n} kind={many === n ? 'aqua' : 'glass'} size="small" sound={null} onClick={() => g.lucky(n)}>{n}</Btn>)}
        <Btn kind="plain" size="small" sound={null} disabled={!many} onClick={() => g.wipe()}>{tr('Clear', 'Borrar')}</Btn>
      </div>
      <Row>
        <BetStepper value={g.bet} steps={BETS} title={tr('Bet', 'Apuesta')} onChange={v => g.setBet(BETS.indexOf(v))} />
        <Btn kind="gold" size="big" disabled={!many || phase === 'busy'} onClick={() => g.start()}>
          {many ? r ? tr('Again', 'Otra vez') : tr('Play', 'Jugar') : tr(`Pick 1 to ${MOST}`, `Elige 1 a ${MOST}`)}
        </Btn>
      </Row>
    </>
  );
}

const module: GameModule = {
  how,
  async open(ctx) {
    const g = new Keno(ctx);
    await g.open();
    const Hud = () => (
      <>
        <ShoutBox t={g} />
        <Dock class="hall-dock keno">
          <Tiles g={g} />
          <Ladder g={g} />
          <Controls g={g} />
        </Dock>
      </>
    );
    return { Hud, menu: () => <Toggle value={g.quick.value} onChange={on => g.setQuick(on)} label={tr('Fast draw', 'Sorteo rápido')} note={tr('The balls come out twice as fast.', 'Las bolas salen al doble de velocidad.')} />, test: g };
  },
};
export default module;

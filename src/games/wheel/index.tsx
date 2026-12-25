import { num, tr } from '../../lang';
import { BetDock } from '../../kit/casino';
import type { GameModule } from '../registry';
import { PAYS } from '../../rules/bigwheel';
import { TINT, word } from './disc';
import { numberOf, share, Wheel } from './play';

const ink = (v: string | number) => (v === 'again' ? '#8a1538' : v === 20 ? '#4a2204' : '#fff');

const game: GameModule = {
  how: () => ({
    goal: tr('Guess which number stops at the pointer.', 'Adivina qué número se para en la flecha.'),
    steps: [
      [tr('Bet on a number', 'Apuesta a un número'), tr('Pick a chip and tap 1, 2, 6, 10 or 20. You may bet on several at once.', 'Elige una ficha y toca 1, 2, 6, 10 o 20. Puedes apostar a varios a la vez.')],
      [tr('Spin', 'Gira'), tr('Press Spin, or give the wheel a push with your finger.', 'Pulsa Girar o empuja la rueda con el dedo.')],
      [tr('The number is what it pays', 'El número es lo que paga'), tr('Stops on 10? Ten chips for every chip on 10, and your bet comes back. Everything else loses.', '¿Se para en 10? Diez fichas por cada ficha en el 10, y tu apuesta vuelve. Lo demás se pierde.')],
      [tr('Times two', 'Por dos'), tr('On the ×2 all bets stay, the wheel turns again, and the next number pays double.', 'En el ×2 las apuestas se quedan, la rueda gira otra vez y el siguiente número paga el doble.')],
    ],
    table: { title: tr('24 places on the wheel', '24 lugares en la rueda'), rows: PAYS.map(n => [`${n} : 1`, share(n) === 1 ? tr('1 place', '1 lugar') : tr(`${share(n)} places`, `${share(n)} lugares`)] as [string, string]) },
    tips: [tr('Small numbers come often and pay little. The 20 comes about once in 24 spins.', 'Los números bajos salen mucho y pagan poco. El 20 sale más o menos una vez cada 24 giros.')],
  }),
  async open(ctx) {
    const g = new Wheel(ctx);
    await g.open();
    return { Hud: () => <Hud g={g} />, test: g };
  },
};
export default game;

function Hud({ g }: { g: Wheel }) {
  const r = g.result.value, aim = g.aim.value, now = aim ? g.bets.get(aim) : 0;
  return (
    <>
      <div class={`past ${aim ? 'dim' : ''}`} data-edge="top" aria-label={tr('Last stops', 'Últimas paradas')}>
        {g.history.value.slice(0, 9).map((v, i) => <i class={`no ${i ? '' : 'new'}`} style={{ background: TINT[v], color: ink(v) }} key={g.spins - i}>{word(v)}</i>)}
      </div>
      {aim && g.phase.value === 'bet' && <p class="aim"><b>{numberOf(aim)}</b><span>{tr('pays', 'paga')} {numberOf(aim)} : 1 · {tr(`${share(numberOf(aim))} of 24`, `${share(numberOf(aim))} de 24`)}</span>{now > 0 && <i>{num(now)}</i>}</p>}
      {r && <div class="landed" key={g.spins}><b style={{ background: TINT[r.value], color: ink(r.value) }}>{word(r.value)}</b><span>{r.text}</span>{r.gain > 0 && <strong>+{num(r.gain)}</strong>}</div>}
      <BetDock t={g} go={tr('Spin', 'Girar')} hint={tr('Tap a number, then spin or push the wheel', 'Toca un número y gira o empuja la rueda')} />
    </>
  );
}

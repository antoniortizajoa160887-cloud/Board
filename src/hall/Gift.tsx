/** The daily wheel: one free spin a day, worth more for every day in a row. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { fx, sheet } from '../app';
import { Scope } from '../engine/clock';
import { sfx } from '../engine/audio';
import { announce } from '../kit/voice';
import { num, tr } from '../lang';
import { drawWheel, WHEEL_COLORS } from '../kit/wheel';
import { giftReady, GIFTS, refillMinutes, refillReady, takeGift, takeRefill } from '../state/progress';
import { chips, profile } from '../state/save';
import { Btn, Face, Sheet } from '../ui/parts';

export function Gift() {
  const cv = useRef<HTMLCanvasElement>(null), turn = useRef(0), scope = useRef(new Scope());
  const [busy, setBusy] = useState(false);
  const [won, setWon] = useState<{ chips: number; days: number } | null>(null);
  const draw = () => {
    const c = cv.current;
    if (!c) return;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    drawWheel(g, c.width / 2, c.height / 2, c.width / 2 - 4, GIFTS.map((n, i) => ({ text: n >= 1000 ? `${n / 1000}K` : String(n), color: n >= 10000 ? '#f6c750' : n >= 5000 ? '#ff3d8b' : WHEEL_COLORS[i % WHEEL_COLORS.length], ink: n >= 10000 ? '#4a1024' : '#fff' })), turn.current);
  };
  useEffect(() => { if (giftReady()) announce('hi/spin'); draw(); void document.fonts.load('700 40px Jost').then(draw); return () => scope.current.end(); }, []);
  const ready = giftReady() && !busy && !won;
  const spin = async () => {
    setBusy(true);
    const r = takeGift(), seg = (Math.PI * 2) / GIFTS.length;
    const target = Math.PI * 2 * 6 - (r.slice + 0.5) * seg + (Math.random() - 0.5) * seg * 0.6, from = turn.current % (Math.PI * 2);
    let last = -1;
    sfx('spin');
    // Leaving during the spin ends it quietly; the chips are the player's already.
    const done = await scope.current.tween(5200, k => {
      turn.current = from + (target - from) * k;
      const s = Math.floor(turn.current / seg);
      if (s !== last) { last = s; sfx('tick', { vol: 0.9 }); }
      draw();
    }, k => 1 - (1 - k) ** 3.4).then(() => true, () => false);
    if (!done) return;
    sfx(r.chips >= 5000 ? 'bigwin' : 'win');
    announce(r.chips >= 5000 ? 'g/big' : 'hi/tomorrow');
    setWon(r);
    setBusy(false);
    const a = cv.current?.getBoundingClientRect(), b = document.getElementById('chips')?.getBoundingClientRect();
    if (a && b) fx.coins({ x: a.x + a.width / 2, y: a.y + a.height / 2 }, { x: b.x + 20, y: b.y + b.height / 2 }, 16, () => sfx('coin', { vol: 0.5 }));
    if (r.chips >= 5000) fx.confetti();
  };
  return (
    <Sheet title={tr('Daily wheel', 'Rueda diaria')} onClose={() => { if (!busy) sheet.value = null; }} class="gift-sheet">
      <div class="gift-wheel"><canvas ref={cv} width={640} height={640} /><i class="pin" /></div>
      <div class="gift-say">
        <Face who="ollie" mood={won ? 'cheer' : 'wave'} size={112} />
        <div>
          {won ? (
            <><h3 class="won">+{num(won.chips)} {tr('chips', 'fichas')}</h3>
              <p>{won.days > 1 ? tr(`${won.days} days in a row: ${10 * Math.min(10, won.days - 1)}% more.`, `${won.days} días seguidos: ${10 * Math.min(10, won.days - 1)}% más.`) : tr('Come back tomorrow for 10% more.', 'Vuelve mañana y recibe un 10% más.')}</p>
              <Btn kind="gold" wide onClick={() => { sheet.value = null; }}>{tr('Thank you, Ollie', 'Gracias, Ollie')}</Btn></>
          ) : giftReady() || busy ? (
            <><p>{tr('One free spin a day. Every day in a row adds 10%.', 'Un giro gratis al día. Cada día seguido suma un 10%.')}</p>
              <Btn kind="gold" wide size="big" disabled={!ready} sound={null} onClick={() => void spin()}>{tr('Spin', 'Girar')}</Btn></>
          ) : (
            <><p>{tr(`You have ${num(chips.value)} chips. The wheel is ready again tomorrow.`, `Tienes ${num(chips.value)} fichas. La rueda vuelve mañana.`)} {profile.streak.n > 1 ? tr(`${profile.streak.n} days in a row so far.`, `Llevas ${profile.streak.n} días seguidos.`) : ''}</p>
              {profile.wallet.chips < 100 && <Btn kind="gold" wide disabled={!refillReady()} onClick={() => { takeRefill(); sfx('chips'); }}>{refillReady() ? tr('Take 1,000 free chips', 'Tomar 1,000 fichas gratis') : tr(`Free chips in ${refillMinutes()} min`, `Fichas gratis en ${refillMinutes()} min`)}</Btn>}</>
          )}
        </div>
      </div>
    </Sheet>
  );
}

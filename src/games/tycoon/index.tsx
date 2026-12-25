import type { ComponentChildren } from 'preact';
import type { CharacterId } from '../../engine/assets';
import { art } from '../../engine/assets';
import { sfx } from '../../engine/audio';
import { duelGame } from '../../kit/duel';
import { num, tr, two } from '../../lang';
import { agrees, BOARD, DISTRICTS, FERRIES, FERRY_RENT, FOG_FEE, LOTS, mayBuild, mayDeal, mayOpen, maySell, mayShut, mine, openCost, ownerOf, shutPay, wealth, type Deal, type Kind } from '../../rules/tycoon';
import { Icon } from '../../ui/icons';
import { Btn, Face, IconBtn, Segment, Sheet, useRolling } from '../../ui/parts';
import type { How } from '../registry';
import { TEAM } from '../race/lagoon';
import { Tycoon, type Page } from './play';

type G = { g: Tycoon };
const SEA = '#2f6fc4';
const paint = (i: number) => (BOARD[i].group >= 0 ? DISTRICTS[BOARD[i].group].color : SEA);
const picture = (k: string) => art(`harbor/${k}.webp`);
const PIC: Record<Kind, string> = { gate: 'start', lot: 'hut', ferry: 'ferry', bottle: 'bottle', fog: 'fog', cove: 'cove', whirl: 'whirl' };

/* ---------- The players ---------- */
function Sailor({ g, p, who }: G & { p: number; who: CharacterId }) {
  const cash = useRolling(g.cash.value[p] ?? 0), out = g.h.players[p]?.out, on = g.now.value === p;
  return (
    <div data-sailor={p} class={`racer sailor ${on ? 'on' : ''} ${out ? 'out' : ''}`} style={{ '--team': TEAM[who] }} aria-label={`${g.called(p)}: ${num(cash)}`}>
      <Face who={who} mood={on ? 'glad' : 'bust'} size={40} />
      <div><span>{g.called(p)}</span><b>{out ? '–' : num(Math.round(cash))}</b></div>
    </div>
  );
}
function Sailors({ g }: G) { void g.rev.value; void g.cash.value; return <div class="racers" style={{ '--n': g.who.length }}>{g.who.map((w, p) => <Sailor key={w} g={g} p={p} who={w} />)}</div>; }

/* ---------- Buttons ---------- */
function Controls({ g }: G) {
  void g.rev.value; const ask = g.ask.value, h = g.h, me = h.players[0], tip = (id: string) => (g.tip.value === id ? 'tip' : ''), open = (page: Page) => { g.page.value = page; };
  const harbor = <IconBtn icon="house" class={`tall ${tip('mine')}`} label={tr('My harbor', 'Mi puerto')} onClick={() => open({ k: 'mine' })} />;
  const friend = h.players.findIndex((s, p) => p > 0 && !s.out), trade = <IconBtn icon="people" class="tall" label={tr('Trade', 'Negociar')} disabled={friend < 0} onClick={() => open({ k: 'trade', o: { from: 0, to: friend, give: [], take: [], cash: 0 } })} />;
  let row: ComponentChildren;
  if (g.phase.value === 'over') row = null;
  else if (g.offer.value) row = <><Btn kind="gold" size="big" class={`grow ${tip('yes')}`} icon="check" onClick={() => g.say(true)}>{tr('Shake hands', 'Trato hecho')}</Btn><Btn size="big" class={tip('no')} onClick={() => g.say(false)}>{tr('No, thanks', 'No, gracias')}</Btn></>;
  else if (g.card.value && g.now.value === 0) row = <Btn kind="gold" size="big" class="grow" onClick={() => g.closeCard()}>{tr('Go on', 'Seguir')}</Btn>;
  else if (ask === 'roll') row = (
    <>
      <Btn kind="gold" size="big" icon="dice" class={`grow ${tip('roll')}`} onClick={() => g.rollNow()}>{me.fog ? tr('Try a pair', 'Buscar par') : tr('Roll', 'Tirar')}</Btn>
      {me.fog > 0 && <Btn class={tip('leave')} disabled={me.cash < FOG_FEE} onClick={() => g.leave(false)}>{tr(`Pay ${FOG_FEE}`, `Pagar ${FOG_FEE}`)}</Btn>}
      {me.fog > 0 && me.horns > 0 && <Btn kind="violet" onClick={() => g.leave(true)}>{tr('Horn', 'Sirena')}</Btn>}
      {harbor}{!me.fog && trade}
    </>
  );
  else if (ask === 'buy') { const price = BOARD[me.at].price; row = <><Btn kind="gold" size="big" class={`grow ${tip('buy')}`} disabled={me.cash < price} onClick={() => g.take()}>{tr(`Buy for ${num(price)}`, `Comprar: ${num(price)}`)}</Btn><Btn size="big" class={tip('auction')} onClick={() => g.letGo()}>{tr('Auction', 'Subastar')}</Btn>{harbor}</>; }
  else if (ask === 'bid') row = <>{[10, 50, 100].map(n => <Btn key={n} kind="gold" class={`grow ${n === 10 ? tip('more') : ''}`} disabled={(h.sale?.bid ?? 0) + n > me.cash} onClick={() => g.more(n)}>+{n}</Btn>)}<Btn class={tip('pass')} onClick={() => g.pass()}>{tr('Pass', 'Pasar')}</Btn>{harbor}</>;
  else if (ask === 'debt') row = <><Btn kind="gold" size="big" class={`grow ${tip('raise')}`} onClick={() => g.raiseAll()}>{tr('Do it for me', 'Hazlo por mí')}</Btn>{harbor}{trade}</>;
  else row = <><p class="ty-wait">{g.now.value ? tr(`${g.called(g.now.value)} is playing`, `Juega ${g.called(g.now.value)}`) : '\u00a0'}</p><button type="button" class={`btn small ${g.fast.value ? 'aqua' : 'glass'}`} aria-pressed={!!g.fast.value} onClick={() => { sfx('tap'); g.toggleFast(); }}><Icon name="next" size={18} /><span>{tr('Faster', 'Rápido')}</span></button>{harbor}</>;
  return <div class="ty-act">{row}</div>;
}

/* ---------- Cards over the water ---------- */
const Tag = ({ i }: { i: number }) => <span class="ty-tag" style={{ '--c': paint(i) }}>{two(BOARD[i].name)}</span>;
/** Three little houses that show who owns the streets of a district. */
function Group({ g, i }: G & { i: number }) {
  const lots = BOARD[i].kind === 'ferry' ? FERRIES : LOTS[BOARD[i].group];
  return <span class="ty-group">{lots.map(j => { const p = ownerOf(g.h, j); return p >= 0 ? <Face key={j} who={g.who[p]} size={26} /> : <i key={j} class={j === i ? 'now' : ''} />; })}</span>;
}
function Deed({ g, i, children }: G & { i: number; children?: ComponentChildren }) {
  const s = BOARD[i];
  return (
    <div class="ty-deed" style={{ '--c': paint(i) }}>
      <h3>{two(s.name)}</h3>
      <div class="ty-in">
        <Group g={g} i={i} />
        {children ?? <p>{s.kind === 'ferry' ? tr(`Rent ${FERRY_RENT[1]} · ${FERRY_RENT[2]} · ${FERRY_RENT[3]}`, `Renta ${FERRY_RENT[1]} · ${FERRY_RENT[2]} · ${FERRY_RENT[3]}`) : tr(`Rent ${s.rent[0]}, up to ${num(s.rent[4])}`, `Renta ${s.rent[0]}, hasta ${num(s.rent[4])}`)}</p>}
      </div>
    </div>
  );
}
function Side({ title, list, cash }: { title: string; list: number[]; cash: number }) {
  return <div class="ty-side"><small>{title}</small>{list.map(i => <Tag key={i} i={i} />)}{cash > 0 && <b class="ty-coins"><i class="coin" />{num(cash)}</b>}</div>;
}
function Float({ g }: G) {
  void g.rev.value; const at = g.mid.value, card = g.card.value, o = g.offer.value, sale = g.sale.value, me = g.h.players[0];
  let box: ComponentChildren = null;
  if (card) box = <div class="ty-letter"><Face who={card.who} mood="glad" size={44} /><p>{two(card.text)}</p></div>;
  else if (o) box = <div class="ty-deal"><Side title={tr(`${g.called(o.from)} gives you`, `${g.called(o.from)} te da`)} list={o.give} cash={Math.max(0, o.cash)} /><Icon name="again" size={24} /><Side title={tr('You give', 'Tú das')} list={o.take} cash={Math.max(0, -o.cash)} /></div>;
  else if (sale) box = (
    <Deed g={g} i={sale.space}>
      <p class="ty-bid">{sale.by >= 0 ? <><Face who={g.who[sale.by]} size={34} /><b>{num(sale.bid)}</b></> : <span>{tr('No bid yet', 'Sin ofertas')}</span>}</p>
      <p>{tr(`Price ${num(BOARD[sale.space].price)}`, `Precio ${num(BOARD[sale.space].price)}`)}</p>
    </Deed>
  );
  else if (g.ask.value === 'buy') box = <Deed g={g} i={me.at} />;
  else if (g.ask.value === 'debt') { const d = g.h.debts[0]; box = <div class="ty-letter bad"><p>{tr(`You owe ${num(d.sum)} and have ${num(me.cash)}.`, `Debes ${num(d.sum)} y tienes ${num(me.cash)}.`)}</p></div>; }
  return box ? <div class="ty-float" style={{ left: `${at.x}px`, top: `${at.y}px`, '--w': `${at.w}px` }}>{box}</div> : null;
}

/* ---------- Sheets ---------- */
/** What the player can do with an own place. */
function Works({ g, i }: G & { i: number }) {
  const h = g.h, free = g.free.value && g.ask.value !== 'debt', any = g.free.value;
  const btn = (what: 'build' | 'sell' | 'shut' | 'open', ok: boolean, text: string, kind: 'gold' | 'glass' = 'glass') => <Btn size="small" kind={kind} disabled={!ok} onClick={() => g.change(what, i)}>{text}</Btn>;
  const s = BOARD[i], d = h.deeds[i]!;
  return (
    <span class="ty-works">
      {d.level > 0 ? btn('sell', any && maySell(h, 0, i), tr(`Sell +${s.build / 2}`, `Vender +${s.build / 2}`)) : !d.shut && btn('shut', any && mayShut(h, 0, i), tr(`Close +${shutPay(i)}`, `Cerrar +${shutPay(i)}`))}
      {d.shut ? btn('open', free && mayOpen(h, 0, i), tr(`Open ${openCost(i)}`, `Abrir ${openCost(i)}`), 'gold') : s.kind === 'lot' && d.level < 4 && LOTS[s.group].every(j => ownerOf(h, j) === 0) && btn('build', free && mayBuild(h, 0, i), tr(`Build ${s.build}`, `Edificar ${s.build}`), 'gold')}
    </span>
  );
}
const floors = (n: number) => (n === 0 ? '' : n === 1 ? tr('1 floor', '1 piso') : tr(`${n} floors`, `${n} pisos`));
function Mine({ g }: G) {
  void g.rev.value; const h = g.h, list = mine(h, 0), rows = [...LOTS, FERRIES].map(l => l.filter(i => list.includes(i)));
  return (
    <Sheet title={<>{tr('My harbor', 'Mi puerto')}<small>{tr(`${num(h.players[0].cash)} coins, worth ${num(wealth(h, 0))} in all`, `${num(h.players[0].cash)} monedas, vale ${num(wealth(h, 0))} en total`)}</small></>} onClose={() => { g.page.value = null; }}>
      {!list.length && <p class="note">{tr('You own nothing yet. Buy the streets and ferries where your boat stops.', 'Aún no tienes nada. Compra las calles y los barcos donde pare tu bote.')}</p>}
      {rows.map((own, k) => own.length > 0 && (
        <section key={k} class="ty-block" style={{ '--c': k < 6 ? DISTRICTS[k].color : SEA }}>
          <h3>{k < 6 ? two(DISTRICTS[k].name) : tr('Ferries', 'Barcos')}<small>{tr(`${own.length} of 3`, `${own.length} de 3`)}{k === h.beam ? tr(', in the light', ', con luz') : ''}</small></h3>
          {own.map(i => (
            <div key={i} class="ty-row">
              <span><b>{two(BOARD[i].name)}</b><small>{h.deeds[i]!.shut ? tr('Closed', 'Cerrada') : `${tr('Rent', 'Renta')} ${num(g.rent(i))}${h.deeds[i]!.level ? `, ${floors(h.deeds[i]!.level)}` : ''}`}</small></span>
              <Works g={g} i={i} />
            </div>
          ))}
        </section>
      ))}
      {list.length > 0 && <p class="note">{tr('You can build when you own all three streets of a color, one floor after the other on each street.', 'Puedes edificar cuando tienes las tres calles de un color, un piso tras otro en cada calle.')}</p>}
    </Sheet>
  );
}
const ABOUT: Record<Exclude<Kind, 'lot' | 'ferry'>, () => string> = {
  gate: () => tr('Everybody who sails past gets 200 coins, and 300 for stopping right here.', 'Quien pasa navegando recibe 200 monedas, y 300 si para justo aquí.'),
  bottle: () => tr('A message in a bottle: a gift, a fine or a surprise trip.', 'Un mensaje en una botella: un regalo, una multa o un viaje sorpresa.'),
  fog: () => tr('Stop here and you are stuck. Throw a pair, pay 50 coins or blow a fog horn to leave.', 'Si paras aquí, te quedas atrapado. Saca un par, paga 50 monedas o usa una sirena para salir.'),
  cove: () => tr('All fines and fees are kept here. Whoever stops here takes everything.', 'Aquí se guardan todas las multas. Quien pare aquí se lo lleva todo.'),
  whirl: () => tr('The whirlpool pulls your boat to one of the ferry docks.', 'El remolino lleva tu bote a uno de los muelles.'),
};
function Place({ g, i }: G & { i: number }) {
  void g.rev.value; const s = BOARD[i], h = g.h, d = h.deeds[i], close = () => { g.page.value = null; };
  if (s.kind !== 'lot' && s.kind !== 'ferry') return <Sheet title={two(s.name)} onClose={close}><div class="ty-about"><img src={picture(PIC[s.kind])} alt="" /><p>{ABOUT[s.kind]()}{s.kind === 'cove' && <b class="ty-coins"><i class="coin" />{num(h.cove)}</b>}</p></div></Sheet>;
  const rows: [string, number][] = s.kind === 'ferry' ? [1, 2, 3].map(n => [n === 1 ? tr('One ferry', 'Un barco') : n === 2 ? tr('Two ferries', 'Dos barcos') : tr('All three', 'Los tres'), FERRY_RENT[n]])
    : [[tr('Empty', 'Vacía'), s.rent[0]], [tr('Empty, all three owned', 'Vacía, con las tres'), s.rent[0] * 2], ...[1, 2, 3, 4].map(n => [floors(n), s.rent[n]] as [string, number])];
  const full = d && s.kind === 'lot' && LOTS[s.group].every(j => ownerOf(h, j) === d.p), on = !d || d.shut ? -1 : s.kind === 'ferry' ? FERRIES.filter(j => ownerOf(h, j) === d.p).length - 1 : d.level ? d.level + 1 : full ? 1 : 0;
  return (
    <Sheet title={two(s.name)} onClose={close}>
      <div class="ty-deed wide" style={{ '--c': paint(i) }}>
        <h3>{s.kind === 'ferry' ? tr('Ferry', 'Barco') : two(DISTRICTS[s.group].name)}</h3>
        <div class="ty-in">
          <table>{rows.map(([name, sum], k) => <tr key={k} class={k === on ? 'on' : ''}><td>{name}</td><td>{num(sum)}</td></tr>)}</table>
          <p>{tr(`Price ${num(s.price)}`, `Precio ${num(s.price)}`)}{s.kind === 'lot' && tr(`, each floor ${s.build}`, `, cada piso ${s.build}`)}</p>
        </div>
      </div>
      <div class="ty-owner">
        {d ? <Face who={g.who[d.p]} mood="glad" size={48} /> : <span class="ty-free"><Icon name="flag" size={22} /></span>}
        <p><b>{d ? (d.p ? tr(`${g.called(d.p)} owns it`, `Es de ${g.called(d.p)}`) : tr('It is yours', 'Es tuya')) : tr('Nobody owns it yet', 'Todavía no es de nadie')}</b>
          <small>{d ? (d.shut ? tr('Closed: no rent', 'Cerrada: sin renta') : tr(`Rent now: ${num(g.rent(i))}`, `Renta ahora: ${num(g.rent(i))}`)) : tr('Stop here to buy it.', 'Para aquí y cómprala.')}{s.group === h.beam && s.kind === 'lot' ? tr(' (in the light)', ' (con luz)') : ''}</small></p>
        {d?.p === 0 && <Works g={g} i={i} />}
      </div>
      {d && d.p > 0 && !h.players[d.p].out && <Btn wide icon="people" disabled={!g.free.value || g.ask.value === 'bid'} onClick={() => { g.page.value = { k: 'trade', o: { from: 0, to: d.p, give: [], take: d.level ? [] : [i], cash: 0 } }; }}>{tr(`Trade with ${g.called(d.p)}`, `Negociar con ${g.called(d.p)}`)}</Btn>}
    </Sheet>
  );
}

function Trade({ g, page }: G & { page: Extract<Page, { k: 'trade' }> }) {
  void g.rev.value; const h = g.h, o = page.o, me = h.players[0], him = h.players[o.to], name = g.called(o.to), now = g.free.value && g.ask.value !== 'bid', can = mayDeal(h, o), yes = can && agrees(h, o);
  const set = (n: Partial<Deal>) => { g.page.value = { k: 'trade', o: { ...o, ...n } }; }, flip = (key: 'give' | 'take', i: number) => { sfx('tap'); set({ [key]: o[key].includes(i) ? o[key].filter(j => j !== i) : [...o[key], i] }); };
  const most = Math.min(1500, Math.floor(me.cash / 10) * 10), least = -Math.min(1500, Math.floor(him.cash / 10) * 10), cash = Math.max(least, Math.min(most, o.cash));
  /** The smallest sum that makes the friend say yes. */
  const fair = () => { for (let c = least; c <= most; c += 10) if (agrees(h, { ...o, cash: c })) return c; return null; }, some = o.give.length + o.take.length > 0, ask = some ? fair() : null;
  const pick = (p: number, key: 'give' | 'take') => {
    const list = mine(h, p); if (!list.length) return <p class="note">{tr('No places yet', 'Sin lugares')}</p>;
    return list.map(i => { const built = BOARD[i].kind === 'lot' && LOTS[BOARD[i].group].some(j => h.deeds[j]?.level); return <button key={i} type="button" class={`ty-pick ${o[key].includes(i) ? 'on' : ''}`} style={{ '--c': paint(i) }} aria-pressed={o[key].includes(i)} disabled={built} onClick={() => flip(key, i)}>{two(BOARD[i].name)}<small>{h.deeds[i]!.shut ? tr('closed', 'cerrada') : num(BOARD[i].price)}</small></button>; });
  };
  const friends = h.players.map((s, p) => (p && !s.out ? p : 0)).filter(Boolean);
  return (
    <Sheet title={tr('Trade', 'Negociar')} class="ty-trade" onClose={() => { g.page.value = null; }} foot={<Btn kind="gold" size="big" wide disabled={!now || !can} class={yes ? 'tip' : ''} onClick={() => g.propose(o)}>{tr('Offer it', 'Proponer')}</Btn>}>
      {friends.length > 1 && <Segment label={tr('With whom?', '¿Con quién?')} value={o.to} options={friends.map(p => [p, g.called(p)])} onChange={p => { g.page.value = { k: 'trade', o: { ...o, to: p, take: [], cash: 0 } }; }} />}
      <div class="ty-mood"><Face who={g.who[o.to]} mood={!some ? 'bust' : yes ? 'glad' : 'hmm'} size={60} /><p>{page.said ? two(page.said) : !some ? tr(`What do you want from ${name}?`, `¿Qué quieres de ${name}?`) : yes ? tr('Yes, I like that!', '¡Sí, me gusta!') : tr('Hmm. A little more, please.', 'Mmm. Un poco más, por favor.')}</p></div>
      <div class="ty-two"><div><h3>{tr('You give', 'Tú das')}</h3>{pick(0, 'give')}</div><div><h3>{tr('You get', 'Tú recibes')}</h3>{pick(o.to, 'take')}</div></div>
      <label class="line-item slide ty-cash"><span><b>{cash > 0 ? tr(`You add ${num(cash)} coins`, `Tú pones ${num(cash)} monedas`) : cash < 0 ? tr(`${name} adds ${num(-cash)} coins`, `${name} pone ${num(-cash)} monedas`) : tr('No coins', 'Sin monedas')}</b></span>
        <input type="range" min={least} max={most} step={10} value={cash} style={{ '--v': `${((cash - least) / Math.max(1, most - least)) * 100}%` }} onInput={e => set({ cash: Number(e.currentTarget.value) })} /></label>
      <Btn wide icon="hint" disabled={ask === null || ask === cash} onClick={() => set({ cash: ask! })}>{tr('What would be fair?', '¿Qué sería justo?')}</Btn>
      {some && ask === null && <p class="note">{tr(`${name} will not trade that, whatever you add.`, `${name} no cambia eso, pongas lo que pongas.`)}</p>}
    </Sheet>
  );
}
function Pages({ g }: G) {
  const page = g.page.value; if (!page || g.phase.value === 'over') return null;
  return page.k === 'mine' ? <Mine g={g} /> : page.k === 'place' ? <Place g={g} i={page.i} /> : <Trade g={g} page={page} />;
}

/* ---------- Rules ---------- */
const how = (): How => ({
  goal: tr('Sail around the harbor, buy streets and build on them. The richest sailor at the end wins.', 'Navega por el puerto, compra calles y edifica en ellas. Al final gana el marinero más rico.'),
  steps: [
    [tr('Roll and sail', 'Tira y navega'), tr('Your boat sails as many places as the two dice show. With a pair you roll again; three pairs in a row lead into the fog.', 'Tu bote avanza lo que marcan los dos dados. Con un par tiras otra vez; tres pares seguidos te llevan a la niebla.')],
    [tr('Buy it, or let them bid', 'Compra o subasta'), tr('A free street or ferry can be yours for its price. If you do not want it, everybody bids for it, you too.', 'Una calle o un barco libre puede ser tuyo por su precio. Si no lo quieres, todos ofrecen por él, tú también.')],
    [tr('Take rent', 'Cobra renta'), tr('Whoever stops at your place pays you. When you own all three streets of a color, the rent of empty streets doubles.', 'Quien para en tu lugar te paga. Si tienes las tres calles de un color, la renta de las vacías vale doble.')],
    [tr('Build', 'Edifica'), tr('With all three streets of a color you can build up to four floors on each, one after the other. Rents grow fast.', 'Con las tres calles de un color puedes edificar hasta cuatro pisos en cada una, por turnos. La renta sube rápido.')],
    [tr('Watch the light', 'Mira la luz'), tr('The lighthouse turns to another color every round. Rents there are doubled.', 'El faro gira cada ronda hacia otro color. Allí la renta vale doble.')],
    [tr('Trade', 'Negocia'), tr('Before you roll you can offer a friend places, coins, or both. Friends will ask you too.', 'Antes de tirar puedes ofrecer a un amigo lugares, monedas o ambos. Ellos también te ofrecerán.')],
    [tr('Short of coins?', '¿Te faltan monedas?'), tr('Sell floors, or close a place: you get half its price, but no rent until you open it again.', 'Vende pisos o cierra un lugar: recibes la mitad de su precio, pero no da renta hasta que lo abras.')],
  ],
  things: {
    title: tr('Special places', 'Lugares especiales'), rows: true,
    list: [
      ['harbor/start.webp', tr('Harbor Gate', 'Puerta del Puerto'), ABOUT.gate()], ['harbor/ferry.webp', tr('Ferries', 'Barcos'), tr(`Rent ${FERRY_RENT[1]} with one, ${FERRY_RENT[2]} with two and ${FERRY_RENT[3]} with all three.`, `Renta ${FERRY_RENT[1]} con uno, ${FERRY_RENT[2]} con dos y ${FERRY_RENT[3]} con los tres.`)],
      ['harbor/bottle.webp', tr('Bottle', 'Botella'), ABOUT.bottle()], ['harbor/fog.webp', tr('Fog', 'Niebla'), ABOUT.fog()], ['harbor/cove.webp', tr('Treasure Cove', 'Cala del Tesoro'), ABOUT.cove()], ['harbor/whirl.webp', tr('Whirlpool', 'Remolino'), ABOUT.whirl()],
    ],
  },
  tips: [
    tr('Buy a lot in the first rounds: places without an owner earn nothing.', 'Compra mucho en las primeras rondas: lo que no compras no te da nada.'),
    tr('You have two of a color? Trade for the third.', '¿Tienes dos de un color? Negocia por la tercera.'),
    tr('Keep some coins when there are tall towers ahead of you.', 'Guarda monedas cuando haya torres altas delante de ti.'),
  ],
});

export default duelGame(how, ctx => new Tycoon(ctx), g => ({
  line: <Sailors g={g} />,
  children: <Controls g={g} />,
  over: <><Float g={g} /><Pages g={g} /></>,
  options: (
    <>
      <div class="opts"><p class="opt-name">{tr('How many play?', '¿Cuántos juegan?')}</p><Segment label={tr('How many play?', '¿Cuántos juegan?')} value={g.players.value} options={[[2, tr('Two', 'Dos')], [3, tr('Three', 'Tres')], [4, tr('Four', 'Cuatro')]]} onChange={v => { g.players.value = v; }} /></div>
      <div class="opts"><p class="opt-name">{tr('How long?', '¿Cuánto dura?')}</p><Segment label={tr('How long?', '¿Cuánto dura?')} value={g.last.value} options={[[10, tr('10 rounds', '10 rondas')], [20, tr('20 rounds', '20 rondas')], [0, tr('To the end', 'Hasta el final')]]} onChange={v => { g.last.value = v; }} /></div>
    </>
  ),
}));

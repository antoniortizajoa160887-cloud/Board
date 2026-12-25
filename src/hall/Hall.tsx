import { useEffect, useRef, useState } from 'preact/hooks';
import { openGame, sheet, stage } from '../app';
import { music, sfx } from '../engine/audio';
import { announce, type Phrase } from '../kit/voice';
import { gameById, GAMES, ROOMS, type GameDef, type RoomKey } from '../games/registry';
import { num, tr, two } from '../lang';
import { claimQuest, giftReady, level, QUEST_CHIPS, quests, questsReady, questText, refillMinutes, refillReady, takeRefill } from '../state/progress';
import { chips, pref, profile, saved, setPref } from '../state/save';
import { Btn, ChipsPill, IconBtn } from '../ui/parts';
import { Icon } from '../ui/icons';
import { measure } from '../ui/layout';
import { toast } from '../app';
import { HallScene } from './scene';
import { Gift } from './Gift';

/** What Ollie says when he is greeted: one line after the other. */
const HELLOS: Phrase[] = ['hi/1', 'hi/2', 'hi/4', 'hi/3'];
let said = 0;

const TAB_ICON: Record<RoomKey, string> = { casino: 'chip', cards: 'cards', boards: 'crown', arcade: 'bolt' };

export function Hall() {
  void saved.value;
  const [room, setRoom] = useState<RoomKey>(() => pref<string>('room', 'casino') as RoomKey);
  const scene = useRef<HallScene | null>(null);
  const [lit, setLit] = useState(false);
  /** The list has been pushed up under the top bar, which then needs a solid ground. */
  const [down, setDown] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    const s = new HallScene(stage);
    scene.current = s;
    measure(true);
    s.focus(room, 0);
    let live = true;
    void s.build().then(() => { if (live) setLit(true); }).catch(console.error);
    music('hall');
    return () => { live = false; s.end(); };
  }, []);

  const pick = (r: RoomKey, scroll = false) => {
    if (r === 'casino' && (r === room || !said)) announce(HELLOS[said++ % HELLOS.length]);
    if (r === room) { scene.current?.greet(); return; }
    sfx('whoosh', { vol: 0.5 });
    setRoom(r);
    setPref('room', r);
    scene.current?.focus(r);
    const list = scroller.current, view = list?.firstElementChild as HTMLElement | undefined;
    if (scroll) list?.scrollTo({ top: 0, behavior: 'smooth' });
    // With the list pushed up, the new room starts at its first games again.
    else if (list && view && list.scrollTop > view.offsetHeight - 58) list.scrollTop = view.offsetHeight - 58;
    if (panel.current) panel.current.scrollTop = 0;
  };

  const info = ROOMS.find(r => r.id === room)!, games = GAMES.filter(g => g.room === room);
  const last = profile.last ? gameById(profile.last) : undefined;
  const swipe = useRef<{ x: number; y: number } | null>(null);
  return (
    <div class={`hall room-${room} ${lit ? 'lit' : ''} ${down ? 'down' : ''}`}>
      <header class="hall-top">
        <button type="button" class="medal-btn" onClick={() => { sfx('tap'); sheet.value = 'trophies'; }} aria-label={tr(`Level ${level.value.level}. Your trophies`, `Nivel ${level.value.level}. Tus trofeos`)}>
          <span class="medal"><b>{level.value.level}</b></span>
          <span class="bar"><i style={{ width: `${(100 * level.value.into) / level.value.size}%` }} /></span>
        </button>
        <span class="grow" />
        <ChipsPill onClick={() => { sheet.value = 'gift'; }} />
        <IconBtn icon="brush" label={tr('Cards and tables', 'Cartas y mesas')} onClick={() => { sheet.value = 'looks'; }} />
        <IconBtn icon="gear" label={tr('Settings', 'Ajustes')} onClick={() => { sheet.value = 'settings'; }} />
      </header>
      <i class="hall-edge up" data-edge="top" /><i class="hall-edge below" data-edge="bottom" /><i class="hall-edge side" data-edge="right" />
      <div class="hall-scroll" ref={scroller} onScroll={e => { const s = e.currentTarget, v = s.firstElementChild as HTMLElement; setDown(s.scrollTop > v.offsetHeight - 90); }}>
        {/* The 3D lagoon shows through here; a tap on a pavilion goes there. */}
        <div class="hall-view" onClick={e => {
          const r = scene.current?.ready ? scene.current.hit(e.clientX, e.clientY) : null;
          if (r) pick(r);
        }}
          onPointerDown={e => { swipe.current = { x: e.clientX, y: e.clientY }; }}
          onPointerUp={e => {
            const s = swipe.current;
            swipe.current = null;
            if (!s || Math.abs(e.clientX - s.x) < 50 || Math.abs(e.clientY - s.y) > 40) return;
            const i = ROOMS.findIndex(r => r.id === room), n = i + (e.clientX < s.x ? 1 : -1);
            if (ROOMS[n]) pick(ROOMS[n].id);
          }}>
          <h1 class="logo"><span>Lucky Lagoon</span></h1>
        </div>
        <main class="hall-panel" ref={panel}>
          <nav class="tabs" role="tablist" aria-label={tr('Rooms', 'Salas')}>
            {ROOMS.map(r => (
              <button type="button" role="tab" aria-selected={r.id === room} class={`tab t-${r.id} ${r.id === room ? 'on' : ''}`} key={r.id} onClick={() => pick(r.id)}>
                <Icon name={TAB_ICON[r.id]} size={24} /><span>{two(r.name)}</span>
              </button>
            ))}
          </nav>
          <div class="hall-body">
            <Today />
            <div class="room-head"><h2>{two(info.name)}</h2><p>{two(info.text)}</p></div>
            {last && last.room === room && <Resume def={last} />}
            <div class="posters">{games.map((g, i) => <Poster key={g.id} def={g} i={i} />)}</div>
            <p class="fine">{tr('Play chips only. They have no value and cannot be bought or cashed.', 'Solo fichas de juego. No tienen valor: no se compran ni se cambian.')}</p>
          </div>
        </main>
      </div>
      {sheet.value === 'gift' && <Gift />}
    </div>
  );
}

function Poster({ def, i }: { def: GameDef; i: number }) {
  const best = profile.best[def.id], fresh = !profile.seen.includes(def.id);
  return (
    <button type="button" class="poster" style={{ '--i': i }} onClick={() => void openGame(def.id)}>
      <img src={`art/posters/${def.id}.webp`} alt="" loading="lazy" draggable={false} />
      <span class="poster-text"><b>{two(def.name)}</b><small>{two(def.tag)}</small></span>
      {fresh ? <i class="tagged">{tr('New for you', 'Nuevo para ti')}</i> : best ? <i class="tagged best">{tr('Best', 'Récord')} {num(best)}</i> : null}
    </button>
  );
}

function Resume({ def }: { def: GameDef }) {
  return (
    <button type="button" class="resume" onClick={() => void openGame(def.id)}>
      <img src={`art/posters/${def.id}.webp`} alt="" /><span><small>{tr('Played last', 'Lo último que jugaste')}</small><b>{two(def.name)}</b></span><i><Icon name="play" /></i>
    </button>
  );
}

/** The daily wheel and the three quests, folded into one line until opened. */
function Today() {
  const [unfolded, setUnfolded] = useState(false);
  const list = quests(), ready = questsReady(), done = list.filter(q => q.done >= q.goal).length, gift = giftReady();
  const low = chips.value < 100;
  return (
    <section class="today">
      {low && (
        <div class="low"><img src="art/who/ollie-shrug.webp" alt="" /><span><b>{tr('Running low?', '¿Te quedas sin fichas?')}</b><small>{refillReady() ? tr('The house gives you a hand.', 'La casa te echa una mano.') : tr(`More free chips in ${refillMinutes()} min.`, `Más fichas gratis en ${refillMinutes()} min.`)}</small></span>
          <Btn kind="gold" size="small" disabled={!refillReady()} onClick={() => { const n = takeRefill(); if (n) { sfx('chips'); toast(`+${num(n)}`, 'good'); } }}>{tr('Take 1,000', 'Tomar 1,000')}</Btn></div>
      )}
      <div class="today-row">
        <button type="button" class={`gift-btn ${gift ? 'ready' : ''}`} onClick={() => { sfx('open'); sheet.value = 'gift'; }}>
          <Icon name="gift" size={26} /><span><b>{tr('Daily wheel', 'Rueda diaria')}</b><small>{gift ? tr('Spin it now', 'Gírala ahora') : tr('Back tomorrow', 'Vuelve mañana')}</small></span>
        </button>
        <button type="button" class={`quest-btn ${ready ? 'ready' : ''}`} aria-expanded={unfolded} onClick={() => { sfx('tap'); setUnfolded(!unfolded); }}>
          <Icon name="quest" size={26} /><span><b>{tr('Quests', 'Misiones')} {done}/3</b><small>{ready ? tr('Chips waiting', 'Fichas por recoger') : tr('New ones every day', 'Nuevas cada día')}</small></span>
        </button>
      </div>
      {unfolded && (
        <ul class="quests">{list.map(q => (
          <li key={q.id} class={q.claimed ? 'claimed' : ''}>
            <span><b>{questText(q)}</b><span class="bar"><i style={{ width: `${Math.min(100, (100 * q.done) / q.goal)}%` }} /></span></span>
            {q.claimed ? <i class="ok"><Icon name="check" /></i> : q.done >= q.goal
              ? <Btn kind="gold" size="small" sound="chips" onClick={() => { const n = claimQuest(q); if (n) toast(`+${num(n)}`, 'good'); }}>+{QUEST_CHIPS}</Btn>
              : <small>{num(q.done)} / {num(q.goal)}</small>}
          </li>
        ))}</ul>
      )}
    </section>
  );
}

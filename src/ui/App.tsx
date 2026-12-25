import { useEffect, useRef, useState } from 'preact/hooks';
import { backdrop, goHall, open, retry, sheet, toast, toasts } from '../app';
import { Hall } from '../hall/Hall';
import { roomLook, type RoomId } from '../engine/rooms';
import { art } from '../engine/assets';
import { sfx } from '../engine/audio';
import { announce } from '../kit/voice';
import { num, tr, two } from '../lang';
import { news, refillReady } from '../state/progress';
import { chips, pref, profile, setPref } from '../state/save';
import { askNotes, getUpdate, notes, part, stage, updateInfo } from '../state/update';
import { Icon } from './icons';
import { Btn, ChipsPill, Face, IconBtn } from './parts';
import { Sheets } from './Sheets';

export function App() {
  const o = open.value;
  return (
    <>
      {o ? <GameFrame key={o.def.id} /> : <Hall />}
      <Sheets />
      <Update />
      <News />
      <div class="toasts" aria-live="polite">{toasts.value.map(t => <div key={t.id} class={`toast ${t.kind}`}>{t.text}</div>)}</div>
    </>
  );
}

function GameFrame() {
  const o = open.value;
  if (!o) return null;
  const Hud = o.view?.Hud;
  return (
    <div class={`game room-${o.def.room} g-${o.def.id}`}>
      <header class="top" data-edge="top">
        <IconBtn icon="back" label={tr('Back to the hall', 'Volver a la sala')} onClick={() => { if (!o.view?.onBack?.()) goHall(); }} />
        <h1 class={two(o.def.name).length > 14 ? 'long' : ''}>{two(o.def.name)}</h1>
        <ChipsPill onClick={() => { if (refillReady()) sheet.value = 'refill'; else toast(tr(`You have ${num(chips.value)} chips.`, `Tienes ${num(chips.value)} fichas.`)); }} />
        <IconBtn icon="more" label={tr('Menu', 'Menú')} onClick={() => { sheet.value = 'menu'; }} />
      </header>
      {Hud && <Hud />}
      {!Hud && !o.failed && (
        <div class="opening"><img src={art(`posters/${o.def.id}.webp`)} alt="" /><div class="bar"><i style={{ width: `${Math.round(o.progress * 100)}%` }} /></div><p>{two(o.def.tag)}</p></div>
      )}
      {o.failed && (
        <div class="opening"><img src={art('who/ollie-shrug.webp')} alt="" class="shrug" /><p>{tr('The game could not be loaded. Check your connection and try again.', 'No se pudo cargar el juego. Revisa tu conexión y prueba otra vez.')}</p><Btn kind="gold" icon="again" onClick={retry}>{tr('Try again', 'Probar otra vez')}</Btn></div>
      )}
    </div>
  );
}

/** When the last news was read out: several at once need only one call. */
let told = 0;

/** Good news slides in at the top, one at a time. */
function News() {
  const first = news.value[0];
  useEffect(() => {
    if (!first) return;
    if ((first.icon === 'up' || first.icon === 'trophy') && Date.now() - told > 20_000) { told = Date.now(); announce(first.icon === 'up' ? 'g/level' : 'g/trophy'); }
    const t = setTimeout(() => { news.value = news.value.filter(n => n.id !== first.id); }, 3400);
    return () => clearTimeout(t);
  }, [first?.id]);
  if (!first) return null;
  return (
    <button type="button" class={`news ${open.value ? 'below' : ''}`} key={first.id} onClick={() => { news.value = news.value.slice(1); }}>
      <i><Icon name={first.icon} size={26} /></i><span><b>{first.title}</b><small>{first.text}</small></span>
    </button>
  );
}

/** Android: a newer version is downloaded and installed from here. */
function Update() {
  const [later, setLater] = useState(false);
  if (open.value || sheet.value) return null;
  if (!updateInfo.value || later) return <AskNotes />;
  const at = stage.value, loading = at === 'loading';
  const text = loading ? tr('You can play on while it loads.', 'Puedes seguir jugando mientras se descarga.')
    : at === 'ready' ? tr('Downloaded. Android installs it now.', 'Descargada. Android la instala ahora.')
      : at === 'failed' ? tr('The download stopped. Is the phone online?', 'La descarga se detuvo. ¿Hay conexión?')
        : tr('Your chips and progress stay.', 'Conservas tus fichas y tu progreso.');
  return (
    <div class="update" role="status">
      <Icon name="download" />
      <span><b>{loading ? tr(`New version: ${Math.round(100 * part.value)}%`, `Versión nueva: ${Math.round(100 * part.value)}%`) : tr('New version ready', 'Versión nueva lista')}</b>
        <small>{text}</small>{loading && <span class="bar"><i style={{ width: `${100 * part.value}%` }} /></span>}</span>
      {!loading && <Btn kind="gold" size="small" onClick={() => void getUpdate()}>{at === 'ready' ? tr('Install', 'Instalar') : at === 'failed' ? tr('Try again', 'Reintentar') : tr('Download', 'Descargar')}</Btn>}
      <IconBtn icon="close" label={tr('Later', 'Más tarde')} onClick={() => { setLater(true); sfx('back'); }} />
    </div>
  );
}

/** Android, once, after the first game: may Ollie send a note when there is a new version? */
function AskNotes() {
  const [done, setDone] = useState(() => pref<number>('notes.asked', 0) === 1);
  if (notes.value !== false || done || !Object.keys(profile.stats.played).length) return null;
  const answer = (yes: boolean) => { setPref('notes.asked', 1); setDone(true); if (yes) void askNotes(); };
  return (
    <div class="update ask" role="dialog" aria-label={tr('News about new versions', 'Avisos de versiones nuevas')}>
      <Face who="ollie" mood="wave" size={72} />
      <span><b>{tr('Shall I tell you when there is a new version?', '¿Te aviso cuando haya una versión nueva?')}</b><small>{tr('One short note, nothing else.', 'Un aviso corto y nada más.')}</small>
        <span class="row"><Btn kind="gold" size="small" onClick={() => answer(true)}>{tr('Yes, please', 'Sí, avísame')}</Btn><Btn size="small" onClick={() => answer(false)}>{tr('No, thanks', 'No, gracias')}</Btn></span></span>
    </div>
  );
}

/** The painting behind the 3D picture. The old one stays until the new one has loaded. */
export function Backdrop() {
  const want = backdrop.value;
  const [layers, setLayers] = useState<RoomId[]>([want]);
  const loaded = useRef(new Set<RoomId>());
  useEffect(() => {
    if (layers[layers.length - 1] === want) return;
    const show = () => { setLayers(l => [...l.slice(-1), want]); setTimeout(() => setLayers(l => (l[l.length - 1] === want ? [want] : l)), 700); };
    if (loaded.current.has(want)) { show(); return; }
    let live = true;
    const im = new Image();
    im.onload = im.onerror = () => { loaded.current.add(want); if (live) show(); };
    im.src = art(`rooms/${want}.webp`);
    return () => { live = false; };
  }, [want]);
  return (
    <>{layers.map(id => {
      const l = roomLook(id);
      return <div key={id} class={`painting p-${id}`} style={{ '--floor': l.floor, '--tall': l.tall }}><img src={art(`rooms/${id}.webp`)} alt="" draggable={false} /></div>;
    })}</>
  );
}

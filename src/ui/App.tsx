import { useEffect, useRef, useState } from 'preact/hooks';
import { backdrop, goHall, open, retry, sheet, toasts } from '../app';
import { Hall } from '../hall/Hall';
import { roomLook, type RoomId } from '../engine/rooms';
import { art } from '../engine/assets';
import { sfx } from '../engine/audio';
import { tr, two } from '../lang';
import { news } from '../state/progress';
import { downloading, getUpdate, updateInfo } from '../state/update';
import { Icon } from './icons';
import { Btn, ChipsPill, IconBtn } from './parts';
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
        <ChipsPill />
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

/** Good news slides in at the top, one at a time. */
function News() {
  const first = news.value[0];
  useEffect(() => {
    if (!first) return;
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

/** Android: a newer version can be downloaded from here. */
function Update() {
  const [later, setLater] = useState(false);
  if (!updateInfo.value || later || open.value) return null;
  return (
    <div class="update">
      <Icon name="download" /><span><b>{tr('New version ready', 'Versión nueva lista')}</b><small>{downloading.value ? tr('Downloading. Watch your notifications.', 'Descargando. Mira tus notificaciones.') : tr('Your chips and progress stay.', 'Conservas tus fichas y tu progreso.')}</small></span>
      <Btn kind="gold" size="small" disabled={downloading.value} onClick={() => void getUpdate('Lucky Lagoon')}>{tr('Update', 'Actualizar')}</Btn>
      <IconBtn icon="close" label={tr('Later', 'Más tarde')} onClick={() => { setLater(true); sfx('back'); }} />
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

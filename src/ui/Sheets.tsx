/** The windows that open from anywhere: instructions, settings, trophies, looks, the menu of a game. */
import { useState } from 'preact/hooks';
import { goHall, open, sheet, toast } from '../app';
import { applyVolumes, music, sfx } from '../engine/audio';
import { stage } from '../app';
import { art } from '../engine/assets';
import { clock } from '../engine/clock';
import type { How } from '../games/registry';
import { FELTS } from '../kit/table';
import { lang, num, setLang, tr, two } from '../lang';
import { level, takeRefill, titleAt, TROPHIES } from '../state/progress';
import { profile, resetProfile, save, saved } from '../state/save';
import { askNotes, checkForUpdate, notes, updateInfo } from '../state/update';
import { isNative, turnFreely } from '../platform';
import { Icon } from './icons';
import { Btn, Segment, Sheet, Slider, Toggle } from './parts';

const close = () => { sfx('back'); sheet.value = null; };

export function Sheets() {
  switch (sheet.value) {
    case 'how': return open.value?.module ? <HowSheet how={open.value.module.how()} name={two(open.value.def.name)} /> : null;
    case 'settings': return <SettingsSheet />;
    case 'menu': return <MenuSheet />;
    case 'trophies': return <TrophySheet />;
    case 'looks': return <LooksSheet />;
    case 'refill': return <RefillSheet />;
    default: return null;
  }
}

/** Out of chips in the middle of a game: the house gives some, as often as needed. */
function RefillSheet() {
  const take = () => { const n = takeRefill(); if (n) { sfx('chips'); toast(`+${num(n)}`, 'good'); } sheet.value = null; };
  return (
    <Sheet title={tr('Out of chips?', '¿Sin fichas?')} onClose={close} class="refill">
      <img src={art('who/ollie-wave.webp')} alt="" />
      <p>{tr(`The house helps out: ${num(1000)} chips for you, as often as you need them.`, `La casa te invita: ${num(1000)} fichas para ti, siempre que las necesites.`)}</p>
      <Btn kind="gold" size="big" wide sound={null} onClick={take}>{tr(`Take ${num(1000)} chips`, `Tomar ${num(1000)} fichas`)}</Btn>
    </Sheet>
  );
}

export function HowSheet({ how, name }: { how: How; name: string }) {
  return (
    <Sheet title={<><small>{tr('How to play', 'Cómo se juega')}</small>{name}</>} onClose={close} class="how" foot={<Btn kind="gold" wide onClick={close}>{tr("Let's play", '¡A jugar!')}</Btn>}>
      <p class="goal"><Icon name="flag" size={20} /><span>{how.goal}</span></p>
      <ol class="steps">{how.steps.map(([t, x]) => <li key={t}><b>{t}</b><span>{x}</span></li>)}</ol>
      {how.table && (
        <section class="pays"><h3>{how.table.title}</h3><dl>{how.table.rows.map(([a, b, pic]) => <div key={a}><dt class={b.includes('  ·  ') ? 'one' : ''}>{pic && <img src={`art/${pic}`} alt="" width={40} height={40} />}{a}</dt><dd>{b.includes('  ·  ') ? <span class="many">{b.split('  ·  ').map(x => <span key={x}>{x}</span>)}</span> : b}</dd></div>)}</dl></section>
      )}
      {how.things && (
        <section class={`things ${how.things.tall ? 'tall' : how.things.rows ? 'rows' : ''}`}><h3>{how.things.title}</h3><ul>{how.things.list.map(([pic, name, text]) => <li key={name}>{typeof pic === 'string' ? <img src={pic.startsWith('data:') ? pic : `art/${pic}`} alt="" /> : pic}<span><b>{name}</b>{text}</span></li>)}</ul></section>
      )}
      {how.tips && how.tips.length > 0 && (
        <section class="tips"><h3>{tr('Good to know', 'Bueno saberlo')}</h3><ul>{how.tips.map(t => <li key={t}>{t}</li>)}</ul></section>
      )}
    </Sheet>
  );
}

function MenuSheet() {
  void saved.value;
  const s = profile.settings, o = open.value;
  const flip = (k: 'sound' | 'music') => { s[k] = !s[k]; save(); applyVolumes(); };
  return (
    <Sheet title={o ? two(o.def.name) : 'Lucky Lagoon'} onClose={close} class="menu-sheet">
      <button type="button" class="line-item go" onClick={() => { sheet.value = 'how'; sfx('tap'); }}><Icon name="help" /><span><b>{tr('How to play', 'Cómo se juega')}</b></span><Icon name="next" size={18} /></button>
      {o?.view?.menu?.()}
      <Toggle label={tr('Sound', 'Sonido')} value={s.sound} onChange={() => flip('sound')} />
      <Toggle label={tr('Music', 'Música')} value={s.music} onChange={() => flip('music')} />
      <button type="button" class="line-item go" onClick={() => { sheet.value = 'settings'; sfx('tap'); }}><Icon name="gear" /><span><b>{tr('All settings', 'Todos los ajustes')}</b></span><Icon name="next" size={18} /></button>
      <Btn icon="house" wide onClick={() => goHall()}>{tr('Back to the hall', 'Volver a la sala')}</Btn>
    </Sheet>
  );
}

function SettingsSheet() {
  void saved.value;
  const s = profile.settings;
  const [sure, setSure] = useState(false);
  const [checking, setChecking] = useState('');
  const put = <K extends keyof typeof s>(k: K, v: (typeof s)[K]) => { s[k] = v; save(); applyVolumes(); clock.setSpeed(s.fast ? 1.8 : 1); };
  return (
    <Sheet title={tr('Settings', 'Ajustes')} onClose={close}>
      <div class="line-item"><span><b>{tr('Language', 'Idioma')}</b></span>
        <Segment value={lang.value} options={[['en', 'English'], ['es', 'Español']]} onChange={setLang} label={tr('Language', 'Idioma')} /></div>
      <h3>{tr('Sound', 'Sonido')}</h3>
      <Toggle label={tr('Sound effects', 'Efectos de sonido')} value={s.sound} onChange={v => put('sound', v)} />
      <Slider label={tr('Effects volume', 'Volumen de efectos')} value={s.sfxVolume} onChange={v => put('sfxVolume', v)} onDone={() => sfx('card')} />
      <Toggle label={tr('Music', 'Música')} value={s.music} onChange={v => put('music', v)} />
      <Slider label={tr('Music volume', 'Volumen de la música')} value={s.musicVolume} onChange={v => put('musicVolume', v)} />
      <Toggle label={tr("Ollie's voice", 'Voz de Ollie')} value={s.voice} onChange={v => put('voice', v)} />
      <h3>{tr('Play', 'Juego')}</h3>
      <Toggle label={tr('Fast animations', 'Animaciones rápidas')} value={s.fast} onChange={v => put('fast', v)} />
      <Toggle label={tr('Vibration', 'Vibración')} value={s.vibration} onChange={v => put('vibration', v)} />
      <Toggle label={tr('Simple graphics', 'Gráficos simples')} note={tr('For older phones: no shadows, less detail', 'Para teléfonos antiguos: sin sombras y con menos detalle')} value={s.lite} onChange={v => { put('lite', v); stage.setLite(v); }} />
      {isNative && <Toggle label={tr('Turn with the phone', 'Girar con el teléfono')} note={tr('Every game also works sideways', 'Todos los juegos funcionan también de lado')} value={s.turn} onChange={v => { put('turn', v); turnFreely(v); }} />}
      <h3>{tr('About', 'Acerca de')}</h3>
      <div class="line-item"><span><b>Lucky Lagoon {__APP_VERSION__}</b><small>{checking || (updateInfo.value ? tr('A new version is ready', 'Hay una versión nueva lista') : tr('Play chips only. They have no value and cannot be bought.', 'Solo fichas de juego. No tienen valor y no se compran.'))}</small></span>
        {isNative && <Btn size="small" onClick={async () => { setChecking(tr('Checking…', 'Buscando…')); setChecking((await checkForUpdate(true)) ? '' : tr('You have the newest version', 'Tienes la versión más nueva')); }}>{tr('Check for updates', 'Buscar actualización')}</Btn>}</div>
      {notes.value !== null && <div class="line-item"><span><b>{tr('News about new versions', 'Avisos de versiones nuevas')}</b><small>{notes.value ? tr('Ollie sends a note to this phone', 'Ollie manda un aviso a este teléfono') : tr('Ollie can send a note to this phone', 'Ollie puede mandar un aviso a este teléfono')}</small></span>
        {!notes.value && <Btn size="small" onClick={() => void askNotes(true)}>{tr('Turn on', 'Activar')}</Btn>}</div>}
      <div class="line-item"><span><b>{tr('Start over', 'Empezar de cero')}</b><small>{sure ? tr('This erases chips, levels and trophies. Are you sure?', 'Esto borra fichas, niveles y trofeos. ¿Seguro?') : tr('Chips, levels and trophies go back to the start', 'Fichas, niveles y trofeos vuelven al principio')}</small></span>
        <Btn size="small" kind={sure ? 'coral' : 'glass'} onClick={() => { if (!sure) { setSure(true); return; } resetProfile(); applyVolumes(); setSure(false); if (open.value) goHall(); close(); }}>{sure ? tr('Erase it all', 'Borrar todo') : tr('Start over', 'Empezar')}</Btn></div>
    </Sheet>
  );
}

function TrophySheet() {
  void saved.value;
  const got = new Set(profile.trophies), l = level.value;
  const plays = Object.values(profile.stats.played).reduce((a, b) => a + b, 0), wins = Object.values(profile.stats.won).reduce((a, b) => a + b, 0);
  const list = [...TROPHIES].sort((a, b) => Number(got.has(b.id)) - Number(got.has(a.id)));
  return (
    <Sheet title={tr('Your lagoon card', 'Tu carné de la laguna')} onClose={close} class="trophy-sheet">
      <div class="card-id">
        <div class="medal"><b>{l.level}</b></div>
        <div><h3>{two(titleAt(l.level))}</h3><div class="bar"><i style={{ width: `${(100 * l.into) / l.size}%` }} /></div><small>{num(l.into)} / {num(l.size)} {tr('to the next level', 'para el próximo nivel')}</small></div>
      </div>
      <dl class="facts">
        <div><dt>{tr('Games', 'Partidas')}</dt><dd>{num(plays)}</dd></div>
        <div><dt>{tr('Won', 'Ganadas')}</dt><dd>{num(wins)}</dd></div>
        <div><dt>{tr('Best win', 'Mejor premio')}</dt><dd>{num(profile.wallet.biggestWin)}</dd></div>
      </dl>
      <h3>{tr('Trophies', 'Trofeos')} <small>{got.size} / {TROPHIES.length}</small></h3>
      <ul class="trophies">{list.map(t => (
        <li key={t.id} class={got.has(t.id) ? 'got' : ''}><i><Icon name={got.has(t.id) ? t.icon : 'lock'} /></i><span><b>{two(t.name)}</b><small>{two(t.text)}</small></span></li>
      ))}</ul>
    </Sheet>
  );
}

export const BACKS: { id: string; name: readonly [string, string]; price: number }[] = [
  { id: 'otter', name: ['Otter', 'Nutria'], price: 0 },
  { id: 'palm', name: ['Palm night', 'Noche de palmas'], price: 3000 },
  { id: 'shell', name: ['Shell', 'Concha'], price: 6000 },
  { id: 'neon', name: ['Neon', 'Neón'], price: 12000 },
];
const FELT_PRICE = 2500;

function LooksSheet() {
  void saved.value;
  const k = profile.look, own = (id: string) => k.owned.includes(id);
  const take = (kind: 'back' | 'felt', id: string, price: number) => {
    if (!own(id)) {
      if (profile.wallet.chips < price) { sfx('no'); return; }
      profile.wallet.chips -= price;
      k.owned.push(id);
      sfx('win');
    } else sfx('card');
    k[kind] = id;
    save();
  };
  return (
    <Sheet title={tr('Cards and tables', 'Cartas y mesas')} onClose={close} class="looks">
      <h3>{tr('Card backs', 'Reversos')}</h3>
      <div class="look-row">{BACKS.map(b => (
        <button type="button" key={b.id} class={`look back-look ${k.back === b.id ? 'on' : ''}`} aria-pressed={k.back === b.id} onClick={() => take('back', b.id, b.price)}>
          <img src={`art/cards/back-${b.id}.webp`} alt="" /><b>{two(b.name)}</b><small>{own(b.id) ? (k.back === b.id ? tr('In use', 'En uso') : tr('Use', 'Usar')) : num(b.price)}</small>
        </button>
      ))}</div>
      <h3>{tr('Table cloth', 'Paño de la mesa')}</h3>
      <div class="look-row">
        <button type="button" class={`look ${k.felt === 'house' ? 'on' : ''}`} aria-pressed={k.felt === 'house'} onClick={() => take('felt', 'house', 0)}>
          <i style={{ background: `conic-gradient(${FELTS.slice(0, 4).map((f, i) => `${f.main} ${i * 90}deg ${i * 90 + 90}deg`).join(',')})` }} /><b>{tr('By room', 'Según la sala')}</b><small>{k.felt === 'house' ? tr('In use', 'En uso') : tr('Use', 'Usar')}</small>
        </button>
        {FELTS.map(f => (
          <button type="button" key={f.id} class={`look ${k.felt === f.id ? 'on' : ''}`} aria-pressed={k.felt === f.id} onClick={() => take('felt', f.id, FELT_PRICE)}>
            <i style={{ background: `radial-gradient(circle at 40% 35%, ${f.main}, ${f.deep})`, borderColor: f.line }} /><b>{two(f.name)}</b><small>{own(f.id) ? (k.felt === f.id ? tr('In use', 'En uso') : tr('Use', 'Usar')) : num(FELT_PRICE)}</small>
          </button>
        ))}
      </div>
      <p class="note">{tr('New looks are used from the next game you open.', 'El nuevo aspecto se usa en el próximo juego que abras.')}</p>
    </Sheet>
  );
}

/** Turning the music on or off outside the settings window. */
export const restartMusic = () => music(open.value ? open.value.def.music ?? open.value.def.room : 'hall');

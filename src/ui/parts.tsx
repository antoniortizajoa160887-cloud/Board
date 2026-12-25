/** The buttons, panels and switches every screen is made of. */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { sfx } from '../engine/audio';
import { chips } from '../state/save';
import { num, short, tr } from '../lang';
import { buzz } from '../platform';
import { chipLabel, chipUrl } from '../kit/chips';
import { Icon } from './icons';

export interface BtnProps {
  kind?: 'gold' | 'glass' | 'aqua' | 'coral' | 'violet' | 'plain';
  size?: 'small' | 'big';
  icon?: string;
  wide?: boolean;
  disabled?: boolean;
  label?: string;
  sound?: string | null;
  class?: string;
  onClick?: () => void;
  children?: ComponentChildren;
}

export function Btn({ kind = 'glass', size, icon, wide, disabled, label, sound = 'tap', class: cls = '', onClick, children }: BtnProps) {
  return (
    <button type="button" class={`btn ${kind} ${size ?? ''} ${wide ? 'wide' : ''} ${cls}`} disabled={disabled} aria-label={label} title={label}
      onClick={() => { if (sound) sfx(sound); buzz(); onClick?.(); }}>
      {icon && <Icon name={icon} size={size === 'small' ? 18 : 22} />}
      {children !== undefined && <span>{children}</span>}
    </button>
  );
}

export function IconBtn({ icon, label, onClick, dot, class: cls = '', disabled }: { icon: string; label: string; onClick: () => void; dot?: boolean | number; class?: string; disabled?: boolean }) {
  return (
    <button type="button" class={`icon-btn ${cls}`} aria-label={label} title={label} disabled={disabled} onClick={() => { sfx('tap'); buzz(); onClick(); }}>
      <Icon name={icon} />
      {dot ? <i class="dot">{typeof dot === 'number' ? dot : ''}</i> : null}
    </button>
  );
}

/** The player's chips. The number rolls to its new value. */
export function ChipsPill({ onClick }: { onClick?: () => void }) {
  const value = useRolling(chips.value);
  const last = useRef(chips.value);
  const [bump, setBump] = useState('');
  useEffect(() => {
    if (chips.value === last.current) return;
    setBump(chips.value > last.current ? 'more' : 'less');
    last.current = chips.value;
    const t = setTimeout(() => setBump(''), 500);
    return () => clearTimeout(t);
  }, [chips.value]);
  return (
    <button type="button" class={`chips-pill ${bump} ${chips.value < 100 ? 'low' : ''}`} id="chips" aria-label={`${num(chips.value)} ${tr('chips', 'fichas')}`} onClick={() => { sfx('tap'); onClick?.(); }}>
      <img src={chipUrl(100)} alt="" width={26} height={26} />
      <b>{short(value)}</b>
    </button>
  );
}

/** Counts from the old number to the new one in about half a second. */
export function useRolling(target: number, ms = 520): number {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const a = from.current;
    if (a === target) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / ms), v = a + (target - a) * (1 - (1 - k) ** 3);
      from.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(tick); else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); };
  }, [target]);
  return Math.round(shown);
}

/** The panel at the bottom that holds the buttons of a game. */
export function Dock({ children, class: cls = '' }: { children: ComponentChildren; class?: string }) {
  return <div class={`dock ${cls}`} data-edge="bottom"><div class="dock-in">{children}</div></div>;
}

export const Row = ({ children, class: cls = '' }: { children: ComponentChildren; class?: string }) => <div class={`row ${cls}`}>{children}</div>;

/** Choose one of a few. */
export function Segment<T extends string | number>({ value, options, onChange, label }: { value: T; options: [T, ComponentChildren][]; onChange: (v: T) => void; label?: string }) {
  return (
    <div class="segment" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button type="button" role="radio" aria-checked={v === value} class={v === value ? 'on' : ''} key={v} onClick={() => { if (v !== value) { sfx('tap'); onChange(v); } }}>{text}</button>
      ))}
    </div>
  );
}

export function Toggle({ value, onChange, label, note }: { value: boolean; onChange: (v: boolean) => void; label: string; note?: string }) {
  return (
    <button type="button" class="line-item" role="switch" aria-checked={value} onClick={() => { onChange(!value); sfx('tap'); }}>
      <span><b>{label}</b>{note && <small>{note}</small>}</span>
      <i class={`switch ${value ? 'on' : ''}`} />
    </button>
  );
}

export function Slider({ value, onChange, label, onDone }: { value: number; onChange: (v: number) => void; onDone?: () => void; label: string }) {
  return (
    <label class="line-item slide">
      <span><b>{label}</b></span>
      <input type="range" min={0} max={100} value={Math.round(value * 100)} style={{ '--v': `${Math.round(value * 100)}%` }}
        onInput={e => onChange(Number(e.currentTarget.value) / 100)} onChange={() => onDone?.()} />
    </label>
  );
}

export function Stepper({ value, min, max, step = 1, onChange, label, format = num }: { value: number; min: number; max: number; step?: number; onChange: (v: number) => void; label: string; format?: (n: number) => string }) {
  return (
    <div class="line-item">
      <span><b>{label}</b></span>
      <div class="stepper">
        <button type="button" aria-label={tr('Less', 'Menos')} disabled={value <= min} onClick={() => { sfx('tap'); onChange(Math.max(min, value - step)); }}><Icon name="minus" size={18} /></button>
        <b>{format(value)}</b>
        <button type="button" aria-label={tr('More', 'Más')} disabled={value >= max} onClick={() => { sfx('tap'); onChange(Math.min(max, value + step)); }}><Icon name="plus" size={18} /></button>
      </div>
    </div>
  );
}

/** A bet picked from a list of sizes, with − and +. */
export function BetStepper({ value, steps, onChange, disabled, title }: { value: number; steps: number[]; onChange: (v: number) => void; disabled?: boolean; title?: string }) {
  const i = Math.max(0, steps.findIndex(s => s >= value));
  const go = (d: number) => { const n = steps[Math.max(0, Math.min(steps.length - 1, i + d))]; if (n !== value) { sfx('chip'); onChange(n); } };
  return (
    <div class="bet-step">
      <button type="button" aria-label={tr('Lower the bet', 'Bajar la apuesta')} disabled={disabled || i <= 0} onClick={() => go(-1)}><Icon name="minus" /></button>
      <div><small>{title ?? tr('Bet', 'Apuesta')}</small><b>{num(value)}</b></div>
      <button type="button" aria-label={tr('Raise the bet', 'Subir la apuesta')} disabled={disabled || i >= steps.length - 1} onClick={() => go(1)}><Icon name="plus" /></button>
    </div>
  );
}

/**
 * The player's chips. With `add` a tap puts that chip on the bet at once; otherwise it picks the chip
 * that a tap on the table puts down.
 */
export function ChipTray({ value, options, onChange, onPick, add, each = 1, disabled }: { value?: number; options: number[]; onChange?: (v: number) => void; onPick?: (v: number) => void; add?: boolean; each?: number; disabled?: boolean }) {
  return (
    <div class={`chip-tray ${add ? 'adds' : ''}`} role={add ? 'group' : 'radiogroup'} aria-label={tr('Chip to bet with', 'Ficha para apostar')}>
      {options.map(v => (
        <button type="button" role={add ? undefined : 'radio'} aria-checked={add ? undefined : v === value} key={v} class={!add && v === value ? 'on' : ''} disabled={disabled || v * each > chips.value}
          aria-label={add ? tr(`Bet ${chipLabel(v)}`, `Apostar ${chipLabel(v)}`) : chipLabel(v)} onClick={() => { sfx('chip'); buzz(); if (add) onPick?.(v); else onChange?.(v); }}>
          <img src={chipUrl(v)} alt="" draggable={false} />
        </button>
      ))}
    </div>
  );
}

/** A window over the screen: from the bottom on phones, in the middle on computers. */
export function Sheet({ title, onClose, children, foot, class: cls = '' }: { title?: ComponentChildren; onClose?: () => void; children: ComponentChildren; foot?: ComponentChildren; class?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && onClose) { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('keydown', key, true); before?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <div class="scrim" onClick={e => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div class={`sheet ${cls}`} role="dialog" aria-modal="true" tabIndex={-1} ref={box}>
        {(title || onClose) && (
          <header>
            <h2>{title}</h2>
            {onClose && <IconBtn icon="close" label={tr('Close', 'Cerrar')} onClick={onClose} />}
          </header>
        )}
        <div class="sheet-body">{children}</div>
        {foot && <footer>{foot}</footer>}
      </div>
    </div>
  );
}

/** A picture of one of the five characters. */
export const Face = ({ who, mood = 'bust', size = 64 }: { who: string; mood?: 'bust' | 'glad' | 'hmm' | 'wave' | 'cheer' | 'shrug'; size?: number }) => (
  <img class="face" src={`art/who/${who}-${mood}.webp`} alt="" width={size} height={size} draggable={false} />
);

/** The end of a game: who won, what it brought, and what to do next. */
export function EndCard({ title, text, who, mood, lines, children, tone = 'good' }: { title: string; text?: string; who?: string; mood?: 'glad' | 'hmm' | 'cheer' | 'shrug' | 'wave' | 'bust'; lines?: [string, string][]; children: ComponentChildren; tone?: 'good' | 'bad' | 'even' }) {
  return (
    <div class="scrim end">
      <div class={`end-card ${tone}`} role="dialog" aria-modal="true">
        {who && <div class="end-face"><Face who={who} mood={mood} size={168} /></div>}
        <h2>{title}</h2>
        {text && <p>{text}</p>}
        {lines && <dl>{lines.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
        <div class="end-btns">{children}</div>
      </div>
    </div>
  );
}

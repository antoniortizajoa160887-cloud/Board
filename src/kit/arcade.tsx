/** What every arcade game shares: a steady clock, keys and thumb pads, points, hearts, a pause and the end of a game. */
import { effect, signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useRef } from 'preact/hooks';
import * as THREE from 'three';
import { sheet } from '../app';
import { sfx, type Track, music } from '../engine/audio';
import { announce } from './voice';
import type { Label } from '../engine/labels';
import { num, tr } from '../lang';
import { buzz } from '../platform';
import { addChips, profile } from '../state/save';
import type { Ctx, GameModule, How } from '../games/registry';
import { Btn, EndCard, IconBtn } from '../ui/parts';
import { Icon } from '../ui/icons';
import { ShoutBox, type Shout, type Tone } from './casino';

export type Press = 'left' | 'right' | 'up' | 'down' | 'a' | 'b' | 'c';

const KEYS: Record<string, Press> = {
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
  ' ': 'a', enter: 'a', k: 'a', x: 'b', j: 'b', shift: 'b', c: 'b', e: 'c', v: 'c', q: 'c',
};
/** The rules move in steps of this many seconds, however fast the screen is. */
export const TICK = 1 / 120;

export interface Finish { title: string; text: string; lines: [string, string][]; best: boolean; won: boolean }

export abstract class Arcade {
  /** ready = the start card shows, busy = something runs that the player only watches. */
  readonly phase = signal<'busy' | 'ready' | 'play' | 'pause' | 'over'>('busy');
  readonly score = signal(0);
  readonly best = signal(0);
  readonly level = signal(1);
  readonly lives = signal(3);
  readonly shout = signal<Shout | null>(null);
  readonly end = signal<Finish | null>(null);
  /** What is held down now, by a key or a thumb. */
  readonly held: Record<Press, boolean> = { left: false, right: false, up: false, down: false, a: false, b: false, c: false };
  protected round = 0;
  private due = 0;
  private count = 0;

  constructor(readonly ctx: Ctx, readonly id: string) {
    const { scope, input } = ctx;
    this.best.value = profile.best[id] ?? 0;
    scope.frame(ms => this.run(Math.min(ms, 100) / 1000));
    input.key(scope, (key, down) => this.typed(key.toLowerCase(), down));
    const hide = () => { if (document.hidden) this.pause(); }, away = () => this.pause();
    document.addEventListener('visibilitychange', hide); window.addEventListener('blur', away);
    scope.onEnd(() => { document.removeEventListener('visibilitychange', hide); window.removeEventListener('blur', away); });
    scope.onEnd(effect(() => { if (sheet.value) this.pause(); }));
  }

  /** Sets up a new game: the start of everything. */
  protected abstract fresh(): void;
  /** One step of the rules. */
  protected abstract step(dt: number): void;
  /** Moves the picture along, `dt` in seconds; also while something is only watched. */
  protected abstract show(dt: number): void;
  /** Chips for the game that just ended. */
  protected abstract chips(): number;
  /** A key or pad went down. */
  protected pressed(_p: Press) { /* games that care about it */ }
  protected released(_p: Press) { /* games that care about it */ }

  private run(dt: number) {
    if (this.phase.peek() === 'pause' || this.phase.peek() === 'over') return;
    if (this.phase.peek() === 'play') {
      this.due += dt;
      while (this.due >= TICK) { this.due -= TICK; this.step(TICK); if (this.phase.peek() !== 'play') { this.due = 0; break; } }
    }
    this.show(dt);
  }

  private typed(key: string, down: boolean): boolean {
    const phase = this.phase.peek();
    if (down && (key === 'p' || key === 'escape') && !sheet.peek()) { if (phase === 'play') { this.pause(); return true; } if (phase === 'pause') { this.resume(); return true; } }
    if (down && (key === 'enter' || key === ' ') && !sheet.peek()) {
      if (phase === 'ready') { this.go(); return true; }
      if (phase === 'pause') { this.resume(); return true; }
      if (phase === 'over') { this.onward(); return true; }
    }
    if (down && phase === 'play' && this.special(key)) return true;
    const p = KEYS[key];
    if (!p) return false;
    this.press(p, down);
    return phase === 'play' || phase === 'busy';
  }
  /** A game's own keys (lower case), asked before the general ones; true when used. */
  protected special(_key: string): boolean { return false; }
  /** Keys and pads both end up here. */
  press(p: Press, down: boolean) {
    if (this.held[p] === down) return;
    this.held[p] = down;
    if (this.phase.peek() !== 'play') return;
    if (down) this.pressed(p); else this.released(p);
  }
  /** The thumb stick: where it points (length 0 to 1). By itself it presses the nearest of four ways. */
  stick(x: number, y: number) {
    const far = Math.hypot(x, y), side = Math.abs(x) > Math.abs(y) * (this.held.left || this.held.right ? 0.8 : 1.25), to: Press | null = far < 0.3 ? null : side ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down';
    for (const p of ['left', 'right', 'up', 'down'] as const) if (p !== to && this.held[p]) this.press(p, false);
    if (to) this.press(to, true);
  }
  protected letGo() { for (const p of Object.keys(this.held) as Press[]) this.held[p] = false; }

  /** From the start card into the game. */
  go() {
    if (this.phase.peek() !== 'ready') return;
    announce('a/go');
    this.begin();
  }
  /** Starts to play at once; games that count in first do it on their own. */
  protected begin() { this.letGo(); this.due = 0; this.phase.value = 'play'; }
  pause() { if (this.phase.peek() !== 'play') return; this.letGo(); this.phase.value = 'pause'; }
  resume() { if (this.phase.peek() !== 'pause') return; this.letGo(); this.due = 0; this.phase.value = 'play'; }
  /** A new game from the beginning. */
  again() {
    this.round++; this.end.value = null; this.shout.value = null; this.score.value = 0; this.level.value = 1; this.lives.value = 3;
    this.letGo(); this.fresh(); this.phase.value = 'ready';
  }

  /** What Enter does on the last card. */
  protected onward() { this.again(); }

  protected say(text: string, tone: Tone = 'win', ms = 1100, sub?: string) {
    const mine = { text, sub, tone, at: this.ctx.stage.safe.y + this.ctx.stage.safe.h * 0.3 };
    this.shout.value = mine;
    this.ctx.scope.run(async () => { await this.ctx.scope.wait(ms); if (this.shout.peek() === mine) this.shout.value = null; });
  }
  /** Points, with a small number that rises from the place where they were made. */
  protected add(points: number, at?: THREE.Vector3, note = '') {
    this.score.value += points;
    if (at && this.count < 14) this.rise(at, note || `+${num(points)}`);
  }
  protected rise(at: THREE.Vector3, text: string, cls = '') {
    const { scope, labels } = this.ctx, l: Label = labels.add(scope, at.clone(), `points ${cls}`); l.set(text); this.count++;
    scope.run(async () => { try { await scope.wait(820); } finally { this.count--; l.remove(); } });
  }

  /** The game is over: chips for the points, the best score and the card with the numbers. */
  protected over(won: boolean, title: string, text: string, lines: [string, string][] = []) {
    const { ctx } = this, { scope, fx } = ctx, round = this.round, score = this.score.value, gain = Math.max(0, Math.round(this.chips()));
    this.phase.value = 'busy'; this.letGo();
    if (gain) addChips(gain);
    const before = profile.best[this.id] ?? 0;
    ctx.played({ won, gain, score });
    const best = score > before && score > 0;
    if (best) this.best.value = score;
    announce(best && before > 0 ? 'a/record' : won ? 'g/win' : 'a/over');
    if (won || (best && before > 0)) { sfx('bigwin'); fx.confetti(110); } else sfx('over');
    scope.run(async () => {
      await scope.wait(1500);
      if (round !== this.round) return;
      this.shout.value = null;
      this.end.value = { won, best, title, text, lines: [[tr('Points', 'Puntos'), num(score)], ...lines, [tr('Best', 'Récord'), num(Math.max(before, score))], [tr('Chips', 'Fichas'), `+${num(gain)}`]] };
      this.phase.value = 'over';
    });
  }
  /** Music for the wilder games. */
  protected tune(t: Track) { music(t); }
  protected thump(strong = false) { buzz(strong); }
}

// ---- around the picture -----------------------------------------------------------------------

export const Hearts = ({ n, of = 3 }: { n: number; of?: number }) => (
  <span class="hearts" role="img" aria-label={tr(`${n} hearts`, `${n} corazones`)}>
    {Array.from({ length: Math.max(of, n) }, (_, i) => <i key={i} class={i < n ? 'on' : ''}><Icon name="heart" size={18} /></i>)}
  </span>
);

/** The line under the title: something at the left, the points in the middle, something at the right. */
export function ScoreBar({ g, left, right, class: cls = '' }: { g: Arcade; left?: ComponentChildren; right?: ComponentChildren; class?: string }) {
  return (
    <div class={`arc-bar ${cls}`} data-edge="top">
      <div class="arc-side">{left}</div>
      <div class="arc-score"><b class={g.score.value >= 100000 ? 'long' : ''}>{num(g.score.value)}</b><small>{tr('Best', 'Récord')} {num(Math.max(g.best.value, g.score.value))}</small></div>
      <div class="arc-side far">{right}</div>
    </div>
  );
}
/** A small number with its name, for the ends of the score bar; `part` (0 to 1) shows how far the next one is. */
export const Count = ({ k, v, part }: { k: string; v: ComponentChildren; part?: number }) => <span class="arc-count"><small>{k}</small><b>{v}</b>{part !== undefined && <i><i style={{ width: `${Math.round(Math.min(1, part) * 100)}%` }} /></i>}</span>;

export interface Pad { press: Press; icon: string; label: string; look?: 'gold' | 'coral' | 'aqua'; off?: boolean; badge?: ComponentChildren; ring?: number }

/** Keeps a finger's messages coming when it slides off the pad. */
const hold = (el: HTMLElement, id: number) => { try { el.setPointerCapture(id); } catch { /* already lifted */ } };

/** Neighbours in one group share a finger: it can slide from one to the next. */
function PadGroup({ g, pads }: { g: Arcade; pads: Pad[] }) {
  const box = useRef<HTMLDivElement>(null), fingers = useRef(new Map<number, Press>());
  const find = (x: number) => {
    let best: Press | null = null, near = 1e9;
    box.current?.querySelectorAll<HTMLElement>('.pad').forEach(b => { const r = b.getBoundingClientRect(), d = Math.abs(x - r.left - r.width / 2); if (d < near) { near = d; best = b.dataset.press as Press; } });
    return best as Press | null;
  };
  const set = (id: number, p: Press | null) => {
    const map = fingers.current, old = map.get(id);
    if (old === p) return;
    if (p) map.set(id, p); else map.delete(id);
    if (old && ![...map.values()].includes(old)) g.press(old, false);
    if (p) g.press(p, true);
  };
  const stop = (e: PointerEvent) => { set(e.pointerId, null); };
  return (
    <div class="pad-group" ref={box}
      onPointerDown={e => { if (e.button > 0) return; e.preventDefault(); hold(box.current!, e.pointerId); buzz(); set(e.pointerId, find(e.clientX)); }}
      onPointerMove={e => { if (fingers.current.has(e.pointerId)) set(e.pointerId, find(e.clientX)); }}
      onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onContextMenu={e => e.preventDefault()}>
      {pads.map(p => (
        <button key={p.press} type="button" tabIndex={-1} class={`pad ${p.look ?? ''} ${p.off ? 'off' : ''} ${p.ring !== undefined ? 'ringed' : ''}`} style={p.ring !== undefined ? { '--ring': `${Math.round(p.ring * 100)}%` } : undefined} data-press={p.press} aria-label={p.label}>
          <Icon name={p.icon} size={30} />{p.badge !== undefined && <span class="pad-badge">{p.badge}</span>}
        </button>
      ))}
    </div>
  );
}
/** Round buttons for the thumbs, at the bottom corners. `keys` says the same for a keyboard. */
export function Pads({ g, groups, keys, stick, class: cls = '' }: { g: Arcade; groups: Pad[][]; keys?: [string, string][]; stick?: boolean; class?: string }) {
  return (
    <div class={`pads ${cls}`} data-edge="bottom">
      {stick && <Stick g={g} />}
      {groups.map((p, i) => <PadGroup key={i} g={g} pads={p} />)}
      {keys && <p class="keys">{keys.map(([k, v]) => <span key={k}><kbd>{k}</kbd> {v}</span>)}</p>}
    </div>
  );
}

/** Before a game: what to do, a choice or two, and the button that starts it. */
export function StartCard({ g, title, text, children }: { g: Arcade; title?: string; text?: string; children?: ComponentChildren }) {
  return (
    <div class="arc-card" role="dialog">
      {title && <h2>{title}</h2>}
      {text && <p>{text}</p>}
      {children}
      <Btn kind="gold" size="big" wide icon="play" onClick={() => g.go()}>{tr('Play', 'Jugar')}</Btn>
    </div>
  );
}

/** A thumb stick: a golden ball in a dish, for games that go every way. */
export function Stick({ g }: { g: Arcade }) {
  const ball = useRef<HTMLElement>(null), id = useRef(-1);
  const at = (e: PointerEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, m = r.width * 0.3, l = Math.hypot(x, y), k = l > m ? m / l : 1;
    if (ball.current) ball.current.style.transform = `translate(${x * k}px, ${y * k}px)`;
    g.stick((x * k) / m, (y * k) / m);
  };
  const off = (e: PointerEvent) => { if (e.pointerId !== id.current) return; id.current = -1; if (ball.current) ball.current.style.transform = ''; g.stick(0, 0); };
  return (
    <div class="stick" aria-hidden="true" onPointerDown={e => { if (id.current >= 0) return; e.preventDefault(); id.current = e.pointerId; hold(e.currentTarget as HTMLElement, e.pointerId); at(e); }} onPointerMove={e => { if (e.pointerId === id.current) at(e); }} onPointerUp={off} onPointerCancel={off}>
      <Icon name="up" size={18} /><Icon name="next" size={18} /><Icon name="down" size={18} /><Icon name="back" size={18} /><b ref={ball} />
    </div>
  );
}

export interface ArcadeParts {
  /** The line with the points. */
  bar: ComponentChildren;
  /** Thumb pads or a dock. */
  pads?: ComponentChildren;
  start?: { title?: string; text?: string; children?: ComponentChildren };
  /** Anything else on top. */
  over?: ComponentChildren;
  /** Games with levels bring their own first card (a map) and last card, and what the pause offers besides going on. */
  first?: ComponentChildren; last?: ComponentChildren; rest?: ComponentChildren;
  /** Who looks at the player from the last card. */
  who?: string;
}

export function ArcadeHud({ g, parts }: { g: Arcade; parts: ArcadeParts }) {
  const phase = g.phase.value, end = g.end.value;
  return (
    <>
      {phase === 'play' && <div class="arc-pause"><IconBtn icon="pause" label={tr('Pause', 'Pausa')} onClick={() => g.pause()} /></div>}
      {parts.bar}
      {parts.pads}
      <ShoutBox t={g} />
      {parts.over}
      {phase === 'ready' && (parts.first ?? <StartCard g={g} {...parts.start} />)}
      {phase === 'pause' && (
        <div class="scrim end">
          <div class="arc-card still" role="dialog" aria-modal="true">
            <h2>{tr('Paused', 'En pausa')}</h2>
            <Btn kind="gold" size="big" wide icon="play" onClick={() => g.resume()}>{tr('Go on', 'Seguir')}</Btn>
            {parts.rest ?? <Btn kind="glass" wide icon="again" onClick={() => g.again()}>{tr('Start again', 'Empezar de nuevo')}</Btn>}
          </div>
        </div>
      )}
      {phase === 'over' && parts.last}
      {phase === 'over' && !parts.last && end && (
        <EndCard title={end.best ? tr('New record!', '¡Nuevo récord!') : end.title} text={end.text} who={parts.who ?? 'zip'} mood={end.won || end.best ? 'cheer' : 'glad'} lines={end.lines} tone={end.won || end.best ? 'good' : 'even'}>
          <Btn kind="gold" size="big" wide icon="again" onClick={() => g.again()}>{tr('Play again', 'Jugar otra vez')}</Btn>
          <Btn kind="glass" wide icon="back" onClick={() => g.ctx.exit()}>{tr('Back to the hall', 'Volver a la sala')}</Btn>
        </EndCard>
      )}
    </>
  );
}

/** A whole game module out of its rules text, the game and what stands around it. */
export function arcadeGame<T extends Arcade & { open(): Promise<void> }>(how: () => How, make: (ctx: Ctx) => T, parts: (g: T) => ArcadeParts): GameModule {
  return {
    how,
    async open(ctx) {
      const g = make(ctx);
      await g.open();
      g.phase.value = 'ready';
      return {
        Hud: () => <ArcadeHud g={g} parts={parts(g)} />,
        menu: () => <Btn kind="glass" wide icon="again" onClick={() => { sheet.value = null; g.again(); }}>{tr('Start again', 'Empezar de nuevo')}</Btn>,
        onBack: () => { if (g.phase.peek() !== 'play') return false; g.pause(); return true; },
        test: g,
      };
    },
  };
}

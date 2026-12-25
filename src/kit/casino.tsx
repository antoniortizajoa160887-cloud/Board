/** What the casino tables share: betting with a chosen chip, the round, the announcement and the paying. */
import type { ComponentChildren } from 'preact';
import { signal, type Signal } from '@preact/signals';
import { sfx } from '../engine/audio';
import type { Ctx } from '../games/registry';
import { lang, num, tr } from '../lang';
import { makeRng } from '../rules/rng';
import { chips, pref, setPref } from '../state/save';
import { Btn, ChipTray, Dock, IconBtn, Row } from '../ui/parts';
import type { Bets } from './bets';
import type { Host } from './host';
import type { Phrase } from './voice';

export type Tone = 'big' | 'win' | 'push' | 'lose';
/** `at` writes it as one slim line at this height of the screen, where big words would hide the cards. */
export interface Shout { text: string; sub?: string; tone?: Tone; /** Height on the screen for a slim one-line banner, and the strip it is centred in. */ at?: number; x?: number; w?: number }

/** What a round did to one bet: a profit, 0 when the bet comes back, null when it is lost, undefined when it stays, `pays` when it wins and stays. */
export type Fate = number | null | undefined | { pays: number };

export const TRAY = [5, 25, 100, 500, 1000, 5000];
const sum = (m: ReadonlyMap<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);

export abstract class Casino {
  /** 'bet' while the player may place chips, 'busy' while something runs; games add their own. */
  readonly phase = signal<string>('busy');
  readonly shout = signal<Shout | null>(null);
  /** The chip that a tap on the table puts down. */
  readonly chip: Signal<number>;
  /** The bets of the round before. */
  readonly last = signal<ReadonlyMap<string, number>>(new Map());
  readonly rng = makeRng((Math.random() * 2 ** 32) >>> 0);
  bets!: Bets;
  host!: Host;
  /** The bet under the finger. */
  readonly aim = signal<string | null>(null);
  private glow: (id: string | null) => void = () => {};

  constructor(readonly ctx: Ctx, private readonly key: string) { this.chip = signal<number>(pref<number>(`${key}.chip`, 25)); }

  /** Once the table stands: a tap hurries what is going on, and the print follows the language. */
  protected live(reprint?: () => void) {
    const { ctx } = this;
    let was = lang.peek();
    ctx.scope.onEnd(lang.subscribe(l => { if (l !== was) { was = l; reprint?.(); ctx.stage.dirty(); } }));
    ctx.input.onAny = () => { if (this.phase.peek() === 'busy') ctx.scope.hurry(); };
  }

  /**
   * Betting right on the cloth: press to see where the chip goes, slide to change it, let go to put it down.
   * `find` says which bet lies at a place, `glow` shows it.
   */
  protected touch(find: (x: number, z: number, how: 'tap' | 'slide' | 'mouse') => string | null, glow: (id: string | null) => void) {
    const { input, stage, scope } = this.ctx;
    this.glow = glow;
    const point = (x: number, y: number, how: 'tap' | 'slide' | 'mouse') => {
      if (this.phase.peek() !== 'bet') return;
      const p = stage.onPlane(x, y);
      this.show(p ? find(p.x, p.z, how) : null);
    };
    input.raw(scope, {
      down: t => point(t.x, t.y, 'tap'),
      move: t => { if (Math.hypot(t.dx, t.dy) > 6) point(t.x, t.y, 'slide'); },
      up: () => {
        const id = this.aim.peek();
        if (id) this.put(id);
        scope.run(async () => { await scope.wait(260); if (this.aim.peek() === id) this.show(null); });
      },
      hover: at => { if (at) point(at.x, at.y, 'mouse'); else this.show(null); },
    });
  }
  show(id: string | null) {
    if (id === this.aim.peek()) return;
    this.aim.value = id;
    this.glow(id);
    this.ctx.stage.dirty();
  }

  pickChip(v: number) { this.chip.value = v; setPref(`${this.key}.chip`, v); }
  /** Puts the chosen chip on a bet. */
  put(id: string): boolean { return this.phase.peek() === 'bet' && this.bets.add(id, this.chip.peek()); }
  undo() { if (this.phase.peek() === 'bet') this.bets.undo(); }
  clear() { if (this.phase.peek() === 'bet') this.bets.clear(); }
  repeat() {
    if (this.phase.peek() !== 'bet') return;
    if (!this.bets.again(this.last.peek())) { sfx('no'); this.ctx.toast(tr('Not enough chips for the same bets.', 'No te alcanzan las fichas para repetir.'), 'bad'); }
  }
  get lastTotal() { return sum(this.last.value); }

  /** Closes the betting and plays one round. */
  start() {
    if (this.phase.peek() !== 'bet' || !this.bets.total.peek()) return;
    this.remember();
    this.bets.lock();
    this.phase.value = 'busy';
    this.shout.value = null;
    this.show(null);
    this.ctx.scope.run(async () => {
      await this.round();
      this.bets.unlock();
      this.phase.value = 'bet';
    });
  }

  /** Keeps the bets for "Same bets". */
  protected remember() { this.last.value = this.bets.copy(); }

  protected abstract round(): Promise<void>;

  /** Works out what every bet did. The numbers are known at once; `run` moves the chips. */
  protected tally(fate: (id: string, amount: number) => Fate) {
    const back: [id: string, profit: number][] = [], lost: string[] = [], stay = new Set<string>();
    let paid = 0, gone = 0;
    for (const id of this.bets.ids()) {
      const amount = this.bets.get(id), f = fate(id, amount);
      if (f === undefined) continue;
      if (f === null) { lost.push(id); gone += amount; continue; }
      const profit = typeof f === 'object' ? f.pays : f;
      if (typeof f === 'object') stay.add(id);
      back.push([id, profit]); paid += profit;
    }
    back.sort((a, b) => a[1] - b[1]);
    return {
      paid, gone, net: paid - gone, wins: back.filter(b => b[1] > 0), back, lost,
      run: async () => {
        await Promise.all(lost.map((id, i) => this.bets.lose(id, i * 40, i > 3)));
        await Promise.all(back.map(([id, p], i) => (stay.has(id) ? this.bets.pay(id, p, i * 240) : this.bets.win(id, p, i * 240))));
      },
    };
  }

  /** The height of a slim result line, for tables where big words would cover the cards. */
  protected get shoutAt(): number | undefined { return undefined; }

  /** Big words over the table, with the sound, the party and the dealer's reaction that go with them. */
  protected cheer(tone: Tone, text: string, sub = '', ...lines: (Phrase | null)[]) {
    this.shout.value = { text, sub, tone, at: this.shoutAt };
    sfx(tone === 'big' ? 'bigwin' : tone);
    if (tone === 'big') { this.ctx.fx.confetti(90); this.host.play('victory'); } else if (tone === 'win') this.host.play('cheer');
    for (const id of lines) this.host.andThen(id);
  }
}

export function ShoutBox({ t }: { t: { shout: Signal<Shout | null> } }) {
  const s = t.shout.value;
  const at = s && s.at !== undefined ? { top: `${s.at}px`, ...(s.w ? { left: `${s.x ?? 0}px`, width: `${s.w}px`, minWidth: 0, translate: '0 -50%', paddingInline: '4px' } : {}) } : undefined;
  return s && <div class={`shout ${s.tone ?? ''} ${s.at === undefined ? '' : 'slim'}`} style={at} key={s.text + (s.sub ?? '')}><b>{s.text}</b>{s.sub && <small>{s.sub}</small>}</div>;
}

export interface BetDockProps {
  t: Casino;
  /** The word on the main button: Spin, Deal, Roll. */
  go: string;
  options?: number[];
  /** What to say while nothing is bet yet. */
  hint?: ComponentChildren;
  /** Above the chips: choices of the game. */
  children?: ComponentChildren;
  /** Shown while the round runs. */
  busy?: ComponentChildren;
}

/** Chips to choose from, and the buttons under them. */
export function BetDock({ t, go, options = TRAY, hint, children, busy }: BetDockProps) {
  const total = t.bets.total.value, last = t.lastTotal;
  if (t.phase.value === 'busy') return <Dock><p class="hint-line">{busy ?? tr('Tap to go faster', 'Toca para ir más rápido')}</p></Dock>;
  return (
    <Dock>
      {children}
      {!total && hint && <p class="hint-line">{hint}</p>}
      <ChipTray value={t.chip.value} options={options} onChange={v => t.pickChip(v)} />
      <Row>
        <IconBtn icon="undo" label={tr('Take the last chip back', 'Quitar la última ficha')} disabled={!t.bets.canUndo} onClick={() => t.undo()} />
        <IconBtn icon="close" label={tr('Take all bets back', 'Retirar todas las apuestas')} disabled={!total} onClick={() => t.clear()} />
        {total || !last
          ? <Btn kind="gold" size="big" disabled={!total} onClick={() => t.start()}>{total ? `${go} · ${num(total)}` : tr('Place a bet', 'Haz tu apuesta')}</Btn>
          : <Btn kind="aqua" size="big" icon="again" disabled={last > chips.value} onClick={() => t.repeat()}>{tr('Same bets', 'Repetir')} · {num(last)}</Btn>}
      </Row>
    </Dock>
  );
}

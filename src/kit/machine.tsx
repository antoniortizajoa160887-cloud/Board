/** What the machines share: the bet, the big round button, spins that run by themselves, and the party for a win. */
import { signal, type Signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import * as THREE from 'three';
import type { CharacterId } from '../engine/assets';
import { sfx } from '../engine/audio';
import { announce } from './voice';
import type { Spot } from '../engine/fx';
import type { Ctx } from '../games/registry';
import { lang, num, tr } from '../lang';
import { buzz } from '../platform';
import { makeRng } from '../rules/rng';
import { JACKPOT_SEED, JACKPOT_SHARE } from '../rules/slots';
import { addChips, jackpot, pref, profile, save, setPref } from '../state/save';
import { BetStepper, Btn, Dock, Face } from '../ui/parts';
import { Icon } from '../ui/icons';
import { tooFew } from './bets';
import { Cabinet, type CabinetId } from './cabinet';
import { Host } from './host';

/** A win of this many bets is a big one, a huge one, one to remember. */
const BIG = [10, 30, 100];
const titles = () => [tr('Big win!', '¡Gran premio!'), tr('Huge win!', '¡Premio enorme!'), tr('Lagoon win!', '¡Premio laguna!'), tr('Jackpot!', '¡Jackpot!')];

export abstract class Machine {
  /** 'bet' waits for the player, 'busy' while the machine runs; games add their own. */
  readonly phase = signal<string>('busy');
  readonly bet: Signal<number>;
  /** Spins that still run by themselves. */
  readonly auto = signal(0);
  /** A jackpot won in this round, until it is counted. */
  protected readonly pot = signal<number | null>(null);
  /** What the last spin won, counting up. */
  readonly won = signal(0);
  /** A line over the buttons instead of the win. */
  readonly note = signal('');
  readonly party = signal<{ level: number; amount: number } | null>(null);
  readonly rng = makeRng((Math.random() * 2 ** 32) >>> 0);
  /** True where there is room for company beside the machine. */
  readonly wide = signal(false);
  cabinet!: Cabinet;
  friend: Host | null = null;
  /** How much below the window must stay in view on small screens. */
  protected under = 0.42;
  /** Chips that are the player's but still on their way: safe when the game is left now. */
  private owed = 0;

  constructor(readonly ctx: Ctx, readonly key: string, readonly steps: number[], first: number, readonly who: CharacterId) {
    const kept = pref<number>(`${key}.bet`, first);
    this.bet = signal<number>(steps.includes(kept) ? kept : first);
    ctx.scope.onEnd(() => { if (this.owed) { profile.wallet.chips += this.owed; profile.prefs.table = 0; save(); } });
  }

  /** Puts the machine in the room. On a wide screen others stand beside it, and a character watches. */
  protected async stand(kind: CabinetId, beside: [CabinetId, CabinetId], load: Promise<unknown>[] = []) {
    const { ctx } = this, { stage, scope } = ctx;
    this.cabinet = await Cabinet.make(ctx, kind);
    ctx.root.add(this.cabinet);
    let company: Promise<void> | null = null;
    const look = (ms = 0) => {
      const { safe } = stage, c = this.cabinet, w = c.window, room = safe.h / safe.w;
      this.wide.value = room < 0.9 && safe.h > 460;
      // Where there is no room for all of it, the feet stay below the edge.
      const whole = this.wide.peek() || (safe.h > 520 && room > 1.56), low = whole ? 0 : w.y - w.h / 2 - this.under, high = whole ? c.h : w.y + w.h / 2 + (c.sign ? 0.95 : 0.3), half = this.wide.peek() ? c.w / 2 : c.w * 0.462;
      stage.view({ pitch: 3, fov: 24, see: [[-half, low, 0], [half, low, 0], [-half, high, 0], [half, high, 0]], align: whole && !this.wide.peek() ? 0.6 : 0, pad: this.wide.peek() ? 0.012 : 0 }, ms);
      if (this.wide.peek()) company ??= this.company(beside);
      return company;
    };
    scope.onEnd(stage.onResize(() => look()));
    await Promise.all([look(), ...load]);
    ctx.input.onAny = () => { if (this.phase.peek() === 'busy') scope.hurry(); };
    ctx.input.key(scope, (key, down) => { if (key !== ' ' && key !== 'Enter') return false; if (down) this.press(); return true; });
  }

  private async company(beside: [CabinetId, CabinetId]) {
    const { ctx } = this;
    const [a, b, friend] = await Promise.all([Cabinet.make(ctx, beside[0], true), Cabinet.make(ctx, beside[1], true), Host.seat(ctx, this.who, { x: 3.05, z: 0.55, turn: -14, size: 3.9, sink: 0, lean: 0, bubble: [-0.2, 4.3] })]);
    a.position.set(-4.35, 0, -0.5); a.rotation.y = 0.16;
    b.position.set(5.35, 0, -0.9); b.rotation.y = -0.16;
    ctx.root.add(a, b);
    this.friend = friend;
  }

  /** From the middle of the machine's window to places in the scene. */
  at(x: number, y: number, z = 0): THREE.Vector3 { const w = this.cabinet.window; return this.cabinet.localToWorld(new THREE.Vector3(w.x + x, w.y + y, z)); }
  onScreen(x: number, y: number): Spot { return this.ctx.stage.project(this.at(x, y)); }

  setBet(v: number) { if (this.phase.peek() !== 'bet') return; this.bet.value = v; setPref(`${this.key}.bet`, v); this.changed(); }
  protected changed() {}

  /** The big button: starts a spin, or hurries the one that runs. */
  press() { if (this.phase.peek() === 'busy') this.ctx.scope.hurry(); else this.start(); }
  toggleAuto() {
    if (this.auto.peek()) { this.auto.value = 0; return; }
    this.auto.value = 10;
    if (this.phase.peek() !== 'busy') this.start();
  }

  start() {
    const { scope } = this.ctx, bet = this.bet.peek();
    if (this.phase.peek() === 'busy') return;
    if (!addChips(-bet)) { this.auto.value = 0; tooFew(this.ctx); return; }
    this.phase.value = 'busy';
    this.won.value = 0;
    this.note.value = '';
    if (this.auto.peek()) this.auto.value--;
    scope.run(async () => {
      const next = await this.round(bet);
      this.cabinet.lamps = 'idle';
      this.phase.value = next ?? 'bet';
      if (!this.auto.peek()) return;
      await scope.wait(profile.settings.fast ? 260 : 620);
      // "Stop" may have been pressed in this short pause.
      if (this.auto.peek()) this.start();
    });
  }

  /** Plays one paid spin with all that follows; returns the phase to wait in when it is not 'bet'. */
  protected abstract round(bet: number): Promise<string | void>;

  /** Remembers chips that are won but not yet counted. */
  protected owe(n: number) { this.owed = n; setPref('table', n); }

  /** Counts a win up, sends the coins to the player's pile and throws a party when it was a big one. */
  protected async pay(amount: number, bet: number, level = BIG.filter(x => amount >= x * bet).length) {
    const { scope, fx, stage } = this.ctx;
    this.ctx.played({ won: amount > bet, gain: Math.max(0, amount - bet), xp: amount > bet ? 6 : 2 });
    if (amount <= 0) return;
    this.owed = 0;
    profile.prefs.table = 0;
    addChips(amount);
    const from = this.onScreen(0, 0), pill = document.getElementById('chips')?.getBoundingClientRect(), to = pill ? { x: pill.x + 20, y: pill.y + pill.height / 2 } : { x: stage.width - 60, y: 30 };
    this.cabinet.lamps = level ? 'jackpot' : 'win';
    if (!level) {
      sfx(amount > bet * 2 ? 'win' : 'coins', { vol: 0.8 });
      const n = Math.min(14, 3 + Math.round((amount / bet) * 1.5));
      fx.coins(from, to, n, () => sfx('coin', { vol: 0.32 }));
      if (amount >= bet * 3) this.friend?.play('cheer');
      await scope.tween(Math.min(900, 340 + (amount / bet) * 90), k => { this.won.value = Math.round(amount * k); });
      return;
    }
    this.auto.value = 0;
    sfx(level > 3 ? 'jackpot' : 'bigwin');
    if (level > 1 && this.pot.peek() === null) announce('g/big');
    buzz(true);
    this.friend?.play('victory');
    fx.confetti(60 + level * 40);
    this.party.value = { level, amount: 0 };
    stage.shake(0.04 * level, 500);
    for (let i = 0; i < 2 + level * 2; i++) scope.run(async () => { await scope.wait(200 + i * 330); fx.coins({ x: from.x + (Math.random() - 0.5) * 160, y: from.y + 60 }, to, 9, () => sfx('coin', { vol: 0.3 })); });
    await scope.tween(1300 + level * 500, k => { const v = Math.round(amount * k); this.party.value = { level, amount: v }; this.won.value = v; });
    await scope.wait(1300 + level * 250);
    this.party.value = null;
    this.pot.value = null;
  }

  /** A part of every bet goes into the jackpot that Lagoon Nights and Anchor Sevens share. */
  protected feedJackpot(bet: number) { profile.wallet.jackpot = Math.round((profile.wallet.jackpot + bet * JACKPOT_SHARE) * 100) / 100; save(); }
  /** The jackpot belongs to the player at once, but the sign keeps the old number until the reels have told. */
  protected takeJackpot() { const n = Math.round(profile.wallet.jackpot); this.pot.value = n; profile.wallet.jackpot = JACKPOT_SEED; save(); return n; }
  protected get sum() { return num(Math.floor(this.pot.peek() ?? jackpot.peek())); }
  /** The reels stand: the lamps, the voice and the trophy. */
  protected cheerJackpot() { this.cabinet.lamps = 'jackpot'; announce('g/jackpot'); this.ctx.feat('jackpot'); }

  /** Calls `fn` now and whenever the language changes. */
  protected words(fn: () => void) { this.ctx.scope.onEnd(lang.subscribe(() => { fn(); this.ctx.stage.dirty(); })); }
}

/** What the big-win screen needs to know. A game may give it a title of its own. */
export interface PartyHost { party: Signal<{ level: number; amount: number; title?: string } | null>; wide: Signal<boolean>; who: CharacterId }

export function Party({ m }: { m: PartyHost }) {
  const p = m.party.value;
  return p && (
    <div class={`party l${p.level}`}>
      <i class="rays" />
      {!m.wide.value && <Face who={m.who} mood="cheer" size={190} />}
      <b>{p.title ?? titles()[p.level - 1]}</b>
      {p.amount > 0 && <strong>{num(p.amount)}</strong>}
    </div>
  );
}

/** Bet, big button, automatic spins; `children` go above them. A game may give the big button other words and put something else at its side. */
export function SpinDock({ m, children, hint, go, side, still, class: cls = '' }: { m: Machine; children?: ComponentChildren; hint?: string; go?: [icon: string, word: string]; side?: ComponentChildren; /** The big button has nothing to do now. */ still?: boolean; class?: string }) {
  const busy = m.phase.value === 'busy', auto = m.auto.value, won = m.won.value, [icon, word] = busy ? ['bolt', tr('Faster', 'Rápido')] : go ?? ['again', tr('Spin', 'Girar')];
  return (
    <Dock class={`spin-dock ${cls}`}>
      {children}
      <p class="win-line" aria-live="polite">{m.note.value || (won > 0 ? <>{tr('Win', 'Premio')} <b>{num(won)}</b></> : busy ? tr('Good luck!', '¡Suerte!') : hint ?? tr('Tap the button to spin', 'Toca el botón para girar'))}</p>
      <div class="play-row">
        <BetStepper value={m.bet.value} steps={m.steps} disabled={m.phase.value !== 'bet'} title={tr('Total bet', 'Apuesta total')} onChange={v => m.setBet(v)} />
        <button type="button" class={`spin-btn ${busy ? 'busy' : ''} ${still ? 'still' : ''}`} onClick={() => { buzz(); m.press(); }}><Icon name={icon} size={36} /><span>{word}</span></button>
        {side ?? <Btn kind={auto ? 'coral' : 'glass'} label={auto ? tr('Stop the automatic spins', 'Parar los giros automáticos') : tr('Ten automatic spins', 'Diez giros automáticos')} onClick={() => m.toggleAuto()}>{auto ? <>{tr('Stop', 'Parar')} · {auto}</> : <>Auto ×10</>}</Btn>}
      </div>
    </Dock>
  );
}

/** Games for two: a friend across the board, whose turn it is, and how a game starts and ends. */
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { type CharacterId } from '../engine/assets';
import { sfx } from '../engine/audio';
import { announceEnd } from './voice';
import type { Ctx, GameModule, How } from '../games/registry';
import { num, tr, two, type Two } from '../lang';
import { makeRng } from '../rules/rng';
import { addChips, pref, setPref } from '../state/save';
import { Btn, EndCard, Face, IconBtn, Sheet } from '../ui/parts';
import { ShoutBox, type Shout, type Tone } from './casino';
import { Host, type Seat } from './host';
import { RivalPick, type Rival } from './rivals';

export interface Foe extends Rival { level: 1 | 2 | 3; pay: number; hello: Two }
export type FoeId = 'coral' | 'ollie' | 'pip';

/** Three friends from easy to strong. The notes say how each of them plays this game. */
export const foes = (pay: [number, number, number], coral: Two, ollie: Two, pip: Two): Record<FoeId, Foe> => ({
  coral: { who: 'coral', name: ['Coral', 'Coral'], level: 1, pay: pay[0], note: coral, hello: ['Be nice to me, darling!', '¡Sé bueno conmigo, cariño!'] },
  ollie: { who: 'ollie', name: ['Ollie', 'Ollie'], level: 2, pay: pay[1], note: ollie, hello: ['A good game to us both!', '¡Que sea un buen juego!'] },
  pip: { who: 'pip', name: ['Pip', 'Pip'], level: 3, pay: pay[2], note: pip, hello: ['I have studied this game.', 'He estudiado este juego.'] },
});

export interface Ending { won: boolean | null; who?: CharacterId; title: string; text: string; lines: [string, string][] }

export abstract class Duel {
  /** busy = something moves, play = the player's turn, over = the end card shows. */
  readonly phase = signal<'busy' | 'play' | 'over'>('busy');
  readonly mine = signal(true);
  readonly shout = signal<Shout | null>(null);
  readonly note = signal('');
  readonly count = signal<[string | number, string | number]>(['', '']);
  readonly sheet = signal(false);
  readonly gain = signal(0);
  readonly end = signal<Ending | null>(null);
  readonly rival;
  readonly canUndo = signal(false);
  against: FoeId;
  host!: Host;
  protected readonly hosts = new Map<CharacterId, Host>();
  protected readonly rng = makeRng((Math.random() * 2 ** 32) >>> 0);
  protected seat: Seat = { z: -1.9, size: 2 };
  /** Another friend at the table who has won. */
  protected victor: Host | null = null;
  /** Changes with every new game, so that a slow answer from the last one is thrown away. */
  protected round = 0;

  constructor(readonly ctx: Ctx, readonly id: string, readonly foes: Record<FoeId, Foe>, first: FoeId = 'coral') {
    const saved = pref<string>(`${id}.rival`, first) as FoeId;
    this.against = foes[saved] ? saved : first;
    this.rival = signal<FoeId>(this.against);
  }
  get foe() { return this.foes[this.against]; }
  get name() { return two(this.foe.name); }

  protected async friend() {
    const who = this.foe.who;
    let h = this.hosts.get(who);
    if (!h) { h = await Host.seat(this.ctx, who, this.seat); this.hosts.set(who, h); }
    h.sit(this.seat);
    for (const o of this.hosts.values()) o.visible = o === h;
    this.host = h;
  }
  protected cry(text: string, tone: Tone | '' = 'push', ms = 1500, sub = '') {
    const s: Shout = { text, sub, tone: (tone || undefined) as Tone, at: this.ctx.stage.safe.y + 70 };
    this.shout.value = s;
    this.ctx.scope.run(async () => { await this.ctx.scope.wait(ms); if (this.shout.peek() === s) this.shout.value = null; });
  }

  /** Clears the board and sets it up again. */
  protected abstract begin(): Promise<void> | void;
  /** The bulb. */
  abstract help(): void;
  undo?(): void;
  /** What beating a friend is worth. */
  prize(f: Foe) { return f.pay; }
  /** Whether leaving this game now would throw something away. */
  get going() { return this.phase.peek() !== 'over'; }

  start() {
    this.sheet.value = false; this.end.value = null; this.shout.value = null; this.victor = null; this.gain.value = 0; this.note.value = ''; this.canUndo.value = false;
    this.against = this.rival.peek(); setPref(`${this.id}.rival`, this.against); this.save('');
    this.phase.value = 'busy'; this.round++;
    this.ctx.scope.run(async () => { await this.friend(); this.host.play('wave'); this.host.speak(two(this.foe.hello), undefined, 1500); await this.begin(); });
  }
  /** Keeps an unfinished game for the next visit. */
  protected save(s: string) { setPref(`${this.id}.game`, s); }
  protected saved() { return pref<string>(`${this.id}.game`, ''); }

  protected async finish(won: boolean | null, title: string, text: string, lines: [string, string][] = [], score?: number) {
    const { ctx } = this, { scope, fx } = ctx, pay = this.prize(this.foe), gain = won ? pay : won === null ? Math.round(pay / 4) : 0, round = this.round;
    this.phase.value = 'busy'; this.save(''); this.canUndo.value = false; this.note.value = '';
    this.gain.value = gain; if (gain) addChips(gain);
    this.cry(title, won ? 'big' : won === null ? 'push' : 'lose', 1900);
    announceEnd(won);
    if (won) { sfx('bigwin'); fx.confetti(110); this.host.play('shrug'); } else if (won === null) { sfx('push'); this.host.play('shrug'); } else { sfx('lose'); (this.victor ?? this.host).play('victory', { times: 1 }); }
    ctx.played({ won, gain, score });
    await scope.wait(1900);
    if (round !== this.round) return;
    this.end.value = { won, who: this.victor?.who, title, text, lines: [...lines, ...(gain ? [[tr('Chips', 'Fichas'), `+${num(gain)}`] as [string, string]] : [])] };
    this.phase.value = 'over';
  }
  giveUp() {
    this.sheet.value = false; this.round++;
    this.ctx.scope.run(() => this.finish(false, tr(`${this.name} wins`, `Gana ${this.name}`), tr('You gave this one up.', 'Te rendiste en esta.')));
  }
}

/** One more friend at the table. */
export interface Third { who: CharacterId; name: string; count: string | number; dot: string; on: boolean }

/** Both players with their numbers: used by every game for two. */
export function Versus({ me = 'zip', him, name, mine, count, bar, mid, dots, third }: { me?: CharacterId; him: CharacterId; name: string; mine: boolean; count: [string | number, string | number]; third?: Third; bar?: [number, number]; mid?: ComponentChildren; dots?: [string, string] }) {
  const side = (who: CharacterId, label: string, n: string | number, on: boolean, cls: string, k?: number, dot?: string) => (
    <div class={`pd-side ${cls} ${on ? 'on' : ''}`}><Face who={who} mood="bust" size={42} /><div><span>{label}</span><b>{dot && <em class="dot" style={{ background: dot }} />}{n}</b>{k !== undefined && <i><u style={{ width: `${Math.max(0, Math.min(100, k))}%` }} /></i>}</div></div>
  );
  if (third) return <div class="pd-top trio">{side(me, tr('You', 'Tú'), count[0], mine, 'me', undefined, dots?.[0])}{side(third.who, third.name, third.count, third.on, 'me', undefined, third.dot)}{side(him, name, count[1], !mine && !third.on, 'me', undefined, dots?.[1])}</div>;
  return <div class={`pd-top ${mid ? '' : 'duo'}`}>{side(me, tr('You', 'Tú'), count[0], mine, 'me', bar?.[0], dots?.[0])}{mid}{side(him, name, count[1], !mine, 'his', bar?.[1], dots?.[1])}</div>;
}

export interface HudParts { options?: ComponentChildren; children?: ComponentChildren; mid?: ComponentChildren; bar?: [number, number]; hint?: boolean; dots?: [string, string]; third?: Third; /** Something else in the place of the two players. */ line?: ComponentChildren; /** Cards and sheets of the game itself, above everything. */ over?: ComponentChildren }
export function DuelHud({ g, options, children, mid, bar, dots, third, line, over, hint = true }: { g: Duel } & HudParts) {
  const play = g.phase.value === 'play', end = g.end.value, foe = g.foes[g.against];
  return (
    <>
      <ShoutBox t={g} />
      <div class="dock duel" data-edge="bottom">
        <div class="dock-in">
          <div class="duel-line">
            {g.undo && <IconBtn icon="undo" label={tr('Take back', 'Deshacer')} disabled={!play || !g.canUndo.value} onClick={() => g.undo!()} />}
            {line ?? <Versus him={foe.who} name={two(foe.name)} mine={g.mine.value} count={g.count.value} mid={mid} bar={bar} dots={dots} third={third} />}
            {hint && <IconBtn icon="hint" label={tr('Best move', 'Mejor jugada')} disabled={!play} onClick={() => g.help()} />}
          </div>
          {children}
          <p class="hint-line" aria-live="polite">{g.note.value || '\u00a0'}</p>
        </div>
      </div>
      {over}
      {g.phase.value === 'over' && end && !g.sheet.value && (
        <EndCard title={end.title} who={end.won ? 'zip' : end.who ?? foe.who} mood={end.won === null ? 'shrug' : 'cheer'} tone={end.won ? 'good' : end.won === null ? 'even' : 'bad'} lines={end.lines} text={end.text}>
          <Btn kind="gold" size="big" icon="again" onClick={() => g.start()}>{tr('Play again', 'Jugar otra vez')}</Btn>
          <Btn kind="plain" onClick={() => { g.sheet.value = true; }}>{tr('Another friend', 'Otro amigo')}</Btn>
        </EndCard>
      )}
      {g.sheet.value && (
        <Sheet title={tr('New game', 'Nuevo juego')} onClose={() => { g.sheet.value = false; }} foot={<Btn kind="gold" size="big" wide onClick={() => g.start()}>{tr('Play', 'Jugar')}</Btn>}>
          <RivalPick list={g.foes} value={g.rival.value} onChange={v => { g.rival.value = v; }} label={tr('Who plays with you?', '¿Quién juega contigo?')} />
          {options}
          <p class="note">{tr(`If you win: ${num(g.prize(g.foes[g.rival.value]))} chips.`, `Si ganas: ${num(g.prize(g.foes[g.rival.value]))} fichas.`)}</p>
          {g.going && <p class="note">{tr('The game you are playing ends.', 'El juego de ahora termina.')}</p>}
        </Sheet>
      )}
    </>
  );
}

/** Wraps a duel into a game of the hall. */
export function duelGame<T extends Duel & { open(): Promise<void> }>(how: () => How, make: (ctx: Ctx) => T, parts?: (g: T) => HudParts): GameModule {
  return {
    how,
    async open(ctx) {
      const g = make(ctx);
      await g.open();
      return {
        Hud: () => <DuelHud g={g} {...parts?.(g)} />,
        menu: () => (
          <>
            <Btn kind="glass" wide icon="again" onClick={() => { g.sheet.value = true; }}>{tr('New game', 'Nuevo juego')}</Btn>
            {g.phase.value === 'play' && <Btn kind="glass" wide icon="flag" onClick={() => g.giveUp()}>{tr('Give up', 'Rendirse')}</Btn>}
          </>
        ),
        onBack: () => { if (!g.sheet.value) return false; g.sheet.value = false; return true; }, test: g,
      };
    },
  };
}

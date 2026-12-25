/**
 * A game of calling and covering, shared by Bingo, Poker Bingo and Picture Bingo: friends hold boards
 * too, everybody pays into the pots, Ollie calls, and the first to finish a pattern takes its pot.
 */
import * as THREE from 'three';
import { batch, signal } from '@preact/signals';
import { all, type CharacterId } from '../engine/assets';
import { say, sfx } from '../engine/audio';
import type { Label } from '../engine/labels';
import { num, tr, lang, two, type Two } from '../lang';
import type { Ctx } from '../games/registry';
import { finished, missing, type Board, type Call, type Pot, type Round } from '../rules/hall';
import { makeRng } from '../rules/rng';
import { addChips, chips, pref, setPref } from '../state/save';
import { tooFew } from './bets';
import type { Shout, Tone } from './casino';
import { ChipStack, slideChips } from './chips';
import { Host } from './host';
import { halfRound } from './shapes';
import { printBand, printEdge, Table, type Felt } from './table';

export interface Friend { who: CharacterId; name: string; on: boolean; boards: Board[]; near: number; won: string[] }
/** What a pot is called, and the recorded line that announces it. */
export interface PotName { id: string; name: Two; cry: Two; voice?: string; /** For the narrow strip of friends. */ short?: Two }
/** The part of the scene that brings out what is called: balls from the machine or cards from the deck. */
export interface Show {
  parts: THREE.Object3D[];
  begin(): Promise<void>;
  /** Brings out one call. It is done when the player can read it. */
  reveal(id: string, ms: number): Promise<void>;
  /** Puts it with the last ones; may run while the next one comes out. */
  settle(ms: number): Promise<void>;
  end(): void;
}

const FRIENDS: [CharacterId, string][] = [['moe', 'Moe'], ['pip', 'Pip'], ['coral', 'Coral'], ['zip', 'Zip']];
const PACE = { calm: [860, 980, 420], fast: [430, 330, 240] };
export const MAX_BOARDS = 4;

export abstract class Calling {
  readonly phase = signal<'busy' | 'setup' | 'play' | 'over'>('busy');
  readonly shout = signal<Shout | null>(null);
  readonly party = signal<{ level: number; amount: number; title?: string } | null>(null);
  readonly mine = signal<Board[]>([]);
  readonly crew = signal<Friend[]>([]);
  /** Everything called so far, what is covered on the player's boards, and the newest call. */
  readonly called = signal<ReadonlySet<string>>(new Set());
  readonly covered = signal<ReadonlySet<string>>(new Set());
  readonly newest = signal('');
  readonly calls = signal(0);
  /** The cells that won something, for each of the player's boards. */
  readonly lit = signal<ReadonlySet<number>[]>([]);
  readonly won = signal<Record<string, number[]>>({});
  readonly result = signal<{ paid: number; got: number } | null>(null);
  readonly many = signal<number>(1);
  readonly step = signal<number>(1);
  readonly quick = signal<boolean>(pref<number>('hall.quick', 0) > 0);
  readonly byHand = signal<boolean>(pref<number>('hall.hand', 0) > 0);
  readonly who: CharacterId = 'ollie';

  protected readonly rng = makeRng((Math.random() * 2 ** 32) >>> 0);
  protected host!: Host;
  protected table!: Table;
  protected show!: Show;
  protected readonly shape = halfRound(5.2, -1.12, 2.1);
  protected readonly piles: ChipStack[] = [];
  private readonly tags: Label[] = [];
  /** What the player has won in this game but was not paid yet. */
  private due = 0;

  /** The pots won while calling, their names, and what one board may cost. */
  abstract readonly pots: Pot[];
  abstract readonly names: PotName[];
  abstract readonly prices: number[];
  abstract readonly felt: Felt;
  protected abstract readonly rail: string;
  protected readonly hello: Two = ['Welcome! Pick your cards.', '¡Bienvenido! Elige tus cartones.'];
  protected abstract makeShow(): Show | Promise<Show>;
  /** A fresh set of boards for the player, and boards for one friend. */
  abstract deal(many: number): Board[];
  protected abstract dealFriend(): Board[];
  protected abstract round(seats: Board[][]): Round;
  /** What to say for a call: the words in the bubble and the recorded line. */
  protected abstract words(id: string): [text: string, voice?: string];
  protected abstract share(round: Round, size: number, seats: number): number[];

  constructor(readonly ctx: Ctx, readonly key: string) {}

  get price() { return this.prices[this.step.value]; }
  get cost() { return this.price * this.many.value; }
  /** The friends who play, in seat order (seat 0 is the player). */
  get guests() { return this.crew.peek().filter(f => f.on); }
  nameOf(seat: number) { return seat ? this.guests[seat - 1].name : tr('You', 'Tú'); }
  potName(id: string, brief = false) { const n = this.names.find(p => p.id === id)!; return two((brief && n.short) || n.name); }

  async open() {
    const { ctx } = this, { stage, root, scope } = ctx;
    this.step.value = Math.min(this.prices.length - 1, pref<number>(`${this.key}.price`, 1));
    this.many.value = Math.min(MAX_BOARDS, Math.max(1, pref<number>(`${this.key}.many`, 1)));
    const home = pref<string[]>('hall.home', []);
    this.crew.value = FRIENDS.map(([who, name]) => ({ who, name, on: !home.includes(who), boards: [], near: 0, won: [] }));
    await all([
      Host.seat(ctx, 'ollie', { x: 0.7, z: -1.6, size: 2.5, sink: 1.1, turn: -8, lean: 14, bubble: [0.02, 1.62] }).then(h => { this.host = h; }),
      Promise.all([document.fonts.load('700 40px Jost', '0'), document.fonts.load('600 40px Jost', 'B')]).then(() => this.makeShow()).then(s => { this.show = s; }),
    ], ctx.loading);
    this.table = new Table({
      shape: this.shape, felt: this.felt, rail: this.rail,
      print: (g, at) => { printEdge(g, at, this.shape, 0.1); printBand(g, at, this.shape, 0.16, 0.36); },
    });
    root.add(this.table, ...this.show.parts);
    this.names.forEach((_, i) => {
      const pile = new ChipStack(0, 9), x = this.potX(i);
      pile.position.set(x, 0, 1.02);
      root.add(pile);
      this.piles.push(pile);
      this.tags.push(ctx.labels.add(scope, new THREE.Vector3(x, 0, 1.38), 'pot'));
    });
    stage.shadowBox(3, 0, 0.1);
    stage.view({ pitch: 25, fov: 30, see: [[-1.72, 0, 1.1], [1.72, 0, 1.1], [-1.05, 1.62, -0.72], [0.72, 1.24, -1.62], [0, 0, 1.68]], align: 0.8, pad: 0.012 });
    let was = lang.peek();
    scope.onEnd(lang.subscribe(l => { if (l !== was) { was = l; this.table.reprint(); this.tagPots(); stage.dirty(); } }));
    ctx.input.onAny = () => { if (this.phase.peek() === 'play') scope.hurry(450); };
    scope.onEnd(() => this.payRest());
    this.freshBoards(false);
    this.clearTable();
    this.phase.value = 'setup';
    this.host.play('wave');
    this.host.speak(two(this.hello), 'welcome', 2100);
  }

  protected potX(i: number) { return (i - (this.names.length - 1) / 2) * (this.names.length > 3 ? 0.88 : 1.12); }

  // ---- before the game ----
  freshBoards(sound = true) {
    batch(() => { this.mine.value = this.deal(this.many.value); this.lit.value = []; });
    if (sound) sfx('shuffle', { vol: 0.5 });
  }
  setMany(n: number) {
    this.many.value = n;
    setPref(`${this.key}.many`, n);
    const have = this.mine.peek();
    this.mine.value = n <= have.length ? have.slice(0, n) : [...have, ...this.deal(n).slice(have.length)];
  }
  setPrice(i: number) { this.step.value = i; setPref(`${this.key}.price`, i); }
  /** Invites a friend or sends one home; one at least has to stay. */
  invite(who: CharacterId) {
    const next = this.crew.peek().map(f => (f.who === who ? { ...f, on: !f.on } : f));
    if (!next.some(f => f.on)) { this.ctx.toast(tr('One friend has to stay.', 'Tiene que quedarse un amigo.')); sfx('no'); return; }
    sfx('pick');
    this.crew.value = next;
    setPref('hall.home', next.filter(f => !f.on).map(f => f.who));
  }
  setQuick(on: boolean) { this.quick.value = on; setPref('hall.quick', on ? 1 : 0); }
  setByHand(on: boolean) { this.byHand.value = on; setPref('hall.hand', on ? 1 : 0); }
  /** Back to choosing cards after a game. */
  again() { this.clearTable(); this.phase.value = 'setup'; }

  /** Puts away what a game showed besides the calls. */
  protected tidy() { /* most have nothing else */ }

  private clearTable() {
    batch(() => {
      this.tidy();
      this.called.value = new Set(); this.covered.value = new Set(); this.newest.value = ''; this.calls.value = 0;
      this.lit.value = []; this.won.value = {}; this.result.value = null; this.shout.value = null;
      this.crew.value = this.crew.peek().map(f => ({ ...f, boards: [], near: 0, won: [] }));
    });
    this.show.end();
    this.piles.forEach(p => p.set(0));
    this.tagPots();
  }

  /** Writes under each pile what the pot is called and what lies in it, or who took it. */
  protected tagPots(size = 0) {
    this.names.forEach((p, i) => {
      const w = this.won.peek()[p.id];
      const who = w?.map(s => this.nameOf(s)).join(' + ');
      this.tags[i].set(who ? `${two(p.name)}\n${who}` : size || this.piles[i].amount ? `${two(p.name)}\n${num(this.piles[i].amount || size)}` : two(p.name));
      this.tags[i].look(!who ? 'pot' : w!.includes(0) ? 'pot mine' : 'pot gone');
    });
  }

  // ---- the game ----
  start() {
    if (this.phase.peek() !== 'setup' && this.phase.peek() !== 'over') return;
    if (chips.peek() < this.cost) { tooFew(this.ctx); return; }
    this.clearTable();
    this.phase.value = 'play';
    this.ctx.scope.run(() => this.game());
  }

  private async game() {
    const { scope, stage } = this.ctx, paid = this.cost, names = this.names;
    this.crew.value = this.crew.peek().map(f => (f.on ? { ...f, boards: this.dealFriend() } : f));
    const seats = [this.mine.peek(), ...this.guests.map(f => f.boards)];
    const boards = seats.reduce((a, s) => a + s.length, 0), size = (this.price / names.length) * boards;
    const round = this.round(seats);
    this.due = this.share(round, size, seats.length)[0];
    addChips(-paid);
    setPref('table', this.due);

    // Everybody puts their chips into the pots.
    this.host.speak(tr('Place your chips!', '¡Pongan sus fichas!'), undefined, 1300);
    await Promise.all(this.piles.map(async (pile, i) => {
      const x = this.potX(i), mine = new ChipStack((this.price / names.length) * seats[0].length, 6);
      mine.position.set(x * 0.6, 0.3, 2.3);
      this.ctx.root.add(mine);
      await slideChips(scope, mine, { x, z: 1.02 }, 460, { delay: i * 110, sound: i ? null : 'chips' });
      mine.removeFromParent();
      pile.set(size);
      sfx('chip', { vol: 0.6 });
      this.tagPots();
    }));
    this.near();
    await this.show.begin();

    let settling: Promise<void> = Promise.resolve();
    for (const call of round.calls) {
      const [out, hold, away] = PACE[this.quick.peek() ? 'fast' : 'calm'];
      const [text, voice] = this.words(call.id);
      await Promise.all([this.show.reveal(call.id, out), settling]);
      if (this.quick.peek()) sfx('pop', { vol: 0.4 });
      this.host.speak(text, voice, 1200);
      batch(() => { this.newest.value = call.id; this.called.value = new Set([...this.called.peek(), call.id]); this.calls.value++; });
      await scope.wait(hold);
      if (!this.byHand.peek() || Object.keys(call.won).length) this.cover(call.id);
      this.near();
      settling = this.show.settle(away);
      settling.catch(() => {});
      for (const p of this.pots) if (call.won[p.id]) await this.award(p.id, call, size, seats);
    }
    await settling;
    this.covered.value = new Set(this.called.peek());
    await this.after(round, size, seats);
    this.payRest();
    const got = this.share(round, size, seats.length)[0], net = got - paid;
    this.result.value = { paid, got };
    this.host.relax();
    this.host.play(net > 0 ? 'cheer' : 'idle');
    this.ctx.played({ won: net > 0, gain: Math.max(0, net) });
    this.feats(round);
    this.phase.value = 'over';
    stage.dirty();
  }

  /** Poker Bingo deals its last pot here. */
  protected async after(_round: Round, _size: number, _seats: Board[][]) { /* nothing more to win */ }
  protected feats(_round: Round) { /* games say what counts */ }

  /** Covers a call on the player's boards. */
  cover(id: string) {
    if (this.covered.peek().has(id) || !this.called.peek().has(id)) return;
    if (this.mine.peek().some(b => b.includes(id))) sfx('stamp', { vol: 0.55 });
    this.covered.value = new Set([...this.covered.peek(), id]);
  }

  /** How close every friend is to the next open pot. */
  private near() {
    const open = this.pots.filter(p => !this.won.peek()[p.id]), called = this.called.peek();
    this.crew.value = this.crew.peek().map(f => (f.on ? { ...f, near: open.length ? Math.min(...open.flatMap(p => f.boards.map(b => missing(b, p, called)))) : 0 } : f));
  }

  /** How close the player is to a pot, for the hint line. */
  myNear(): { pot: string; left: number } | null {
    const open = this.pots.filter(p => !this.won.value[p.id]), called = this.called.value;
    let best: { pot: string; left: number } | null = null;
    for (const p of open) for (const b of this.mine.value) { const left = missing(b, p, called); if (!best || left < best.left) best = { pot: p.id, left }; }
    return best;
  }

  private async award(pot: string, call: Call, size: number, seats: Board[][]) {
    const winners = call.won[pot], mine = winners.includes(0);
    if (mine) {
      const p = this.pots.find(q => q.id === pot)!, called = this.called.peek();
      this.lit.value = seats[0].map((b, i) => new Set([...(this.lit.peek()[i] ?? []), ...finished(b, p, called).flat()]));
    }
    await this.hand(pot, winners, size);
  }

  /** A pot goes to its winners: the call, the banner, the chips. */
  protected async hand(pot: string, winners: number[], size: number) {
    const { scope, fx, stage } = this.ctx, i = this.names.findIndex(n => n.id === pot), n = this.names[i], mine = winners.includes(0);
    const part = Math.floor(size / winners.length) + (winners[0] === 0 ? size % winners.length : 0);
    batch(() => {
      this.won.value = { ...this.won.peek(), [pot]: winners };
      this.crew.value = this.crew.peek().map(f => (f.on && winners.includes(this.guests.indexOf(f) + 1) ? { ...f, won: [...f.won, pot] } : f));
    });
    const last = i === this.names.length - 1;
    this.host.silent();
    if (n.voice) void say(n.voice, { cut: true });
    this.say(two(n.cry), winners.length > 1 && mine ? tr(`You share it: +${num(part)}`, `La compartes: +${num(part)}`) : mine ? `+${num(part)}` : winners.map(s => this.nameOf(s)).join(' + '), mine ? 'win' : 'push');
    this.host.play(mine ? 'cheer' : 'talk', { times: 1 });
    this.near();
    if (mine) { sfx(last ? 'bigwin' : 'win', { vol: 0.8 }); fx.confetti(last ? 120 : 50); } else sfx('bell', { vol: 0.5 });
    await scope.wait(mine ? 500 : 260);
    const pile = this.piles[i], x = this.potX(i), home = pile.position.clone();
    this.tagPots();
    await slideChips(scope, pile, mine ? { x: x * 0.3, z: 2.5, y: 0.2 } : { x: x < 0 ? -2.9 : 2.9, z: 0.5 }, 620, { lift: 0.36, sound: 'cash' });
    pile.set(0); pile.position.copy(home);
    if (mine) {
      this.credit(part);
      const at = stage.project(new THREE.Vector3(x * 0.3, 0, 1.6)), box = document.getElementById('chips')?.getBoundingClientRect();
      if (box) fx.coins(at, { x: box.x + 20, y: box.y + box.height / 2 }, last ? 18 : 10, () => sfx('coin', { vol: 0.3 }));
    }
    await scope.wait(this.quick.peek() ? 350 : 800);
    this.shout.value = null;
  }

  protected say(text: string, sub: string, tone: Tone) {
    const { safe } = this.ctx.stage;
    this.shout.value = { text, sub, tone, at: safe.y + safe.h * 0.52, x: safe.x, w: safe.w };
  }

  private credit(amount: number) {
    const now = Math.min(amount, this.due);
    this.due -= now;
    addChips(now);
    setPref('table', this.due);
  }
  /** Whoever leaves early still gets what their boards win: friends play them to the end. */
  private payRest() {
    if (this.due <= 0) return;
    addChips(this.due);
    this.due = 0;
    setPref('table', 0);
  }
}

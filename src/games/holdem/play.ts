/** Texas Hold'em: four friends with a way of playing of their own, real chips, and a dealer in the middle. */
import * as THREE from 'three';
import { signal } from '@preact/signals';
import { all, type CharacterId } from '../../engine/assets';
import { sfx } from '../../engine/audio';
import type { Label } from '../../engine/labels';
import { tooFew } from '../../kit/bets';
import { CARD_H, CARD_T, CARD_W, CardMesh, loadCards, moveCard, Pile, type Place } from '../../kit/cards';
import type { Shout } from '../../kit/casino';
import { ChipStack, slideChips } from '../../kit/chips';
import { Host } from '../../kit/host';
import { arcText, DISPLAY, FONT, gold, paint, rounded, type G } from '../../kit/paint';
import { deeper, feltOf, printBand, printEdge, Table, type Print } from '../../kit/table';
import { handLine, handWords } from '../../kit/words';
import { lang, num, tr, two } from '../../lang';
import { act, best, categoryOf, coach, decide, newHand, odds, pot, raiseRange, toCall, type Action, type Hand, type Seat, type Tip } from '../../rules/holdem';
import { makeRng } from '../../rules/rng';
import { addChips, pref, profile, setPref } from '../../state/save';
import type { Ctx } from '../registry';
import { CREW, plan, type Plan } from './layout';

/** Big blinds of the tables. Everybody else starts with a hundred of them. */
export const STAKES = [20, 100, 500, 2000];
const DEEP = 100, CHIP = 0.8;

export interface State {
  /** 'bet' between two hands, 'turn' when the player decides, 'watch' while the others play. */
  phase: 'busy' | 'bet' | 'turn' | 'watch';
  /** What staying in costs. */
  call: number;
  range: { min: number; max: number } | null;
  /** The amount on the slider while it is open. */
  raise: number | null;
  /** What the player's cards make so far. */
  mine: string;
  tip: Tip | null;
  /** Who is thinking. */
  who: string;
  /** The player gave up this hand. */
  folded: boolean;
}

const isWide = (c: Ctx) => c.stage.safe.w > c.stage.safe.h * 1.15;
/** In steps, so that the table is not laid again for every pixel. */
const squat = (c: Ctx) => Math.round(Math.max(0, Math.min(1, (c.stage.safe.w / c.stage.safe.h - 0.6) / 0.18)) * 3) / 3;
const vec = (p: readonly [number, number, number]) => new THREE.Vector3(...p);

export class Holdem {
  readonly ui = signal<State>({ phase: 'busy', call: 0, range: null, raise: null, mine: '', tip: null, who: '', folded: false });
  readonly shout = signal<Shout | null>(null);
  readonly party = signal<{ level: number; amount: number; title?: string } | null>(null);
  readonly wide = signal(false);
  readonly who: CharacterId = 'ollie';
  readonly hints = signal<boolean>(pref<number>('he.hints', 0) > 0);
  readonly stake = signal<number>(Math.min(STAKES.length - 1, pref<number>('he.stake', 0)));
  /** How many hands were played since the player sat down. */
  readonly played = signal<number>(0);

  private rng = makeRng((Math.random() * 2 ** 32) >>> 0);
  private plan!: Plan;
  private planned = '';
  private table: Table | null = null;
  private ollie!: Host;
  /** The four friends at seats 1 to 4. */
  private readonly crew: Host[] = [];
  private readonly seats: Seat[] = ['', ...CREW.map(c => c.name)].map((name, i) => ({ name, stack: 0, hole: [], bet: 0, total: 0, folded: false, allIn: false, acted: false, bot: i > 0, out: false }));
  private readonly hands: CardMesh[][] = [[], [], [], [], []];
  private board: CardMesh[] = [];
  private readonly deck = new Pile(52);
  private readonly disc = dealerButton();
  /** The chips in front of every seat, and in the middle. */
  private readonly piles: ChipStack[] = [];
  private readonly put = [0, 0, 0, 0, 0];
  private readonly middle = new ChipStack(0, 9);
  private inPot = 0;
  private readonly plates: Label[] = [];
  private readonly notes: Label[] = [];
  private readonly tags: Label[] = [];
  private readonly names: Label[] = [];
  private potTag!: Label;
  private hand: Hand | null = null;
  private dealer = Math.floor(Math.random() * 5);
  /** What the player has put into this hand. */
  private paid = 0;
  private settled = true;
  private answer: ((a: Action) => void) | null = null;
  private warned = 0;

  constructor(readonly ctx: Ctx) {}

  get bb() { return STAKES[this.stake.peek()]; }
  private set(p: Partial<State>) { this.ui.value = { ...this.ui.peek(), ...p }; }

  async open() {
    const { ctx } = this, { stage, root, labels, scope, input } = ctx;
    this.shape();
    this.sitDown();
    await all([
      loadCards(),
      Host.seat(ctx, 'ollie', this.plan.dealer).then(h => { this.ollie = h; }),
      ...CREW.map((c, i) => Host.seat(ctx, c.who, this.plan.spots[i + 1].chair!).then(h => { this.crew[i + 1] = h; })),
    ], ctx.loading);
    for (let i = 0; i < 5; i++) {
      const pile = new ChipStack(0, 8);
      pile.scale.setScalar(CHIP);
      this.piles.push(pile);
      root.add(pile);
      const add = (cls: string) => labels.add(scope, new THREE.Vector3(), cls);
      this.plates.push(add('seat')); this.notes.push(add('act')); this.tags.push(add('bet')); this.names.push(add('total'));
    }
    this.potTag = labels.add(scope, new THREE.Vector3(), 'total');
    this.middle.scale.setScalar(CHIP);
    root.add(this.deck, this.disc, this.middle);
    this.build();
    this.write();

    scope.onEnd(stage.onResize(() => { if (this.shape()) this.build(); }));
    let was = lang.peek();
    scope.onEnd(lang.subscribe(l => { if (l !== was) { was = l; this.table?.reprint(); this.write(); this.nameMine(); stage.dirty(); } }));
    // Leaving in the middle of a hand is folding, unless the cards have already decided.
    scope.onEnd(() => {
      if (this.settled) return;
      const won = this.hand?.results?.find(r => r.seat === 0)?.won ?? 0;
      if (won) addChips(won);
      setPref('table', 0);
    });
    input.onAny = () => { if (this.ui.peek().phase === 'watch') scope.hurry(); };
    CREW.forEach((c, i) => input.tap(scope, this.crew[i + 1], () => { this.crew[i + 1].speak(two(c.about), undefined, 2200); this.crew[i + 1].play('talk'); }, { when: () => !this.party.peek() }));
    input.key(scope, (key, down) => {
      if (!down) return false;
      const s = this.ui.peek(), k = key.toLowerCase();
      if (s.phase === 'bet' && (k === 'enter' || k === ' ')) this.deal();
      else if (s.phase !== 'turn') return false;
      else if (s.raise !== null) { if (k === 'enter') this.confirm(); else if (k === 'escape') this.openRaise(false); else return false; }
      else if (k === 'f') this.fold();
      else if (k === 'c' || k === ' ') this.stay();
      else if (k === 'r') this.openRaise(true);
      else return false;
      return true;
    });
    this.ollie.play('wave');
    this.ollie.tell('o/seat', 1900);
    this.set({ phase: 'bet' });
  }

  // ---- the table ----------------------------------------------------------------------------------

  /** Picks the plan for the screen; true when it is another one than before. */
  private shape() {
    const wide = isWide(this.ctx), k = wide ? 0 : squat(this.ctx), key = `${wide} ${k}`;
    if (key === this.planned) return false;
    this.planned = key;
    this.plan = plan(wide, k);
    return true;
  }

  private build() {
    const { stage, root } = this.ctx, p = this.plan;
    this.wide.value = p.wide;
    this.table?.removeFromParent();
    this.table = new Table({ shape: p.shape, felt: deeper(feltOf('cards'), 0.74), rail: '#5a2415', detail: p.wide ? 150 : 190, print: (g, at) => { printBand(g, at, p.shape, 0.1, p.band); printEdge(g, at, p.shape, 0.1); this.print(g, at); } });
    root.add(this.table);
    this.deck.position.set(p.deck.x, 0, p.deck.z);
    this.deck.scale.setScalar(p.deck.scale);
    stage.shadowBox(...p.shadow);
    stage.view(p.view);
    this.ollie.sit(p.dealer);
    p.spots.forEach((s, i) => {
      if (s.chair) this.crew[i].sit(s.chair);
      this.plates[i].to(vec(s.plate));
      this.notes[i].to(vec(s.note));
      this.tags[i].to(new THREE.Vector3(s.bet[0], 0, s.bet[1] + (i ? 0.24 : 0.27)));
      this.names[i].to(vec(s.hand));
      this.names[i].look(i ? 'total small' : 'total');
    });
    this.potTag.to(vec(p.pot.tag));
    this.lay();
    stage.dirty();
  }

  /** Puts everything where it belongs, at once. */
  private lay() {
    const p = this.plan;
    const down = (c: CardMesh, to: Place) => { c.position.set(to.x, to.y ?? CARD_T / 2, to.z); c.rotation.y = to.turn ?? 0; c.scale.setScalar(to.scale ?? 1); };
    this.hands.forEach((cs, i) => cs.forEach((c, k) => down(c, this.cardPlace(i, k, c.shown && !this.settled && this.hand?.street === 'showdown'))));
    this.board.forEach((c, k) => down(c, this.boardPlace(k)));
    this.piles.forEach((s, i) => s.position.set(p.spots[i].bet[0], 0, p.spots[i].bet[1]));
    this.middle.position.set(p.pot.x, 0, p.pot.z);
    this.disc.position.set(p.disc[0], 0, p.disc[1]);
    this.disc.visible = this.dealer === 0 && !!this.hand;
  }

  private cardPlace(i: number, k: number, open: boolean): Place {
    const s = this.plan.spots[i], c = open ? s.open : s.cards, off = (k - 0.5) * c.gap, fan = open ? 0 : i ? (0.5 - k) * 0.22 : (0.5 - k) * 0.13;
    return { x: c.x + Math.cos(c.turn) * off, z: c.z - Math.sin(c.turn) * off, y: CARD_T * (0.6 + k) * c.scale, turn: c.turn + fan, scale: c.scale };
  }
  private boardPlace(k: number): Place {
    const b = this.plan.board;
    return { x: (k - 2) * b.gap, z: b.z, scale: b.scale };
  }

  private print(g: G, at: Print) {
    const { board: b, title } = this.plan, s = at.s;
    // Five places for the shared cards.
    const w = CARD_W * b.scale + 0.02, h = CARD_H * b.scale + 0.02;
    for (let k = 0; k < 5; k++) {
      rounded(g, at.x((k - 2) * b.gap - w / 2), at.y(b.z - h / 2), w * s, h * s, 0.055 * s);
      g.fillStyle = 'rgba(0,0,0,.16)'; g.fill();
      g.strokeStyle = at.felt.line; g.globalAlpha = 0.5; g.lineWidth = 0.011 * s; g.stroke(); g.globalAlpha = 1;
    }
    g.fillStyle = gold(g, 0, at.y(title.z - 0.3), at.w, at.y(title.z + 0.3));
    g.font = `${title.size * s}px ${DISPLAY}`;
    arcText(g, "TEXAS HOLD'EM", at.x(0), at.y(title.z - title.r), title.r * s, Math.PI / 2, 1.1, true);
  }

  /** Names and chips on the rail. */
  private write() {
    CREW.forEach((c, k) => {
      const i = k + 1, s = this.seats[i], out = s.stack <= 0 && (this.settled || s.folded || s.out || !s.allIn);
      this.plates[i].set(`${c.name}\n${out ? tr('watching', 'mirando') : num(s.stack)}`);
      if (out) this.plate(i, 'off');
    });
  }
  /** How a plate looks: waiting, thinking, out of the hand or winning; the dealer wears a "D". */
  private plate(i: number, how: '' | 'on' | 'off' | 'win' = '') { this.plates[i].look(`seat ${how} ${this.dealer === i && this.hand ? 'd' : ''}`); }
  private writePot() { this.potTag.set(this.inPot ? tr(`Pot ${num(this.inPot)}`, `Bote ${num(this.inPot)}`) : ''); }
  private nameMine() {
    const h = this.hand;
    const text = h && !this.settled && !h.seats[0].folded && this.hands[0].length === 2 ? handWords(best([...h.seats[0].hole, ...h.board.slice(0, this.board.length)]).score) : '';
    this.set({ mine: text });
    this.names[0].set(text);
  }

  // ---- what the player does -------------------------------------------------------------------------

  setStake(k: number) {
    if (this.ui.peek().phase !== 'bet' || k === this.stake.peek()) return;
    this.stake.value = k;
    setPref('he.stake', k);
    this.sitDown(true);
    this.write();
  }
  toggleHints() {
    this.hints.value = !this.hints.peek();
    setPref('he.hints', this.hints.peek() ? 1 : 0);
    this.set({ tip: null });
    this.advise();
  }
  deal() {
    if (this.ui.peek().phase !== 'bet') return;
    if (profile.wallet.chips < this.bb) { tooFew(this.ctx); return; }
    this.set({ phase: 'watch', who: '', folded: false, tip: null });
    this.ctx.scope.run(() => this.round());
  }
  fold() { this.reply({ type: 'fold' }); }
  stay() { this.reply(this.ui.peek().call ? { type: 'call' } : { type: 'check' }); }
  openRaise(on: boolean) {
    const r = this.ui.peek().range;
    if (r) { sfx('tap'); this.set({ raise: on ? r.min : null }); }
  }
  setRaise(to: number) {
    const r = this.ui.peek().range;
    if (r) this.set({ raise: Math.max(r.min, Math.min(r.max, to)) });
  }
  confirm() { const to = this.ui.peek().raise; if (to !== null) this.reply({ type: 'raise', to }); }
  /** Steps of half a big blind; the slider is fine at the low end and quick at the high end. */
  amountAt(k: number) {
    const r = this.ui.peek().range!, unit = this.bb / 2;
    return k >= 0.995 ? r.max : Math.max(r.min, Math.min(r.max, Math.round((r.min + (r.max - r.min) * k ** 2.2) / unit) * unit));
  }
  sliderAt(v: number) { const r = this.ui.peek().range!; return r.max > r.min ? ((v - r.min) / (r.max - r.min)) ** (1 / 2.2) : 1; }
  /** A raise by a part of the pot. */
  potRaise(part: number) {
    const h = this.hand!, unit = this.bb / 2, call = toCall(h, 0);
    this.setRaise(Math.round((h.currentBet + (pot(h) + call) * part) / unit) * unit);
  }
  /** Out of the hand: the rest goes by quickly. */
  skip() { this.ctx.scope.hurry(60_000); }

  private reply(a: Action) { const f = this.answer; this.answer = null; f?.(a); }

  /** Back button: a hand in which chips are at stake is not left by accident. */
  onBack(): boolean {
    const h = this.hand;
    if (this.settled || !h || h.seats[0].folded || !this.paid || h.results || performance.now() - this.warned < 4000) return false;
    this.warned = performance.now();
    this.ctx.toast(tr('Leaving now is folding. Press back again to leave.', 'Salir ahora es retirarse. Pulsa atrás otra vez para salir.'), 'bad');
    return true;
  }

  // ---- one hand ---------------------------------------------------------------------------------------

  /** The friends bring their chips; what they won or lost stays until the stakes change. */
  private sitDown(fresh = false) {
    const kept = pref<number[]>('he.stacks', []), ok = !fresh && kept.length === 5 && kept[0] === this.bb && kept.slice(1).some(v => v > 0);
    for (let i = 1; i < 5; i++) this.seats[i].stack = ok ? kept[i] : this.bb * DEEP;
    this.seats.forEach(s => { s.out = false; s.folded = false; s.allIn = false; });
  }

  private async round() {
    const { ctx, seats } = this;
    this.shout.value = null;
    await this.tidy();
    if (seats.every((s, i) => i === 0 || s.stack <= 0)) { this.sitDown(true); this.write(); }
    seats[0].stack = profile.wallet.chips;
    do this.dealer = (this.dealer + 1) % 5; while (seats[this.dealer].stack <= 0);
    const h = (this.hand = newHand(seats, this.dealer, this.bb, this.rng));
    this.settled = false;
    this.paid = 0;
    this.take();
    await this.start(h);
    while (h.street !== 'showdown') await this.turn(h);
    await this.finish(h);
    ctx.scope.hurry(0);
    this.played.value++;
    this.set({ phase: 'bet', who: '', raise: null, tip: null });
  }

  /** What was just put in comes off the player's own chips. */
  private take() {
    const want = this.seats[0].total;
    if (want > this.paid) { addChips(this.paid - want); this.paid = want; setPref('table', want); }
  }

  private async start(h: Hand) {
    const { scope } = this.ctx, { seats } = this;
    sfx('shuffle', { vol: 0.8 });
    const jobs: Promise<unknown>[] = [];
    // The button: a disc in front of the player, a "D" at the plate of a friend.
    const [dx, dz] = this.plan.disc, mine = h.dealer === 0;
    if (mine || this.disc.visible) {
      this.disc.visible = true;
      jobs.push(scope.tween(420, k => { const f = mine ? 1 - k : k; this.disc.position.set(dx - f * 1.2, Math.sin(Math.PI * k) * 0.35, dz - f * 0.5); this.disc.scale.setScalar(Math.max(0.01, 1 - f)); }).then(() => { this.disc.visible = mine; }));
    }
    seats.forEach((s, i) => { if (i) this.plate(i, s.out ? 'off' : ''); });
    await scope.wait(160);
    seats.forEach((s, i) => { if (s.total) jobs.push(this.push(i, s.total)); });
    this.write();
    await Promise.all(jobs);
    // Two cards for everybody, one at a time, beginning left of the button.
    let n = 0;
    for (let r = 0; r < 2; r++) for (let k = 1; k <= 5; k++) {
      const i = (h.dealer + k) % 5;
      if (seats[i].out) continue;
      const c = new CardMesh(i ? null : seats[i].hole[r]);
      this.hands[i].push(c);
      jobs.push(this.give(c, this.cardPlace(i, r, false), n++ * 105));
    }
    await Promise.all(jobs);
    if (!seats[0].out) {
      this.eyes(0);
      await Promise.all(this.hands[0].map((c, k) => moveCard(scope, c, { ...this.cardPlace(0, k, false), up: true }, 380, { delay: k * 70, sound: k ? null : 'flip' })));
      this.nameMine();
    }
  }

  /** A card from the pack to a place on the table. */
  private async give(c: CardMesh, to: Place, delay = 0) {
    const { scope, root } = this.ctx, d = this.plan.deck;
    c.position.set(d.x, this.deck.height * d.scale, d.z);
    c.rotation.y = 0;
    c.scale.setScalar(d.scale);
    if (delay) await scope.wait(delay);
    root.add(c);
    this.deck.setCount(Math.max(4, this.deck.count - 1));
    this.ollie.point(to.x, to.z, 150);
    await moveCard(scope, c, to, 340);
  }

  /** Chips from a seat to its place in front of the pot. */
  private async push(i: number, amount: number) {
    const { scope, root } = this.ctx, s = this.plan.spots[i], pile = this.piles[i], chips = new ChipStack(amount, 8);
    chips.scale.setScalar(CHIP);
    chips.position.set(s.home[0], 0.12, s.home[1]);
    root.add(chips);
    const now = (this.put[i] += amount);
    this.crew[i]?.point(s.bet[0], s.bet[1], 260);
    await slideChips(scope, chips, { x: s.bet[0], z: s.bet[1], y: pile.height * CHIP }, 330, { lift: 0.3, sound: amount >= this.bb * 4 ? 'chips' : 'chip' });
    chips.removeFromParent();
    pile.set(now);
    this.tags[i].set(num(now));
  }

  private eyes(i: number) {
    const s = this.plan.spots[i];
    for (const h of [this.ollie, ...this.crew]) if (h) { if (h === this.crew[i]) h.look(s.cards.x, s.cards.z); else if (i) h.look(s.chair!.x!, s.chair!.z!, 0.9); else h.relax(); }
  }

  private async turn(h: Hand) {
    const i = h.toAct, s = h.seats[i];
    this.eyes(i);
    if (i) this.plate(i, 'on');
    const a = i ? await this.theirs(h, i) : await this.mine(h);
    const had = s.total, street = h.street, opened = h.currentBet > 0;
    act(h, a);
    const paid = s.total - had;
    if (i) { this.write(); this.plate(i, s.folded ? 'off' : ''); }
    this.take();
    if (i) this.note(i, a, paid, opened, had);
    if (a.type === 'fold') await this.muck(i);
    else if (paid) await this.push(i, paid);
    else { sfx('knock', { vol: 0.55 }); if (i) this.crew[i].point(this.plan.spots[i].cards.x, this.plan.spots[i].cards.z - 0.2, 160); await this.ctx.scope.wait(170); }
    if (h.street === street) return;
    await this.ctx.scope.wait(160);
    await this.collect();
    if (h.street !== 'showdown') await this.uncover(h, h.board.length);
  }

  /** Says above a friend's plate what he did. */
  private note(i: number, a: Action, paid: number, opened: boolean, had: number) {
    const s = this.seats[i], c = CREW[i - 1], put = this.put[i] + paid;
    let text: string, kind: string;
    if (a.type === 'fold') { text = tr('Folds', 'Se retira'); kind = 'fold'; }
    else if (s.allIn) { text = tr('All in!', '¡Todo!'); kind = 'allin'; }
    else if (!paid) { text = tr('Checks', 'Pasa'); kind = 'check'; }
    else if (a.type === 'call') { text = tr(`Calls ${num(paid)}`, `Iguala ${num(paid)}`); kind = 'call'; }
    else { text = opened ? tr(`Raises to ${num(put)}`, `Sube a ${num(put)}`) : tr(`Bets ${num(put)}`, `Apuesta ${num(put)}`); kind = 'raise'; }
    this.notes[i].look(`act ${kind}`);
    this.notes[i].set(text);
    if (kind === 'allin') { this.crew[i].speak(two(c.allin), undefined, 1900); this.crew[i].play('cheer'); }
    else if (kind === 'fold' && had > this.bb * 6 && Math.random() < 0.5) this.crew[i].play('shrug', { speed: 1.3 });
  }

  private async theirs(h: Hand, i: number): Promise<Action> {
    const { scope } = this.ctx, owe = toCall(h, i), s = h.seats[i], a = decide(h, CREW[i - 1].style, this.rng);
    const hard = owe > s.stack * 0.22 || a.type === 'raise';
    this.set({ who: CREW[i - 1].name });
    if (hard) this.crew[i].play('think', { speed: 1.7, fade: 0.2 });
    await scope.wait((hard ? 1000 : 430) + Math.random() * 380);
    if (hard) this.crew[i].play('idle', { fade: 0.2 });
    return a;
  }

  private async mine(h: Hand): Promise<Action> {
    const s = h.seats[0], r = raiseRange(h, 0);
    // More than the others can match would only come back.
    const reach = Math.max(0, ...h.seats.map((o, i) => (i && !o.folded && !o.out ? o.bet + o.stack : 0)));
    const range = r && reach > h.currentBet ? { min: r.min, max: Math.max(r.min, Math.min(r.max, reach)) } : null;
    this.ctx.scope.hurry(0);
    this.set({ phase: 'turn', call: Math.min(toCall(h, 0), s.stack), range, raise: null, tip: null });
    this.advise();
    if (this.played.peek() === 0 && h.street === 'preflop') this.ollie.tell('g/turn', 1500);
    else sfx('pop', { vol: 0.35 });
    const a = await new Promise<Action>(done => { this.answer = done; });
    this.set({ phase: 'watch', raise: null, tip: null, who: '', folded: a.type === 'fold' });
    return a;
  }

  private advise() {
    const h = this.hand;
    if (this.hints.peek() && h && this.ui.peek().phase === 'turn') this.set({ tip: coach(h, 0, this.rng) });
  }

  /** The cards of somebody who gives up go back under the pack. */
  private async muck(i: number) {
    const { scope } = this.ctx, d = this.plan.deck, cs = this.hands[i].splice(0);
    if (i === 0) this.nameMine();
    sfx('slide', { vol: 0.7 });
    await Promise.all(cs.map(async (c, k) => {
      c.light(0);
      await moveCard(scope, c, { x: d.x, z: d.z, y: 0.02, up: false, turn: 0, scale: d.scale }, 330, { delay: k * 50, sound: null, lift: 0.12 });
      c.removeFromParent();
    }));
  }

  /** The bets of the round slide into the pot. */
  private async collect() {
    const { scope } = this.ctx, { x, z } = this.plan.pot, jobs: Promise<unknown>[] = [];
    this.put.forEach((n, i) => {
      if (!n) return;
      const pile = this.piles[i], [hx, hz] = this.plan.spots[i].bet;
      this.inPot += n; this.put[i] = 0;
      this.tags[i].set('');
      jobs.push(slideChips(scope, pile, { x: x + (hx - x) * 0.18, z: z + (hz - z) * 0.12, y: 0 }, 340, { sound: null, delay: i * 35, lift: 0.12 }).then(() => { pile.set(0); pile.position.set(hx, 0, hz); }));
    });
    this.notes.forEach((l, i) => { if (i && !this.seats[i].folded && !this.seats[i].allIn) l.set(''); });
    if (!jobs.length) return;
    sfx('chips', { vol: 0.8 });
    await Promise.all(jobs);
    this.middle.set(this.inPot);
    this.writePot();
  }

  /** Opens shared cards until `count` of them lie there. */
  private async uncover(h: Hand, count: number) {
    const { scope } = this.ctx;
    while (this.board.length < count) {
      const n = this.board.length ? 1 : 3, jobs: Promise<unknown>[] = [];
      this.ollie.tell(n > 1 ? 'po/flop' : this.board.length === 3 ? 'po/turn' : 'po/river', 1100);
      for (let k = 0; k < n; k++) {
        const c = new CardMesh(h.board[this.board.length]);
        this.board.push(c);
        jobs.push(this.give(c, { ...this.boardPlace(this.board.length - 1), up: true }, k * 170));
      }
      for (const w of [this.ollie, ...this.crew]) w?.look((this.board.length - 3) * 0.4, this.plan.board.z);
      await Promise.all(jobs);
      this.nameMine();
      await scope.wait(260);
    }
  }

  /** Cards on the table, the pot goes to its winner. */
  private async finish(h: Hand) {
    const { ctx, seats } = this, { scope, fx, stage } = ctx;
    const live = seats.map((s, i) => ({ s, i })).filter(x => !x.s.folded && !x.s.out), shown = live.length > 1;
    this.set({ who: '' });
    if (shown) {
      this.ollie.tell('po/show', 1300);
      await Promise.all(live.filter(x => x.i).map(({ s, i }, n) => Promise.all(this.hands[i].map((c, k) => { c.set(s.hole[k]); return moveCard(scope, c, { ...this.cardPlace(i, k, true), up: true }, 430, { delay: n * 190 + k * 60, sound: k ? null : 'flip' }); }))));
      if (this.board.length < 5) {
        // Everything is in: the last cards come slowly, with everybody's chances.
                while (this.board.length < 5) {
          const chance = odds(live.map(x => x.s.hole), h.board.slice(0, this.board.length), this.rng);
          live.forEach(({ i }, k) => this.names[i].set(`${Math.round(chance[k] * 100)} %`));
          sfx('tick', { vol: 0.8 });
          this.ctx.scope.run(async () => { await scope.wait(520); sfx('tick', { vol: 0.8 }); });
          await scope.wait(1050);
          await this.uncover(h, this.board.length ? this.board.length + 1 : 3);
        }
        await scope.wait(250);
      }
    }
    const scores = new Map(live.map(({ s, i }) => [i, shown ? best([...s.hole, ...h.board]).score : 1]));
    const top = Math.max(...scores.values()), winners = live.filter(x => scores.get(x.i) === top).map(x => x.i);
    if (shown) {
      for (const { i } of live) { this.names[i].look(`total ${i ? 'small ' : ''}${winners.includes(i) ? 'win' : 'lose'}`); this.names[i].set(handWords(scores.get(i)!, i > 0)); }
      for (const w of winners) {
        const five = best([...seats[w].hole, ...h.board]).cards;
        for (const c of [...this.board, ...this.hands[w]]) if (five.includes(c.card!)) { c.light(1); this.lift(c); }
      }
      sfx('clear');
      this.ollie.andThen(handLine(top), 2000);
      await scope.wait(500);
    }

    const mine = h.results!.find(r => r.seat === 0)?.won ?? 0, net = mine - seats[0].total, iWon = winners.includes(0);
    for (const w of winners) if (w) { this.plate(w, 'win'); this.crew[w].play(net < 0 || seats[w].total > this.bb * 20 ? 'victory' : 'cheer'); }
    const who = winners.map(w => (w ? CREW[w - 1].name : tr('you', 'tú'))).join(tr(' and ', ' y '));
    const at = stage.project(new THREE.Vector3(0, 0, this.plan.banner)).y, gain = `${net >= 0 ? '+' : ''}${num(net)}`;
    if (iWon) this.shout.value = { text: winners.length > 1 ? tr('Split pot', 'Bote repartido') : tr('You win!', '¡Ganaste!'), sub: gain, tone: net >= this.bb * 40 ? 'big' : 'win', at };
    else if (!seats[0].folded) this.shout.value = { text: tr(`${who} ${winners.length > 1 ? 'win' : 'wins'}`, `${winners.length > 1 ? 'Ganan' : 'Gana'} ${who}`), sub: handWords(top, true), tone: 'lose', at };
    if (iWon) this.ollie.andThen(net >= this.bb * 40 ? 'g/big' : 'g/win');
    if (iWon) sfx(net >= this.bb * 40 ? 'bigwin' : 'win'); else if (!seats[0].folded) sfx('lose', { vol: 0.7 });
    await this.pay(h);
    if (mine) {
      const s = stage.project(new THREE.Vector3(0, 0.1, this.plan.spots[0].cards.z)), box = document.getElementById('chips')?.getBoundingClientRect();
      if (box) fx.coins(s, { x: box.x + 20, y: box.y + box.height / 2 }, Math.min(18, 5 + Math.round(mine / this.bb / 3)));
      if (iWon) { fx.sparks(s, '#ffd873', 14); if (net >= this.bb * 40) fx.confetti(90); }
      addChips(mine);
    }
    this.settled = true;
    setPref('table', 0);
    setPref('he.stacks', [this.bb, ...seats.slice(1).map(s => s.stack)]);
    const cat = shown && !seats[0].folded ? categoryOf(scores.get(0)!) : 0;
    if (cat >= 7) ctx.feat('quads');
    if (cat === 8 && Math.floor(scores.get(0)! / 15 ** 4) % 15 === 14) ctx.feat('royal');
    ctx.played({ won: net > 0, gain: Math.max(0, net) });

    // Who has nothing left watches from now on.
    const gone = seats.map((_, i) => i).filter(i => i && !seats[i].out && seats[i].stack <= 0);
    for (const w of winners) if (w && Math.random() < 0.35) this.crew[w].speak(two(CREW[w - 1].thanks));
    for (const i of gone) { this.crew[i].speak(two(CREW[i - 1].bye), undefined, 2400); this.crew[i].play('shrug'); this.notes[i].set(''); }
    this.write();
    await scope.wait(iWon || !seats[0].folded ? 900 : 1100);
    for (const w of [this.ollie, ...this.crew]) w?.relax();
    if (seats.every((s, i) => i === 0 || s.stack <= 0)) await this.champion();
  }

  private lift(c: CardMesh) {
    const y = c.position.y, z = c.position.z;
    this.ctx.scope.run(() => this.ctx.scope.tween(260, k => { c.position.y = y + 0.07 * k; c.position.z = z - 0.03 * k; }));
  }

  /** The pot is split into what everybody gets and slides over. */
  private async pay(h: Hand) {
    const { scope, root } = this.ctx, { x, z } = this.plan.pot, jobs: Promise<unknown>[] = [];
    this.middle.set(0); this.inPot = 0; this.writePot();
    h.results!.filter(r => r.won > 0).forEach((r, n) => {
      const s = this.plan.spots[r.seat], chips = new ChipStack(r.won, 9);
      chips.scale.setScalar(CHIP);
      chips.position.set(x, 0, z);
      root.add(chips);
      const [hx, hz] = r.seat ? s.cards.z ? [s.home[0] * 0.94, s.home[1] + 0.12] : s.home : [0, s.bet[1]];
      jobs.push(slideChips(scope, chips, { x: hx, z: hz, y: 0 }, 520, { sound: 'take', delay: n * 260, lift: 0.2 }).then(async () => {
        if (r.seat) this.notes[r.seat].look('act raise');
        if (r.seat) this.notes[r.seat].set(`+${num(r.won)}`);
        await scope.wait(r.seat ? 240 : 60);
        chips.removeFromParent();
      }));
    });
    await Promise.all(jobs);
  }

  /** All the chips of the table are on the player's side. */
  private async champion() {
    const { ctx } = this, { scope, fx } = ctx;
    this.shout.value = null;
    this.party.value = { level: 4, amount: 0, title: tr('The table is yours!', '¡La mesa es tuya!') };
    sfx('jackpot');
    fx.confetti(140);
    ctx.feat('holdem');
    for (const w of [this.ollie, ...this.crew]) w?.play('dance');
    await scope.wait(3600);
    this.party.value = null;
    for (const w of [this.ollie, ...this.crew]) w?.play('idle');
  }

  /** Everything off the table before the next hand. */
  private async tidy() {
    const { scope } = this.ctx, d = this.plan.deck, cs = [...this.hands.flatMap(h => h.splice(0)), ...this.board.splice(0)];
    this.names.forEach((l, i) => { l.set(''); l.look(i ? 'total small' : 'total'); this.notes[i].set(''); this.tags[i].set(''); });
    this.plates.forEach((_, i) => { if (i && !this.seats[i].out && this.seats[i].stack > 0) this.plate(i); });
    this.set({ mine: '' });
    if (cs.length) {
      sfx('slide');
      await Promise.all(cs.map(async (c, i) => {
        c.light(0);
        await moveCard(scope, c, { x: d.x, z: d.z, y: 0.05, up: false, turn: 0, scale: d.scale }, 320, { delay: i * 26, sound: null, lift: 0.25 });
        c.removeFromParent();
      }));
    }
    this.deck.setCount(52);
  }
}

/** The white disc that shows who deals. */
function dealerButton() {
  const top = paint(128, 128, (g, w) => {
    g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, w);
    g.strokeStyle = '#c69a3f'; g.lineWidth = 7; g.beginPath(); g.arc(w / 2, w / 2, w * 0.4, 0, 7); g.stroke();
    g.fillStyle = '#1b2260'; g.font = `800 82px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('D', w / 2, w * 0.54);
  }, { keep: true });
  const side = new THREE.MeshStandardMaterial({ color: '#efe6d2', roughness: 0.35 }), face = new THREE.MeshStandardMaterial({ map: top, roughness: 0.35 });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.036, 40).rotateY(Math.PI / 2).translate(0, 0.018, 0), [side, face, side]);
  m.castShadow = m.receiveShadow = true;
  const g = new THREE.Group();
  g.add(m);
  return g;
}

/** The blackjack table: up to three hands against Ollie, with splits, doubles and insurance. */
import * as THREE from 'three';
import { signal } from '@preact/signals';
import { sfx } from '../../engine/audio';
import { Bets, tooFew } from '../../kit/bets';
import { CARD_T, CardMesh, flipCard, loadCards, moveCard, type Place } from '../../kit/cards';
import { Host } from '../../kit/host';
import { arcText, DISPLAY, fan, FONT, gold, paint } from '../../kit/paint';
import { halfRound } from '../../kit/shapes';
import { Shoe, Tray } from '../../kit/shoe';
import { feltOf, printEdge, Table, type Print } from '../../kit/table';
import { lang, num, tr } from '../../lang';
import { all } from '../../engine/assets';
import { makeRng, type Rng } from '../../rules/rng';
import { advice, canSplit, cardValue, dealerShouldHit, handTotal, isBlackjack, isBust, settle, type Move } from '../../rules/blackjack';
import { shuffledDeck, type Card } from '../../rules/cards';
import { addChips, chips, pref, setPref } from '../../state/save';
import type { Label } from '../../engine/labels';
import type { Ctx } from '../registry';

interface Hand { id: string; bet: number; cards: CardMesh[]; done: boolean; split: boolean; doubled: boolean; tag: Label }

export interface State {
  phase: 'bet' | 'busy' | 'play' | 'insure';
  can: { double: boolean; split: boolean };
  /** The best play, while hints are on. */
  tip: Move | null;
  /** Price of the insurance on offer. */
  insurance: number;
  shout: { text: string; sub: string } | null;
}

const DEALER_Z = -0.76, HAND_Z = 1.24, BET_Z = 2.28, FRONT = 3.1;
const vals = (h: CardMesh[]) => h.map(c => c.card!);

export class Blackjack {
  readonly ui = signal<State>({ phase: 'busy', can: { double: false, split: false }, tip: null, insurance: 0, shout: null });
  /** How many hands are played at once. */
  readonly seats = signal<number>(pref<number>('bj.hands', 1));
  readonly hints = signal(pref<number>('bj.hints', 0) === 1);
  bets!: Bets;
  private host!: Host;
  private shoe!: Shoe;
  private tray!: Tray;
  private table!: Table;
  private deck: Card[] = [];
  private readonly rng: Rng = makeRng((Math.random() * 2 ** 32) >>> 0);
  private hands: Hand[] = [];
  private dealer: CardMesh[] = [];
  private dealerTag!: Label;
  private active = 0;
  private answer: ((v: string) => void) | null = null;
  private last = new Map<string, number>();
  private readonly rings: THREE.Mesh[] = [];
  private readonly ringLook = new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.6, map: paint(256, 256, (g, w) => {
    const c = w / 2;
    g.strokeStyle = gold(g, 0, 0, w, w);
    g.lineWidth = 9; g.beginPath(); g.arc(c, c, 112, 0, 6.29); g.stroke();
    g.globalAlpha = 0.6; g.lineWidth = 3; g.beginPath(); g.arc(c, c, 96, 0, 6.29); g.stroke();
    fan(g, c, c, 40, 88, 0, 6.2832, 16);
  }) });

  constructor(private readonly ctx: Ctx) {}

  async open() {
    const { ctx } = this, { stage, root, scope } = ctx;
    await all([loadCards(), Host.seat(ctx, 'ollie').then(h => { this.host = h; })], ctx.loading);
    const shape = halfRound(5.8, -1.42, FRONT);
    this.table = new Table({ shape, felt: feltOf('casino'), print: (g, at) => { printEdge(g, at, shape, 0.1); this.print(g, at); } });
    this.shoe = new Shoe(1.36, -0.84, -0.42);
    this.tray = new Tray(-1.38, -0.82, 0.32);
    root.add(this.table, this.shoe, this.tray);
    this.circles(this.seats.peek());
    this.bets = new Bets(ctx, {
      spot: id => ({ x: this.spotX(id), z: BET_Z }),
      hand: { x: 0, z: 3.9 }, house: { x: 0, z: -1.25 }, most: () => 25_000, labelAt: { x: 0, z: 0.34 },
    });
    this.dealerTag = ctx.labels.add(scope, new THREE.Vector3(0, 0, DEALER_Z + 0.62), 'total');
    stage.shadowBox(3.4, 0, 0.5);
    stage.view({ pitch: 60, fov: 32, see: [[-1.72, 0, 2.1], [1.72, 0, 2.1], [0, 0.98, -1.95], [0, 0, 3.2]], align: 0.15, pad: 0.01 });
    // The print follows the language.
    let was = lang.peek();
    scope.onEnd(lang.subscribe(l => { if (l !== was) { was = l; this.table.reprint(); stage.dirty(); } }));
    ctx.input.onAny = () => { if (this.ui.peek().phase === 'busy') scope.hurry(); };
    this.newShoe();
    this.host.play('wave');
    this.host.speak(tr('Welcome! Place your bet.', '¡Bienvenido! Haz tu apuesta.'), 'welcome', 2200);
    this.set({ phase: 'bet' });
    this.autoBet();
  }

  private set(p: Partial<State>) { this.ui.value = { ...this.ui.peek(), ...p }; }

  // ---- the cloth --------------------------------------------------------------------------------

  private print(g: CanvasRenderingContext2D, at: Print) {
    const { s } = at, cx = at.x(0);
    g.fillStyle = gold(g, 0, at.y(-0.4), at.w, at.y(1));
    g.globalAlpha = 0.92;
    g.font = `${0.225 * s}px ${DISPLAY}`;
    arcText(g, tr('BLACKJACK PAYS 3 TO 2', 'BLACKJACK PAGA 3 A 2'), cx, at.y(-4.1), 4.3 * s, Math.PI / 2, 1.02, true);
    g.globalAlpha = 0.7;
    g.font = `600 ${0.115 * s}px ${FONT}`;
    arcText(g, tr('DEALER STANDS ON 17  ·  INSURANCE PAYS 2 TO 1', 'EL CRUPIER SE PLANTA EN 17  ·  EL SEGURO PAGA 2 A 1'), cx, at.y(-4.1), 4.52 * s, Math.PI / 2, 1.04, true);
    g.globalAlpha = 1;
  }

  /** One betting circle under every hand; they glide apart when a hand is split. */
  private circles(n: number) {
    const { root, scope } = this.ctx;
    while (this.rings.length < n) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.66), this.ringLook);
      m.rotation.x = -Math.PI / 2;
      m.position.set(0, 0.004, BET_Z);
      m.receiveShadow = true;
      root.add(m);
      this.rings.push(m);
    }
    this.rings.forEach((m, i) => {
      m.visible = i < n;
      if (!m.visible) return;
      const x0 = m.position.x, x1 = this.column(i, n);
      if (x0 !== x1) scope.run(() => scope.tween(240, k => { m.position.x = x0 + (x1 - x0) * k; }));
    });
    this.ctx.stage.dirty();
  }

  // ---- places -----------------------------------------------------------------------------------

  /** The middle of each hand. More hands stand closer together. */
  private column(i: number, n = this.hands.length || this.seats.peek()) { return n === 1 ? 0 : (i - (n - 1) / 2) * (n === 2 ? 1.12 : n === 3 ? 1.12 : 3.4 / n); }
  private spotX(id: string) {
    const i = this.hands.findIndex(h => h.id === id);
    return i >= 0 ? this.column(i) : this.column(Number(id), this.seats.peek());
  }
  private cardPlace(i: number, k: number, count: number): Place {
    const n = this.hands.length, x = this.column(i), y = CARD_T * (k + 0.6);
    if (n === 1) { const dx = Math.min(0.24, 2.2 / Math.max(1, count - 1)); return { x: x + (k - (count - 1) / 2) * dx, z: HAND_Z, y, turn: 0 }; }
    // Beside other hands the cards step down, so every corner stays readable.
    const dx = n === 4 ? 0.05 : n > 4 ? 0.03 : 0.11, dz = Math.min(0.2, 0.62 / Math.max(1, count - 1));
    return { x: x + (k - (count - 1) / 2) * dx, z: HAND_Z - 0.16 + k * dz, y, turn: 0, scale: n > 4 ? 0.86 : 1 };
  }
  private dealerPlace(k: number, count: number): Place {
    const dx = count <= 3 ? 0.44 : Math.min(0.44, 1.25 / (count - 1));
    return { x: (k - (count - 1) / 2) * dx, z: DEALER_Z, y: CARD_T * (k + 0.6) };
  }

  // ---- betting ----------------------------------------------------------------------------------

  private newShoe() { this.deck = shuffledDeck(this.rng, 4); }

  private autoBet() {
    if (this.last.size) { if (this.bets.again(this.last)) return; this.last.clear(); }
  }

  setSeats(n: number) {
    if (this.ui.peek().phase !== 'bet' || n === this.seats.peek()) return;
    const each = Math.max(0, ...this.bets.ids().map(id => this.bets.get(id)));
    this.bets.clear();
    this.seats.value = n;
    setPref('bj.hands', n);
    this.circles(n);
    if (each) this.bets.again(new Map(Array.from({ length: n }, (_, i) => [String(i), each])));
  }
  toggleHints() {
    this.hints.value = !this.hints.peek();
    setPref('bj.hints', this.hints.peek() ? 1 : 0);
    if (this.ui.peek().phase === 'play') this.offer();
  }

  /** A chip on every hand. */
  addChip(v: number) {
    if (this.ui.peek().phase !== 'bet') return;
    const n = this.seats.peek();
    if (v * n > chips.peek()) { tooFew(this.ctx); return; }
    for (let i = 0; i < n; i++) if (!this.bets.add(String(i), v)) break;
  }
  clear() { if (this.ui.peek().phase === 'bet') this.bets.clear(); }

  deal() {
    if (this.ui.peek().phase !== 'bet' || !this.bets.total.peek()) return;
    this.set({ phase: 'busy', shout: null });
    this.ctx.scope.run(() => this.round());
  }

  // ---- the round --------------------------------------------------------------------------------

  private async round() {
    const { scope, labels } = this.ctx;
    this.last = this.bets.copy();
    this.bets.lock();
    if (this.deck.length < 60) { this.newShoe(); this.tray.pile.setCount(0); sfx('shuffle'); this.host.speak(tr('Fresh cards.', 'Cartas nuevas.'), 'shuffle'); await scope.wait(900); }
    this.hands = [...this.last].map(([id, bet], i) => ({
      id, bet, cards: [], done: false, split: false, doubled: false,
      tag: labels.add(scope, new THREE.Vector3(this.column(i, this.last.size), 0, HAND_Z - 0.62), 'total'),
    }));
    this.dealer = [];
    this.active = -1;
    for (let k = 0; k < 2; k++) {
      for (let i = 0; i < this.hands.length; i++) { void this.toHand(i); await scope.wait(230); }
      void this.toDealer(k === 0);
      await scope.wait(260);
    }
    await scope.wait(280);
    const up = this.dealer[0].card!;

    let insured = 0;
    if (up.rank === 14) {
      const price = Math.floor(this.hands.reduce((a, h) => a + h.bet, 0) / 2);
      if (price > 0 && price <= chips.peek()) {
        this.host.speak(tr('Insurance?', '¿Quieres seguro?'), undefined, 1500);
        this.set({ phase: 'insure', insurance: price });
        const a = await this.ask();
        this.set({ phase: 'busy' });
        if (a === 'yes' && addChips(-price)) { insured = price; sfx('chips'); }
      }
    }
    // With an ace or a ten Ollie looks at his hidden card first.
    if (cardValue(up) >= 10) {
      const hole = this.dealer[1];
      this.host.point(hole.position.x, hole.position.z, 700);
      await scope.tween(420, k => { hole.body.rotation.x = Math.sin(Math.PI * k) * -0.35; hole.position.y = CARD_T * 1.6 + Math.sin(Math.PI * k) * 0.1; });
      if (isBlackjack(vals(this.dealer))) {
        await this.reveal();
        if (insured) { addChips(insured * 3); this.ctx.toast(tr(`Insurance pays ${num(insured * 2)}`, `El seguro paga ${num(insured * 2)}`), 'good'); }
        await this.finish(insured ? insured * 2 : 0);
        return;
      }
      if (insured) this.ctx.toast(tr('No blackjack. The insurance is gone.', 'No hay blackjack. Se pierde el seguro.'));
    }

    for (this.active = 0; this.active < this.hands.length; this.active++) await this.playHand();
    this.active = -1;
    this.totals();
    if (this.hands.some(h => !isBust(vals(h.cards)) && !(isBlackjack(vals(h.cards)) && !h.split))) {
      await this.reveal();
      while (dealerShouldHit(vals(this.dealer))) { await scope.wait(330); await this.toDealer(true); }
    } else await this.reveal();
    await this.finish(-insured);
  }

  private ask() { return new Promise<string>(r => { this.answer = r; }); }
  reply(v: string) { const a = this.answer; this.answer = null; a?.(v); }

  private draw() { return this.deck.pop()!; }

  private async toHand(i: number, ms = 390) {
    const h = this.hands[i], c = new CardMesh(this.draw(), false);
    h.cards.push(c);
    const n = h.cards.length;
    // The cards that are there make room for the new one.
    h.cards.slice(0, -1).forEach((x, k) => void moveCard(this.ctx.scope, x, this.cardPlace(i, k, n), 220, { lift: 0, sound: null }).catch(() => {}));
    await this.host.deal(c, this.shoe.mouth, { ...this.cardPlace(i, n - 1, n), up: true }, { ms, turn: this.shoe.turn });
    this.totals();
  }

  private async toDealer(up: boolean) {
    const c = new CardMesh(this.draw(), false);
    this.dealer.push(c);
    const n = Math.max(2, this.dealer.length);
    this.dealer.slice(0, -1).forEach((x, k) => void moveCard(this.ctx.scope, x, this.dealerPlace(k, n), 220, { lift: 0, sound: null }).catch(() => {}));
    await this.host.deal(c, this.shoe.mouth, { ...this.dealerPlace(this.dealer.length - 1, n), up }, { turn: this.shoe.turn });
    this.totals();
  }

  private async reveal() {
    const hole = this.dealer[1];
    if (hole.shown) return;
    this.host.point(hole.position.x, hole.position.z, 420);
    await flipCard(this.ctx.scope, hole, true, 460);
    this.totals();
    await this.ctx.scope.wait(180);
  }

  /** The number next to a hand; a soft hand shows both ways to count it. */
  private text(cards: Card[]) {
    const { total, soft } = handTotal(cards);
    return soft && total < 21 ? `${total - 10} / ${total}` : String(total);
  }
  private totals() {
    const { stage } = this.ctx;
    this.hands.forEach((h, i) => {
      const open = h.cards.filter(c => c.shown);
      if (!open.length) return;
      const v = vals(open);
      h.tag.set(isBlackjack(v) && !h.split && h.cards.length === 2 ? 'Blackjack' : this.text(v));
      const p = this.cardPlace(i, 0, h.cards.length);
      h.tag.to(new THREE.Vector3(this.column(i), 0, p.z - 0.6));
      h.tag.look(`total ${i === this.active ? 'on' : isBust(v) ? 'lose' : ''}`);
    });
    const d = this.dealer.filter(c => c.shown);
    this.dealerTag.set(d.length ? this.text(vals(d)) : '');
    stage.dirty();
  }

  private offer() {
    const h = this.hands[this.active], v = vals(h.cards), rich = chips.peek() >= h.bet;
    const can = { double: v.length === 2 && rich, split: canSplit(v) && rich && this.hands.length < 6 };
    this.set({ phase: 'play', can, tip: this.hints.peek() ? advice(v, this.dealer[0].card!, can) : null });
  }

  private async playHand() {
    const { scope } = this.ctx, h = this.hands[this.active];
    this.focus();
    if (h.split && h.cards.length === 1) {
      await scope.wait(120);
      await this.toHand(this.active);
      // Split aces get one card each.
      if (h.cards[0].card!.rank === 14) h.done = true;
    }
    while (!h.done && handTotal(vals(h.cards)).total < 21) {
      this.totals();
      this.offer();
      const a = (await this.ask()) as Move;
      this.set({ phase: 'busy', tip: null });
      if (a === 'stand') { sfx('knock'); break; }
      if (a === 'hit') { await this.toHand(this.active); await scope.wait(90); }
      if (a === 'double') {
        if (!addChips(-h.bet)) { tooFew(this.ctx); continue; }
        this.bets.raise(h.id, h.bet);
        h.bet *= 2; h.doubled = true;
        sfx('chips');
        await scope.wait(260);
        await this.toHand(this.active, 520);
        break;
      }
      if (a === 'split') {
        if (!addChips(-h.bet)) { tooFew(this.ctx); continue; }
        await this.split(this.active);
        await this.toHand(this.active);
        if (h.cards[0].card!.rank === 14) break;
      }
    }
    h.done = true;
    if (isBust(vals(h.cards))) {
      h.tag.look('total lose');
      sfx('lose');
      this.host.speak(tr('Over 21!', '¡Te pasaste!'), 'bust', 1300);
      this.host.play('shrug');
      await scope.wait(620);
    } else await scope.wait(160);
  }

  /** Two hands out of one: the second card moves next door with a bet of its own. */
  private async split(i: number) {
    const { scope, labels } = this.ctx, h = this.hands[i], c = h.cards.pop()!;
    const id = `s${Date.now() % 1e6}${i}`;
    h.split = true;
    this.hands.splice(i + 1, 0, { id, bet: h.bet, cards: [c], done: false, split: true, doubled: false, tag: labels.add(scope, new THREE.Vector3(), 'total') });
    sfx('chips');
    const moves: Promise<void>[] = [];
    this.hands.forEach((x, k) => x.cards.forEach((m, j) => moves.push(moveCard(scope, m, this.cardPlace(k, j, x.cards.length), 360, { lift: x.cards === this.hands[i + 1].cards ? 0.25 : 0, sound: x === this.hands[i + 1] ? 'card' : null }))));
    this.circles(this.hands.length);
    this.bets.raise(id, h.bet);
    for (const x of this.hands) this.bets.raise(x.id, 0);
    await Promise.all(moves);
    this.focus();
    this.totals();
  }

  private focus() {
    const h = this.hands[this.active];
    this.totals();
    this.host.look(this.column(this.active), HAND_Z);
    if (this.hands.length > 1) { const s = this.ctx.stage.project(new THREE.Vector3(this.column(this.active), 0, HAND_Z)); this.ctx.fx.ring(s, '#ffe6a3', 70); }
    void h;
  }

  // ---- paying -----------------------------------------------------------------------------------

  private async finish(side: number) {
    const { scope, stage, fx } = this.ctx, dealer = vals(this.dealer);
    await scope.wait(260);
    let net = side, best = 'lose' as 'blackjack' | 'win' | 'push' | 'lose', paid = 0;
    const jobs: Promise<void>[] = [];
    const dealerBust = isBust(dealer);
    if (dealerBust) this.host.speak(tr('Too many for me!', '¡Me pasé!'), 'dealerbust', 1500);
    this.hands.forEach((h, i) => {
      const r = settle(vals(h.cards), dealer, h.bet, h.split), profit = r.payout - h.bet, wait = i * 200;
      net += profit;
      const x = this.column(i);
      if (r.outcome === 'win' || r.outcome === 'blackjack') {
        h.tag.look('total win');
        paid += profit;
        if (best !== 'blackjack') best = r.outcome;
        jobs.push(this.bets.win(h.id, profit, wait));
        if (r.outcome === 'blackjack') this.ctx.feat('bj');
        if (h.cards.length >= 5) this.ctx.feat('bj5');
      } else if (r.outcome === 'push') { if (best === 'lose') best = 'push'; jobs.push(this.bets.win(h.id, 0, wait + 300)); } else { h.tag.look('total lose'); jobs.push(this.bets.lose(h.id, wait + 200)); }
      if (profit > 0) { const s = stage.project(new THREE.Vector3(x, 0.1, HAND_Z)); fx.sparks(s, '#ffd873', 14); fx.stars(s, 7); }
    });
    const one = this.hands.length === 1;
    if (best === 'blackjack') {
      this.set({ shout: { text: tr('Blackjack!', '¡Blackjack!'), sub: `+${num(paid)}` } });
      sfx('bigwin'); fx.confetti(80); this.host.play('victory'); if (!dealerBust) this.host.speak(tr('Blackjack!', '¡Blackjack!'), 'blackjack');
    } else if (best === 'win') {
      this.set({ shout: { text: dealerBust && one ? tr('Ollie is over!', '¡Ollie se pasó!') : tr('You win!', '¡Ganaste!'), sub: net > 0 ? `+${num(net)}` : num(net) } });
      sfx('win'); this.host.play('cheer'); if (!dealerBust) this.host.speak(tr('Well played!', '¡Bien jugado!'), 'win');
    } else if (best === 'push') {
      this.set({ shout: { text: tr('A tie', 'Empate'), sub: tr('Your bet comes back', 'Recuperas tu apuesta') } });
      sfx('push'); this.host.speak(tr('Nobody wins.', 'Nadie gana.'), 'tie');
    } else {
      this.set({ shout: { text: one && isBust(vals(this.hands[0].cards)) ? tr('Over 21', 'Más de 21') : tr('Ollie wins', 'Gana Ollie'), sub: num(net) } });
      if (!this.hands.every(h => isBust(vals(h.cards)))) { sfx('lose'); this.host.speak(tr('Next one is yours.', 'La próxima es tuya.'), 'lose'); }
    }
    await Promise.all(jobs);
    this.ctx.played({ won: net > 0, gain: Math.max(0, net) });
    await scope.wait(900);
    this.set({ shout: null });
    await this.tidy();
    this.bets.unlock();
    this.set({ phase: 'bet' });
    this.autoBet();
  }

  /** The cards go to the tray. */
  private async tidy() {
    const { scope } = this.ctx, cards = [...this.hands.flatMap(h => h.cards), ...this.dealer], p = this.tray.position;
    for (const h of this.hands) h.tag.remove();
    this.dealerTag.set('');
    this.hands = [];
    this.dealer = [];
    this.circles(this.seats.peek());
    this.host.relax();
    sfx('card');
    await Promise.all(cards.map((c, i) => moveCard(scope, c, { x: p.x, z: p.z, y: 0.14 + i * 0.01, turn: this.tray.turn, up: false }, 330, { delay: i * 35, sound: null, lift: 0.3 }).then(() => { c.removeFromParent(); this.tray.add1(); })));
  }
}

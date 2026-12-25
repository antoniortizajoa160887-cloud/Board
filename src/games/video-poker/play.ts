/** Video poker: five real cards stand on the machine's shelf and the pay table glows on the screen behind them. */
import { signal, type Signal } from '@preact/signals';
import * as THREE from 'three';
import { easeInOut } from '../../engine/clock';
import { sfx } from '../../engine/audio';
import { announce, type Phrase } from '../../kit/voice';
import { CARD_H, CARD_W, CardMesh, loadCards } from '../../kit/cards';
import type { CabinetId } from '../../kit/cabinet';
import { Machine } from '../../kit/machine';
import { gold, paint, rounded } from '../../kit/paint';
import { num, tr } from '../../lang';
import { buzz } from '../../platform';
import { shuffledDeck, type Card } from '../../rules/cards';
import { duel, DUELS, studyHolds, TABLES, worth, type Advice, type Rank, type VariantId } from '../../rules/videoPoker';
import { addChips, pref, setPref } from '../../state/save';
import type { Ctx } from '../registry';
import { PayScreen } from './screen';

export const STEPS = [5, 10, 25, 50, 100, 250, 500, 1000];
export const VARIANTS: VariantId[] = ['jacks', 'deuces', 'bonus'];
export const variantName = (v: VariantId) => ({ jacks: tr('Jacks or Better', 'Jotas o Mejor'), deuces: tr('Deuces Wild', 'Doses Salvajes'), bonus: tr('Bonus Poker', 'Póquer Bonus') })[v];
export const rankName = (r: Rank, v: VariantId) => ({
  royal: v === 'deuces' ? tr('Natural royal flush', 'Escalera real natural') : tr('Royal flush', 'Escalera real'), deuces4: tr('Four deuces', 'Cuatro doses'), wildRoyal: tr('Royal flush with deuces', 'Escalera real con doses'),
  five: tr('Five of a kind', 'Cinco iguales'), straightFlush: tr('Straight flush', 'Escalera de color'), aces: tr('Four aces', 'Cuatro ases'), lows: tr('Four 2s, 3s or 4s', 'Cuatro 2, 3 o 4'), four: v === 'bonus' ? tr('Four 5s to kings', 'Cuatro del 5 al rey') : tr('Four of a kind', 'Póquer (cuatro iguales)'),
  fullHouse: tr('Full house', 'Full'), flush: tr('Flush', 'Color'), straight: tr('Straight', 'Escalera'), three: tr('Three of a kind', 'Trío'), twoPair: tr('Two pair', 'Doble pareja'), jacks: tr('Jacks or better', 'Jotas o mejor'),
})[r];
/** What the machine calls out for a hand. */
const CALLS: Record<Rank, Phrase> = {
  royal: 'h/royal', deuces4: 'h/four', wildRoyal: 'h/royal', five: 'g/big', straightFlush: 'h/straightFlush', aces: 'h/four', lows: 'h/four', four: 'h/four',
  fullHouse: 'h/fullHouse', flush: 'h/flush', straight: 'h/straight', three: 'h/three', twoPair: 'h/twoPair', jacks: 'h/jacks',
};
/** "the queen", for the card that must be beaten. */
const theCard = (rank: number) => (rank < 11 ? tr(`the ${rank}`, `el ${rank}`) : [tr('the jack', 'la jota'), tr('the queen', 'la reina'), tr('the king', 'el rey'), tr('the ace', 'el as')][rank - 11]);

const SCALE = 0.67 / CARD_W, STEP = 0.717, HEIGHT = CARD_H * SCALE;
/** The top of the painted shelf, and how far before the screen the cards stand. */
const SHELF = 0.8, FRONT = 0.24, LEAN = 0.1;
const NONE = [false, false, false, false, false];
const ALL = [0, 1, 2, 3, 4];

export class VideoPoker extends Machine {
  readonly variant: Signal<VariantId> = signal<VariantId>(VARIANTS.includes(pref<string>('vpoker.kind', 'jacks') as VariantId) ? (pref<string>('vpoker.kind', 'jacks') as VariantId) : 'jacks');
  readonly held = signal<boolean[]>(NONE);
  /** A win that may be put at stake again. */
  readonly stake = signal(0);
  /** The best cards are held right after the deal. */
  readonly helped = signal<boolean>(pref<number>('vpoker.help', 0) === 1);
  private readonly cards: CardMesh[] = [];
  private readonly halos: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly arrows: THREE.Mesh[] = [];
  private hand: Card[] = [];
  private deck: Card[] = [];
  private screen!: PayScreen;
  private best: Promise<Advice> | null = null;
  /** The cards that glow because they won. */
  private made: number[] = [];
  private duels = 0;
  private risk = 0;
  /** What the sign shows now; anything newer stops an older count. */
  private shown: object = {};

  constructor(ctx: Ctx) { super(ctx, 'vpoker', STEPS, 25, 'pip'); this.under = 0.5; }

  async open() {
    const { ctx } = this, { stage, root, scope, input } = ctx;
    stage.keyFrom.set(1.6, 3.4, 8);
    await this.stand('poker', ['classic', 'nights'] as [CabinetId, CabinetId], [loadCards()]);
    const w = this.cabinet.window, cover = SHELF + HEIGHT - (w.y - w.h / 2);
    this.screen = new PayScreen(stage, scope, w.w, w.h, cover);
    this.screen.position.set(w.x, w.y, 0.008);
    this.cabinet.add(this.screen);
    // The cards stand upright, so they need light from where the player sits.
    const lamp = new THREE.DirectionalLight('#fffaf0', 1.5);
    lamp.position.set(-1.5, 3, 9);
    root.add(lamp);
    const halo = paint(152, 196, (g, a, b) => { g.shadowColor = '#fff'; g.shadowBlur = 18; g.fillStyle = 'rgba(255,255,255,.95)'; for (let k = 0; k < 2; k++) { rounded(g, 22, 22, a - 44, b - 44, 12); g.fill(); } });
    for (const i of ALL) {
      const c = new CardMesh(null, false), x = (i - 2) * STEP;
      c.scale.setScalar(SCALE);
      c.rotation.x = Math.PI / 2 - LEAN;
      c.position.set(x, SHELF + HEIGHT / 2, FRONT);
      const light = new THREE.Mesh(new THREE.PlaneGeometry(0.67 * (152 / 108), HEIGHT * (196 / 152)), new THREE.MeshBasicMaterial({ map: halo, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 }));
      light.renderOrder = 6;
      light.position.set(x, SHELF + HEIGHT / 2, FRONT - 0.09);
      const shade = new THREE.Mesh(new THREE.PlaneGeometry(0.67 * 1.5, HEIGHT * 1.32), new THREE.MeshBasicMaterial({ map: halo, color: '#000014', transparent: true, depthWrite: false, toneMapped: false, opacity: 0.5 }));
      shade.renderOrder = 5;
      shade.position.set(x - 0.03, SHELF + HEIGHT / 2 - 0.05, 0.02);
      this.cards.push(c); this.halos.push(light);
      root.add(c, light, shade);
      input.tap(scope, c, () => this.touch(i), { reach: 34 });
    }
    this.signArrows();

    input.key(scope, (key, down) => {
      const n = '12345'.indexOf(key);
      if (n < 0 && !'hd'.includes(key)) return false;
      if (down) { if (n >= 0) this.touch(n); else if (key === 'h') this.hint(); else this.double(); }
      return true;
    });
    let t = 0;
    scope.frame(dt => { t += dt / 1000; if (this.made.length) for (const i of this.made) this.halos[i].material.opacity = 0.62 + 0.38 * Math.sin(t * 7); }, true);
    this.words(() => this.print());
    this.phase.value = 'bet';
  }

  /** Two golden buttons on the sign change the game. */
  private signArrows() {
    const { root, input, scope } = this.ctx, sign = this.cabinet.sign!;
    sign.room = 0.7;
    [-1, 1].forEach(d => {
      const disc = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false, map: paint(128, 128, (g, w) => {
        g.translate(w / 2, w / 2);
        g.fillStyle = gold(g, 0, -60, 0, 60); g.beginPath(); g.arc(0, 0, 60, 0, 7); g.fill();
        g.fillStyle = '#0b4a44'; g.beginPath(); g.arc(0, 0, 50, 0, 7); g.fill();
        g.strokeStyle = '#ffe7a8'; g.lineWidth = 13; g.lineCap = g.lineJoin = 'round';
        g.beginPath(); g.moveTo(-8 * d, -22); g.lineTo(12 * d, 0); g.lineTo(-8 * d, 22); g.stroke();
      }) }));
      disc.position.set(sign.position.x + d * 1.47, sign.position.y, 0.06);
      disc.renderOrder = 7;
      root.add(disc);
      this.arrows.push(disc);
      input.tap(scope, disc, () => { const at = VARIANTS.indexOf(this.variant.peek()); this.setVariant(VARIANTS[(at + d + VARIANTS.length) % VARIANTS.length]); }, { reach: 30, when: () => this.phase.peek() === 'bet' });
    });
  }

  setVariant(v: VariantId) {
    if (this.phase.peek() !== 'bet' || v === this.variant.peek()) return;
    this.variant.value = v;
    setPref('vpoker.kind', v);
    this.stake.value = 0;
    this.won.value = 0;
    this.note.value = '';
    this.screen.mark(null);
    sfx('tick');
    this.print();
    this.ctx.scope.run(() => this.lay());
  }
  setHelped(on: boolean) { this.helped.value = on; setPref('vpoker.help', on ? 1 : 0); }

  protected override changed() { this.stake.value = 0; this.print(); }
  /** Fills the screen and the sign with the present game, bet and language. */
  private print() {
    const v = this.variant.peek(), bet = this.bet.peek();
    this.screen.set(TABLES[v].map(([r, pay]) => ({ key: r, name: rankName(r, v), pay: num(pay * bet) })));
    this.shown = {};
    this.cabinet.sign!.say(variantName(v));
  }

  // ---- the cards --------------------------------------------------------------------------------

  /** Turns one card around, to a new face or to its back. */
  private async turn(i: number, card: Card | null, delay = 0, ms = 270) {
    const { scope } = this.ctx, c = this.cards[i], from = c.body.rotation.z, to = card ? 0 : Math.PI;
    if (card) c.set(card);
    if (Math.abs(from - to) < 0.01) return;
    sfx('flip', { delay, vol: 0.7, rate: 0.96 + i * 0.03 });
    await scope.tween(ms, k => {
      const up = Math.sin(Math.PI * k);
      c.body.rotation.z = from + (to - from) * k;
      c.position.z = FRONT + up * 0.36;
      c.position.y = SHELF + HEIGHT / 2 + up * 0.05;
    }, easeInOut, delay);
  }
  /** All cards show their backs again. */
  private lay() {
    this.glow([]);
    this.held.value = NONE;
    this.light();
    return Promise.all(ALL.map(i => this.turn(i, null, i * 35, 200)));
  }

  private light() {
    const held = this.held.peek();
    ALL.forEach(i => {
      if (this.made.includes(i)) return;
      const h = this.halos[i].material;
      h.color.set('#ffc64a');
      h.opacity = held[i] ? 0.95 : 0;
    });
    this.ctx.stage.dirty();
  }
  private glow(made: number[]) {
    this.made = made;
    ALL.forEach(i => { this.halos[i].material.color.set('#7dffc0'); this.halos[i].material.opacity = 0; });
  }

  /** A tap on a card: hold it or let it go, or pick it when the win is at stake. */
  touch(i: number) {
    const phase = this.phase.peek();
    if (phase === 'pick') { if (i) this.choose(i); return; }
    if (phase !== 'hold') return;
    const on = !this.held.peek()[i];
    this.held.value = this.held.peek().map((h, k) => (k === i ? on : h));
    sfx('disc', { rate: on ? 1.15 : 0.9 });
    buzz();
    this.light();
  }

  // ---- a hand -----------------------------------------------------------------------------------

  override press() {
    const phase = this.phase.peek();
    if (phase === 'hold') this.draw();
    else if (phase === 'pick') this.ctx.toast(tr('Pick one of the four cards.', 'Elige una de las cuatro cartas.'));
    else super.press();
  }

  protected async round(bet: number) {
    const v = this.variant.peek();
    this.stake.value = 0;
    this.duels = 0;
    this.screen.mark(null);
    await this.lay();
    this.deck = shuffledDeck(this.rng);
    this.hand = this.deck.splice(0, 5);
    const now = worth(v, this.hand);
    // Who leaves now is paid for what lies there.
    this.owe(now.pay * bet);
    await Promise.all(this.hand.map((c, i) => this.turn(i, c, i * 105)));
    this.screen.mark(now.rank);
    this.note.value = now.rank ? tr(`You have: ${rankName(now.rank, v)}`, `Tienes: ${rankName(now.rank, v)}`) : tr('Tap the cards you want to keep', 'Toca las cartas que quieres guardar');
    this.study();
    if (this.helped.peek()) this.ctx.scope.run(async () => { await this.ctx.scope.wait(60); this.hint(); });
    return 'hold';
  }

  /** Works out the best cards to hold in small bites while the player thinks. */
  private study() {
    const { scope } = this.ctx, g = studyHolds(this.variant.peek(), [...this.hand]);
    this.best = (async () => {
      for (;;) {
        const t = performance.now();
        let s = g.next();
        while (!s.done && performance.now() - t < 5) s = g.next();
        if (s.done) return s.value;
        await scope.wait(1);
      }
    })();
    this.best.catch(() => {});
  }
  hint() {
    const { best, hand } = this;
    if (this.phase.peek() !== 'hold' || !best) return;
    this.ctx.scope.run(async () => {
      const { held } = await best;
      if (this.phase.peek() !== 'hold' || this.hand !== hand) return;
      this.held.value = held;
      this.light();
      sfx('pick');
      this.note.value = held.every(Boolean) ? tr('Keep all five', 'Guarda las cinco') : held.some(Boolean) ? tr('Best: keep the glowing cards', 'Lo mejor: guarda las que brillan') : tr('Best: change all five', 'Lo mejor: cambia las cinco');
    });
  }

  private draw() {
    const { scope, ctx } = { scope: this.ctx.scope, ctx: this.ctx }, v = this.variant.peek(), bet = this.bet.peek(), held = this.held.peek(), out = ALL.filter(i => !held[i]);
    this.phase.value = 'busy';
    this.note.value = '';
    scope.run(async () => {
      this.screen.mark(null);
      this.hand = this.hand.map((c, i) => (held[i] ? c : this.deck.shift()!));
      const end = worth(v, this.hand), amount = end.pay * bet;
      this.owe(amount);
      await Promise.all(out.map((i, n) => this.turn(i, null, n * 45, 190)));
      // One card can decide it all: it takes its time.
      const four = this.hand.filter((_, i) => held[i]), close = out.length === 1 && (new Set(four.map(c => c.suit)).size === 1 || new Set(four.map(c => c.rank)).size <= 2);
      if (close) await scope.wait(260);
      await Promise.all(out.map((i, n) => this.turn(i, this.hand[i], n * 140, close ? 760 : 290)));
      this.held.value = NONE;
      this.light();
      if (end.rank) {
        this.glow(end.made);
        this.screen.mark(end.rank, true);
        this.prize(rankName(end.rank, v), amount, 0);
        announce(CALLS[end.rank]);
      } else this.note.value = tr('No win this time', 'Esta vez no hay premio');
      await this.pay(amount, bet);
      if (end.rank === 'royal') ctx.feat('royal');
      if (end.rank && ['four', 'aces', 'lows', 'deuces4', 'five'].includes(end.rank)) ctx.feat('quads');
      this.settle(amount);
    });
  }
  /** The sign names the hand first, then counts the prize. */
  private prize(name: string, amount: number, from: number) {
    const { scope } = this.ctx, sign = this.cabinet.sign!, shown = this.shown = {};
    sign.say(name);
    scope.run(async () => {
      await scope.wait(950);
      if (this.shown === shown) sign.countTo(amount, tr('WIN', 'PREMIO'), num, 600, from);
    });
  }
  /** Back to waiting; a win may be doubled. */
  private settle(amount: number) {
    this.cabinet.lamps = 'idle';
    this.stake.value = amount > 0 && this.duels < DUELS ? amount : 0;
    this.phase.value = 'bet';
  }

  // ---- double or nothing ------------------------------------------------------------------------

  /** Puts the last win at stake: one card is open, and the player picks one that must be higher. */
  double() {
    const s = this.stake.peek();
    if (this.phase.peek() !== 'bet' || !s || !addChips(-s)) return;
    this.owe(s);
    this.risk = s;
    this.duels++;
    this.phase.value = 'busy';
    this.stake.value = 0;
    this.won.value = 0;
    this.note.value = '';
    this.ctx.scope.run(async () => {
      this.screen.mark(null);
      this.shown = {};
      this.cabinet.sign!.say(num(s * 2), tr('FOR', 'POR'));
      await this.lay();
      this.hand = shuffledDeck(this.rng).slice(0, 5);
      await this.ctx.scope.wait(140);
      await this.turn(0, this.hand[0], 0, 340);
      const { rank } = this.hand[0];
      this.note.value = rank === 14 ? tr('Only another ace saves the win', 'Solo otro as salva el premio') : tr(`Pick a card higher than ${theCard(rank)}`, `Elige una carta más alta que ${theCard(rank)}`);
      this.phase.value = 'pick';
    });
  }
  private choose(i: number) {
    const s = this.risk, r = duel(this.hand[0], this.hand[i]), amount = r > 0 ? s * 2 : r === 0 ? s : 0;
    this.phase.value = 'busy';
    this.note.value = '';
    this.owe(amount);
    this.ctx.scope.run(async () => {
      await this.turn(i, this.hand[i], 0, 460);
      this.glow(r > 0 ? [i] : []);
      await this.ctx.scope.wait(180);
      await Promise.all(ALL.filter(k => k && k !== i).map((k, n) => this.turn(k, this.hand[k], n * 60, 220)));
      if (r > 0) { this.prize(tr('Doubled!', '¡Doblado!'), amount, s); sfx('level', { vol: 0.7 }); }
      else { this.note.value = r === 0 ? tr('A tie: you keep your win', 'Empate: te quedas el premio') : tr('Not this time', 'Esta vez no'); this.print(); if (r < 0) sfx('lose', { vol: 0.7 }); }
      await this.pay(amount, s);
      this.settle(amount);
    });
  }
}

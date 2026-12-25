/**
 * Poker Bingo: boards of playing cards, a dealer who turns over the deck, and four pots. The first three
 * are won by covering; the last one by the best poker hand from a second deck.
 */
import { signal } from '@preact/signals';
import { sfx } from '../../engine/audio';
import { tr, two, type Two } from '../../lang';
import { Calling, type PotName, type Show } from '../../kit/calling';
import { CardMesh, loadCards } from '../../kit/cards';
import { slideChips } from '../../kit/chips';
import { CardShow } from '../../kit/shows';
import { deeper, FELTS } from '../../kit/table';
import { rankWord } from '../../kit/words';
import type { Card } from '../../rules/cards';
import type { Board, Round } from '../../rules/hall';
import { ALL_CARDS, CALLED_POTS, cardOf, freeBoards, NUMBERED, orphans, playRound, pokerPayouts, type PokerRound } from '../../rules/pokerBingo';
import { score5 } from '../../rules/holdem';
import { pref, profile, save, setPref, type MyBoard } from '../../state/save';

export interface Dealt { seat: number; cards: Card[]; up: boolean; score: number; won: boolean }

const SUITS: Record<string, Two> = { S: ['spades', 'picas'], H: ['hearts', 'corazones'], D: ['diamonds', 'diamantes'], C: ['clubs', 'tréboles'] };
export const cardName = (key: string) => { const c = cardOf(key); return tr(`${rankWord(c.rank)} of ${two(SUITS[c.suit])}`, `${rankWord(c.rank)} de ${two(SUITS[c.suit])}`); };

/** Boards are chosen by a short name: "7" is board 7 of the set, "m0" the first board the player made. */
export const boardOf = (id: string): Board | undefined => (id[0] === 'm' ? profile.myBoards[Number(id.slice(1))]?.cells : NUMBERED[Number(id) - 1]);
export const boardTitle = (id: string) => (id[0] === 'm' ? profile.myBoards[Number(id.slice(1))]?.name ?? '' : `${tr('Board', 'Tabla')} ${id}`);
const complete = (b?: Board) => !!b && b.length === 25 && new Set(b).size === 25 && b.every(c => ALL_CARDS.includes(c));

export class PokerBingo extends Calling {
  readonly pots = CALLED_POTS;
  readonly names: PotName[] = [
    { id: 'center', name: ['Center', 'Centro'], cry: ['Center card!', '¡La del centro!'], voice: 'pot/center' },
    { id: 'corners', name: ['Corners', 'Esquinas'], cry: ['Four corners!', '¡Cuatro esquinas!'], voice: 'pot/corners' },
    { id: 'five', name: ['Line', 'Línea'], cry: ['Five in a row!', '¡Cinco en línea!'], voice: 'pot/five' },
    { id: 'poker', name: ['Poker', 'Póquer'], cry: ['Best poker hand!', '¡La mejor mano!'], voice: 'pot/poker' },
  ];
  readonly prices = [20, 40, 100, 200, 400, 1000, 2000];
  readonly felt = deeper(FELTS.find(f => f.id === 'boards')!, 0.55);
  protected readonly rail = '#4a1330';
  protected readonly hello: Two = ['Welcome! Pick your boards.', '¡Bienvenido! Elige tus tablas.'];
  /** The names of the player's boards, in the order they lie in front of them. */
  readonly picked = signal<string[]>([]);
  readonly hands = signal<Dealt[]>([]);
  /** Which sheet of the game is open. */
  readonly sheet = signal<'' | 'pick' | 'make'>('');

  protected async makeShow(): Promise<Show> {
    await loadCards();
    return new CardShow(this.ctx, id => new CardMesh(cardOf(id)), () => new CardMesh(null));
  }

  /** The boards chosen last time, filled up with boards nobody holds. */
  deal(many: number) {
    const last = this.picked.peek().length ? this.picked.peek() : pref<string[]>('pb.boards', profile.pokerBingo.boards.map(String));
    const kept = [...new Set(last)].filter(id => complete(boardOf(id))).slice(0, many);
    const free = freeBoards(this.rng, kept.map(Number));
    while (kept.length < many) kept.push(String(free.shift()));
    this.pick(kept);
    return kept.map(id => boardOf(id)!);
  }
  protected dealFriend() {
    const taken = [...this.mine.peek(), ...this.guests.flatMap(f => f.boards)].map(b => NUMBERED.indexOf(b) + 1);
    return freeBoards(this.rng, taken).slice(0, 1 + Math.floor(this.rng() * 2)).map(n => NUMBERED[n - 1]);
  }
  setMany(n: number) {
    super.setMany(n);
    if (this.picked.peek().length > n) this.pick(this.picked.peek().slice(0, n));
  }
  private pick(ids: string[]) { this.picked.value = ids; setPref('pb.boards', ids); }

  /** Takes a board, or puts it back. A full hand gives up the board taken first. */
  toggle(id: string) {
    const have = this.picked.peek(), many = this.many.peek();
    if (have.includes(id)) { if (have.length > 1) { sfx('back'); this.lay(have.filter(b => b !== id)); } return; }
    sfx('pick');
    this.lay(have.length < many ? [...have, id] : [...have.slice(1), id]);
  }
  /** Other boards at random. */
  mix() { sfx('shuffle', { vol: 0.5 }); this.lay(freeBoards(this.rng, []).slice(0, this.many.peek()).map(String)); }
  private lay(ids: string[]) {
    this.pick(ids);
    this.mine.value = ids.map(id => boardOf(id)!);
    this.lit.value = [];
  }
  /** Fewer boards than places: the rest is filled when the sheet closes. */
  donePicking() { this.sheet.value = ''; if (this.picked.peek().length < this.many.peek()) this.mine.value = this.deal(this.many.peek()); }

  keep(board: MyBoard, index?: number) {
    const i = index ?? profile.myBoards.length;
    profile.myBoards[i] = board;
    save();
    if (index === undefined) this.toggle(`m${i}`); else this.lay(this.picked.peek());
  }
  drop(index: number) {
    profile.myBoards.splice(index, 1);
    save();
    // The boards after it move up by one place.
    const left = this.picked.peek().filter(id => id !== `m${index}`).map(id => (id[0] === 'm' && Number(id.slice(1)) > index ? `m${Number(id.slice(1)) - 1}` : id));
    this.pick(left);
    this.mine.value = this.deal(this.many.peek());
  }

  protected round(seats: Board[][]) { return playRound(this.rng, seats); }
  protected share(round: Round, size: number, seats: number) { return pokerPayouts(round, size, seats); }
  protected words(id: string): [string, string] { return [cardName(id), `c/${id}`]; }
  protected tidy() { this.hands.value = []; }

  protected async after(round: Round, size: number) {
    const { scope } = this.ctx, r = round as PokerRound, last = this.names.length - 1, home = this.piles[last];
    // Pots nobody won slide over to the poker pot.
    const left = this.pots.filter(p => !r.winners[p.id].length).map(p => this.names.findIndex(n => n.id === p.id));
    for (const i of left) {
      const pile = this.piles[i], from = pile.position.clone();
      await slideChips(scope, pile, { x: this.potX(last), z: 1.02 }, 460, { sound: 'chips', lift: 0.3 });
      pile.set(0); pile.position.copy(from);
      home.set(home.amount + size);
      this.tagPots();
    }
    this.host.speak(tr('Now the poker hands!', '¡Ahora las manos de póquer!'), undefined, 1600);
    this.host.play('talk', { times: 1 });
    const hands = r.hands.map((cards, seat) => ({ seat, cards: [...cards].sort((a, b) => b.rank - a.rank), up: false, score: score5(cards), won: false }));
    this.hands.value = hands;
    sfx('shuffle', { vol: 0.45 });
    await scope.wait(900);
    // The friends show theirs first.
    for (const h of [...hands.slice(1), hands[0]]) {
      this.hands.value = this.hands.peek().map(o => (o.seat === h.seat ? { ...o, up: true } : o));
      sfx('flip', { vol: 0.5 });
      await scope.wait(this.quick.peek() ? 420 : 950);
    }
    this.hands.value = this.hands.peek().map(o => ({ ...o, won: r.winners.poker.includes(o.seat) }));
    await this.hand('poker', r.winners.poker, size * (1 + orphans(r)));
  }

  protected feats(round: Round) {
    if (this.names.every(n => round.winners[n.id].includes(0))) this.ctx.feat('fourpots');
  }
}

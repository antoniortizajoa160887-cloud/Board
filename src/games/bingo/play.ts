/** Bingo with 75 balls, blown out of a glass machine. */
import { tr } from '../../lang';
import { Calling, type PotName, type Show } from '../../kit/calling';
import { BallSet } from '../../kit/globe';
import { BallShow } from '../../kit/shows';
import { deeper, FELTS } from '../../kit/table';
import { ALL_BALLS, BALLS, columnOf, letterOf, makeCard, numberOf, POTS } from '../../rules/bingo';
import { callAll, deckOf, payouts, type Board, type Round } from '../../rules/hall';

/** The colour of each column: its balls and its letter on the card. */
export const COLUMN = ['#2460d8', '#d32f45', '#8b3fc4', '#12874f', '#e2790f'];

export class Bingo extends Calling {
  readonly pots = POTS;
  readonly names: PotName[] = [
    { id: 'five', name: ['Line', 'Línea'], cry: ['Five in a row!', '¡Cinco en línea!'], voice: 'pot/five' },
    { id: 'corners', name: ['Corners', 'Esquinas'], cry: ['Four corners!', '¡Cuatro esquinas!'], voice: 'pot/corners' },
    { id: 'full', name: ['Full card', 'Cartón lleno'], short: ['Full', 'Lleno'], cry: ['Bingo!', '¡Bingo!'], voice: 'g/bingo' },
  ];
  readonly prices = [30, 75, 150, 300, 600, 1500, 3000];
  readonly felt = deeper(FELTS.find(f => f.id === 'lagoon')!, 0.35);
  protected readonly rail = '#24337d';

  protected makeShow(): Show {
    return new BallShow(this.ctx, new BallSet(BALLS, n => ({ color: COLUMN[columnOf(n)], letter: letterOf(n) })), numberOf);
  }
  deal(many: number) { return Array.from({ length: many }, () => makeCard(this.rng)); }
  protected dealFriend() { return this.deal(1 + Math.floor(this.rng() * 3)); }
  protected round(seats: Board[][]): Round { return callAll(deckOf(ALL_BALLS, this.rng), this.pots, seats); }
  protected share(round: Round, size: number, seats: number) { return payouts(round.winners, size, seats); }
  protected words(id: string): [string, string] { const n = numberOf(id); return [`${letterOf(n)} ${n}`, `n/${n}`]; }
  protected feats(round: Round) { if (round.winners.full.includes(0)) this.ctx.feat('blackout'); }
  readonly unit = () => tr('Ball', 'Bola');
}

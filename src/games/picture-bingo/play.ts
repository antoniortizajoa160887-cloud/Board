/** Picture Bingo, in Spanish "Lotería de la Laguna": 36 painted cards, boards of sixteen pictures. */
import { two, type Two } from '../../lang';
import { Calling, type PotName, type Show } from '../../kit/calling';
import { CardMesh, loadCards } from '../../kit/cards';
import { loadPics, picFace } from '../../kit/pics';
import { CardShow } from '../../kit/shows';
import { deeper, FELTS } from '../../kit/table';
import { callAll, deckOf, payouts, type Board, type Round } from '../../rules/hall';
import { newBoard, PIC_IDS, PIC_POTS, picName } from '../../rules/pictures';

export class PictureBingo extends Calling {
  readonly pots = PIC_POTS;
  readonly names: PotName[] = [
    { id: 'five', name: ['Line', 'Línea'], cry: ['Four in a row!', '¡Cuatro en línea!'] },
    { id: 'full', name: ['Full board', 'Tabla llena'], short: ['Full', 'Llena'], cry: ['Bingo!', '¡Bingo!'], voice: 'bingo' },
  ];
  readonly prices = [10, 50, 100, 200, 500, 1000, 2000];
  readonly felt = deeper(FELTS.find(f => f.id === 'coral')!, 0.45);
  protected readonly rail = '#0f5a68';
  protected readonly hello: Two = ['Welcome! Pick your boards.', '¡Bienvenido! Elige tus tablas.'];

  protected async makeShow(): Promise<Show> {
    await Promise.all([loadCards(), loadPics()]);
    return new CardShow(this.ctx, id => { const c = new CardMesh(null); c.body.material[0] = picFace(id); return c; }, () => new CardMesh(null));
  }
  deal(many: number) { return Array.from({ length: many }, () => newBoard(this.rng)); }
  protected dealFriend() { return this.deal(1 + Math.floor(this.rng() * 3)); }
  protected round(seats: Board[][]): Round { return callAll(deckOf(PIC_IDS, this.rng), this.pots, seats); }
  protected share(round: Round, size: number, seats: number) { return payouts(round.winners, size, seats); }
  protected words(id: string): [string, string] { return [two(picName(id)), `pic/${id}`]; }
}

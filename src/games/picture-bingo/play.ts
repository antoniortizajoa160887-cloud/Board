/** Picture Bingo, in Spanish "Lotería de la Laguna": 36 painted cards, boards of sixteen pictures. */
import * as THREE from 'three';
import { picture } from '../../engine/assets';
import { lang, two, type Two } from '../../lang';
import { Calling, type PotName, type Show } from '../../kit/calling';
import { CardMesh, loadCards, ownFace } from '../../kit/cards';
import { fit, gold, rounded } from '../../kit/paint';
import { CardShow } from '../../kit/shows';
import { deeper, FELTS } from '../../kit/table';
import { callAll, deckOf, payouts, type Board, type Round } from '../../rules/hall';
import { newBoard, PIC_IDS, PIC_POTS, picName } from '../../rules/pictures';

const faces = new Map<string, THREE.MeshStandardMaterial>();
/** The painting in a gold frame, its name below. */
function faceOf(id: string, art: HTMLImageElement) {
  const key = `${lang.peek()} ${id}`;
  let m = faces.get(key);
  if (!m) {
    m = ownFace((g, w, h) => {
      g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, h);
      g.save(); rounded(g, 16, 16, w - 32, h - 84, 16); g.clip();
      g.drawImage(art, 16 - (h - 84 - (w - 32)) / 2, 16, h - 84, h - 84);
      g.restore();
      rounded(g, 16, 16, w - 32, h - 84, 16); g.lineWidth = 5; g.strokeStyle = gold(g, 0, 0, w, h); g.stroke();
      const name = two(picName(id));
      g.fillStyle = '#1b2147'; g.textAlign = 'center'; g.textBaseline = 'middle';
      fit(g, name, w - 36, 34, 700);
      g.fillText(name, w / 2, h - 35);
    });
    faces.set(key, m);
  }
  return m;
}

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
  private readonly art = new Map<string, HTMLImageElement>();

  protected async makeShow(): Promise<Show> {
    await Promise.all([loadCards(), ...PIC_IDS.map(async id => { this.art.set(id, await picture(`pics/${id}.webp`)); })]);
    return new CardShow(this.ctx, id => { const c = new CardMesh(null); c.body.material[0] = faceOf(id, this.art.get(id)!); return c; }, () => new CardMesh(null));
  }
  deal(many: number) { return Array.from({ length: many }, () => newBoard(this.rng)); }
  protected dealFriend() { return this.deal(1 + Math.floor(this.rng() * 3)); }
  protected round(seats: Board[][]): Round { return callAll(deckOf(PIC_IDS, this.rng), this.pots, seats); }
  protected share(round: Round, size: number, seats: number) { return payouts(round.winners, size, seats); }
  protected words(id: string): [string, string] { return [two(picName(id)), `pic/${id}`]; }
}

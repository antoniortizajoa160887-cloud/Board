/** Baccarat: bet on Player, Banker or a tie; the last cards can be peeled open by hand. */
import * as THREE from 'three';
import { signal } from '@preact/signals';
import { all } from '../../engine/assets';
import { sfx } from '../../engine/audio';
import type { Label } from '../../engine/labels';
import { Bets } from '../../kit/bets';
import { CARD_H, CardMesh, CARD_T, CARD_W, flipCard, loadCards, moveCard, type Place } from '../../kit/cards';
import { Casino } from '../../kit/casino';
import { Host } from '../../kit/host';
import { arcText, DISPLAY, FONT, gold, rounded } from '../../kit/paint';
import { halfRound } from '../../kit/shapes';
import { Shoe, Tray } from '../../kit/shoe';
import { HELD, squeeze } from '../../kit/squeeze';
import { feltOf, printEdge, Table, type Print } from '../../kit/table';
import { printZone, sector, Zones, type Zone } from '../../kit/zones';
import { num, tr } from '../../lang';
import { bacProfit, isPair, playCoup, total, type BacBet, type Coup, type PairBet } from '../../rules/baccarat';
import { shuffledDeck, type Card } from '../../rules/cards';
import { pref, setPref } from '../../state/save';
import type { Ctx } from '../registry';

type Side = 'player' | 'banker';
export type Bead = 'P' | 'B' | 'T';

const CARD_Z = -0.24, MID = 0.87, CZ = -2.4, FRONT = 3.05;
const BLUE = 'rgba(38,92,214,.5)', RED = 'rgba(196,28,52,.55)', GREEN = 'rgba(14,140,84,.55)';
const AREAS: { id: BacBet | PairBet; r: [number, number]; a: [number, number]; fill: string }[] = [
  { id: 'player', r: [4.24, 5.14], a: [-19.4, -0.28], fill: BLUE },
  { id: 'banker', r: [4.24, 5.14], a: [0.28, 19.4], fill: RED },
  { id: 'playerPair', r: [3.57, 4.18], a: [-22, -7.9], fill: BLUE },
  { id: 'tie', r: [3.57, 4.18], a: [-7.5, 7.5], fill: GREEN },
  { id: 'bankerPair', r: [3.57, 4.18], a: [7.9, 22], fill: RED },
];
const zones: Zone[] = AREAS.map(({ id, r, a }) => ({ id, path: sector(0, CZ, r[0], r[1], a[0], a[1]) }));

export class Baccarat extends Casino {
  /** Peeling the last cards by hand. */
  readonly slow = signal(pref<number>('bac.slow', 1) === 1);
  readonly road = signal<Bead[]>([...pref<string>('bac.road', '')] as Bead[]);
  private shoe!: Shoe;
  private tray!: Tray;
  private table!: Table;
  private deck: Card[] = [];
  private cards: Record<Side, CardMesh[]> = { player: [], banker: [] };
  private tags!: Record<Side, Label>;
  private over: (() => void) | null = null;

  constructor(ctx: Ctx) { super(ctx, 'baccarat'); }

  async open() {
    const { ctx } = this, { root, scope, labels } = ctx;
    await all([loadCards(), Host.seat(ctx, 'ollie').then(h => { this.host = h; })], ctx.loading);
    const shape = halfRound(8.4, -1.42, FRONT);
    this.table = new Table({ shape, felt: feltOf('midnight'), rail: '#5d1430', print: (g, at) => { printEdge(g, at, shape, 0.1); this.print(g, at); } });
    this.shoe = new Shoe(1.56, -1.08, -1.32, 0.78);
    this.tray = new Tray(-1.5, -1.08, 1.45, 0.78);
    const lamps = new Zones(zones);
    root.add(this.table, this.shoe, this.tray, lamps);
    this.tags = { player: labels.add(scope, new THREE.Vector3(-MID, 0, CARD_Z - 0.56), 'total'), banker: labels.add(scope, new THREE.Vector3(MID, 0, CARD_Z - 0.56), 'total') };
    this.bets = new Bets(ctx, { spot: id => this.spot(id), hand: { x: 0, z: 3.9 }, house: { x: 0, z: -1.25 }, most: id => (id === 'player' || id === 'banker' ? 25_000 : 5000), scale: 0.92, labelAt: { x: 0, z: 0.31 } });
    this.live(() => this.table.reprint());
    this.touch((x, z) => lamps.find(x, z), id => lamps.light(id ? [id] : []));
    this.look(0);
    this.host.play('wave');
    this.host.speak(tr('Player or Banker?', '¿Jugador o banca?'), 'bets', 2400);
    this.deck = shuffledDeck(this.rng, 8);
    this.phase.value = 'bet';
  }

  private look(ms: number, close = false) {
    const { stage } = this.ctx;
    stage.shadowBox(close ? 1.6 : 3.4, 0, close ? 1.4 : 0.5);
    stage.view(close
      ? { pitch: 68, fov: 32, see: [[-0.5, HELD, 2.0], [0.5, HELD, 2.0], [-0.5, HELD, 0.12], [0.5, HELD, 0.12]], align: 0.2, pad: 0.03 }
      : { pitch: 60, fov: 32, see: [[-1.72, 0, 2.1], [1.72, 0, 2.1], [0, 0.98, -1.95], [0, 0, 3.15]], align: 0.15, pad: 0.01 }, ms);
  }

  private spot(id: string) {
    const z = AREAS.find(a => a.id === id)!, a = (((z.a[0] + z.a[1]) / 2) * Math.PI) / 180, r = z.r[0] + (z.r[1] - z.r[0]) * (id === 'player' || id === 'banker' ? 0.66 : 0.6);
    return { x: Math.sin(a) * r, z: CZ + Math.cos(a) * r };
  }

  private print(g: CanvasRenderingContext2D, at: Print) {
    const { s } = at, name = { player: tr('PLAYER', 'JUGADOR'), banker: tr('BANKER', 'BANCA'), tie: tr('TIE', 'EMPATE'), playerPair: tr('PAIR', 'PAR'), bankerPair: tr('PAIR', 'PAR') };
    const pays = { player: '1 : 1', banker: '0.95 : 1', tie: '8 : 1', playerPair: '11 : 1', bankerPair: '11 : 1' };
    // The two places for the cards.
    for (const side of [-1, 1]) {
      const w = CARD_W * 2 + 0.2, d = CARD_H + 0.16;
      g.strokeStyle = at.felt.line; g.globalAlpha = 0.75; g.lineWidth = 0.013 * s;
      rounded(g, at.x(side * MID - w / 2), at.y(CARD_Z - d / 2), w * s, d * s, 0.09 * s); g.stroke();
      g.globalAlpha = 0.16; g.fillStyle = side < 0 ? '#5d8cff' : '#ff5470'; g.fill();
      g.globalAlpha = 0.34; g.fillStyle = at.felt.line; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `${0.24 * s}px ${DISPLAY}`; g.fillText(side < 0 ? name.player : name.banker, at.x(side * MID), at.y(CARD_Z));
      g.globalAlpha = 1;
    }
    AREAS.forEach((z, i) => {
      printZone(g, at, zones[i].path, z.fill);
      const main = z.id === 'player' || z.id === 'banker', mid = Math.PI / 2 - (((z.a[0] + z.a[1]) / 2) * Math.PI) / 180, depth = z.r[1] - z.r[0];
      g.fillStyle = main ? gold(g, 0, at.y(1.8), at.w, at.y(2.8)) : '#fff2d2';
      g.font = `${(main ? 0.25 : 0.165) * s}px ${DISPLAY}`;
      arcText(g, name[z.id], at.x(0), at.y(CZ), (z.r[0] + depth * (main ? 0.24 : 0.27)) * s, mid, 1.03, true);
      g.fillStyle = 'rgba(255,246,224,.85)'; g.font = `600 ${(main ? 0.125 : 0.115) * s}px ${FONT}`;
      arcText(g, pays[z.id], at.x(0), at.y(CZ), (z.r[1] - (main ? 0.1 : 0.09)) * s, mid, 1.02, true);
    });
  }

  toggleSlow(on: boolean) { this.slow.value = on; setPref('bac.slow', on ? 1 : 0); }
  /** The button that turns the peeled card at once. */
  turnOver() { this.over?.(); }

  // ---- the round --------------------------------------------------------------------------------

  private place(side: Side, i: number): Place {
    const x = side === 'player' ? -MID : MID;
    // The third card lies across, under the other two.
    return i < 2 ? { x: x + (i - 0.5) * (CARD_W + 0.05), z: CARD_Z, y: CARD_T * 0.6 } : { x, z: CARD_Z + CARD_H / 2 + CARD_W / 2 + 0.07, y: CARD_T * 0.8, turn: Math.PI / 2 };
  }
  private count() {
    for (const side of ['player', 'banker'] as const) {
      const open = this.cards[side].filter(c => c.shown).map(c => c.card!);
      this.tags[side].set(open.length ? String(total(open)) : '');
      this.tags[side].look('total');
    }
    this.ctx.stage.dirty();
  }

  private async bring(side: Side, card: Card) {
    const c = new CardMesh(card, false), i = this.cards[side].push(c) - 1;
    await this.host.deal(c, this.shoe.mouth, { ...this.place(side, i), up: false }, { turn: this.shoe.turn, ms: 420 });
  }
  /** Turns a card: Ollie does it, or the player peels it open. */
  private async show1(side: Side, i: number, mine: boolean) {
    const { scope } = this.ctx, c = this.cards[side][i], home = this.place(side, i);
    if (!mine) { this.host.point(home.x, home.z, 300); await flipCard(scope, c, true, 380); this.count(); return; }
    this.look(620, true);
    this.phase.value = 'peek';
    await squeeze(this.ctx, c, { x: 0, z: 1.3 }, home, new Promise<void>(r => { this.over = r; }));
    this.over = null;
    this.phase.value = 'busy';
    this.look(620);
    this.count();
    await scope.wait(360);
  }

  protected async round() {
    const { scope } = this.ctx;
    if (this.deck.length < 40) {
      this.deck = shuffledDeck(this.rng, 8);
      this.tray.pile.setCount(0);
      this.road.value = [];
      sfx('shuffle');
      this.host.speak(tr('Eight fresh decks.', 'Ocho barajas nuevas.'), 'shuffle');
      await scope.wait(900);
    }
    const coup = playCoup(() => this.deck.pop()!);
    // The side with more of the player's chips is theirs to open.
    const p = this.bets.get('player') + this.bets.get('playerPair'), b = this.bets.get('banker') + this.bets.get('bankerPair');
    const mine: Side | null = !this.slow.peek() || p === b ? null : p > b ? 'player' : 'banker';
    this.host.speak(tr('No more bets!', '¡No va más!'), 'nomore', 1300);
    for (const [side, i] of [['player', 0], ['banker', 0], ['player', 1], ['banker', 1]] as const) { void this.bring(side, coup[side][i]); await scope.wait(270); }
    await scope.wait(330);
    const first: Side = mine === 'player' ? 'banker' : 'player', second: Side = first === 'player' ? 'banker' : 'player';
    for (const side of [first, second]) {
      await this.show1(side, 0, false);
      await this.show1(side, 1, mine === side);
      await scope.wait(120);
    }
    if (coup.natural) this.host.speak(tr('A natural!', '¡Natural!'));
    for (const side of ['player', 'banker'] as const) {
      if (!coup[side][2]) continue;
      await scope.wait(260);
      this.host.speak(side === 'player' ? tr('A card for Player', 'Carta para jugador') : tr('A card for Banker', 'Carta para banca'), undefined, 1200);
      await this.bring(side, coup[side][2]);
      await this.show1(side, 2, mine === side);
    }
    await scope.wait(260);
    await this.settle(coup);
    // The cards go to the tray.
    await scope.wait(900);
    this.shout.value = null;
    const used = [...this.cards.player, ...this.cards.banker];
    this.cards = { player: [], banker: [] };
    this.count();
    await Promise.all(used.map((c, i) => moveCard(scope, c, { x: this.tray.position.x, z: this.tray.position.z, y: 0.12, up: false, turn: this.tray.turn, scale: this.tray.size }, 340, { delay: i * 45, sound: i % 2 ? null : undefined }).then(() => c.removeFromParent())));
    this.tray.add1(used.length);
  }

  private async settle(coup: Coup) {
    const { scope } = this.ctx, { winner } = coup, a = total(coup.player), z = total(coup.banker);
    const t = this.tally((id, amount) => bacProfit(id as BacBet | PairBet, amount, coup));
    this.tags.player.look(`total ${winner === 'player' ? 'win' : winner === 'banker' ? 'lose' : 'on'}`);
    this.tags.banker.look(`total ${winner === 'banker' ? 'win' : winner === 'player' ? 'lose' : 'on'}`);
    this.road.value = [...this.road.peek(), ({ player: 'P', banker: 'B', tie: 'T' } as const)[winner]].slice(-48);
    setPref('bac.road', this.road.peek().join(''));
    const text = { player: tr('Player wins', 'Gana jugador'), banker: tr('Banker wins', 'Gana banca'), tie: tr('Tie', 'Empate') }[winner];
    const pairs = isPair(coup.player) || isPair(coup.banker) ? ` · ${tr('a pair!', '¡un par!')}` : '';
    const sub = `${a} – ${z}${pairs}${t.net > 0 ? ` · +${num(t.net)}` : ''}`;
    const big = t.wins.some(([id]) => id === 'tie' || id.endsWith('Pair'));
    this.cheer(t.net > 0 ? (big ? 'big' : 'win') : t.paid === 0 && !t.lost.length ? 'push' : 'lose', text, sub,
      t.net > 0 ? [tr('Well done!', '¡Muy bien!'), big ? 'bigwin' : 'win'] : winner === 'tie' ? [tr('A tie!', '¡Empate!'), 'tie'] : [tr('Next time!', '¡La próxima!'), 'lose']);
    await scope.wait(700);
    await t.run();
    this.ctx.played({ won: t.net > 0 ? true : t.net < 0 ? false : null, gain: Math.max(0, t.net) });
  }
}

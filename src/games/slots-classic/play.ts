/** Anchor Sevens: three reels, five lines, anchors that double, and reels you may hold for one more spin. */
import { signal } from '@preact/signals';
import { sfx } from '../../engine/audio';
import { LineMachine, type Show } from '../../kit/lines';
import { tr } from '../../lang';
import { bestHold, DRUMS, FIVE_LINES, FRUITS, HOLD_CHANCE, judgeAnchor, spinAnchor, type Fruit } from '../../rules/anchor';
import { jackpot } from '../../state/save';
import type { Ctx } from '../registry';

export const COLORS = ['#ffd24a', '#38f0d8', '#ff6cc0', '#86adff', '#ff9440'];
export const picture = (s: Fruit) => `reels/classic/${s}.webp`;
const DEAR = new Set<Fruit>(['anchor', 'diamond', 'seven', 'bar3']);

export class Sevens extends LineMachine<Fruit> {
  protected readonly lines = FIVE_LINES;
  /** The reels the player keeps, while the machine offers it. */
  readonly holds = signal<boolean[] | null>(null);
  private stops = [2, 11, 19];

  constructor(ctx: Ctx) { super(ctx, 'sevens', [5, 10, 25, 50, 100, 250, 500, 1000], 25, 'moe'); }

  async open() {
    await this.build('classic', ['poker', 'nights'], Object.fromEntries(FRUITS.map(s => [s, picture(s)])) as Record<Fruit, string>, DRUMS, 3, { paper: '#fff6e2', shade: '#b58a58', fill: 0.94 });
    this.reels.show(this.stops);
    this.grid = judgeAnchor(this.stops, 5).grid;
    this.words(() => this.board());
    for (const s of [jackpot, this.pot]) this.ctx.scope.onEnd(s.subscribe(() => this.board()));
    this.phase.value = 'bet';
    this.friend?.play('wave');
  }

  private board() {
    if (this.holds.peek()) this.cabinet.sign?.say(tr('HOLD & SPIN', 'RETÉN Y GIRA'));
    else this.cabinet.sign?.say(this.sum, 'JACKPOT');
  }

  hold(r: number) {
    const h = this.holds.peek();
    if (!h) return;
    this.holds.value = h.map((on, i) => (i === r ? !on : on));
    sfx('disc', { rate: h[r] ? 0.9 : 1.15 });
    this.light();
  }
  private light() { const h = this.holds.peek(); this.reels.look(r => (h?.[r] ? { glow: 0.45, light: 1.05 } : { light: h ? 0.62 : 1 })); }

  protected override wanted(s: Fruit) { return DEAR.has(s); }

  protected async round(bet: number) {
    const held = this.holds.peek();
    this.holds.value = null;
    this.board();
    this.feedJackpot(bet);
    const result = spinAnchor(this.rng, bet, this.stops.map((s, r) => (held?.[r] ? s : null)));
    const { grid } = result, pay = result.pay + (result.jackpot ? this.takeJackpot() : 0);
    this.owe(pay);
    // The last reel takes its time when two of the dear ones already lie on a line.
    const close = FIVE_LINES.some(l => { const [a, b] = [grid[0][l[0]], grid[1][l[1]]]; return DEAR.has(a) && DEAR.has(b) && (a === b || a === 'anchor' || b === 'anchor'); });
    await this.turn(result.stops, grid, { held: held ?? undefined, tease: r => r === 2 && close });
    this.stops = result.stops;
    this.present([...result.lines].sort((a, b) => b.pay - a.pay).map((w): Show => ({ cells: FIVE_LINES[w.line].slice(0, w.count).map((row, r) => [r, row]), path: FIVE_LINES[w.line], color: COLORS[w.line], pay: w.pay })));
    if (result.jackpot) this.cheerJackpot();
    await this.pay(pay, bet, result.jackpot ? 4 : undefined);
    if (pay || held || this.rng() >= HOLD_CHANCE) return;
    const best = bestHold(result.stops);
    if (best.worth < best.open * 1.1) return;
    this.holds.value = best.held;
    this.note.value = tr('Keep the lit reels and spin again', 'Retén los rodillos iluminados y gira');
    this.board();
    this.light();
    sfx('bell');
    return 'hold';
  }
}

/** Lagoon Nights: five reels, ten lines, and moons that open free spins. */
import { sfx } from '../../engine/audio';
import { announce } from '../../kit/voice';
import { signal } from '@preact/signals';
import { LineMachine, type Show } from '../../kit/lines';
import { num, tr } from '../../lang';
import { gridAt, judge, LINES, spin, STRIPS, SYMBOLS, type NightSpin, type Sym } from '../../rules/slots';
import { jackpot, pref, setPref } from '../../state/save';
import type { Ctx } from '../registry';

export const COLORS = ['#ffd24a', '#38f0d8', '#ff6cc0', '#86adff', '#ff9440', '#bb8bff', '#84ff94', '#ff7474', '#ffe98a', '#5fd0ff'];
const NIGHT = { paper: '#2b3796', shade: '#0b0f3c' }, MOONLIGHT = { paper: '#7a3cc4', shade: '#250b52' };
export const picture = (s: Sym) => `reels/nights/${s}.webp`;

export class Nights extends LineMachine<Sym> {
  protected readonly lines = LINES;
  /** The free spins that run now: how many are left, of how many, and what they won so far. */
  readonly free = signal<{ left: number; of: number; won: number } | null>(null);

  constructor(ctx: Ctx) { super(ctx, 'nights', [10, 20, 50, 100, 250, 500, 1000], 50, 'ollie'); }

  async open() {
    await this.build('nights', ['classic', 'reef'], Object.fromEntries(SYMBOLS.map(s => [s, picture(s)])) as Record<Sym, string>, STRIPS, 3, NIGHT);
    const first = [3, 9, 14, 21, 30];
    this.reels.show(first);
    this.grid = gridAt(first);
    this.words(() => this.board());
    for (const s of [jackpot, this.pot]) this.ctx.scope.onEnd(s.subscribe(() => this.board()));
    // Free spins that were left behind go on.
    const [left, of, won, bet] = pref<number[]>('nights.free', []);
    if (left > 0) { this.bet.value = bet; this.ctx.scope.run(async () => { await this.ctx.scope.wait(700); await this.moonlight(left, of, won, bet); this.phase.value = 'bet'; }); }
    else this.phase.value = 'bet';
    this.friend?.play('wave');
  }

  private board() {
    const f = this.free.peek();
    if (f) this.cabinet.sign?.say(`${f.left}`, tr('FREE SPINS', 'GIROS GRATIS'));
    else this.cabinet.sign?.say(this.sum, 'JACKPOT');
  }

  protected override wanted(s: Sym) { return s === 'moon'; }

  protected async round(bet: number) {
    this.feedJackpot(bet);
    const result = spin(this.rng, bet);
    let pay = result.pay;
    if (result.jackpot) pay += this.takeJackpot();
    this.owe(pay);
    if (result.free) setPref('nights.free', [result.free, result.free, 0, bet]);
    await this.play(result);
    await this.pay(pay, bet, result.jackpot ? 4 : undefined);
    if (result.free) await this.moonlight(result.free, result.free, 0, bet);
  }

  /** Turns the reels and shows what came. */
  private async play(result: NightSpin) {
    const { grid, lines, moons } = result, { fx } = this.ctx;
    const before = (r: number) => moons.filter(m => m[0] < r).length;
    await this.turn(result.stops, grid, {
      // Two moons, or otter coins on the whole middle line so far: the next reel takes its time.
      tease: r => before(r) >= 2 || (r > 2 && grid.slice(0, r).every(col => col[1] === 'jackpot')),
      landed: r => moons.filter(m => m[0] === r).forEach(([c, row]) => { sfx('gem', { rate: 0.9 + before(c) * 0.12 }); const p = this.reels.spot(c, row); fx.sparks(this.onScreen(p.x, p.y), '#cfd8ff', 12); }),
    });
    const shows: Show[] = [...lines].sort((a, b) => b.pay - a.pay).map(w => ({ cells: LINES[w.line].slice(0, w.count).map((row, r) => [r, row]), path: LINES[w.line], color: COLORS[w.line], pay: w.pay }));
    if (result.free) shows.unshift({ cells: moons, pay: result.pay - lines.reduce((a, w) => a + w.pay, 0) });
    this.present(shows);
    if (result.jackpot) this.cheerJackpot();
  }

  /** The free spins: the reels turn violet and every win counts double. */
  private async moonlight(left: number, of: number, won: number, bet: number) {
    const { scope, fx } = this.ctx;
    this.ctx.feat('free');
    this.auto.value = 0;
    this.phase.value = 'busy';
    this.free.value = { left, of, won };
    this.board();
    this.note.value = tr(`${left} free spins! Every win counts double.`, `¡${left} giros gratis! Cada premio vale el doble.`);
    this.cabinet.lamps = 'jackpot';
    sfx('level');
    announce('o/free');
    fx.confetti(70);
    this.friend?.play('cheer');
    await Promise.all([this.reels.paper(MOONLIGHT.paper, MOONLIGHT.shade), scope.wait(1900)]);
    while (left > 0) {
      const result = spin(this.rng, bet, 2);
      left += result.free - 1; of += result.free;
      let gain = result.pay;
      if (result.jackpot) gain += this.takeJackpot();
      won += gain;
      this.owe(won);
      setPref('nights.free', [left, of, 0, bet]);
      this.free.value = { left, of, won: won - gain };
      this.board();
      this.note.value = '';
      this.won.value = won - gain;
      await this.play(result);
      if (gain) { sfx('win', { vol: 0.6 }); this.cabinet.lamps = 'win'; await scope.tween(520, k => { this.won.value = Math.round(won - gain * (1 - k)); }); }
      if (result.free) { sfx('level'); this.note.value = tr(`${result.free} more free spins!`, `¡${result.free} giros gratis más!`); await scope.wait(1300); }
      await scope.wait(gain ? 900 : 260);
    }
    setPref('nights.free', []);
    this.free.value = null;
    this.note.value = tr('The free spins won', 'Los giros gratis dieron') + ' ' + num(won);
    await this.pay(won, bet, won >= bet * 10 ? undefined : 0);
    this.note.value = '';
    await this.reels.paper(NIGHT.paper, NIGHT.shade);
    this.board();
  }

  /** For the screen checks. */
  force(stops: number[]) { return judge(stops, this.bet.peek()); }
}

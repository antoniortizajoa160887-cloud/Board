/** Keno: pick up to ten of 80 numbers, twenty balls come out and the last one is gold. */
import * as THREE from 'three';
import { batch, signal } from '@preact/signals';
import { loop, sfx } from '../../engine/audio';
import { comfort, praise } from '../../kit/voice';
import { all } from '../../engine/assets';
import { num, tr } from '../../lang';
import { tooFew } from '../../kit/bets';
import type { Shout } from '../../kit/casino';
import { BallSet, BigBall, Globe, Rail } from '../../kit/globe';
import { Host } from '../../kit/host';
import { halfRound } from '../../kit/shapes';
import { FELTS, printEdge, Table } from '../../kit/table';
import { drawKeno, kenoPay, quickPick } from '../../rules/keno';
import { makeRng } from '../../rules/rng';
import { addChips, chips, pref, setPref } from '../../state/save';
import type { Ctx } from '../registry';

export const BETS = [5, 10, 25, 50, 100, 250, 500, 1000, 2500];
export const MOST = 10;
/** Five bands of sixteen numbers: two rows of the board share the colour of their balls. */
export const BAND = ['#1f56d6', '#0d9488', '#c2410c', '#a21caf', '#4d7c0f'];
export const bandOf = (n: number) => Math.floor((n - 1) / 16);

const HERO = new THREE.Vector3(-0.12, 0.98, 0.3);
const GOLD = { color: '#d99a12' };

export class Keno {
  readonly phase = signal<'busy' | 'pick' | 'draw' | 'over'>('busy');
  readonly shout = signal<Shout | null>(null);
  readonly picks = signal<number[]>(pref<number[]>('keno.picks', []).filter(n => n >= 1 && n <= 80).slice(0, MOST));
  readonly drawn = signal<ReadonlySet<number>>(new Set());
  /** The gold number, once it is out. */
  readonly gold = signal(0);
  readonly step = signal<number>(Math.min(BETS.length - 1, pref<number>('keno.bet', 2)));
  readonly quick = signal<boolean>(pref<number>('hall.quick', 0) === 1);
  readonly result = signal<{ hits: number; got: number; double: boolean } | null>(null);
  private readonly rng = makeRng((Math.random() * 2 ** 32) >>> 0);
  private host!: Host;
  private globe!: Globe;
  private rail!: Rail;
  private big!: BigBall[];
  private due = 0;

  constructor(readonly ctx: Ctx) {}

  get bet() { return BETS[this.step.value]; }
  get hits() { return this.picks.value.filter(n => this.drawn.value.has(n)).length; }

  async open() {
    const { ctx } = this, { stage, scope, root } = ctx;
    await all([Host.seat(ctx, 'coral', { x: 0.86, z: -1.5, size: 2.35, sink: 0.95, turn: -8, lean: 14, bubble: [-0.62, 1.1] }).then(h => { this.host = h; })], ctx.loading);
    const shape = halfRound(5.2, -1.12, 2.1), set = new BallSet(80, n => ({ color: BAND[bandOf(n)] }));
    root.add(new Table({ shape, felt: FELTS.find(f => f.id === 'midnight')!, rail: '#5b1d55', print: (g, at) => printEdge(g, at, shape, 0.1) }));
    this.globe = new Globe(scope, set, 0.6);
    this.globe.position.set(-0.98, 0, -0.42);
    this.rail = new Rail(scope, set, 10, 0.145, 2);
    this.rail.position.set(0, 0, 0.62);
    this.big = [new BigBall(set, 0.38), new BigBall(set, 0.38)];
    root.add(this.globe, this.rail, ...this.big);
    this.globe.fill();
    this.globe.blow(true);
    const look = () => stage.view({ pitch: 24, fov: 30, see: [[-1.72, 0, 1.2], [1.72, 0, 1.2], [-0.98, 1.72, -0.6], [0.8, 1.32, -1.5], [0, 0, 1.3]], align: 0.8, pad: 0.012 });
    stage.shadowBox(2.6, 0, 0);
    look();
    scope.onEnd(stage.onResize(look));
    // Leaving during the draw: the win is already known and still belongs to the player.
    scope.onEnd(() => { if (this.due) { addChips(this.due); setPref('table', 0); } });
    ctx.input.onAny = () => { if (this.phase.peek() === 'draw') scope.hurry(500); };
    this.host.play('wave');
    this.host.tell('o/lucky', 2600);
    this.phase.value = 'pick';
  }

  /** Any change of the numbers starts a fresh ticket. */
  private fresh() {
    if (this.phase.peek() === 'draw' || this.phase.peek() === 'busy') return false;
    if (this.phase.peek() === 'over') this.clear();
    this.phase.value = 'pick';
    return true;
  }
  private clear() {
    batch(() => { this.drawn.value = new Set(); this.gold.value = 0; this.result.value = null; this.shout.value = null; });
    this.rail.empty();
    this.big.forEach(b => { b.visible = false; });
    this.globe.fill();
  }
  private keep(list: number[]) { this.picks.value = list; setPref('keno.picks', list); }

  toggle(n: number) {
    if (!this.fresh()) return;
    const now = this.picks.peek();
    if (now.includes(n)) { sfx('pick', { vol: 0.5, rate: 0.85 }); this.keep(now.filter(k => k !== n)); }
    else if (now.length >= MOST) { sfx('no'); this.ctx.toast(tr('Ten numbers are the most.', 'Diez números son el máximo.'), 'info'); }
    else { sfx('pick', { vol: 0.6, rate: 1 + now.length * 0.04 }); this.keep([...now, n]); }
  }
  lucky(many: number) {
    if (!this.fresh()) return;
    sfx('shuffle', { vol: 0.4, rate: 1.3 });
    this.keep(quickPick(many, this.rng));
  }
  wipe() { if (this.fresh() && this.picks.peek().length) { sfx('take', { vol: 0.5 }); this.keep([]); } }
  setBet(i: number) { this.step.value = i; setPref('keno.bet', i); }
  setQuick(on: boolean) { this.quick.value = on; setPref('hall.quick', on ? 1 : 0); }

  start() {
    const now = this.phase.peek(), mine = this.picks.peek();
    if ((now !== 'pick' && now !== 'over') || !mine.length) return;
    if (chips.peek() < this.bet) { tooFew(this.ctx); return; }
    this.clear();
    this.phase.value = 'draw';
    this.ctx.scope.run(() => this.game(mine, this.bet));
  }

  private async game(mine: number[], bet: number) {
    const { scope, fx, stage } = this.ctx, balls = drawKeno(this.rng), last = balls[balls.length - 1];
    const hits = mine.filter(n => balls.includes(n)).length, double = mine.includes(last), got = kenoPay(mine.length, hits, bet, double);
    this.due = got;
    addChips(-bet);
    setPref('table', got);
    sfx('chip');
    this.host.look(-0.9, 0, 0.9);
    this.globe.blow(true);
    await scope.wait(this.quick.peek() ? 350 : 900);
    let landing: Promise<void> = Promise.resolve();
    for (let i = 0; i < balls.length; i++) {
      const n = balls[i], big = this.big[i % 2], gold = i === balls.length - 1, fast = this.quick.peek();
      const ms = gold ? 1300 : fast ? 190 : 400;
      let stop: ((fade?: number) => void) | null = null;
      if (gold) {
        await landing;
        await scope.wait(fast ? 150 : 350);
        stop = loop('roll', 0.4);
        this.host.tell('o/gold', 1500);
        scope.onEnd(() => stop?.(0.1));
      }
      await Promise.all([this.globe.draw1(big, n, HERO, ms), landing]);
      stop?.(0.15);
      if (gold) { big.show(n, GOLD); fx.stars(stage.project(HERO), 8, '#ffe28a'); sfx('bell', { vol: 0.6 }); }
      const mineToo = mine.includes(n);
      batch(() => { this.drawn.value = new Set([...this.drawn.peek(), n]); if (gold) this.gold.value = n; });
      if (mineToo) sfx('gem', { vol: 0.7, rate: 0.9 + 0.06 * this.hits });
      else if (!gold) sfx('pop', { vol: 0.32, rate: 0.9 + 0.2 * (i / 20) });
      if (gold && double && got) { fx.sparks(stage.project(HERO), '#ffd873', 20); await scope.wait(500); }
      await scope.wait(gold ? 700 : fast ? 40 : 90);
      landing = this.rail.fillNext(big, n, fast ? 150 : 260, gold ? '#ffcb45' : undefined).then(() => sfx('ball', { vol: 0.22 }));
      landing.catch(() => {});
    }
    await landing;
    this.globe.blow(false);
    this.finish(mine.length, bet, hits, got, double);
  }

  private finish(picks: number, bet: number, hits: number, got: number, double: boolean) {
    const { fx, stage } = this.ctx;
    addChips(got);
    this.due = 0;
    setPref('table', 0);
    const big = got >= bet * 20, words = tr(`${hits} of ${picks}!`, `¡${hits} de ${picks}!`);
    batch(() => {
      this.result.value = { hits, got, double: double && got > 0 };
      this.phase.value = 'over';
      if (got > bet) this.shout.value = { text: words, sub: `${double ? '2 × ' : ''}+${num(got)}`, tone: big ? 'big' : 'win', x: stage.safe.x, w: stage.safe.w };
    });
    if (got > bet) {
      sfx(big ? 'bigwin' : 'win');
      fx.confetti(big ? 120 : 50);
      this.host.play(big ? 'victory' : 'cheer');
      this.host.andThen(big ? 'g/big' : praise());
      this.ctx.scope.run(async () => { await this.ctx.scope.wait(big ? 3200 : 2200); this.shout.value = null; });
    } else if (got > 0) { sfx('coins', { vol: 0.5 }); this.host.play('talk'); } else { sfx('lose', { vol: 0.5 }); this.host.play('shrug'); this.host.andThen(comfort()); }
    this.host.relax();
    if (hits >= 8) this.ctx.feat('keno8');
    this.ctx.played({ won: got > bet, gain: Math.max(0, got - bet) });
  }
}

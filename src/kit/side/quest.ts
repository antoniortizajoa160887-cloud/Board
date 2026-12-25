/** Games made of levels that open one after the other: the chosen level lives behind the map, and a round picture opens and shuts in between. */
import { signal } from '@preact/signals';
import { sfx, type Track } from '../../engine/audio';
import { easeInOut } from '../../engine/clock';
import { Arcade } from '../arcade';
import { pref, setPref } from '../../state/save';

export interface Intro { title: string; sub: string; track: Track }

export abstract class Quest extends Arcade {
  /** The level the map points at, and the stars reached in every level. */
  readonly pick = signal(0);
  readonly stars = signal<number[]>([]);
  /** The goal is reached; what follows is only watched. */
  protected cheering = false; protected laid = -1; private busy = false;

  protected abstract readonly levels: number;
  /** What opens and shuts (1 = shut). */
  protected abstract get curtain(): { shut: number };
  /** Builds a level, if it does not stand yet, and puts the hero at its start. */
  protected abstract lay(i: number): Promise<void>;
  /** What is announced when a level begins. */
  protected abstract intro(i: number): Intro;
  /** Just before the hero may run, and when everything on screen has to go. */
  protected onBegin() { /* hints */ }
  protected onClear() { /* cards */ }

  /** Which level to offer first: the last one played, or the one after it when that is still to do. */
  protected offer() { const s = this.stars.peek(), next = s.findIndex(n => !n), last = pref<number>(`${this.id}.level`, 0); this.pick.value = last < this.levels && this.isOpen(last) ? (s[last] && next === last + 1 ? next : last) : Math.max(0, next); }
  /** Remembers the light of the room, which the levels change. */
  protected keepLight() { const { stage, scope } = this.ctx, l = [stage.key, stage.rim, stage.fill] as const, k = l.map(o => o.intensity); scope.onEnd(() => l.forEach((o, i) => { o.intensity = k[i]; })); }
  isOpen(i: number) { return i === 0 || (this.stars.peek()[i - 1] ?? 0) > 0; }
  protected wipe(to: 0 | 1, ms = 420) { const v = this.curtain, from = v.shut; return this.ctx.scope.tween(ms, k => { v.shut = from + (to - from) * k; }, easeInOut); }

  /** Points the map at a level and shows its beginning behind the card. A second tap starts it. */
  choose(i: number) {
    i = (i + this.levels) % this.levels; if (this.phase.peek() !== 'ready') return; if (i === this.pick.peek()) { if (this.isOpen(i)) this.go(); return; }
    this.pick.value = i; sfx('tap'); if (!this.busy) this.follow();
  }
  private follow() {
    this.busy = true;
    this.ctx.scope.run(async () => { while (this.phase.peek() === 'ready' && this.laid !== this.pick.peek()) { await this.wipe(1, 260); await this.lay(this.pick.peek()); } if (this.phase.peek() === 'ready') await this.wipe(0, 380); this.busy = false; });
  }
  protected fresh() { /* a level is laid by go() */ }
  protected chips() { return 0; }

  /** From the map, or from one level to the next. */
  go() { if (this.phase.peek() !== 'ready') return; if (!this.isOpen(this.pick.peek())) { sfx('no'); return; } this.play(); }
  /** Another go at the same level. */
  again() { if (this.phase.peek() === 'ready' || this.phase.peek() === 'busy') return; this.play(); }
  next() { this.pick.value = Math.min(this.levels - 1, this.pick.peek() + 1); this.play(); }
  protected onward() { if (this.cheering && this.pick.peek() < this.levels - 1) this.next(); else this.again(); }
  private sweep() { this.onClear(); this.shout.value = null; this.cheering = false; }
  map() { this.round++; this.letGo(); this.sweep(); this.phase.value = 'ready'; this.tune('arcade'); this.ctx.scope.run(async () => { this.busy = true; await this.wipe(1, 300); await this.lay(this.pick.peek()); await this.wipe(0); this.busy = false; }); }

  private play() {
    const { scope } = this.ctx, i = this.pick.peek(), round = ++this.round, info = this.intro(i); this.phase.value = 'busy'; this.sweep(); setPref(`${this.id}.level`, i); sfx('whoosh', { vol: 0.5, rate: 0.8 });
    scope.run(async () => {
      while (this.busy) await scope.wait(50); await this.wipe(1, 360); if (round !== this.round) return; await this.lay(i); await scope.wait(120); if (round !== this.round) return;
      this.tune(info.track); this.begin(); this.onBegin(); this.say(info.title, 'push', 1700, info.sub); await this.wipe(0, 520);
    });
  }
  /** Keeps the better stars; answers how many are new. */
  protected reward(i: number, n: number) { const before = this.stars.peek()[i] ?? 0; if (n > before) this.stars.value = this.stars.peek().map((v, j) => (j === i ? n : v)); return Math.max(0, n - before); }
}

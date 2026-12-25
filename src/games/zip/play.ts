/** Zip: sixteen levels in four worlds, run in jet shoes. */
import { signal } from '@preact/signals';
import { sfx } from '../../engine/audio';
import { easeInOut } from '../../engine/clock';
import { Arcade, type Press } from '../../kit/arcade';
import { num, tr, two } from '../../lang';
import { FULL, Run, type Event } from '../../rules/zip';
import { LEVELS, WORLDS, loadLevel } from '../../rules/zipLevels';
import type { Treat } from '../../kit/treats';
import { addChips, pref, profile, save, setPref } from '../../state/save';
import type { Ctx } from '../registry';
import { Guide } from './guide';
import { ZipView } from './view';

/** What the last card shows. */
export interface Done { stars: number; before: number; time: number; best: boolean; pearls: number; all: number; gain: number; clean: boolean; shells: boolean }

const POWER: [Treat, number][] = [['magnet', 11], ['star', 7]];

export class Zip extends Arcade {
  /** The level the map points at, and what was reached in every level. */
  readonly pick = signal(0);
  readonly stars = signal<number[]>([]);
  readonly times = signal<number[]>([]);
  readonly pearls = signal(0);
  readonly shells = signal<boolean[]>([false, false, false]);
  readonly way = signal(0);
  readonly powers = signal<[Treat, number][]>([]);
  readonly charge = signal(1);
  readonly done = signal<Done | null>(null);
  readonly guide = new Guide();
  game!: Run;
  private view!: ZipView; private laid = -1; private busy = false; private over2 = false; private readonly quick = { a: false, b: false }; private streak = 0; private last = 0; private puff = 0;

  constructor(ctx: Ctx) { super(ctx, 'zip'); }

  async open() {
    const { stage, root, scope, loading } = this.ctx;
    this.stars.value = LEVELS.map((_, i) => profile.zip.stars[i] ?? 0); this.times.value = LEVELS.map((_, i) => pref<number[]>('zip.times', [])[i] ?? 0);
    const next = this.stars.peek().findIndex(n => !n), last = pref<number>('zip.level', 0); this.pick.value = this.isOpen(last) && last < LEVELS.length ? (this.stars.peek()[last] && next === last + 1 ? next : last) : Math.max(0, next);
    const back = { key: stage.key.intensity, rim: stage.rim.intensity, fill: stage.fill.intensity }; scope.onEnd(() => { stage.key.intensity = back.key; stage.rim.intensity = back.rim; stage.fill.intensity = back.fill; });
    loading(0.1); this.view = await ZipView.make(scope); root.add(this.view); loading(0.5); await this.lay(this.pick.peek()); loading(1); scope.run(() => this.wipe(0, 600));
  }
  /** Levels open one after the other. */
  isOpen(i: number) { return i === 0 || (this.stars.peek()[i - 1] ?? 0) > 0; }
  private wipe(to: 0 | 1, ms = 420) { const from = this.view.shut; return this.ctx.scope.tween(ms, k => { this.view.shut = from + (to - from) * k; }, easeInOut); }
  private async lay(i: number) {
    const { world, n } = LEVELS[i], level = loadLevel(i); if (this.laid !== i) { await this.view.lay(level, world, n, this.ctx.stage); this.laid = i; }
    this.game = new Run(level); this.view.start(this.game); this.tell(true);
  }
  /** Points the map at a level and shows its beginning behind the card. */
  choose(i: number) {
    i = (i + LEVELS.length) % LEVELS.length; if (this.phase.peek() !== 'ready') return; if (i === this.pick.peek()) { if (this.isOpen(i)) this.go(); return; }
    this.pick.value = i; sfx('tap'); if (!this.busy) this.follow();
  }
  /** To the next or the last world: its first level that is still to do. */
  world(by: number) { const w = (Math.floor(this.pick.peek() / 4) + by + WORLDS.length) % WORLDS.length, list = [0, 1, 2, 3].map(n => w * 4 + n), todo = list.find(i => this.isOpen(i) && !this.stars.peek()[i]) ?? list.filter(i => this.isOpen(i)).pop() ?? list[0]; this.choose(todo); }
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
  next() { this.pick.value = Math.min(LEVELS.length - 1, this.pick.peek() + 1); this.play(); }
  protected onward() { const d = this.done.peek(); if (d && this.pick.peek() < LEVELS.length - 1) this.next(); else this.again(); }
  map() { this.round++; this.letGo(); this.done.value = null; this.shout.value = null; this.guide.clear(); this.phase.value = 'ready'; this.tune('arcade'); this.ctx.scope.run(async () => { this.busy = true; await this.wipe(1, 300); await this.lay(this.pick.peek()); await this.wipe(0); this.busy = false; }); }

  private play() {
    const { scope } = this.ctx, i = this.pick.peek(), round = ++this.round, info = LEVELS[i]; this.phase.value = 'busy'; this.done.value = null; this.shout.value = null; this.guide.clear(); this.over2 = false; setPref('zip.level', i); sfx('whoosh', { vol: 0.5, rate: 0.8 });
    scope.run(async () => {
      while (this.busy) await scope.wait(50); await this.wipe(1, 360); if (round !== this.round) return; await this.lay(i); await scope.wait(120); if (round !== this.round) return;
      this.tune(info.chase ? 'action' : 'arcade'); this.begin(); this.guide.begin(this.game, i); this.say(two(info.name), 'push', 1700, info.chase ? tr('Run! It is right behind you', '¡Corre! Viene detrás de ti') : `${two(WORLDS[info.world].name)} ${info.n + 1}`); await this.wipe(0, 520);
    });
  }

  protected pressed(p: Press) { if (p === 'a' || p === 'up') this.quick.a = true; else if (p === 'b') this.quick.b = true; }
  protected letGo() { super.letGo(); this.quick.a = this.quick.b = false; }

  protected step(dt: number) {
    const { game: run, held, quick } = this, k = run.keys;
    k.dir = +held.right - +held.left; k.jump = held.a || held.up || quick.a; k.turbo = held.b || quick.b; k.down = held.down; run.step(dt); quick.a = quick.b = false;
    if (run.events.length) { const all = run.events; run.events = []; for (const e of all) { this.view.happen(e, this.ctx.stage); this.hear(e); } }
    if (run.hero.hover) { this.puff -= dt; if (this.puff < 0) { this.puff = 0.16; sfx('whoosh', { vol: 0.13, rate: 1.7 }); } }
    if (run.state === 'won' && !this.over2) { this.over2 = true; this.win(); return; } this.guide.watch(run); this.tell();
  }
  /** Numbers for the bar, changed only when they really change. */
  private tell(all = false) {
    const { game: run } = this, h = run.hero, set = <T,>(s: { value: T; peek(): T }, v: T) => { if (all || s.peek() !== v) s.value = v; };
    set(this.pearls, run.pearls); set(this.lives, run.hearts); if (all || run.shells.some((v, i) => v !== this.shells.peek()[i])) this.shells.value = [...run.shells];
    set(this.way, Math.round(Math.min(1, Math.max(0, (h.x - run.level.start.x) / (this.goal() - run.level.start.x))) * 100)); set(this.charge, Math.round((h.turbo > 0 ? 0 : 1 - Math.max(0, h.rest) / 0.6) * 12) / 12);
    const now = POWER.map(([p, full]): [Treat, number] => [p, Math.ceil(((p === 'magnet' ? h.magnet : h.star) / full) * 20) / 20]).filter(([, v]) => v > 0), old = this.powers.peek(); if (all || now.length !== old.length || now.some(([, v], i) => v !== old[i][1])) this.powers.value = now;
  }
  private goal() { return this.game.level.props.find(p => p.kind === 'goal')?.x ?? this.game.level.grid.w; }

  private hear(e: Event) {
    const { game: run } = this, at = this.view.above();
    switch (e.what) {
      case 'jump': sfx('jump', { vol: 0.5 }); break;
      case 'jet': sfx('jump', { vol: 0.42, rate: 1.35 }); sfx('whoosh', { vol: 0.4, rate: 1.4 }); break;
      case 'turbo': sfx('whoosh', { vol: 0.7, rate: 1.2 }); this.thump(); break;
      case 'land': if (e.n > 9) sfx('land', { vol: Math.min(0.55, e.n * 0.03) }); break;
      case 'pearl': this.streak = run.time - this.last < 0.7 ? this.streak + 1 : 0; this.last = run.time; sfx('gem', { vol: 0.34, rate: 0.9 + Math.min(this.streak, 16) * 0.035 }); break;
      case 'crate': sfx('wood', { vol: 0.75, rate: 0.85 }); this.thump(); break;
      case 'bonus': sfx('coins', { vol: 0.7 }); sfx('knock', { vol: 0.5 }); this.rise(at, '+5'); this.thump(); break;
      case 'bonk': sfx('knock', { vol: 0.35 }); break;
      case 'crumble': sfx('wood', { vol: 0.3, rate: 1.3 }); break;
      case 'spring': sfx('spring', { vol: 0.7 }); this.thump(); break;
      case 'boost': sfx('power', { vol: 0.45, rate: 1.5 }); break;
      case 'rope': sfx('slide', { vol: 0.6 }); break;
      case 'lantern': sfx('bell', { vol: 0.75 }); this.rise(at, tr('Saved!', '¡Guardado!')); break;
      case 'shake': sfx('disc', { vol: 0.5, rate: 0.7 }); break;
      case 'crack': sfx('brick', { vol: 0.6, rate: 0.8 }); break;
      case 'shell': { const n = run.shells.filter(Boolean).length; sfx('star', { vol: 0.9 }); this.rise(at, tr(`Sun shell ${n} of 3`, `Concha de sol ${n} de 3`), 'big'); this.thump(); break; }
      case 'magnet': sfx('power', { vol: 0.7 }); this.rise(at, tr('Pearl magnet', 'Imán de perlas'), 'big'); break;
      case 'shield': sfx('power', { vol: 0.7 }); this.rise(at, tr('Bubble shield', 'Escudo burbuja'), 'big'); break;
      case 'star': sfx('power', { vol: 0.8, rate: 1.15 }); this.rise(at, tr('Turbo star!', '¡Estrella turbo!'), 'big'); break;
      case 'heart': sfx('power', { vol: 0.7, rate: 0.9 }); this.rise(at, tr('+1 heart', '+1 corazón'), 'big'); break;
      case 'out': sfx('hit', { vol: 0.6 }); this.thump(); break;
      case 'pop': sfx('pop', { vol: 0.8 }); this.thump(); this.rise(at, tr('Shield gone', 'Adiós escudo'), 'bad'); break;
      case 'hurt': sfx('hurt', { vol: 0.8 }); this.thump(true); break;
      case 'bite': sfx('munch', { vol: 0.9 }); sfx('hurt', { vol: 0.6 }); this.thump(true); break;
      case 'fall': sfx('splash', { vol: 0.7 }); this.thump(true); break;
      case 'lost': sfx('lose', { vol: 0.7 }); this.say(tr('One more try!', '¡Otra vez!'), 'push', 1700, tr('Back to the last lantern', 'Vuelves a la última linterna')); break;
      case 'again': case 'back': sfx('pop', { vol: 0.6, rate: 1.2 }); break;
      case 'goal': sfx('level', { vol: 1 }); break;
    }
  }

  private win() {
    const { game: run, ctx } = this, { scope, fx } = ctx, i = this.pick.peek(), n = run.stars, before = this.stars.peek()[i], old = this.times.peek()[i], best = !old || run.time < old, gain = 25 + 2 * run.pearls + 50 * Math.max(0, n - before), round = this.round;
    this.tell(); this.phase.value = 'busy'; this.letGo(); this.guide.clear(); this.score.value = run.points; addChips(gain);
    if (n > before) { this.stars.value = this.stars.peek().map((v, j) => (j === i ? n : v)); profile.zip.stars = [...this.stars.peek()]; } if (best) { this.times.value = this.times.peek().map((v, j) => (j === i ? Math.round(run.time * 10) / 10 : v)); setPref('zip.times', [...this.times.peek()]); }
    save(); ctx.played({ won: true, gain, score: run.points }); if (this.stars.peek().slice(0, 4).every(Boolean)) ctx.feat('zip1'); if (n === 3) ctx.feat('zip3');
    fx.confetti(120); this.say(tr('You made it!', '¡Lo lograste!'), 'big', 1900);
    scope.run(async () => { await scope.wait(700); sfx('cheer', { vol: 0.6 }); await scope.wait(1500); if (round !== this.round) return; this.shout.value = null; this.done.value = { stars: n, before, time: run.time, best: best && old > 0, pearls: run.pearls, all: run.level.items.filter(o => o.kind === 'pearl').length, gain, clean: run.clean, shells: run.shells.every(Boolean) }; this.phase.value = 'over'; });
  }

  protected show(dt: number) {
    if (!this.view || !this.game) return; const { game: run, view } = this, phase = this.phase.peek();
    // Behind the map the level lives; Zip waits at its start. After the goal he cheers.
    if (phase === 'ready' || (phase === 'busy' && !this.over2)) { if (run.level.chase) run.time += dt; else if (run.state === 'run') { run.keys.dir = 0; run.keys.jump = run.keys.turbo = false; run.step(Math.min(dt, 1 / 30)); run.events = []; } }
    view.draw(this.ctx.stage, dt);
  }
  /** m:ss.s */
  static clock(s: number) { const m = Math.floor(s / 60), r = s - m * 60; return `${num(m)}:${r < 10 ? '0' : ''}${r.toFixed(1)}`; }
  get full() { return FULL; }
}

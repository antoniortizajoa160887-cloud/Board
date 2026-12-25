/** Storm Fort: four missions against the wind-up soldiers and their captains. */
import { signal } from '@preact/signals';
import * as THREE from 'three';
import { loop, sfx } from '../../engine/audio';
import { announce } from '../../kit/voice';
import type { Press } from '../../kit/arcade';
import { Quest } from '../../kit/side/quest';
import { num, tr, two, type Two } from '../../lang';
import { calm } from '../../platform';
import { Siege, type Event, type Gift, type Weapon } from '../../rules/storm';
import type { BossKind } from '../../rules/stormBoss';
import { loadMission, MISSIONS } from '../../rules/stormLevels';
import { addChips, pref, save, setPref } from '../../state/save';
import type { Ctx } from '../registry';
import { stormGuide } from './guide';
import { StormView } from './view';

/** What the last card shows. */
export interface Report { stars: number; points: number; best: boolean; time: number; freed: number; clean: boolean; gain: number }
export const CAPTAINS: Record<BossKind, Two> = { crab: ['Captain Pincer', 'Capitán Pinza'], puffer: ['Baron Balloon', 'Barón Globo'], robot: ['Iron Rivet', 'Remache de Hierro'], octo: ['Admiral Inkwell', 'Almirante Tintero'] };
export const GIFTS: Record<Gift | Weapon, Two> = {
  bubble: ['Bubbles', 'Burbujas'], fan: ['Fan shot', 'Tiro abanico'], big: ['Giant bubble', 'Burbuja gigante'], seek: ['Homing pearls', 'Perlas guiadas'], jet: ['Water jet', 'Chorro de agua'],
  heart: ['+1 heart', '+1 corazón'], shield: ['Bubble shield', 'Escudo burbuja'], wave: ['Giant wave', 'Ola gigante'],
};

export class Storm extends Quest {
  /** Best points in every mission. */
  readonly tops = signal<number[]>([]);
  readonly weapon = signal<[Weapon, number]>(['bubble', 1]);
  readonly waves = signal(1);
  readonly freed = signal<boolean[]>([false, false, false]);
  readonly way = signal(0);
  readonly boss = signal<{ kind: BossKind; part: number; dizzy: boolean } | null>(null);
  readonly times = signal(1);
  readonly done = signal<Report | null>(null);
  /** Zip looks for a target by himself and shoots at it. */
  /** Aims and shoots by himself: on by default on glass, off with keys. */ readonly help = signal<number>(pref<number>('storm.help', matchMedia('(hover: hover) and (pointer: fine)').matches ? 0 : 1));
  readonly guide = stormGuide();
  game!: Siege;
  protected readonly levels = MISSIONS.length; private view!: StormView; private readonly quick = { a: false, b: false, c: false }; private readonly thumb = { x: 0, y: 0 }; private quiet: Record<string, number> = {}; private rain: ((fade?: number) => void) | null = null;

  constructor(ctx: Ctx) { super(ctx, 'storm'); }

  async open() {
    const { root, scope, loading } = this.ctx, list = (key: string) => MISSIONS.map((_, i) => pref<number[]>(key, [])[i] ?? 0);
    this.stars.value = list('storm.stars'); this.tops.value = list('storm.tops'); this.offer(); this.keepLight(); scope.onEnd(() => this.rain?.(0.6));
    loading(0.1); this.view = await StormView.make(scope); root.add(this.view); loading(0.45); await this.lay(this.pick.peek()); loading(1); scope.run(() => this.wipe(0, 600));
  }
  protected get curtain() { return this.view; }
  protected async lay(i: number) {
    const level = loadMission(i); if (this.laid !== i) { await this.view.lay(level, MISSIONS[i].look, i, this.ctx.stage); this.laid = i; this.view.weather.onFlash = () => sfx('boom', { vol: 0.12, rate: 0.5, delay: 0.5 }); }
    this.game = new Siege(level, Math.random); this.game.help = !!this.help.peek(); this.view.start(this.game); this.tell(true);
    if (!this.rain && !calm()) this.rain = loop('rain', 0.16);
  }
  setHelp(on: number) { this.help.value = on; setPref('storm.help', on); if (this.game) this.game.help = !!on; }
  protected intro(i: number) { return { title: two(MISSIONS[i].name), sub: `${tr('Mission', 'Misión')} ${i + 1}`, track: 'action' as const }; }
  protected onBegin() { this.guide.begin(this.game); }
  protected onClear() { this.done.value = null; this.guide.clear(); }

  protected pressed(p: Press) { if (p === 'a' || p === 'b' || p === 'c') this.quick[p] = true; }
  protected letGo() { super.letGo(); this.quick.a = this.quick.b = this.quick.c = false; this.thumb.x = this.thumb.y = 0; }
  stick(x: number, y: number) { this.thumb.x = x; this.thumb.y = -y; }

  protected step(dt: number) {
    const { game: run, held, quick, thumb } = this, k = run.keys;
    k.x = +held.right - +held.left || thumb.x; k.y = +held.up - +held.down || thumb.y; k.jump = held.a || quick.a; k.fire = held.b || quick.b; k.wave = held.c || quick.c; run.step(dt); quick.a = quick.b = quick.c = false; this.heed();
    if (run.state === 'won' && !this.cheering) { this.cheering = true; this.win(); return; } this.guide.watch(run); this.tell();
  }
  /** Hands on what happened. */
  private heed() { const { game: run } = this; if (!run.events.length) return; const all = run.events; run.events = []; for (const e of all) { this.view.happen(e, this.ctx.stage); this.hear(e); } }

  /** Numbers for the bar, changed only when they really change. */
  private tell(all = false) {
    const { game: run } = this, h = run.hero, set = <T,>(s: { value: T; peek(): T }, v: T) => { if (all || s.peek() !== v) s.value = v; }, { start, boss, tall } = run.level;
    set(this.score, run.points); set(this.lives, run.hearts); set(this.waves, h.waves); set(this.times, run.times); const w = this.weapon.peek(); if (all || w[0] !== h.weapon || w[1] !== h.power) this.weapon.value = [h.weapon, h.power];
    if (all || run.freed.some((v, i) => v !== this.freed.peek()[i])) this.freed.value = [...run.freed];
    if (boss) set(this.way, Math.round(Math.min(1, Math.max(0, tall ? (h.y - start.y) / (boss.y - start.y) : (h.x - start.x) / (boss.x0 - start.x))) * 100));
    const f = run.pen && run.boss, part = f ? Math.ceil((Math.max(0, f.hp) / f.full) * 60) / 60 : 0, old = this.boss.peek(); if (!f || !boss) { if (old) this.boss.value = null; } else if (!old || old.part !== part || old.dizzy !== (f.state === 5)) this.boss.value = { kind: boss.kind, part, dizzy: f.state === 5 };
  }

  /** The same sound not too often: many bubbles in the air should still sound soft. */
  private soft(name: Parameters<typeof sfx>[0], gap: number, vol: number, rate = 1) { const t = this.game.time; if (t - (this.quiet[name] ?? -9) < gap && t >= (this.quiet[name] ?? 0)) return; this.quiet[name] = t; sfx(name, { vol, rate: rate * (0.94 + Math.random() * 0.12) }); }
  private hear(e: Event) {
    const { game: run } = this, at = new THREE.Vector3(e.x, e.y + 0.6, 0.6), me = this.view.above();
    switch (e.what) {
      case 'jump': sfx('jump', { vol: 0.42 }); break;
      case 'jet': sfx('jump', { vol: 0.36, rate: 1.35 }); sfx('whoosh', { vol: 0.34, rate: 1.4 }); break;
      case 'land': if (e.n > 9) sfx('land', { vol: Math.min(0.5, e.n * 0.028) }); break;
      case 'bonk': sfx('knock', { vol: 0.3 }); break;
      case 'crumble': sfx('wood', { vol: 0.28, rate: 1.3 }); break;
      case 'spring': sfx('spring', { vol: 0.65 }); this.thump(); break;
      case 'fire': if (e.kind === 'jet') this.soft('whoosh', 0.17, 0.09, 1.9); else if (e.kind === 'big') this.soft('plop', 0.08, 0.26, 0.8); else this.soft('pop', 0.08, 0.12, e.kind === 'fan' ? 1.15 : e.kind === 'seek' ? 1.65 : 1.4); break;
      case 'hit': this.soft('knock', 0.09, 0.12, 1.6); break;
      case 'throw': this.soft(e.kind === 'ink' ? 'plop' : e.kind === 'fish' ? 'whoosh' : 'shoot', 0.1, 0.16, e.kind === 'nut' ? 0.75 : 0.95); break;
      case 'burst': this.soft('pop', 0.08, 0.16, 0.8); break;
      case 'out': sfx('pop', { vol: 0.5, rate: 0.75 }); this.soft('brick', 0.12, 0.3, 1.1); this.thump(); if (e.n) this.rise(at, `+${num(e.n)}`, run.times > 1 ? 'big' : ''); break;
      case 'stomp': sfx('bounce', { vol: 0.5 }); break;
      case 'crate': sfx('wood', { vol: 0.65, rate: 0.85 }); this.thump(); break;
      case 'free': { const n = run.freed.filter(Boolean).length; sfx('star', { vol: 0.85 }); this.rise(at, tr(`Turtle ${n} of 3 is free`, `Tortuga ${n} de 3 libre`), 'big'); this.thump(); break; }
      case 'gate': sfx('lever', { vol: 0.7, rate: 0.8 }); this.rise(at, tr('The gate opens', 'Se abre la puerta'), 'big'); break;
      case 'take': sfx('power', { vol: 0.62, rate: e.kind === 'heart' ? 0.9 : 1 }); this.rise(me, `${two(GIFTS[e.kind as Gift])}${['fan', 'big', 'seek', 'jet'].includes(e.kind!) && run.hero.power > 1 ? ` ${run.hero.power}` : ''}`, 'big'); this.thump(); break;
      case 'lantern': sfx('bell', { vol: 0.7 }); this.rise(me, tr('Saved!', '¡Guardado!')); break;
      case 'flood': sfx('splash', { vol: 0.8, rate: 0.75 }); sfx('whoosh', { vol: 0.6, rate: 0.7 }); this.thump(true); break;
      case 'shake': sfx('disc', { vol: 0.4, rate: 0.7 }); break;
      case 'crack': sfx('brick', { vol: 0.5, rate: 0.8 }); break;
      case 'pop': sfx('pop', { vol: 0.7 }); this.thump(); this.rise(me, tr('Shield gone', 'Adiós escudo'), 'bad'); break;
      case 'hurt': sfx('hurt', { vol: 0.7 }); this.thump(true); break;
      case 'fall': sfx('splash', { vol: 0.6 }); this.thump(true); break;
      case 'lost': sfx('lose', { vol: 0.65 }); this.say(tr('One more try!', '¡Otra vez!'), 'push', 1600, tr('Four new hearts from the last lantern', 'Cuatro corazones nuevos en la última linterna')); break;
      case 'again': case 'back': sfx('pop', { vol: 0.5, rate: 1.2 }); break;
      case 'hatch': this.soft('pop', 0.15, 0.2, 0.6); break;
      case 'zap': this.soft('power', 0.2, 0.18, 2); break;
      case 'strike': sfx('boom', { vol: 0.26, rate: 1.5 }); this.thump(); break;
      case 'slam': sfx('boom', { vol: 0.4, rate: 0.8 }); this.thump(true); break;
      case 'ring': sfx('cannon', { vol: 0.36 }); break;
      case 'bubbling': sfx('plop', { vol: 0.28, rate: 0.7 }); break;
      case 'splash': sfx('splash', { vol: 0.34, rate: 1.2 }); break;
      case 'boss': sfx('horn', { vol: 0.5 }); announce('a/boss'); this.say(two(CAPTAINS[run.level.boss!.kind]), 'lose', 1800, tr('Here comes the captain!', '¡Ahí viene el capitán!')); break;
      case 'phase': sfx('horn', { vol: 0.25, rate: 1.3 }); break;
      case 'boom': this.soft('boom', 0.1, 0.24, 1.1); break;
      case 'beaten': sfx('boom', { vol: 0.5 }); sfx('win', { vol: 0.7, delay: 0.5 }); this.thump(true); break;
      case 'won': sfx('level', { vol: 0.9 }); break;
    }
  }

  private win() {
    const { game: run, ctx } = this, { scope, fx } = ctx, i = this.pick.peek(), n = run.stars, old = this.tops.peek()[i], best = run.points > old, fresh = this.reward(i, n), gain = 25 + Math.min(400, Math.round(run.points / 100)) + 100 * fresh, round = this.round;
    this.tell(); this.phase.value = 'busy'; this.letGo(); this.guide.clear(); addChips(gain); if (fresh) setPref('storm.stars', [...this.stars.peek()]); if (best) { this.tops.value = this.tops.peek().map((v, j) => (j === i ? run.points : v)); setPref('storm.tops', [...this.tops.peek()]); }
    save(); ctx.played({ won: true, gain, score: run.points }); if (i === MISSIONS.length - 1) ctx.feat('storm');
    fx.confetti(120); announce('a/mission'); this.say(tr('Mission complete!', '¡Misión cumplida!'), 'big', 1900);
    scope.run(async () => { await scope.wait(700); sfx('cheer', { vol: 0.6 }); await scope.wait(1500); if (round !== this.round) return; this.shout.value = null; this.done.value = { stars: n, points: run.points, best: best && old > 0, time: run.time, freed: run.freed.filter(Boolean).length, clean: !run.faints, gain }; this.phase.value = 'over'; });
  }

  protected show(dt: number) {
    if (!this.view || !this.game) return; const { game: run, view } = this, phase = this.phase.peek();
    // Behind the map the mission waits; nobody can hurt him there.
    if ((phase === 'ready' || (phase === 'busy' && !this.cheering)) && run.state === 'run') { const k = run.keys; k.x = k.y = 0; k.jump = k.fire = k.wave = false; const help = run.help; run.help = false; run.step(Math.min(dt, 1 / 30)); run.help = help; run.hearts = 4; run.events = []; }
    view.draw(this.ctx.stage, dt);
  }
}

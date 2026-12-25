/** Electric Eel: grow with every pearl, close rings of lightning, light up the reef. */
import { signal } from '@preact/signals';
import * as THREE from 'three';
import { sfx } from '../../engine/audio';
import { announce } from '../../kit/voice';
import { easeInOut } from '../../engine/clock';
import { Arcade, type Press } from '../../kit/arcade';
import { num, tr } from '../../lang';
import { Reef, SPEED, START, type FoeKind, type Happening } from '../../rules/eel';
import { pref } from '../../state/save';
import type { Ctx } from '../registry';
import { ReefView } from './reef';

const TEMPO = [0.84, 1, 1.13];
const WHO: Record<FoeKind | 'moray', [string, string]> = { urchin: ['Sea urchin', 'Erizo de mar'], jelly: ['Jellyfish', 'Medusa'], puffer: ['Pufferfish', 'Pez globo'], moray: ['Moray', 'Morena'] };

export class ElectricEel extends Arcade {
  readonly lamps = signal<[number, number]>([0, 1]);
  readonly charge = signal(1);
  readonly speed = signal<number>(pref<number>('eel.speed', 1));
  reef!: Reef;
  private view!: ReefView;
  /** Where a finger or the mouse is on the screen, while it steers. */
  private point: { x: number; y: number } | null = null;
  private mouse = false; private free: number | null = null; private button = false;
  private state: 'swim' | 'shut' | 'lost' = 'swim'; private time = 0; private wipe = 0; private most = START; private rings = 0; private lit = 0; private warned = 0;
  private readonly head = new THREE.Vector3();

  constructor(ctx: Ctx) { super(ctx, 'eel'); }

  async open() {
    const { stage, root, scope, input, loading } = this.ctx;
    stage.keyFrom.set(-2.6, 8, 3.4); loading(0.15);
    this.view = await ReefView.make(); root.add(this.view); loading(0.8);
    input.raw(scope, {
      down: t => { if (this.mouse) { this.button = true; return; } this.point = { x: t.x, y: t.y }; },
      move: t => { if (this.point && !this.mouse) this.point = { x: t.x, y: t.y }; },
      up: () => { this.button = false; if (!this.mouse) this.point = null; },
      hover: t => { this.mouse = !!t; this.point = t ? { x: t.x, y: t.y } : null; },
    });
    this.fresh(); loading(1);
  }
  protected fresh() { this.most = START; this.rings = this.lit = this.warned = 0; this.state = 'swim'; this.free = null; this.button = false; this.enter(1, START); }
  private enter(level: number, size: number) {
    this.level.value = level; this.reef = new Reef(level, Math.random, size, TEMPO[this.speed.peek()]);
    this.view.lay(this.reef); this.wipe = 1; this.tell(); this.view.camera(this.ctx.stage, this.reef, 1);
  }
  /** Another tempo from the start card: a new reef with it. */
  setSpeed(v: number) { this.speed.value = v; if (this.phase.peek() === 'ready') this.enter(1, START); }
  protected chips() { return Math.min(1500, this.score.peek() / 40); }

  stick(x: number, y: number) { this.free = Math.hypot(x, y) > 0.25 ? Math.atan2(y, x) : null; }
  protected letGo() { super.letGo(); this.free = null; this.button = false; if (!this.mouse) this.point = null; }
  protected pressed(p: Press) { if (p === 'a' || p === 'b') { if (this.reef.charge > 0.18) sfx('whoosh', { vol: 0.5, rate: 1.25 }); else sfx('no', { vol: 0.4 }); } }

  /** Where the eel should swim: keys first, then the stick, then the finger or the mouse. */
  private want(): number | null {
    const { held } = this, x = +held.right - +held.left, y = +held.down - +held.up;
    if (x || y) return Math.atan2(y, x);
    if (this.free !== null) return this.free;
    if (!this.point) return null;
    const { stage } = this.ctx, h = this.reef.hero, at = stage.project(this.head.set(h.x, 0.4, h.y)), dx = this.point.x - at.x, dy = (this.point.y - at.y) / 0.88;
    return Math.hypot(dx, dy) > 14 ? Math.atan2(dy, dx) : null;
  }
  private tell() {
    const { reef } = this, c = Math.ceil(reef.charge * 25) / 25, n = reef.lit, [a, b] = this.lamps.peek();
    if (c !== this.charge.peek()) this.charge.value = c; if (n !== a || reef.lamps.length !== b) this.lamps.value = [n, reef.lamps.length];
  }
  protected step(dt: number) {
    const { reef } = this; this.time += dt;
    if (this.state === 'lost') return;
    if (this.state === 'shut') { reef.want = null; reef.dash = false; reef.step(dt * 0.5); reef.events = []; if (this.time > 0.55) { this.state = 'swim'; this.enter(this.level.peek() + 1, reef.hero.size); this.say(tr(`Reef ${this.level.peek()}`, `Arrecife ${this.level.peek()}`), 'push', 1300, this.news()); } return; }
    reef.want = this.want(); reef.dash = this.held.a || this.held.b || this.button;
    reef.step(dt); const all = reef.events; reef.events = []; for (const e of all) { this.hear(e); if (this.phase.peek() !== 'play') return; }
    if (reef.hero.size > this.most) { this.most = reef.hero.size; if (this.most >= 50) this.ctx.feat('eel'); }
    if (reef.bright > 2.9) { this.state = 'shut'; this.time = 0; sfx('whoosh', { vol: 0.6, rate: 0.7 }); }
    this.tell();
  }
  /** What is new in a reef, said once when it opens. */
  private news(): string | undefined {
    const l = this.level.peek();
    return l === 2 ? tr('Jellyfish drift through this reef', 'Hay medusas en este arrecife') : l === 3 ? tr('Pufferfish bite off your tail', 'Los peces globo muerden tu cola') : l === 4 ? tr('Chained lamps: light both in one ring', 'Lámparas con cadena: ambas en un anillo') : l === 5 ? tr('Morays are hunting. Ring them!', 'Hay morenas al acecho. ¡Rodéalas!') : undefined;
  }

  /** The place for a note: where it happened, or over the eel's head when that is outside the picture. */
  private seen(e: { x: number; y: number }) {
    const { stage } = this.ctx, at = this.view.spot(e.x, e.y), p = stage.project(at), { hero } = this.reef;
    return p.x > 70 && p.x < stage.width - 70 && p.y > 120 && p.y < stage.height - 60 ? at : this.view.spot(hero.x, hero.y);
  }

  private hear(e: Happening) {
    const { view, ctx } = this, { fx, stage } = ctx, at = (x: number, y: number) => view.spot(x, y);
    if (e.what === 'pearl') { this.score.value += e.points; view.hero.gulp(e.big ? 1.5 : 1); view.burst(e.x, e.y, e.big ? '#ffd35c' : '#ffe9cf', e.big ? 12 : 4, e.big ? 1.3 : 0.8); sfx('gem', { vol: e.big ? 0.6 : 0.32, rate: 0.88 + Math.min(e.chain, 18) * 0.032 }); if (e.big) this.rise(at(e.x, e.y), `+${num(e.points)}`); }
    else if (e.what === 'ring') this.ring(e);
    else if (e.what === 'shock') { sfx('hit', { vol: 0.7 }); this.thump(); view.burst(e.x, e.y, '#ffe27a', 16, 1.4); this.add(e.points, at(e.x, e.y)); }
    else if (e.what === 'cut') { sfx('munch', { vol: 0.8, rate: 0.85 }); this.thump(); view.burst(e.x, e.y, '#ff9a6a', 14, 1.2); this.rise(this.seen(e), tr('Tail bitten!', '¡Cola mordida!'), 'bad'); }
    else if (e.what === 'saved') { sfx('brick', { vol: 0.8, rate: 1.2 }); this.thump(); fx.ring(stage.project(at(e.x, e.y)), '#bff4ff', 90); view.burst(e.x, e.y, '#bff4ff', 22, 1.2); this.rise(this.seen(e), tr('Shield gone', 'Adiós escudo'), 'bad'); }
    else if (e.what === 'hurt') {
      this.lives.value--; sfx('hurt'); this.thump(true); stage.shake(0.16, 420); view.burst(e.x, e.y, '#ff6f8f', 24, 1.5); this.rise(at(e.x, e.y), tr(...WHO[e.by]), 'bad big');
      if (this.lives.peek() <= 0) this.lost();
    } else if (e.what === 'treat') {
      sfx('power', { vol: 0.8 }); fx.stars(stage.project(at(e.x, e.y)), 9); if (e.kind === 'heart') this.lives.value = Math.min(5, this.lives.peek() + 1);
      this.rise(at(e.x, e.y), e.kind === 'heart' ? tr('+1 heart', '+1 corazón') : e.kind === 'shield' ? tr('Shield', 'Escudo') : e.kind === 'magnet' ? tr('Pearl magnet', 'Imán de perlas') : tr('Full power', 'A toda potencia'), 'big');
    } else if (e.what === 'bright') {
      const l = this.level.peek(), bonus = 400 + 100 * l; this.lit++; view.bright(this.reef); sfx('level'); fx.confetti(70); this.score.value += bonus;
      announce('a/clear'); this.say(tr('The reef shines!', '¡El arrecife brilla!'), 'win', 2300, `+${num(bonus)}`);
    }
  }
  private ring(e: Extract<Happening, { what: 'ring' }>) {
    const { view, reef } = this, { stage } = this.ctx, n = e.foes.length, l = e.lamps.length, x = e.poly.reduce((s, p) => s + p.x, 0) / e.poly.length, y = e.poly.reduce((s, p) => s + p.y, 0) / e.poly.length, any = n || l || e.pearls.length || e.half.length;
    this.rings++; view.ring(e, reef); this.score.value += e.points;
    if (n || l) { sfx('boom', { vol: 0.38, rate: 1.7 }); sfx('power', { vol: 0.5, rate: 1.35, delay: 40 }); stage.shake(0.07 + Math.min(0.1, n * 0.025), 300); this.thump(n > 1 || l > 0); } else sfx('spin', { vol: any ? 0.6 : 0.4, rate: 1.7 });
    if (l) { sfx('star', { vol: 0.9, delay: 120 }); sfx('bell', { vol: 0.7, delay: 220, rate: 0.9 + reef.lit * 0.05 }); }
    if (e.points) this.rise(view.spot(x, y, 0.9), `+${num(e.points)}`, 'big');
    if (n > 1) this.say(tr(`${n} in one ring!`, `¡${n} en un anillo!`), 'win', 1100, `+${num(e.points)}`);
    else if (e.half.length && !l && this.warned < 3) { this.warned++; this.say(tr('Both lamps at once', 'Ambas a la vez'), 'push', 1500, tr('One ring around the whole chain', 'Un anillo alrededor de toda la cadena')); }
  }
  private lost() {
    this.state = 'lost'; const reefs = this.lit;
    this.over(reefs > 0, reefs ? tr(`${reefs} ${reefs === 1 ? 'reef' : 'reefs'} lit up`, `${reefs} ${reefs === 1 ? 'arrecife iluminado' : 'arrecifes iluminados'}`) : tr('Out of power', 'Sin energía'),
      tr('A ring also works on dangers: swim around them instead of away.', 'El anillo también sirve contra los peligros: rodéalos en vez de huir.'),
      [[tr('Longest eel', 'Anguila más larga'), num(this.most)], [tr('Rings closed', 'Anillos cerrados'), num(this.rings)]]);
  }

  protected show(dt: number) {
    if (!this.view || !this.reef) return;
    const { view, reef } = this, phase = this.phase.peek();
    // Behind the start card the eel swims slow rounds, so that the reef is alive.
    if (phase === 'ready') { const h = reef.hero, d = Math.hypot(h.x, h.y); h.turn(d > 1.9 ? Math.atan2(h.y, h.x) + Math.PI * 0.62 : h.dir + 0.5, dt * 1.7); h.move(dt, SPEED * 0.42, false); }
    this.wipe = Math.max(0, this.wipe - dt * 1.7); view.shut = this.state === 'shut' ? easeInOut(Math.min(1, this.time / 0.5)) : this.wipe > 0.001 && phase !== 'ready' ? easeInOut(this.wipe) : 0;
    view.camera(this.ctx.stage, reef, dt); view.draw(reef, dt, this.state === 'lost' ? 0.15 : 1);
  }
}

/** Glass Breaker: a paddle at the bottom, a burning ball, and a wall of glass that wants to come down. */
import { signal } from '@preact/signals';
import * as THREE from 'three';
import { sfx } from '../../engine/audio';
import { announce } from '../../kit/voice';
import { Arcade, type Press } from '../../kit/arcade';
import { onDrum } from '../../kit/drum';
import type { Host } from '../../kit/host';
import type { Label } from '../../engine/labels';
import { num, tr, two, type Two } from '../../lang';
import { calm } from '../../platform';
import { Hall, LASTS, PAD_Y, POWERS, W, type Happening, type Power } from '../../rules/breaker';
import { pref, setPref } from '../../state/save';
import type { Ctx } from '../registry';
import { FH, HUES, px, py, U, WallView } from './wall';

export const POWER_NAMES: Record<Power, Two> = {
  wide: ['Wide paddle', 'Paleta ancha'], three: ['Three balls', 'Tres bolas'], fire: ['Fireball', 'Bola de fuego'], slow: ['Slow ball', 'Bola lenta'], catch: ['Magnet', 'Imán'],
  cannon: ['Star cannon', 'Cañón de estrellas'], net: ['Safety line', 'Línea de rescate'], heart: ['One more life', 'Una vida más'], small: ['Short paddle', 'Paleta corta'],
};
const MOST = 5;

export class Breaker extends Arcade {
  /** What runs now, and how much of its time is left (0 to 1). */
  readonly running = signal<[Power, number][]>([]);
  /** How much of the wall is down (0 to 1). */
  readonly broken = signal(0);
  readonly speed = signal<number>(pref<number>('breaker.speed', 1));
  readonly from = signal<number>(1);
  /** Where the signs of the running powers stand, and how far the paddle is (0 to 1). */
  readonly side = signal({ x: 0, y: 0, tall: false });
  readonly slider = signal('left: 50%');
  hall!: Hall;
  private view!: WallView;
  private ollie: Host | null = null;
  private friendly = false;
  private hint: Label | null = null;
  private walls = 0;
  private quiet = 0;
  private told = 0;
  private steel = 0;
  private threw = false;

  constructor(ctx: Ctx) { super(ctx, 'breaker'); }

  /** The furthest wall to start from: every third one stays open. */
  get open3() { return Math.floor((pref<number>('breaker.top', 1) - 1) / 3) * 3 + 1; }

  private isWide() { const { width, height } = this.ctx.stage; return width > height * 1.1; }
  private look(ms = 0) {
    const w = this.view.stand.half + 0.05, wide = this.isWide(), low = this.ctx.stage.height < 500;
    this.ctx.stage.view({ pitch: 4, yaw: wide ? -5 : 0, fov: 24, pad: 0.008, align: wide ? 0 : -0.35, see: [[-w, 0, 0.3], [w, 0, 0.3], [0, FH + (low ? 0.3 : 0.36), 0], [0, low ? -0.1 : -0.42, 0.3]] }, ms);
    const p = this.ctx.stage.project(wide ? new THREE.Vector3(-w, FH * 0.55, 0.3) : new THREE.Vector3(0, -0.6, 0.3));
    this.side.value = wide ? { x: p.x - 34, y: p.y, tall: true } : { x: p.x, y: p.y + 10, tall: false };
  }

  async open() {
    const { stage, root, scope, loading, labels } = this.ctx;
    stage.keyFrom.set(2.2, 6.4, 9);
    this.level.value = 1; this.view = await WallView.make(1); root.add(this.view); loading(0.7);
    const front = new THREE.DirectionalLight('#ffeedd', 1); front.position.set(-2.5, 4, 9); root.add(front);
    stage.shadowBox(4.4, 0, 0); this.look();
    scope.onEnd(stage.onResize(() => { this.look(); this.friend(); }));
    this.hint = labels.add(scope, this.view.paddle, 'act', 0.55); this.hint.show(false);
    this.friend(); this.steer(); this.fresh(); loading(1);
  }
  private friend() {
    if (this.friendly || !this.isWide() || this.ctx.stage.height < 500) return;
    this.friendly = true;
    this.ctx.scope.run(async () => { this.ollie = await onDrum(this.ctx, 'ollie', this.view.stand.half + 1.5, '#4a1048'); this.ollie.play('wave', { times: 1 }); });
  }

  protected chips() { return Math.min(1500, this.score.value / 40); }
  protected fresh() { this.walls = 0; this.threw = false; this.running.value = []; this.level.value = Math.min(this.from.value, this.open3); this.lay(); }
  protected override begin() { super.begin(); sfx('open', { vol: 0.5 }); }
  private lay() {
    const l = this.level.value, s = this.speed.value;
    this.hall = new Hall(l, (9.4 + Math.min(4.5, (l - 1) * 0.28)) * [0.8, 1, 1.22][s], Math.random);
    this.broken.value = 0; this.view.lay(l); sfx('gem', { vol: 0.35, rate: 0.8 });
    if (l > pref<number>('breaker.top', 1)) setPref('breaker.top', l);
  }
  /** The speed was changed on the start card. */
  pace(v: number) { this.speed.value = v; setPref('breaker.speed', v); this.lay(); }
  startAt(l: number) { this.from.value = l; this.level.value = l; this.lay(); }

  // ---- steering ---------------------------------------------------------------------------------
  private steer() {
    const { input, scope, stage } = this.ctx, plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), at = new THREE.Vector3(), live = () => this.phase.peek() === 'play';
    const aim = (x: number, y: number) => { if (live() && stage.ray(x, y).ray.intersectPlane(plane, at)) this.hall.aim = at.x / U + 5; };
    let down = false;
    input.raw(scope, {
      down: t => { down = live(); aim(t.x, t.y); },
      move: t => aim(t.x, t.y),
      up: t => { if (!down) return; down = false; aim(t.x, t.y); this.launch(); },
      hover: t => { if (t) aim(t.x, t.y); },
    });
  }
  launch() {
    if (this.phase.peek() !== 'play' || !this.hall.launch()) return;
    this.threw = true; sfx('whoosh', { vol: 0.4, rate: 1.2 });
  }
  protected override pressed(p: Press) { if (p === 'a' || p === 'up') this.launch(); }

  // ---- the rules, step by step --------------------------------------------------------------------
  protected step(dt: number) {
    const { hall } = this;
    if (this.quiet > 0) { this.quiet -= dt; if (this.quiet <= 0) this.next(); else return; }
    hall.push = this.held.right ? 1 : this.held.left ? -1 : 0;
    hall.step(dt); this.steel = Math.max(0, this.steel - dt);
    for (const e of hall.events.splice(0)) { this.happen(e); if (this.phase.peek() !== 'play') return; }
    if ((this.told -= dt) <= 0) {
      this.told = 0.15; const now = POWERS.filter(p => hall.left[p]).map(p => [p, hall.left[p]! / LASTS[p]!] as [Power, number]);
      if (now.length || this.running.peek().length) this.running.value = now;
    }
  }
  /** After a wall is down or a ball is lost. */
  private next() {
    if (this.hall.todo < 0) { this.level.value++; this.lay(); } else this.hall.serve();
  }
  private spot(x: number, y: number) { return new THREE.Vector3(px(x), py(y), 0.4); }
  private happen(e: Happening) {
    const { view, hall } = this, { stage, fx } = this.ctx;
    switch (e.kind) {
      case 'smash': {
        view.smash(e.x, e.y, e.hue); sfx('brick', { vol: 0.42, rate: 0.92 + Math.min(0.75, e.chain * 0.045) });
        this.broken.value = 1 - Math.max(0, hall.todo) / hall.total;
        this.add(e.points, this.spot(e.x, e.y)); if (e.chain && e.chain % 10 === 0) { this.rise(this.spot(5, 5), tr(`${e.chain} in a row!`, `¡${e.chain} seguidos!`), 'big'); this.ollie?.play('cheer', { times: 1 }); }
        break;
      }
      case 'crack': { view.spray(e.x, e.y, '#ffffff', 4, 1.6); const t = hall.tileAt(e.x, e.y); if (t) view.hit(t.id); sfx('brick', { vol: 0.28, rate: 0.7 }); break; }
      case 'steel': { view.spray(e.x, e.y, '#ffd98a', 5, 2.2); const t = hall.tileAt(e.x, e.y); if (t) view.hit(t.id); if (!this.steel) { this.steel = 0.06; sfx('hit', { vol: 0.25, rate: 1.3 }); } break; }
      case 'boom': view.boom(e.x, e.y); sfx('boom', { vol: 0.45, rate: 1.1 }); if (!calm()) stage.shake(0.07, 260); this.thump(); break;
      case 'wall': sfx('bounce', { vol: 0.14, rate: 1.35 }); break;
      case 'paddle': view.spray(e.x, PAD_Y + 0.4, '#8ff4ff', 4, 1.8); sfx('bounce', { vol: 0.42 }); break;
      case 'net': view.spray(e.x, 0.4, '#7ff5ff', 10, 3); sfx('spring', { vol: 0.4 }); break;
      case 'caught': sfx('pick', { vol: 0.45 }); break;
      case 'fizz': view.spray(e.x, e.y, HUES[e.hue ?? 0], 5); break;
      case 'guest': view.ring(e.x, e.y, '#ff8ad0', 1.3); view.spray(e.x, e.y, '#ffb0e0', 12, 3); sfx('plop', { vol: 0.5, rate: 0.9 }); this.add(e.points, this.spot(e.x, e.y)); break;
      case 'shot': sfx('shoot', { vol: 0.16, rate: 1.3 }); break;
      case 'power': {
        const bad = e.what === 'small', at = this.spot(e.x, PAD_Y + 0.9);
        view.ring(e.x, PAD_Y + 0.2, bad ? '#ff5a4a' : '#ffe08a', 1.5); sfx(bad ? 'no' : 'power', { vol: 0.45 });
        if (e.what === 'heart') { if (this.lives.value < MOST) this.lives.value++; else this.score.value += 500; }
        this.rise(at, two(POWER_NAMES[e.what]), bad ? 'bad' : 'big'); this.told = 0; break;
      }
      case 'end': if (e.what !== 'small') sfx('tick', { vol: 0.25, rate: 0.7 }); this.told = 0; break;
      case 'lost': {
        this.lives.value--; this.running.value = []; sfx('hurt', { vol: 0.45 }); this.thump(true); view.ring(e.x, 0.4, '#ff6a4a', 2);
        if (this.lives.value <= 0) { this.ollie?.play('shrug', { times: 1 }); this.lose(); } else { this.quiet = 0.9; this.say(tr('Ball lost', 'Bola perdida'), 'lose', 900, this.lives.value === 1 ? tr('Last heart', 'Último corazón') : undefined); }
        break;
      }
      case 'clear': {
        const bonus = 400 + 100 * this.level.value; this.walls++; this.broken.value = 1; this.quiet = 1.9;
        for (const d of hall.drops) view.ring(d.x, d.y, '#ffe08a', 0.8); hall.drops = []; hall.guests = [];
        this.score.value += bonus; announce('a/clear'); this.say(tr('Wall down!', '¡Muro abajo!'), 'win', 1500, `+${num(bonus)}`); sfx('level', { vol: 0.5 }); fx.confetti(60); this.ollie?.play('victory', { times: 1 });
        if (this.walls === 5) this.ctx.feat('breaker');
        break;
      }
    }
  }
  private lose() {
    const l = this.level.value;
    this.over(this.walls > 0, tr('Out of balls', 'Se acabaron las bolas'), this.walls ? tr(`You broke ${this.walls === 1 ? 'one wall' : `${this.walls} walls`}.`, `Rompiste ${this.walls === 1 ? 'un muro' : `${this.walls} muros`}.`) : tr('Follow the ball with the paddle, not with your eyes on the wall.', 'Sigue la bola con la paleta y no mires tanto el muro.'), [[tr('Wall reached', 'Muro alcanzado'), num(l)]]);
  }

  protected show(dt: number) {
    if (!this.view || !this.hall) return;
    const phase = this.phase.peek(), waits = phase === 'play' && this.quiet <= 0 && this.hall.waiting;
    if (phase === 'ready') { this.hall.pad.x += (5 - this.hall.pad.x) * Math.min(1, dt * 4); for (const b of this.hall.balls) if (b.stuck !== null) b.x = this.hall.pad.x; }
    this.view.draw(this.hall, dt, waits);
    const k = (this.hall.pad.x - this.hall.pad.w / 2) / (W - this.hall.pad.w); this.slider.value = `left: ${(k * 100).toFixed(1)}%`;
    const mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
    this.hint?.set(mouse ? tr('Click to throw', 'Clic para lanzar') : tr('Slide, then let go', 'Desliza y suelta')); this.hint?.show(waits && !this.threw);
  }
}

/** Pearl Garden: swim for every pearl, puff up against the jellyfish, leave through the golden gate. */
import { signal } from '@preact/signals';
import { sfx } from '../../engine/audio';
import { announce } from '../../kit/voice';
import { Arcade, type Press } from '../../kit/arcade';
import { num, tr } from '../../lang';
import { makeGarden, planOf, Swim, type Happening } from '../../rules/garden';
import { pref } from '../../state/save';
import type { Ctx } from '../registry';
import { GardenView } from './garden';

const TURN: Partial<Record<Press, number>> = { up: 0, right: 1, down: 2, left: 3 };

export class Maze extends Arcade {
  readonly air = signal(1);
  readonly part = signal(0);
  readonly speed = signal<number>(pref<number>('maze.speed', 1));
  swim!: Swim;
  private view!: GardenView;
  private state: 'swim' | 'hurt' | 'out' = 'swim';
  private time = 0;
  private clean = true;
  private cleared = 0;
  private bumps = 0;

  constructor(ctx: Ctx) { super(ctx, 'maze'); }

  private isWide() { const { width, height } = this.ctx.stage; return width > height * 1.1; }
  private look(ms = 0) {
    if (!this.swim) return;
    const { stage } = this.ctx, { w, h } = this.swim.g, a = w / 2 + 0.46, b = h / 2 + 0.42;
    // A phone held sideways: room at both sides for the thumbs.
    const side = stage.height < 500 ? 1.7 : 0;
    stage.view({ pitch: this.isWide() ? 60 : 64, fov: 28, pad: 0.012, align: 0, see: [[-a, 0, -b], [a, 0, -b], [-a - side, 0, b], [a + side, 0, b], [0, 0.95, -b + 0.4], [0, -0.45, b + 0.1]] }, ms);
    stage.shadowBox(Math.max(a, b) + 0.4, 0, 0);
  }
  async open() {
    const { stage, root, scope, input, loading } = this.ctx;
    stage.keyFrom.set(-2.4, 8, 4.4); loading(0.2);
    this.view = await GardenView.make(); root.add(this.view); loading(0.8);
    scope.onEnd(stage.onResize(() => this.look()));
    let from: { x: number; y: number } | null = null;
    input.raw(scope, {
      down: t => { from = { x: t.x, y: t.y }; },
      move: t => {
        if (!from || this.phase.peek() !== 'play') return;
        const x = t.x - from.x, y = t.y - from.y; if (Math.hypot(x, y) < 18) return;
        this.swim.want = Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 3) : y > 0 ? 2 : 0; from = { x: t.x, y: t.y };
      },
      up: () => { from = null; },
    });
    this.fresh(); this.phase.value = 'ready'; loading(1);
  }
  protected fresh() { this.cleared = 0; this.bumps = 0; this.plant(1); }
  private plant(level: number) {
    const calm = this.speed.peek(), { width, height } = this.ctx.stage, plan = planOf(level, !this.isWide()), rng = Math.random;
    if (height > width * 2.05) plan.h++;
    plan.pace *= [0.78, 1, 1.13][calm]; if (!calm && plan.jellies.length > 2) plan.jellies.pop();
    this.level.value = level; this.swim = new Swim(makeGarden(plan, rng), plan, rng); this.clean = true; this.state = 'swim';
    this.view.lay(this.swim.g, level, this.swim); this.look(); this.tell();
  }
  /** A changed choice on the start card gives another garden. */
  setSpeed(v: number) { this.speed.value = v; if (this.phase.peek() === 'ready') this.plant(1); }
  protected chips() { return Math.min(1500, this.score.peek() / 25); }

  protected pressed(p: Press) { const d = TURN[p]; if (d !== undefined) this.swim.want = d; else this.swim.puff(true); }
  protected released(p: Press) { if (p === 'a' || p === 'b') this.swim.puff(false); }
  protected letGo() { super.letGo(); this.swim?.puff(false); }

  private tell() { const { swim } = this, a = Math.ceil(swim.air * 25) / 25, p = 1 - swim.pearls.size / swim.total; if (a !== this.air.peek()) this.air.value = a; if (Math.abs(p - this.part.peek()) > 0.012 || p === 1) this.part.value = p; }
  protected step(dt: number) {
    if (this.state === 'swim') { this.swim.step(dt); const all = this.swim.events; this.swim.events = []; for (const e of all) this.hear(e); this.tell(); return; }
    this.time -= dt;
    if (this.state === 'hurt') {
      this.view.hurt = Math.max(0.001, this.time / 1.1);
      if (this.time > 0) return;
      this.view.hurt = 0;
      if (this.lives.peek() <= 0) { this.lost(); return; }
      this.swim.home(); this.letGo(); this.state = 'swim';
    } else { this.view.leaving = Math.min(1, (1.7 - this.time) / 0.7); if (this.time <= 0) this.plant(this.level.peek() + 1); }
  }
  private lost() {
    this.over(this.cleared > 0, this.cleared ? tr(`${this.cleared} ${this.cleared === 1 ? 'garden' : 'gardens'} cleared`, `${this.cleared} ${this.cleared === 1 ? 'jardín completo' : 'jardines completos'}`) : tr('Stung!', '¡Picadura!'),
      tr('Hold the golden button when a jellyfish is close.', 'Mantén el botón dorado cuando una medusa esté cerca.'),
      [[tr('Garden reached', 'Jardín alcanzado'), num(this.level.peek())], [tr('Jellyfish bumped', 'Medusas empujadas'), num(this.bumps)]]);
  }

  private hear(e: Happening) {
    const { view, ctx } = this, { fx, stage } = ctx;
    if (e.k === 'pearl') { this.score.value += 10; sfx('gem', { vol: 0.34, rate: 0.9 + Math.min(e.row, 16) * 0.03 }); if (e.row && e.row % 20 === 0) this.add(e.row * 5, view.at(e.x, e.y), `+${e.row * 5}`); }
    else if (e.k === 'treat') {
      const at = view.at(e.x, e.y); fx.stars(stage.project(at), 9);
      if (e.what === 'star') { sfx('star'); this.add(500, at); } else if (e.what === 'heart') { sfx('power'); this.lives.value = Math.min(5, this.lives.peek() + 1); this.rise(at, tr('+1 heart', '+1 corazón'), 'big'); } else { sfx('build', { vol: 0.7 }); this.add(50, at, tr('Air!', '¡Aire!')); }
    } else if (e.k === 'puff') { sfx('bounce', { vol: 0.7, rate: 0.8 }); fx.bubbles(this.spot(), 6); }
    else if (e.k === 'flat') sfx('plop', { vol: 0.45, rate: 1.2 });
    else if (e.k === 'empty') { sfx('no', { vol: 0.5 }); this.rise(view.at(this.swim.hero.x, this.swim.hero.y), tr('No air', 'Sin aire'), 'bad'); }
    else if (e.k === 'doors') sfx('slide', { vol: 0.45 });
    else if (e.k === 'whirl') { sfx('portal', { vol: 0.5, rate: 1.25 }); }
    else if (e.k === 'seen') { this.rise(view.at(e.jelly.x, e.jelly.y, 0.8), '!', 'bad big'); sfx('tick', { vol: 0.5, rate: 1.3 }); }
    else if (e.k === 'bump') { this.bumps++; sfx('hit', { vol: 0.8 }); this.thump(); fx.sparks(stage.project(view.at(e.x, e.y)), '#ffd2f0', 14); this.add(e.points, view.at(e.x, e.y, 0.7)); }
    else if (e.k === 'open') { view.shine(); sfx('build'); this.say(tr('The gate is open!', '¡El portón está abierto!'), 'win', 1500, tr('Swim to the golden arch at the top', 'Nada al arco dorado de arriba')); }
    else if (e.k === 'hurt') { this.lives.value--; this.clean = false; this.state = 'hurt'; this.time = 1.1; sfx('hurt'); this.thump(true); stage.shake(0.1, 380); fx.sparks(this.spot(), '#ff8f7a', 18); }
    else if (e.k === 'clear') this.won();
  }
  private spot() { return this.ctx.stage.project(this.view.at(this.swim.hero.x, this.swim.hero.y)); }
  private won() {
    const level = this.level.peek(), bonus = 500 * level + (this.clean ? 300 : 0);
    this.cleared++; this.state = 'out'; this.time = 1.7; this.view.shine(); this.score.value += bonus; sfx('level'); this.ctx.fx.confetti(60);
    announce('a/clear'); this.say(tr(`Garden ${level} cleared`, `Jardín ${level} completo`), 'win', 1500, this.clean ? tr(`+${num(bonus)}, without a sting`, `+${num(bonus)}, sin una picadura`) : `+${num(bonus)}`);
    if (this.cleared === 5) this.ctx.feat('maze');
  }
  protected show(dt: number) { if (this.view && this.swim) this.view.show(this.swim, dt); }
}

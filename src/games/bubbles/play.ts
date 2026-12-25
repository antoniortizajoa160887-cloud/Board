/** Bubble Arch: aim the cannon, burst three of a color, and bring the baby turtles home. */
import { signal } from '@preact/signals';
import * as THREE from 'three';
import { sfx } from '../../engine/audio';
import { announce } from '../../kit/voice';
import { Arcade, type Press } from '../../kit/arcade';
import { onDrum } from '../../kit/drum';
import type { Host } from '../../kit/host';
import type { Label } from '../../engine/labels';
import { num, tr } from '../../lang';
import { calm } from '../../platform';
import { Arch, CANNON, SWING, W, type Path } from '../../rules/bubbles';
import { pref, setPref } from '../../state/save';
import type { Ctx } from '../registry';
import { ArchView, by, FH, U } from './arch';

const MOST = 5, FAST = 27;

export class Bubbles extends Arcade {
  /** Baby turtles that are free, and how many there are in this arch. */
  readonly freed = signal({ n: 0, all: 0 });
  readonly speed = signal<number>(pref<number>('bubbles.speed', 1));
  readonly from = signal<number>(1);
  arch!: Arch;
  private view!: ArchView;
  private moe: Host | null = null; private friendly = false; private hint: Label | null = null;
  private turn = 0; private pushing = 0; private aiming = true; private path: Path | null = null; private way = '';
  private streak = 0; private quiet = 0; private then: (() => void) | null = null; private saved = 0; private shot = false; private quick = 0;

  constructor(ctx: Ctx) { super(ctx, 'bubbles'); }

  get open3() { return Math.floor((pref<number>('bubbles.top', 1) - 1) / 3) * 3 + 1; }
  private isWide() { const { width, height } = this.ctx.stage; return width > height * 1.1; }
  private look(ms = 0) {
    const w = this.view.half, wide = this.isWide(), low = this.ctx.stage.height < 500;
    this.ctx.stage.view({ pitch: 4, yaw: wide ? -5 : 0, fov: 24, pad: 0.008, align: wide ? 0 : -0.3, see: [[-w, 0, 0.3], [w, 0, 0.3], [0, low ? FH + 0.45 : this.view.top, 0], [0, low ? -0.06 : -0.45, 0.4]] }, ms);
  }

  async open() {
    const { stage, root, scope, loading, labels } = this.ctx;
    stage.keyFrom.set(2.2, 6.4, 9);
    this.view = await ArchView.make(1); root.add(this.view); loading(0.7);
    const front = new THREE.DirectionalLight('#ffeedd', 1.05); front.position.set(-2.5, 4, 9); root.add(front);
    stage.shadowBox(4.4, 0, 0); this.look();
    scope.onEnd(stage.onResize(() => { this.look(); this.friend(); }));
    this.hint = labels.add(scope, this.view.cannon, 'act', 1.25); this.hint.show(false);
    this.view.heard = (what, n) => {
      if (what === 'pop') sfx('pop', { vol: 0.42, rate: 0.85 + Math.min(1, n * 0.07) });
      else if (what === 'plop' && this.quick <= 0) { this.quick = 0.05; sfx('plop', { vol: 0.2, rate: 1.1 + Math.random() * 0.4 }); }
    };
    this.friend(); this.steer(); this.fresh(); loading(1);
  }
  private friend() {
    if (this.friendly || !this.isWide() || this.ctx.stage.height < 500) return;
    this.friendly = true;
    this.ctx.scope.run(async () => { this.moe = await onDrum(this.ctx, 'moe', this.view.half + 1.5, '#12315e'); this.moe.play('wave', { times: 1 }); });
  }

  protected chips() { return Math.min(1500, this.score.value / 30); }
  protected fresh() { this.saved = 0; this.streak = 0; this.shot = false; this.quiet = 0; this.level.value = Math.min(this.from.value, this.open3); this.lay(); }
  protected override begin() { super.begin(); sfx('open', { vol: 0.5 }); }
  private lay() {
    const l = this.level.value; this.arch = new Arch(l, [8, 6, 4][this.speed.value], Math.random); this.turn = 0; this.path = null; this.way = '';
    this.freed.value = { n: 0, all: this.arch.turtles }; this.view.lay(l); sfx('gem', { vol: 0.35, rate: 0.7 });
    if (l > pref<number>('bubbles.top', 1)) setPref('bubbles.top', l);
  }
  pace(v: number) { this.speed.value = v; setPref('bubbles.speed', v); this.lay(); }
  startAt(l: number) { this.from.value = l; this.level.value = l; this.lay(); }

  // ---- aiming -----------------------------------------------------------------------------------
  private get ready() { return this.phase.peek() === 'play' && this.quiet <= 0; }
  private steer() {
    const { input, scope, stage } = this.ctx, plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), at = new THREE.Vector3(), y0 = by(CANNON);
    const point = (x: number, y: number) => {
      if (!stage.ray(x, y).ray.intersectPlane(plane, at)) return false;
      const dx = at.x, dy = at.y - y0; if (dy < 0.3) return dy > -0.1 || Math.abs(dx) > 0.9;
      this.turn = Math.max(-SWING, Math.min(SWING, Math.atan2(dx, dy))); return true;
    };
    // Above the cannon the finger points; below it, it slides the aim like a dial.
    let mode: '' | 'point' | 'dial' | 'swap' = '', from = 0, x0 = 0;
    input.raw(scope, {
      down: t => {
        if (!this.ready) { mode = ''; return; }
        stage.ray(t.x, t.y).ray.intersectPlane(plane, at); const low = at.y < y0 + 0.35;
        mode = low && Math.abs(at.x) < 1.75 && at.y > -0.2 ? 'swap' : low ? 'dial' : 'point'; from = this.turn; x0 = t.x;
        if (mode === 'point') this.aiming = point(t.x, t.y);
      },
      move: t => {
        if (mode === 'swap' && Math.hypot(t.dx, t.dy) > 14) { mode = 'dial'; x0 = t.x; }
        if (mode === 'point') this.aiming = point(t.x, t.y); else if (mode === 'dial') { this.aiming = true; this.turn = Math.max(-SWING, Math.min(SWING, from + (t.x - x0) * 0.0075)); }
      },
      up: t => {
        const was = mode; mode = ''; if (!was || !this.ready) return;
        if (was === 'swap') this.change(); else { if (was === 'point') this.aiming = point(t.x, t.y); if (this.aiming && (was === 'point' || Math.abs(t.x - x0) > 6)) this.shoot(); }
        this.aiming = true;
      },
      hover: t => { if (t && this.ready) { point(t.x, t.y); this.aiming = true; } },
    });
  }
  protected override pressed(p: Press) { if (p === 'a' || p === 'up') this.shoot(); else if (p === 'b' || p === 'down') this.change(); }
  /** The two bubbles change places. */
  change() { if (!this.ready || this.view.flight) return; this.arch.swap(); this.view.swapped(); sfx('turn', { vol: 0.4 }); }
  shoot(turn = this.turn) {
    if (!this.ready || this.view.flight) return;
    this.shot = true; this.path = this.arch.aim(turn); this.view.shoot(this.path, this.arch.now); this.way = '';
    sfx('cannon', { vol: 0.2, rate: 1.7 }); sfx('whoosh', { vol: 0.24, rate: 1.4 }); this.thump();
  }

  // ---- step by step -------------------------------------------------------------------------------
  protected step(dt: number) {
    this.quick -= dt;
    if (this.quiet > 0) { this.quiet -= dt; if (this.quiet <= 0) { const f = this.then; this.then = null; f?.(); } return; }
    const side = this.held.right ? 1 : this.held.left ? -1 : 0; this.pushing = side ? Math.min(1, this.pushing + dt * 2.2) : 0;
    if (side) this.turn = Math.max(-SWING, Math.min(SWING, this.turn + side * dt * (0.25 + 1.5 * this.pushing)));
    const f = this.view.flight; if (f && (f.s += FAST * dt) >= f.path.long) this.land(f.path);
  }
  private after(s: number, f: () => void) { this.quiet = s; this.then = f; }
  private land({ r, c }: Path) {
    const { arch, view } = this, { stage, fx } = this.ctx, kind = arch.now.kind, o = arch.land(r, c), at = view.spot(r, c), n = o.popped.length + o.fell.length;
    view.arrived(o.gift); view.bump(r, c, arch.cells.values());
    if (o.stuck) { this.streak = 0; sfx(o.lower ? 'knock' : 'bounce', { vol: o.lower ? 0.45 : 0.26, rate: o.lower ? 0.7 : 1.2 }); if (o.lower) { sfx('lever', { vol: 0.35, rate: 0.8 }); this.thump(); if (!calm()) stage.shake(0.04, 260); } }
    else {
      this.streak++; view.burst([...o.popped, ...o.freed.filter(b => o.popped.length && !o.fell.length && b.kind !== 'turtle')], r, c); view.fall(o.fell, 0.12);
      if (kind === 'bolt') sfx('shoot', { vol: 0.4, rate: 0.7 }); if (kind === 'blast') { sfx('boom', { vol: 0.4 }); if (!calm()) stage.shake(0.07, 280); this.thump(true); }
      const k = 1 + 0.1 * Math.min(10, this.streak - 1); this.add(Math.round((o.points * k) / 10) * 10, at);
      if (n >= 12) this.rise(new THREE.Vector3(0, by(6), 0.4), tr(`${n} bubbles!`, `¡${n} burbujas!`), 'big'); else if (this.streak > 2 && this.streak % 3 === 0) this.rise(new THREE.Vector3(0, by(6), 0.4), tr(`${this.streak} in a row!`, `¡${this.streak} seguidas!`), 'big');
      if (n >= 12 || o.freed.length > 1) this.moe?.play('cheer', { times: 1 });
    }
    o.freed.forEach((b, i) => { view.free(b); sfx('coin', { vol: 0.35, rate: 1 + i * 0.12, delay: 120 + i * 130 }); });
    if (o.freed.length) { this.saved += o.freed.length; this.freed.value = { ...this.freed.value, n: this.freed.value.n + o.freed.length }; if (this.saved >= 25) this.ctx.feat('bubbles'); }
    if (o.gift) sfx('power', { vol: 0.35, delay: 160 });
    if (o.clear) this.clear();
    else if (o.crossed) {
      this.lives.value--; this.streak = 0; sfx('hurt', { vol: 0.4 }); this.thump(true);
      if (this.lives.value <= 0) { this.moe?.play('shrug', { times: 1 }); this.lose(); return; }
      this.say(tr('Too low! Here comes the tide', '¡Muy abajo! Ahí viene la marea'), 'lose', 1500, this.lives.value === 1 ? tr('Last heart', 'Último corazón') : undefined);
      view.wave(); sfx('splash', { vol: 0.5, rate: 0.8 }); this.after(0.85, () => { const gone = arch.wave(); view.fall(gone.filter(b => b.kind !== 'turtle')); const t = gone.filter(b => b.kind === 'turtle'); t.forEach(b => view.free(b)); if (t.length) { this.saved += t.length; this.freed.value = { ...this.freed.value, n: this.freed.value.n + t.length }; if (!arch.turtles) { this.clear(); return; } } this.after(0.75, () => {}); });
    }
    if (o.clear) fx.confetti(60);
  }
  /** All turtles are free: the rest comes down as a shower of points. */
  private clear() {
    const { arch, view } = this, rest = [...arch.cells.values()], spare = Math.max(0, 25 + this.level.value - arch.shots), bonus = 300 + rest.length * 20 + spare * 20, l = this.level.value;
    arch.cells.clear(); view.fall(rest, 0.35); view.cheer(); this.moe?.play('victory', { times: 1 }); sfx('level', { vol: 0.5, delay: 200 });
    this.after(0.7, () => {
      this.score.value += bonus; let text = tr('Everybody is free!', '¡Todas están libres!'); if (l % 5 === 0 && this.lives.value < MOST) { this.lives.value++; text = tr('One more heart!', '¡Un corazón más!'); sfx('power', { vol: 0.4 }); }
      announce('a/clear'); this.say(text, 'win', 1700, `+${num(bonus)}`); this.after(1.9, () => { this.level.value = l + 1; this.lay(); });
    });
  }
  private lose() {
    const n = this.saved;
    this.over(this.level.value > this.from.value, tr('The arch is full', 'El arco se llenó'), n ? tr(`You freed ${n === 1 ? 'one turtle' : `${n} turtles`}.`, `Liberaste ${n === 1 ? 'una tortuga' : `${n} tortugas`}.`) : tr('Burst three of a color next to a turtle to free it.', 'Revienta tres del mismo color junto a una tortuga para liberarla.'), [[tr('Level reached', 'Nivel alcanzado'), num(this.level.value)]]);
  }

  protected show(dt: number) {
    if (!this.view || !this.arch) return;
    const free = this.ready && !this.view.flight, key = `${this.turn.toFixed(4)}|${this.arch.shots}|${this.arch.down}|${this.arch.now.hue}`;
    if (this.phase.peek() === 'ready') this.turn = Math.sin(performance.now() / 1300) * 0.5;
    if (free && key !== this.way) { this.path = this.arch.aim(this.turn); this.way = key; }
    this.view.draw(this.arch, dt, this.turn, (free && this.aiming) || this.phase.peek() === 'ready' ? this.path : null, [99, 15, 8][this.speed.value]);
    const mouse = this.held && matchMedia('(hover: hover) and (pointer: fine)').matches;
    this.hint?.set(mouse ? tr('Click to shoot', 'Clic para lanzar') : tr('Point, then let go', 'Apunta y suelta')); this.hint?.show(free && !this.shot);
  }
}
export const SIDE = (W / 2) * U;

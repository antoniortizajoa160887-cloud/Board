/** Lagoon Wheel: a big wheel of fortune with 24 sectors, and five boxes to bet on. */
import { signal } from '@preact/signals';
import * as THREE from 'three';
import { all } from '../../engine/assets';
import { sfx } from '../../engine/audio';
import { Bets } from '../../kit/bets';
import { Cabinet } from '../../kit/cabinet';
import { Casino } from '../../kit/casino';
import { Host } from '../../kit/host';
import { comfort, praise, type Phrase } from '../../kit/voice';
import { DISPLAY, FONT, gold } from '../../kit/paint';
import { halfRound } from '../../kit/shapes';
import { feltOf, printEdge, Table, type Print } from '../../kit/table';
import { printZone, sector, Zones } from '../../kit/zones';
import { tr } from '../../lang';
import { PAYS, RIM, turnWheel, wheelProfit, type Sector } from '../../rules/bigwheel';
import { pref, setPref } from '../../state/save';
import type { Ctx } from '../registry';
import { BigWheel } from './disc';

const RAD = Math.PI / 180;
/** Dark enough for the lamp that shines on the cloth. */
const CLOTH: Record<string, string> = { 1: '#142b80', 2: '#07605a', 6: '#99350f', 10: '#6b145c', 20: '#8f5d10' };
export const numberOf = (id: string) => Number(id.slice(1));
/** How many of the 24 sectors carry a number. */
export const share = (n: number) => RIM.filter(v => v === n).length;

interface Plan { wide: boolean; pitch: number; width: number; cz: number; r0: number; r1: number; half: number }
const plan = (wide: boolean): Plan => (wide
  ? { wide, pitch: 34, width: 9.4, cz: -9.4, r0: 9.02, r1: 10.12, half: 17.6 }
  : { wide, pitch: 36, width: 5.3, cz: -6.2, r0: 5.8, r1: 7.05, half: 15.6 });

export class Wheel extends Casino {
  readonly result = signal<{ value: Sector; text: string; gain: number } | null>(null);
  readonly history = signal<Sector[]>(pref<string[]>('wheel.last', []).map(v => (v === 'again' ? v : Number(v)) as Sector));
  spins = 0;
  private plan!: Plan;
  private table!: Table;
  private zones!: Zones;
  private wheel!: BigWheel;
  private cabinet!: Cabinet;
  /** Leans back so that the wheel faces the camera. */
  private readonly stand = new THREE.Group();
  private readonly hand = { x: 0, z: 2.6 };
  private readonly house = { x: 0.9, z: -1.2 };
  /** Which way the player pushed the wheel; 0 when the button was pressed. */
  private push = 0;

  constructor(ctx: Ctx) { super(ctx, 'wheel'); }

  async open() {
    const { ctx } = this, { root, scope, stage } = ctx;
    await all([
      Host.seat(ctx, 'pip').then(h => { this.host = h; }), Cabinet.make(ctx, 'wheel').then(c => { this.cabinet = c; }),
      document.fonts.load('700 40px Jost'), document.fonts.load('40px Limelight'),
    ], ctx.loading);
    const w = this.cabinet.window;
    this.wheel = new BigWheel(w.w / 2 + 0.02, 2.0, scope);
    this.wheel.position.set(w.x, w.y, -0.06);
    this.cabinet.add(this.wheel);
    this.stand.add(this.cabinet);
    root.add(this.stand);
    this.wheel.rest(-Math.floor(this.rng() * 24) * 15 * RAD);
    this.bets = new Bets(ctx, { spot: id => this.spotOf(id), hand: this.hand, house: this.house, scale: 0.9, high: 8, labelAt: { x: 0, z: 0.25 }, most: () => 25_000 });
    this.build();
    this.live(() => this.table.reprint());
    scope.onEnd(stage.onResize(() => { if (this.isWide() !== this.plan.wide) this.build(); }));
    this.touch((x, z, how) => (z > -0.6 ? this.zones.find(x, z, how === 'mouse' ? 0.02 : 0.1) : null), id => this.zones.light(id ? [id] : []));
    this.grab();
    this.host.play('wave');
    this.host.tell('o/push', 2400);
    this.phase.value = 'bet';
  }

  // ---- the table ----------------------------------------------------------------------------------

  private isWide() { const s = this.ctx.stage.safe; return s.w > s.h * 1.15; }

  private build() {
    const { root, stage } = this.ctx, p = (this.plan = plan(this.isWide())), shape = halfRound(p.width, -0.8, 1.55), step = (p.half * 2) / PAYS.length;
    this.table?.removeFromParent();
    this.zones?.removeFromParent();
    this.zones = new Zones(PAYS.map((n, i) => ({ id: `n${n}`, path: sector(0, p.cz, p.r0, p.r1, -p.half + i * step + 0.32, -p.half + (i + 1) * step - 0.32) })));
    this.table = new Table({ shape, felt: feltOf('midnight'), rail: '#5d1430', detail: p.wide ? 150 : 210, print: (g, at) => { printEdge(g, at, shape, 0.1); this.print(g, at); } });
    root.add(this.table, this.zones);
    // The foot of the wheel stands behind the table, the ring just above its rail.
    const a = p.pitch * RAD, up = [Math.cos(a), -Math.sin(a)], out = [Math.sin(a), Math.cos(a)], low = p.wide ? 0.12 : 0.13, far = -1.5;
    this.stand.position.set(0, low * up[0] + far * out[0], low * up[1] + far * out[1]);
    this.stand.rotation.x = -a;
    this.host.sit(p.wide ? { x: 2.85, z: -1.8, size: 2.9, sink: 0.7, turn: -12, lean: 10, bubble: [-0.3, 2.45] } : { x: 1.36, z: -1.5, size: 1.7, sink: 0.6, turn: -14, lean: 16, bubble: [-0.95, 0.98] });
    Object.assign(this.house, { x: p.wide ? 2.4 : 1.3, z: -1.1 });
    stage.shadowBox(p.wide ? 4.6 : 2.7, 0, 0.3);
    this.bets.refresh();
    this.look(0);
  }

  /** A place on the wheel's plane, measured from its foot. */
  private on(x: number, y: number): [number, number, number] {
    this.stand.updateMatrixWorld();
    const q = this.stand.localToWorld(new THREE.Vector3(x, y, 0));
    return [q.x, q.y, q.z];
  }

  private look(ms: number, at: 'all' | 'top' = 'all') {
    const { stage } = this.ctx, { wide, pitch } = this.plan;
    if (at === 'top') stage.view({ pitch, fov: 26, see: [this.on(-1.35, 4.9), this.on(1.35, 4.9), this.on(0, 2.35)], align: -0.2, pad: 0.02 }, ms);
    else if (wide) stage.view({ pitch, fov: 26, see: [[-3.4, 0, 1.1], [3.4, 0, 1.1], [0, 0, 1.5], this.on(0, 5.3)], align: 0.1, pad: 0.01 }, ms);
    else stage.view({ pitch, fov: 28, see: [this.on(-1.97, 2.7), this.on(1.97, 2.7), this.on(0, 5.36), [-1.74, 0, 0.62], [1.74, 0, 0.62], [0, 0, 1.45]], align: 0.6, pad: 0.006 }, ms);
  }

  private angleOf(id: string) { const { half } = this.plan, i = PAYS.indexOf(numberOf(id) as (typeof PAYS)[number]); return -half + ((i + 0.5) * half * 2) / PAYS.length; }
  private place(a: number, r: number) { return { x: Math.sin(a * RAD) * r, z: this.plan.cz + Math.cos(a * RAD) * r }; }
  private spotOf(id: string) { const { r0, r1 } = this.plan; return this.place(this.angleOf(id), r0 + (r1 - r0) * 0.76); }

  private print(g: CanvasRenderingContext2D, at: Print) {
    const { r0, r1, wide } = this.plan, { s } = at, lit = gold(g, 0, 0, 0, at.h);
    for (const z of this.zones.list) {
      const n = numberOf(z.id), a = this.angleOf(z.id), top = this.place(a, r0 + (r1 - r0) * 0.25), low = this.place(a, r0 + (r1 - r0) * 0.53);
      printZone(g, at, z.path, CLOTH[n], at.felt.line, 0.02);
      const text = (t: string, p: { x: number; z: number }, font: string, fill: string | CanvasGradient) => { g.save(); g.translate(at.x(p.x), at.y(p.z)); g.rotate(-a * RAD); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font; g.fillStyle = fill; g.fillText(t, 0, 0); g.restore(); };
      text(String(n), top, `${(wide ? 0.5 : n > 9 ? 0.4 : 0.54) * s}px ${DISPLAY}`, lit);
      text(`${n} : 1`, low, `650 ${0.15 * s}px ${FONT}`, '#fff6df');
    }
  }

  // ---- the spin -----------------------------------------------------------------------------------

  /** The wheel can be turned with a finger, and a good push sends it off. */
  private grab() {
    const { input, scope, stage } = this.ctx;
    let was = 0, at = 0, speed = 0, last = 0;
    const angle = (t: { x: number; y: number }) => { const c = stage.project(this.wheel.getWorldPosition(new THREE.Vector3())); return Math.atan2(t.y - c.y, t.x - c.x); };
    const turned = (a: number, b: number) => { const d = a - b; return Math.atan2(Math.sin(d), Math.cos(d)); };
    input.drag(scope, this.wheel.face, {
      start: t => { if (this.phase.peek() !== 'bet') return false; was = angle(t); at = this.wheel.turn; speed = 0; last = performance.now(); this.wheel.light(false); return true; },
      move: t => {
        const a = angle(t), d = turned(a, was), now = performance.now(), dt = Math.max(8, now - last);
        was = a; last = now; at += d;
        speed = speed * 0.6 + (d / dt) * 1000 * 0.4;
        this.wheel.turnTo(at, dt);
        stage.dirty();
      },
      end: () => {
        if (Math.abs(speed) < 1.4 || performance.now() - last > 120) return;
        if (this.bets.total.peek()) { this.push = Math.sign(speed); this.start(); } else { sfx('no'); this.ctx.toast(tr('Place a bet first.', 'Primero haz una apuesta.')); }
      },
    }, { reach: 0, tap: () => { if (this.bets.total.peek()) this.start(); } });
  }

  protected async round() {
    const { scope, fx, stage } = this.ctx, stops = turnWheel(this.rng), dir = this.push || 1;
    let pushed = !!this.push;
    this.push = 0;
    this.result.value = null;
    this.host.tell('o/round', 1300);
    this.host.look(0, -2, 1.6);
    this.cabinet.lamps = 'spin';
    for (const { sector: s, value } of stops) {
      sfx('whoosh', { vol: 0.45 });
      await this.wheel.spin(scope, s, { dir, pushed, aside: (this.rng() - 0.5) * 0.72, ms: 5600 + this.rng() * 900, near: () => this.look(1500, 'top') });
      pushed = false;
      this.spins++;
      this.history.value = [value, ...this.history.peek()].slice(0, 12);
      setPref('wheel.last', this.history.peek().map(String));
      this.cabinet.lamps = 'win';
      if (value !== 'again') break;
      // Twice as much is at stake now.
      sfx('bell');
      fx.stars(stage.project(new THREE.Vector3(...this.on(0, 4))), 14);
      this.host.play('cheer');
      this.host.tell('w/again', 2600);
      this.result.value = { value, text: tr('Again! The next stop pays double', '¡Otra vez! La próxima parada paga el doble'), gain: 0 };
      await scope.tween(1900, k => this.wheel.light(true, 0.65 + 0.35 * Math.cos(k * 25)));
      this.result.value = null;
      this.cabinet.lamps = 'spin';
      this.look(700);
    }
    const end = stops[stops.length - 1], t = this.tally((id, amount) => wheelProfit(numberOf(id), amount, end)), n = end.value as number, big = t.net > 0 && n * end.times >= 10;
    this.result.value = { value: end.value, gain: t.paid, text: end.times > 1 ? tr(`pays ${n} to 1, times ${end.times}`, `paga ${n} a 1, por ${end.times}`) : tr(`pays ${n} to 1`, `paga ${n} a 1`) };
    this.host.tell(`w/${n}` as Phrase, 1300);
    if (big) { sfx('bigwin'); fx.confetti(90); this.host.play('victory'); this.host.andThen('o/stop'); }
    else if (t.net > 0) { sfx('win'); this.host.play('cheer'); this.host.andThen(praise()); }
    else if (t.paid > 0) sfx('push');
    else { sfx('lose'); this.host.play('shrug'); this.host.andThen(comfort()); }
    if (n === 20) fx.sparks(stage.project(new THREE.Vector3(...this.on(0, 4))), '#ffe6a3', 26);
    await scope.tween(big ? 2300 : 1500, k => this.wheel.light(true, 0.7 + 0.3 * Math.cos(k * 22)));
    this.look(760);
    await scope.wait(420);
    this.result.value = null;
    this.zones.light([`n${n}`], 0.3);
    await scope.wait(300);
    await t.run();
    this.zones.light([]);
    this.wheel.light(true, 0.45);
    this.cabinet.lamps = 'idle';
    this.host.relax();
    this.ctx.played({ won: t.net > 0, gain: Math.max(0, t.net) });
  }
}

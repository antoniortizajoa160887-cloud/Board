/** Craps: two dice that really fly over the table, bounce off the far wall and come to rest. */
import * as THREE from 'three';
import { signal } from '@preact/signals';
import { all } from '../../engine/assets';
import { loop, sfx } from '../../engine/audio';
import { Bets } from '../../kit/bets';
import { Casino } from '../../kit/casino';
import { Die, drawDie, moveDie, Toss } from '../../kit/dice';
import { Host } from '../../kit/host';
import type { Phrase } from '../../kit/voice';
import { DISPLAY, fit, FONT, gold, paint } from '../../kit/paint';
import { darkGold } from '../../kit/shapes';
import { feltOf, printEdge, Table, type Print } from '../../kit/table';
import { printZone, Zones } from '../../kit/zones';
import { tr } from '../../lang';
import { diceFate, hardOdds, rollMeans, type DiceBet, type RollMessage } from '../../rules/craps';
import { randInt } from '../../rules/rng';
import { pref, setPref } from '../../state/save';
import type { Ctx } from '../registry';
import { plan, spotOf, type Plan } from './layout';

const SIZE = 0.3;
const PRICE: Record<string, string> = { 4: '9 : 5', 10: '9 : 5', 5: '7 : 5', 9: '7 : 5', 6: '7 : 6', 8: '7 : 6' };
/** Dice printed on the cloth are darker, because the lamp shines right on them. */
const PRINTED = { body: '#a80f28', edge: '#6d0717', pip: '#fff1dc' };
const numberIn = (id: string) => Number(id.replace(/\D/g, ''));

export function betName(id: DiceBet): string {
  const n = numberIn(id);
  if (id.startsWith('place')) return tr(`${n} before a 7`, `${n} antes que un 7`);
  if (id.startsWith('hard')) return tr(`${n} as a double, ${n / 2} + ${n / 2}`, `${n} con dobles, ${n / 2} + ${n / 2}`);
  return { pass: tr('Pass line', 'Línea de pase'), dontPass: tr("Don't pass", 'No pase'), odds: 'Odds', field: tr('Field', 'Campo'), any7: tr('A seven', 'Un siete'), anyCraps: tr('2, 3 or 12', '2, 3 o 12') }[id as 'pass'];
}
export function pays(id: DiceBet, point: number | null): string {
  if (id.startsWith('place')) return PRICE[numberIn(id)];
  if (id.startsWith('hard')) return `${hardOdds(numberIn(id))} : 1`;
  if (id === 'odds') return point === null ? '' : point === 4 || point === 10 ? '2 : 1' : point === 5 || point === 9 ? '3 : 2' : '6 : 5';
  return { pass: '1 : 1', dontPass: '1 : 1', field: tr('1 : 1, or 2 : 1 on 2 and 12', '1 : 1, o 2 : 1 con 2 y 12'), any7: '4 : 1', anyCraps: '7 : 1' }[id as 'pass'];
}

export class Craps extends Casino {
  readonly point = signal<number | null>(null);
  /** The last sums, newest first, and what each did to the line. */
  readonly history = signal<number[]>([]);
  rolls = 0;
  readonly result = signal<{ sum: number; text: string; gain: number; kind: RollMessage } | null>(null);
  /** Points made since the last seven out, for the trophy. */
  private streak = 0;
  private plan!: Plan;
  private table!: Table;
  private zones!: Zones;
  private readonly dice = [new Die(SIZE), new Die(SIZE)];
  private readonly puck = new THREE.Group();
  private readonly hand = { x: 0, z: 4 };
  private readonly house = { x: 0, z: -1.5 };
  /** True while the player holds the dice. */
  private held = false;

  constructor(ctx: Ctx) { super(ctx, 'craps'); }

  async open() {
    const { ctx } = this, { root, scope, stage } = ctx;
    await all([Host.seat(ctx, 'ollie').then(h => { this.host = h; }), document.fonts.load('700 40px Jost'), document.fonts.load('40px Limelight')], ctx.loading);
    this.makePuck();
    root.add(this.puck, ...this.dice);
    this.bets = new Bets(ctx, {
      spot: id => spotOf(this.plan, id as DiceBet), hand: this.hand, house: this.house, scale: 0.68, high: 6, labelAt: { x: 0, z: 0.13 },
      most: id => (id === 'odds' ? this.bets.get('pass') * 3 : id === 'pass' || id === 'dontPass' ? 25_000 : 5000),
    });
    this.build();
    this.live(() => this.table.reprint());
    scope.onEnd(stage.onResize(() => { if (this.isWide() !== this.plan.wide) this.build(); }));
    this.touch((x, z, how) => this.zones.find(x, z, how === 'mouse' ? 0.02 : 0.07), id => this.zones.light(id ? [id] : []));
    this.grab();
    this.host.play('wave');
    this.host.tell('g/dice', 2400);
    this.phase.value = 'bet';
  }

  // ---- the table ----------------------------------------------------------------------------------

  private isWide() { const s = this.ctx.stage.safe; return s.w > s.h * 1.15; }

  /** Builds the table for the shape of the screen, and again when the phone is turned. */
  private build() {
    const { root } = this.ctx, p = (this.plan = plan(this.isWide()));
    this.table?.removeFromParent();
    this.zones?.removeFromParent();
    this.table = new Table({ shape: p.shape, felt: feltOf('cards'), wall: 0.34, rail: '#5d1430', detail: 220, print: (g, at) => this.print(g, at) });
    this.zones = new Zones(p.zones);
    root.add(this.table, this.zones);
    Object.assign(this.hand, p.wide ? { x: -1.4, z: 3.3 } : { x: 0, z: 4 });
    Object.assign(this.house, p.wide ? { x: 0.7, z: -1.3 } : { x: 0, z: -1.5 });
    this.host.sit(p.wide ? { x: 0.7, z: -2.06, sink: 0.82, bubble: [1.05, 0.86] } : { x: 0, z: -2.28, sink: 0.82 });
    const c = p.lane, mx = p.wide ? 2.2 : 0, mz = p.wide ? 0.4 : -0.95;
    this.dice.forEach((d, i) => { d.show([5, 2][i], [0.35, -0.5][i]); d.position.set(Math.min(c.x1, mx + (i ? 0.26 : -0.24)), SIZE / 2, mz + (i ? 0.1 : -0.06)); });
    const at = this.puckSpot();
    this.puck.position.set(at.x, 0, at.z);
    this.bets.refresh();
    this.look(0);
  }

  private look(ms: number, at: 'cloth' | 'throw' | 'dice' = 'cloth', toss?: Toss) {
    const { stage } = this.ctx, { wide, lane } = this.plan;
    if (at === 'dice' && toss) {
      const [a, b] = toss.rest, x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, r = Math.max(wide ? 1.35 : 1.02, Math.hypot(a.x - b.x, a.z - b.z) / 2 + 0.42);
      stage.view({ pitch: 63, fov: 32, see: [[x - r, 0, z], [x + r, 0, z], [x, 0, z - r * 0.8], [x, 0, z + r * 0.8]], pad: 0.02 }, ms);
      return;
    }
    if (wide) {
      stage.shadowBox(3.9, 0, 0.4);
      stage.view(at === 'cloth'
        ? { pitch: 60, fov: 30, see: [[-3.5, 0, 2.3], [3.5, 0, 2.3], [0.7, 1.5, -2.06]], align: 0.4, pad: 0.012 }
        : { yaw: -14, pitch: 48, fov: 32, see: [[lane.x0 - 0.7, 0, 2.2], [3.6, 0.2, 2], [3.6, 0.5, -1.5], [0.7, 1.2, -2.06]], pad: 0.02 }, ms);
      return;
    }
    stage.shadowBox(3.1, 0, 0.5);
    stage.view(at === 'cloth'
      ? { pitch: 61, fov: 32, see: [[-1.7, 0, 2.72], [1.7, 0, 2.72], [0, 1.24, -2.28]], align: 0.2, pad: 0.01 }
      : { pitch: 46, fov: 36, see: [[-1.75, 0, -0.1], [1.75, 0, -0.1], [0, 1.24, -2.28], [0, 0, 0.7]], align: 0, pad: 0.02 }, ms);
  }

  private print(g: CanvasRenderingContext2D, at: Print) {
    const { s, felt } = at, { fields, shape } = this.plan, wide = this.plan.wide;
    printEdge(g, at, shape, 0.1, 0.02);
    const white = '#fff6df';
    const word = (t: string, x: number, z: number, size: number, o: { w?: number; font?: string; weight?: number; fill?: string | CanvasGradient; align?: CanvasTextAlign } = {}) => {
      g.textAlign = o.align ?? 'center'; g.textBaseline = 'middle'; g.fillStyle = o.fill ?? white;
      fit(g, t, (o.w ?? 9) * s, size * s, o.weight ?? 650, o.font ?? FONT);
      g.fillText(t, at.x(x), at.y(z) + size * s * 0.05);
    };
    const paintOf: Partial<Record<DiceBet, string>> = { pass: 'rgba(4,30,22,.5)', dontPass: '#6d1230', odds: 'rgba(4,30,22,.34)', field: 'rgba(240,197,106,.13)', any7: '#6d1230', anyCraps: '#6d1230' };
    for (const z of this.plan.zones) printZone(g, at, z.path, paintOf[z.id as DiceBet] ?? 'rgba(4,30,22,.34)', felt.line, 0.013);
    const lit = gold(g, 0, 0, 0, at.h);
    for (const [id, f] of Object.entries(fields) as [DiceBet, (typeof fields)['pass']][]) {
      const x = (f.x0 + f.x1) / 2, d = f.z1 - f.z0, n = numberIn(id);
      if (id.startsWith('place')) {
        word(String(n), x, f.z0 + d * 0.32, wide ? 0.4 : 0.36, { font: DISPLAY, fill: lit });
        word(PRICE[n], x, f.z0 + d * 0.8, 0.115, { weight: 600 });
      } else if (id.startsWith('hard')) {
        for (const k of [-1, 1]) drawDie(g, at.x(x + k * 0.115), at.y(f.z0 + d * 0.34), 0.205 * s, n / 2, PRINTED);
        word(`${hardOdds(n)} : 1`, x, f.z0 + d * 0.8, 0.115, { weight: 600 });
      } else if (id === 'any7') { word('7', x, f.z0 + d * 0.34, 0.27, { font: DISPLAY, fill: lit }); word('4 : 1', x, f.z0 + d * 0.8, 0.115, { weight: 600 }); }
      else if (id === 'anyCraps') { word('2 3 12', x, f.z0 + d * 0.34, 0.17, { w: 0.47, weight: 700, fill: lit }); word('7 : 1', x, f.z0 + d * 0.8, 0.115, { weight: 600 }); }
      else if (id === 'field') {
        word(betName('field'), f.x0 + 0.14, f.z0 + d * 0.5, wide ? 0.27 : 0.24, { font: DISPLAY, fill: lit, align: 'left' });
        const list = [2, 3, 4, 9, 10, 11, 12], from = f.x0 + (wide ? 1.3 : 1.04), step = (f.x1 - 0.7 - from) / 6;
        list.forEach((v, i) => {
          const px = from + i * step, twice = v === 2 || v === 12;
          if (twice) { g.beginPath(); g.arc(at.x(px), at.y(f.z0 + d * 0.42), 0.135 * s, 0, 7); g.lineWidth = 0.013 * s; g.strokeStyle = felt.line; g.stroke(); word('2 : 1', px, f.z0 + d * 0.84, 0.095, { weight: 600 }); }
          word(String(v), px, f.z0 + d * 0.42, 0.18, { weight: 700 });
        });
      } else {
        const big = id === 'pass';
        word(betName(id), big ? x : f.x0 + 0.14, f.z0 + d * 0.5, big ? (wide ? 0.34 : 0.3) : wide ? 0.24 : 0.21, { font: DISPLAY, fill: lit, align: big ? 'center' : 'left', w: big ? 2.3 : f.x1 - f.x0 - 0.6 });
      }
    }
    // The line the dice have to pass.
    g.setLineDash([0.05 * s, 0.07 * s]); g.lineWidth = 0.012 * s; g.strokeStyle = felt.line; g.globalAlpha = 0.5;
    g.beginPath();
    const { lane } = this.plan;
    if (wide) { g.moveTo(at.x(lane.x0 - 0.12), at.y(-1.3)); g.lineTo(at.x(lane.x0 - 0.12), at.y(2.3)); } else { g.moveTo(at.x(-1.9), at.y(lane.z1 + 0.02)); g.lineTo(at.x(1.9), at.y(lane.z1 + 0.02)); }
    g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
  }

  /** A disc with two sides: ON marks the point, OFF waits beside the numbers. */
  private makePuck() {
    const side = (t: string, back: string, ink: string) => new THREE.MeshStandardMaterial({ roughness: 0.35, map: paint(256, 256, (g, w) => {
      g.fillStyle = back; g.fillRect(0, 0, w, w);
      g.lineWidth = w * 0.035; g.strokeStyle = '#e8b04b'; g.beginPath(); g.arc(w / 2, w / 2, w * 0.41, 0, 7); g.stroke();
      g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `750 ${w * 0.35}px ${FONT}`; g.fillText(t, w / 2, w * 0.52);
    }) });
    const g = new THREE.CylinderGeometry(0.165, 0.165, 0.05, 40), m = new THREE.Mesh(g, [darkGold(), side('ON', '#fff8e6', '#1b2050'), side('OFF', '#11163c', '#f1d18a')]);
    m.castShadow = true;
    m.position.y = 0.025;
    // Seen from above the lower side is upside down once the disc has flipped over: turn it with the disc.
    m.rotation.y = Math.PI / 2;
    this.puck.add(m);
    this.puck.rotation.x = Math.PI;
    m.position.y = -0.025;
  }
  private puckSpot() {
    const n = this.point.peek();
    if (!n) return this.plan.off;
    const f = this.plan.fields[`place${n}` as DiceBet];
    return { x: (f.x0 + f.x1) / 2, z: f.z0 - 0.17 };
  }
  /** The puck hops to the point, or back to its place, and turns over on the way. */
  private async movePuck() {
    const on = this.point.peek() !== null, to = this.puckSpot(), from = this.puck.position.clone(), a = this.puck.rotation.x, b = on ? Math.PI * 2 : Math.PI;
    if (from.distanceTo(new THREE.Vector3(to.x, 0, to.z)) < 0.01 && Math.abs(a - b) < 0.01) return;
    await this.ctx.scope.tween(520, k => {
      this.puck.position.set(from.x + (to.x - from.x) * k, Math.sin(k * Math.PI) * 0.6 + 0.2 * Math.sin(k * Math.PI), from.z + (to.z - from.z) * k);
      this.puck.rotation.x = a + (b - a) * k;
    });
    if (on) this.puck.rotation.x = 0;
    sfx('disc', { vol: 0.6 });
    const body = this.puck.children[0];
    body.position.y = on ? 0.025 : -0.025;
  }

  // ---- betting ------------------------------------------------------------------------------------

  put(id: string): boolean {
    if (this.phase.peek() !== 'bet') return false;
    const p = this.point.peek(), no = (en: string, es: string) => { sfx('no'); this.ctx.toast(tr(en, es)); return false; };
    if ((id === 'pass' || id === 'dontPass') && p) return no('Line bets go down before there is a point. Try a number now.', 'La línea se apuesta antes de que haya punto. Prueba ahora con un número.');
    if (id === 'odds' && !p) return no('Odds wait for the point.', 'Las odds esperan al punto.');
    if (id === 'odds' && !this.bets.get('pass')) return no('Odds go with a bet on the pass line.', 'Las odds acompañan a una apuesta en la línea de pase.');
    return super.put(id);
  }
  /** The line bets stay once there is a point. */
  clear() { if (this.phase.peek() === 'bet') this.bets.clear(id => this.point.peek() !== null && (id === 'pass' || id === 'dontPass')); }
  protected remember() { if (this.point.peek() === null) super.remember(); }

  /** The dice can be picked up and thrown with a finger. */
  private grab() {
    const { input, scope, stage } = this.ctx;
    const to = new THREE.Vector3();
    for (const d of this.dice) input.drag(scope, d, {
      start: () => { if (this.phase.peek() !== 'bet' || !this.bets.total.peek()) return false; this.held = true; sfx('pick'); return true; },
      move: t => {
        const p = stage.onPlane(t.x, t.y, 0.5);
        if (!p) return;
        to.set(p.x, 0.5, p.z);
        this.dice.forEach((e, i) => { e.position.lerp(new THREE.Vector3(to.x + (i ? 0.2 : -0.2), to.y, to.z + (i ? 0.06 : -0.04)), 0.6); e.rotateX(t.dx * 0.0016 + 0.05); e.rotateZ(t.dy * 0.0016); });
        stage.dirty();
      },
      end: () => { if (this.held) this.start(); },
    }, { reach: 34, tap: () => this.start() });
  }

  // ---- the roll -----------------------------------------------------------------------------------

  protected async round() {
    const { scope, stage, fx } = this.ctx, { lane, walls, wide } = this.plan, d = [1 + randInt(this.rng, 6), 1 + randInt(this.rng, 6)] as const, sum = d[0] + d[1], before = this.point.peek();
    this.result.value = null;
    // Into the hand, a short rattle, and off they go.
    const hand = wide ? { x: -1.3, y: 1, z: 2.5 } : { x: 0.25, y: 0.95, z: 2.5 };
    if (!this.held) {
      sfx('pick', { vol: 0.6 });
      await Promise.all(this.dice.map((e, i) => moveDie(scope, e, { x: hand.x + (i ? 0.2 : -0.2), y: hand.y - 0.2, z: hand.z }, 420, { sound: false })));
      const still = loop('tumble', 0.35), p = this.dice.map(e => e.position.clone());
      await scope.tween(460, k => this.dice.forEach((e, i) => {
        const a = k * 26 + i * 2.4, w = Math.sin(Math.PI * k);
        e.position.set(p[i].x + Math.sin(a) * 0.09 * w, p[i].y + Math.abs(Math.cos(a * 1.3)) * 0.12 * w, p[i].z + Math.cos(a * 0.8) * 0.07 * w);
        e.rotateX(0.22 * w); e.rotateZ(0.17 * w);
      }));
      still(120);
    }
    this.held = false;
    const from = this.dice[0].position.clone().add(this.dice[1].position).multiplyScalar(0.5);
    const toss = new Toss({
      count: 2, size: SIZE, walls, rest: lane, from: { x: from.x, y: Math.max(0.5, from.y), z: from.z }, flight: 0.5,
      aim: wide ? { x: 2 + this.rng() * 0.4, z: 0.2 + this.rng() * 0.5 } : { x: (this.rng() - 0.5) * 0.5, z: -0.95 },
    }, this.rng);
    sfx('whoosh', { vol: 0.45, rate: 1.2 });
    this.look(520, 'throw');
    this.host.look(toss.rest[0].x, toss.rest[0].z);
    let near = false;
    await toss.play(scope, this.dice, d, k => { if (!near && k > 0.42) { near = true; this.look(640, 'dice', toss); } });

    const { point, message } = rollMeans(before, sum);
    const t = this.tally((id, amount) => diceFate(id as DiceBet, amount, before, d[0], d[1]));
    this.point.value = point;
    this.rolls++;
    this.history.value = [sum, ...this.history.peek()].slice(0, 12);
    this.result.value = { sum, kind: message, gain: t.paid, text: this.says(message, sum, point) };
    this.dice.forEach(e => fx.ring(stage.project(e.position), '#ffe6a3', 46));
    this.host.tell(this.call(message, sum, d[0] === d[1], point), 1500);
    this.react(t, message);
    await scope.wait(message === 'roll' && !t.paid && !t.gone ? 900 : 1350);
    this.look(680);
    await scope.wait(300);
    this.result.value = null;
    await scope.wait(300);
    await Promise.all([this.movePuck(), t.run()]);
    this.host.relax();
    if (t.paid || t.gone) this.ctx.played({ won: t.net > 0, gain: Math.max(0, t.net) });
  }

  private says(m: RollMessage, sum: number, point: number | null) {
    switch (m) {
      case 'natural': return tr(`${sum}! Pass wins`, `¡${sum}! Gana pase`);
      case 'craps': return tr(`${sum}, craps: pass loses`, `${sum}, craps: pierde pase`);
      case 'point': return tr(`The point is ${point}`, `El punto es ${point}`);
      case 'hit': return tr(`${sum}! The point is made`, `¡${sum}! Salió el punto`);
      case 'seven-out': return tr('Seven out', 'Siete, se acabó');
      default: return tr('Roll again', 'Otra vez');
    }
  }

  /** What the stickman calls out. */
  private call(m: RollMessage, sum: number, pair: boolean, point: number | null): Phrase {
    const id = m === 'natural' || m === 'craps' ? `first${sum}` : m === 'point' ? `point${point}` : m === 'hit' ? 'made' : m === 'seven-out' ? 'out' : pair && sum > 3 && sum < 11 ? `hard${sum}` : `${sum}`;
    return `cr/${id}` as Phrase;
  }

  private react(t: { net: number; paid: number; gone: number }, m: RollMessage) {
    const { ctx } = this;
    if (m === 'hit' && this.bets.get('pass')) { this.streak++; const best = Math.max(this.streak, pref<number>('craps.best', 0)); setPref('craps.best', best); if (this.streak >= 3) ctx.feat('craps3'); }
    if (m === 'seven-out') this.streak = 0;
    if (t.net > 0 && t.paid >= this.lastTotal * 4) { sfx('bigwin'); ctx.fx.confetti(90); this.host.play('victory'); this.host.andThen('g/big'); } else if (t.net > 0) { sfx('win'); this.host.play('cheer'); if (m !== 'hit' && m !== 'natural') this.host.andThen('o/nice'); } else if (t.gone > t.paid) { sfx('lose'); this.host.play('shrug'); } else if (t.paid) sfx('push'); else if (m === 'point') sfx('stamp', { vol: 0.5 });
  }
}

/**
 * Storm Fort: Zip runs, jumps and shoots bubbles in eight directions through a fort full of wind-up toys.
 * Rules only. The picture reads the fields and `events`; `keys` holds what the player wants.
 */
import { AIR, CRATE, GATE, LOOSE, PLANK, bump, isBlock, isRamp, move, type Body, type Grid } from './tiles';
import { JET_ON, JET_TALL, jetPhase, type Level, type Prop } from './zip';
import { armStep, bossStep, type BossKind } from './stormBoss';

export type Weapon = 'bubble' | 'fan' | 'big' | 'seek' | 'jet';
export type Gift = 'fan' | 'big' | 'seek' | 'jet' | 'heart' | 'shield' | 'wave';
export type FoeKind = 'crab' | 'runner' | 'bot' | 'turret' | 'thrower' | 'puffer' | 'jelly' | 'crate' | 'cage' | 'lock' | 'arm' | 'boss';
/** Toys and everything else that bubbles can hit. `y` = its lower edge. `state`: 0 as usual, 1 about to do something, 2 doing it, 9 gone. `hit` glows after a hit. */
export interface Foe extends Body {
  id: number; kind: FoeKind; dir: number; t: number; state: number; hp: number; full: number; hit: number;
  /** Where it began, where it aims, and what lies in it. */
  home: number; base: number; aim: number; gift: Gift | null; n: number; awake: boolean;
}
export interface Shot { kind: Weapon; x: number; y: number; vx: number; vy: number; r: number; hurt: number; life: number; t: number; last: number }
/** What toys throw: balls fly straight, nuts and ink in an arc, fish follow, a wave runs along the floor, a bolt strikes where its ring was. */
export type BallKind = 'ball' | 'nut' | 'ink' | 'fish' | 'wave' | 'bolt';
export interface Ball { kind: BallKind; x: number; y: number; vx: number; vy: number; r: number; t: number }
export interface Drop { gift: Gift; x: number; y: number; vy: number; t: number }
export interface Troop { kind: 'runner' | 'puffer'; x: number; y: number; n: number; side: number }
export interface Fort extends Omit<Level, 'foes' | 'items'> { foes: Foe[]; items: []; troops: Troop[]; bolts: [number, number][]; boss: { kind: BossKind; x: number; y: number; x0: number; x1: number } | null; tall: boolean }
export interface Keys { x: number; y: number; jump: boolean; fire: boolean; wave: boolean }
export interface Event { what: string; x: number; y: number; n: number; kind?: FoeKind | Weapon | Gift | BallKind }

export interface Hero extends Body {
  dir: number; ax: number; ay: number; duck: boolean;
  coyote: number; wish: number; jets: number; let: number; safe: number; stun: number; shield: boolean;
  weapon: Weapon; power: number; cool: number; waves: number; firing: number;
}

export const RUN = 6.2, FULL = 4, TALL = 1, LOW = 0.55;
const JUMP = 14.4, AGAIN = 12.8, UP = 39, DOWN = 42, FALL = 16, SPRING = 21, SIGHT = 9;
const BOX: Record<FoeKind, [number, number]> = { crab: [0.45, 0.72], runner: [0.34, 1], bot: [0.42, 1.2], turret: [0.48, 0.95], thrower: [0.42, 1.2], puffer: [0.46, 0.92], jelly: [0.42, 1], crate: [0.48, 0.95], cage: [0.5, 1.15], lock: [0.5, 1], arm: [0.34, 0.1], boss: [1.4, 2.4] };
const LIFE: Record<FoeKind, number> = { crab: 2, runner: 1, bot: 3, turret: 5, thrower: 3, puffer: 2, jelly: 3, crate: 1, cage: 3, lock: 12, arm: 7, boss: 110 };
export const WORTH: Record<FoeKind, number> = { crab: 100, runner: 50, bot: 150, turret: 250, thrower: 200, puffer: 120, jelly: 180, crate: 50, cage: 500, lock: 500, arm: 300, boss: 5000 };
/** Each weapon at its three strengths: shots a second, speed, size, how hard it hits, how long it flies. */
export const GUNS: Record<Weapon, { rate: number[]; speed: number; r: number[]; hurt: number[]; life: number; spread: number[] }> = {
  bubble: { rate: [7, 7, 7], speed: 16, r: [0.17, 0.17, 0.17], hurt: [1, 1, 1], life: 0.62, spread: [0] },
  fan: { rate: [4.4, 4.8, 4.8], speed: 15, r: [0.17, 0.17, 0.18], hurt: [1, 1, 1], life: 0.6, spread: [3, 4, 5] },
  big: { rate: [2.4, 2.8, 3.2], speed: 10.5, r: [0.48, 0.56, 0.66], hurt: [3, 3.5, 4], life: 1.15, spread: [0] },
  seek: { rate: [5, 6, 7.4], speed: 12, r: [0.17, 0.17, 0.18], hurt: [1, 1.1, 1.2], life: 1.35, spread: [0] },
  jet: { rate: [13, 15, 17], speed: 20, r: [0.13, 0.14, 0.15], hurt: [0.65, 0.75, 0.85], life: 0.5, spread: [0] },
};
/** Does touching it hurt? */
const harms = (f: Foe) => f.kind !== 'crate' && f.kind !== 'cage' && f.kind !== 'lock' && (f.kind !== 'arm' || (f.state > 0 && f.state < 3));
/** Can bubbles hit it now? */
export const open = (f: Foe) => f.state !== 9 && f.state !== 7 && (f.kind !== 'arm' || (f.state > 0 && f.state < 3));
/** Boots help against the small ones that stand or walk. */
const soft = (f: Foe) => f.kind === 'crab' || f.kind === 'runner' || f.kind === 'bot' || f.kind === 'thrower' || f.kind === 'puffer';
/** How long a jelly's life beat is, and where in it the spark begins and ends. */
export const ZAP = { all: 3.4, warn: 2.1, on: 2.75, off: 3.3, deep: 5 };
export const OCT: readonly (readonly [number, number])[] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const turnTo = (a: number, to: number, by: number) => { const d = Math.atan2(Math.sin(to - a), Math.cos(to - a)); return Math.abs(d) <= by ? to : a + Math.sign(d) * by; };
let last = 0;
export function foe(kind: FoeKind, x: number, y: number, gift: Gift | null = null): Foe {
  const [half, tall] = BOX[kind];
  return { id: ++last, kind, x, y, vx: 0, vy: 0, half, tall, ground: true, tilt: 0, lift: -1, dir: -1, t: (x * 0.73) % 1.6, state: 0, hp: LIFE[kind], full: LIFE[kind], hit: 0, home: x, base: y, aim: Math.PI, gift, n: 0, awake: false };
}

export class Siege {
  readonly keys: Keys = { x: 0, y: 0, jump: false, fire: false, wave: false };
  hero: Hero; grid: Grid;
  time = 0; hearts = FULL; points = 0; chain = 0; calm = 0; popped = 0; faints = 0;
  /** The three baby turtles. */
  freed = [false, false, false];
  state: 'run' | 'carry' | 'out' | 'won' = 'run';
  wait = 0;
  foes: Foe[]; shots: Shot[] = []; balls: Ball[] = []; drops: Drop[] = [];
  props: Float32Array; crumbs: { x: number; y: number; t: number }[] = [];
  events: Event[] = [];
  safe: { x: number; y: number }; home: { x: number; y: number };
  /** While the captain of a mission is here nobody leaves: from x0 to x1. */
  pen: { x0: number; x1: number } | null = null; boss: Foe | null = null;
  /** Aims and fires by himself. */
  help = true;
  private hitBump = bump(); private pressed = { jump: false, wave: false }; private from = { x: 0, y: 0 };
  private troops: { x: number; y: number; n: number; side: number; kind: 'runner' | 'puffer'; on: boolean; next: number }[];
  private dt = 0; private still = 0; private storm = 1.5;
  readonly rand: () => number;

  constructor(readonly level: Fort, rand: () => number) {
    this.rand = rand; this.grid = level.grid.copy(); this.foes = level.foes.map(f => ({ ...f })); this.props = new Float32Array(level.props.length);
    this.troops = level.troops.map(t => ({ ...t, on: false, next: 0 }));
    this.safe = { ...level.start }; this.home = { ...level.start };
    this.hero = { x: level.start.x, y: level.start.y, vx: 0, vy: 0, half: 0.32, tall: TALL, ground: true, tilt: 0, lift: -1, dir: 1, ax: 1, ay: 0, duck: false, coyote: 0, wish: 0, jets: 1, let: 0, safe: 0, stun: 0, shield: false, weapon: 'bubble', power: 1, cool: 0, waves: 1, firing: 0 };
  }

  /** The same moment once more, to look ahead without touching this one. */
  fork(): Siege {
    const r = new Siege(this.level, () => 0.5), one = <T extends object>(o: T): T => ({ ...o });
    Object.assign(r, { hero: one(this.hero), grid: this.grid.copy(), time: this.time, hearts: this.hearts, points: this.points, chain: this.chain, calm: this.calm, faints: this.faints, freed: [...this.freed], state: this.state, wait: this.wait, foes: this.foes.map(one), shots: this.shots.map(one), balls: this.balls.map(one), drops: this.drops.map(one), props: this.props.slice(), crumbs: this.crumbs.map(one), safe: one(this.safe), home: one(this.home), pen: this.pen, help: this.help, still: this.still, storm: this.storm });
    r.boss = this.boss ? r.foes[this.foes.indexOf(this.boss)] : null; r.pressed = one(this.pressed); r.from = one(this.from); r.troops = this.troops.map(one); Object.assign(r.keys, this.keys); return r;
  }
  get stars() { return this.state === 'won' ? 1 + (this.freed.every(Boolean) ? 1 : 0) + (this.faints ? 0 : 1) : 0; }
  /** Points count this many times. */
  get times() { return Math.min(5, 1 + Math.floor(this.chain / 4)); }
  tell(what: string, x: number, y: number, n = 0, kind?: Event['kind']) { this.events.push({ what, x, y, n, kind }); }

  step(dt: number) {
    this.dt = dt; this.time += dt; const h = this.hero;
    if (this.state === 'run') { this.steer(dt); this.touch(); }
    else if (this.state === 'carry') {
      this.wait -= dt; const k = 1 - Math.max(0, this.wait) / 0.9, e = k * k * (3 - 2 * k);
      h.x = this.from.x + (this.safe.x - this.from.x) * e; h.y = this.from.y + (this.safe.y - this.from.y) * e + Math.sin(k * Math.PI) * 1.6;
      if (this.wait <= 0) { this.stand(this.safe); this.state = 'run'; h.safe = 1.8; this.tell('back', h.x, h.y); }
    } else if (this.state === 'out') {
      this.wait -= dt; if (this.wait <= 0) { this.hearts = FULL; h.weapon = 'bubble'; h.power = 1; h.waves = Math.max(1, h.waves); this.balls = []; this.safe = { ...this.home }; this.stand(this.home); this.state = 'run'; h.safe = 2.4; if (this.boss) this.boss.hp = Math.min(this.boss.full, this.boss.hp + this.boss.full * 0.25); this.tell('again', h.x, h.y); }
    }
    if (this.calm > 0 && (this.calm -= dt) <= 0) this.chain = 0;
    this.world(dt); this.fly(dt);
  }
  private stand(p: { x: number; y: number }) { Object.assign(this.hero, { x: p.x, y: p.y, vx: 0, vy: 0, ground: true, lift: -1, tilt: 0, stun: 0, jets: 1, duck: false, tall: TALL }); }

  /* ---------- Zip ---------- */

  private steer(dt: number) {
    const h = this.hero, k = this.keys, hit = this.hitBump, much = Math.hypot(k.x, k.y) > 0.35, o = much ? OCT[Math.round(Math.atan2(k.y, k.x) / (Math.PI / 4)) & 7] : ([0, 0] as const), px = o[0], py = o[1];
    h.safe = Math.max(0, h.safe - dt); h.let = Math.max(0, h.let - dt); h.stun = Math.max(0, h.stun - dt); h.firing = Math.max(0, h.firing - dt); h.wish = Math.max(0, h.wish - dt); h.coyote = h.ground ? 0.1 : Math.max(0, h.coyote - dt);
    const tap = k.jump && !this.pressed.jump, throwIt = k.wave && !this.pressed.wave; this.pressed.jump = k.jump; this.pressed.wave = k.wave;
    if (tap) h.wish = 0.13;
    const duck = h.ground && py < 0 && !px && !h.stun; h.duck = duck; h.tall = duck ? LOW : TALL;
    if (!h.stun) {
      if (px) h.dir = px;
      const want = duck || (py > 0 && !px) ? 0 : px * RUN, grip = h.ground ? 62 : 44; h.vx += Math.max(-grip * dt, Math.min(grip * dt, want - h.vx));
    }
    // Through a thin board: down and jump.
    const under = this.grid.at(Math.floor(h.x), Math.floor(h.y - 0.5)); let through = false;
    if (h.wish > 0 && !h.stun) {
      if (duck && h.lift < 0 && (under === PLANK || under === LOOSE)) { through = true; h.wish = 0; h.ground = false; h.vy = -3; h.y -= 0.06; h.coyote = 0; }
      else if (h.ground || h.coyote > 0) { h.tall = TALL; h.vy = JUMP; h.ground = false; h.lift = -1; h.wish = 0; h.coyote = 0; h.jets = 1; h.let = 0; this.tell('jump', h.x, h.y); }
      else if (h.jets > 0) { h.vy = AGAIN; h.jets--; h.wish = 0; h.let = 0; this.tell('jet', h.x, h.y); }
    }
    if (h.vy > 5.5 && !k.jump && h.let <= 0) h.vy = 5.5;
    if (h.ground && h.jets < 1) h.jets = 1;
    h.vy = Math.max(-FALL, h.vy - (h.vy > 0 ? UP : DOWN) * dt);
    const was = h.ground;
    move(this.grid, h, dt, hit, this.level.lifts, this.time, through);
    if (hit.head) this.tell('bonk', hit.hx + 0.5, hit.hy);
    if (hit.land > 5 && !was) this.tell('land', h.x, h.y, hit.land);
    if (this.pen) h.x = Math.max(this.pen.x0 + 0.5, Math.min(this.pen.x1 - 0.5, h.x));
    if (h.ground) {
      const mid = Math.floor(h.x), cy = Math.floor(h.y - 0.5), g = this.grid;
      for (const cx of [Math.floor(h.x - h.half), Math.floor(h.x + h.half)]) if (g.at(cx, cy) === LOOSE && !this.crumbs.some(c => c.x === cx && c.y === cy)) { this.crumbs.push({ x: cx, y: cy, t: 0 }); this.tell('crumble', cx + 0.5, cy + 1); }
      const c = g.at(mid, cy); if (h.lift < 0 && c !== LOOSE && c !== AIR && !isRamp(g.at(mid, Math.floor(h.y))) && [mid - 1, mid + 1].every(x => g.at(x, cy) === c) && !this.level.props.some(p => p.kind !== 'lantern' && p.kind !== 'stone' && Math.abs(p.x - h.x) < 1.6 && Math.abs(p.y - h.y) < 1.5)) { this.safe.x = mid + 0.5; this.safe.y = h.y; }
    }
    this.still = px || !h.ground ? 0 : this.still + dt;
    this.point(px, py, duck, dt);
    if (throwIt && h.waves > 0) this.flood();
  }

  /** Which way the blaster points, and whether it fires. */
  private point(px: number, py: number, duck: boolean, dt: number) {
    const h = this.hero, up = duck ? 0.3 : 0.62; let ax = px || (py && !duck ? 0 : h.dir), ay = duck ? 0 : py, see = false;
    if (this.help) {
      // The nearest toy he can see: ahead while running, on both sides while standing.
      let best: readonly [number, number] | null = null, near = 1e9;
      for (const f of this.foes) {
        if (!open(f) || !f.awake || (f.kind === 'crate' && f.hp <= 0)) continue;
        const dx = f.x - h.x, dy = f.y + Math.min(f.tall * 0.5, 1.6) - (h.y + up), d = Math.hypot(dx, dy);
        if (d > SIGHT || (px && dx * px < -0.4)) continue;
        const o = OCT[Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) & 7], l = Math.hypot(o[0], o[1]), side = Math.abs(dx * o[1] - dy * o[0]) / l;
        // Only what a bubble would hit, or almost.
        if (side > Math.max(f.half, f.tall * 0.5) + 0.35 + d * 0.09) continue;
        const cost = d + (f.kind === 'crate' || f.kind === 'cage' ? 5 : 0) + (dx * h.dir < 0 ? 3 : 0) + side * 1.5; if (cost < near) { near = cost; best = o; }
      }
      if (best) { see = true; if (!py || duck) { if (!px && best[0] && best[0] !== h.dir && this.still > 0.1) h.dir = best[0]; if (!(duck && best[1] < 0)) { ax = best[0]; ay = duck && best[1] > 0 ? 1 : best[1]; } } }
    }
    h.ax = ax; h.ay = ay; h.cool = Math.max(-dt, h.cool - dt);
    if ((this.keys.fire || see) && h.cool <= 0 && !h.stun) this.fire(up);
  }
  private fire(up: number) {
    const h = this.hero, gun = GUNS[h.weapon], p = h.power - 1, l = Math.hypot(h.ax, h.ay) || 1; let a = Math.atan2(h.ay, h.ax);
    const x = h.x + (h.ax / l) * 0.72, y = h.y + up + (h.ay / l) * 0.62;
    // A little help from the wrist: a bubble that almost hits is sent the right way.
    let turn = 0.2;
    for (const f of this.foes) { if (!open(f) || !f.awake) continue; const dx = f.x - x, dy = f.y + Math.min(f.tall * 0.5, 1.6) - y; if (Math.hypot(dx, dy) > SIGHT) continue; const d = Math.atan2(Math.sin(Math.atan2(dy, dx) - a), Math.cos(Math.atan2(dy, dx) - a)); if (Math.abs(d) < Math.abs(turn)) turn = d; }
    if (turn !== 0.2) a += turn;
    h.cool += 1 / gun.rate[p]; h.firing = 0.22;
    const n = gun.spread.length > 1 ? gun.spread[p] : 1;
    for (let i = 0; i < n; i++) {
      const b = a + (i - (n - 1) / 2) * 0.2 + (h.weapon === 'jet' ? (this.rand() - 0.5) * 0.1 : 0);
      if (this.shots.length < 48) this.shots.push({ kind: h.weapon, x, y, vx: Math.cos(b) * gun.speed, vy: Math.sin(b) * gun.speed, r: gun.r[p], hurt: gun.hurt[p], life: gun.life, t: 0, last: 0 });
    }
    this.tell('fire', x, y, h.power, h.weapon);
  }
  /** The big wave: everything near by gets wet. */
  private flood() {
    const h = this.hero; h.waves--; h.safe = Math.max(h.safe, 1.2); this.balls = this.balls.filter(b => b.kind === 'bolt'); this.tell('flood', h.x, h.y);
    for (const f of this.foes) if (open(f) && f.awake && f.kind !== 'crate' && Math.abs(f.x - h.x) < 14 && Math.abs(f.y - h.y) < 12) this.wound(f, f.kind === 'boss' ? 14 : 8);
  }

  hurt(from: number) {
    const h = this.hero; if (h.safe > 0 || this.state !== 'run') return;
    h.safe = 1.7; this.chain = 0;
    if (h.shield) { h.shield = false; this.tell('pop', h.x, h.y); return; }
    this.hearts--; if (h.power > 1) h.power--; else h.weapon = 'bubble';
    this.tell('hurt', h.x, h.y); Object.assign(h, { vx: (h.x < from ? -1 : 1) * 4.5, vy: 7, ground: false, lift: -1, stun: 0.26, let: 0.4, duck: false, tall: TALL });
    if (this.hearts <= 0) this.lost();
  }
  private lost() { this.hearts = 0; this.state = 'out'; this.wait = 1.6; this.faints++; this.shots = []; this.tell('lost', this.hero.x, this.hero.y); }

  /** What stands in the way: thorns, steam, stones, lanterns, gifts, toys. */
  private touch() {
    const h = this.hero, { level } = this;
    level.props.forEach((p, i) => {
      const dx = Math.abs(p.x - h.x), up = h.y - p.y; if (dx > 3 || Math.abs(up) > 12) return;
      if (p.kind === 'spike') { if (dx < 0.62 && up < 0.5 && up > -0.4) this.hurt(p.x + (h.x >= p.x ? -0.1 : 0.1)); }
      else if (p.kind === 'spring') { if (dx < 0.68 && up < 0.72 && up > -0.05 && h.vy <= 0 && h.let <= 0) { Object.assign(h, { vy: SPRING, ground: false, lift: -1, jets: 1, let: 0.6 }); this.tell('spring', p.x, p.y, i); } }
      else if (p.kind === 'jet') { if (dx < 0.55 && up > -0.8 && up < JET_TALL - 0.3 && jetPhase(p, this.time) < JET_ON) this.hurt(p.x); }
      else if (p.kind === 'lantern') { if (!this.props[i] && dx < 0.8 && Math.abs(up) < 2) { this.props[i] = 1; this.home = { x: p.x, y: p.y }; if (this.hearts < FULL) this.hearts++; this.tell('lantern', p.x, p.y, i); } }
      else if (p.kind === 'stone') this.stone(p, i, dx, up);
    });
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i], dx = h.x - d.x, dy = h.y + 0.55 - d.y, far = Math.hypot(dx, dy);
      if (far < 2.4 && d.t > 0.4) { d.x += (dx / far) * this.dt * 9; d.y += (dy / far) * this.dt * 9; }
      if (far < 0.8 && d.t > 0.25) { this.drops.splice(i, 1); this.take(d.gift); }
    }
    for (const f of this.foes) {
      if (!open(f) || !f.awake || !harms(f) || (f.kind === 'boss' && (f.state === 8 || f.state === 5))) continue;
      if (Math.abs(f.x - h.x) > f.half + h.half - 0.08 || h.y > f.y + f.tall - 0.05 || h.y + h.tall < f.y + 0.08) { if (f.kind === 'jelly' && f.state === 2 && Math.abs(f.x - h.x) < 0.5 && h.y < f.y && h.y + h.tall > f.n) this.hurt(f.x); continue; }
      if (soft(f) && h.vy < -1.5 && h.y > f.y + f.tall * 0.45) { h.vy = this.keys.jump ? 13 : 9; h.let = 0.3; h.jets = 1; h.safe = Math.max(h.safe, 0.12); this.tell('stomp', f.x, f.y + f.tall); this.wound(f, 3); }
      else this.hurt(f.x);
    }
    if (h.y < (level.deep[Math.max(0, Math.min(this.grid.w - 1, Math.floor(h.x)))] ?? 0)) {
      this.hearts--; this.chain = 0; if (h.power > 1) h.power--; else h.weapon = 'bubble'; this.tell('fall', h.x, h.y);
      if (this.hearts <= 0) this.lost(); else { this.state = 'carry'; this.wait = 0.9; this.from = { x: h.x, y: h.y + 0.6 }; }
    }
  }
  private take(g: Gift) {
    const h = this.hero; this.tell('take', h.x, h.y + 0.6, 0, g);
    if (g === 'heart') { if (this.hearts < FULL) this.hearts++; else this.points += 500; }
    else if (g === 'shield') h.shield = true;
    else if (g === 'wave') h.waves = Math.min(3, h.waves + 1);
    else if (h.weapon === g) { if (h.power < 3) h.power++; else this.points += 500; }
    else h.weapon = g;
  }
  private stone(p: Prop, i: number, dx: number, up: number) {
    const v = this.props[i], h = this.hero; if (v < 0) return;
    if (v === 0) { if (dx < 1.9 && up < 0 && up > -9) { this.props[i] = 0.01; this.tell('shake', p.x, p.y, i); } return; }
    if (v < 1) { this.props[i] = Math.min(1.001, v + this.dt * 2); return; }
    const y = p.y - (v - 1);
    if (dx < 0.6 && h.y < y + 0.1 && h.y + h.tall > y - 0.9) this.hurt(p.x);
    if (this.grid.at(Math.floor(p.x), Math.floor(y - 0.9)) !== AIR || y < 0) { this.props[i] = -1; this.tell('crack', p.x, y - 0.4, i); return; }
    this.props[i] = v + Math.min(16, 3 + (v - 1) * 5.4) * this.dt;
  }

  /* ---------- Toys ---------- */

  add(f: Foe) { f.awake = true; this.foes.push(f); return f; }
  make(kind: FoeKind, x: number, y: number) { const f = foe(kind, x, y); f.t = 0; return f; }
  throwBall(kind: BallKind, x: number, y: number, vx: number, vy: number, r = 0.2) { if (this.balls.length < 60) this.balls.push({ kind, x, y, vx, vy, r, t: 0 }); this.tell('throw', x, y, 0, kind); }

  wound(f: Foe, by: number) {
    if (!open(f) || f.state === 9 || (f.kind === 'boss' && f.state === 8)) return;
    if (f.kind === 'boss' && f.state === 5) by *= 2;
    const was = f.hp; f.hp -= by; f.hit = 1;
    if (f.kind === 'boss') for (const part of [0.75, 0.5, 0.25]) if (was / f.full > part && f.hp / f.full <= part && f.hp > 0) { this.drops.push({ gift: (['fan', 'heart', 'seek', 'heart', 'big', 'shield'] as const)[Math.floor(this.rand() * 6)], x: f.x, y: f.y + f.tall * 0.8, vy: 5, t: 0 }); this.tell('phase', f.x, f.y + f.tall / 2, part * 4); }
    if (f.hp > 0) { this.tell('hit', f.x, f.y + f.tall / 2, by, f.kind); return; }
    if (f.kind === 'boss') { f.state = 8; f.t = 0; this.balls = []; for (const o of this.foes) if (o !== f && o.awake && o.kind !== 'crate' && o.kind !== 'cage' && open(o)) { o.state = 9; this.tell('out', o.x, o.y + o.tall / 2, 0, o.kind); } this.score(f); this.tell('beaten', f.x, f.y + f.tall / 2); return; }
    f.state = 9; this.score(f); this.tell('out', f.x, f.y + f.tall / 2, WORTH[f.kind] * this.times, f.kind);
    if (f.gift) this.drops.push({ gift: f.gift, x: f.x, y: f.y + 0.6, vy: 6, t: 0 });
    if (f.kind === 'cage') { this.freed[f.n] = true; this.tell('free', f.x, f.y, f.n); }
    if (f.kind === 'lock') this.unlock(f);
  }
  private score(f: Foe) { this.points += WORTH[f.kind] * this.times; if (f.kind !== 'crate') { this.chain++; this.popped++; this.calm = 3.2; } }
  private unlock(f: Foe) {
    const g = this.grid; let n = 0;
    for (let y = 0; y < g.h; y++) for (let x = Math.max(0, Math.floor(f.x) - 26); x < Math.min(g.w, f.x + 26); x++) if (g.at(x, y) === GATE && Math.abs(y - f.y) < 16) { g.set(x, y, AIR); if (!n++) this.tell('gate', x + 0.5, y + 1); }
  }

  private world(dt: number) {
    const h = this.hero, { level } = this;
    for (let i = this.crumbs.length - 1; i >= 0; i--) {
      const c = this.crumbs[i], was = c.t; c.t += dt;
      if (was < 0.5 && c.t >= 0.5) { this.grid.set(c.x, c.y, AIR); this.tell('drop', c.x + 0.5, c.y + 1); }
      else if (c.t > 3.4 && !(Math.abs(h.x - c.x - 0.5) < 1 && Math.abs(h.y - c.y) < 1.6)) { this.grid.set(c.x, c.y, LOOSE); this.crumbs.splice(i, 1); }
    }
    for (const d of this.drops) { d.t += dt; d.vy = Math.max(-4, d.vy - 16 * dt); const to = d.y + d.vy * dt, floor = this.grid.floor(d.x, d.y); d.y = d.vy < 0 && to - 0.5 < floor && floor > -1e9 ? floor + 0.5 : to; }
    this.drops = this.drops.filter(d => d.t < 16 && d.y > 0);
    if (this.state !== 'run' && this.state !== 'won') return;
    // Troops that come running, one after the other.
    for (const t of this.troops) {
      if (!t.on) { if (level.tall ? h.y >= t.y - 0.5 : h.x >= t.x && Math.abs(h.y - t.y) < 10) { t.on = true; t.next = 0; } continue; }
      if (t.n <= 0 || (t.next -= dt) > 0 || this.boss) continue;
      t.n--; t.next = t.kind === 'runner' ? 0.75 : 1.3; const x = Math.max(1.5, Math.min(this.grid.w - 1.5, level.tall ? t.x : h.x + t.side * 12.5)), f = this.add(this.make(t.kind, x, t.y)); f.dir = -t.side; if (level.tall) this.tell('hatch', x, t.y);
      if (t.kind === 'runner') { const y = this.grid.floor(x, level.tall ? t.y + 0.6 : h.y + 7); if (y > -1e9) f.y = y; else f.state = 9; } else { f.base = f.y = level.tall ? t.y : h.y + 1.2 + (t.n % 3) * 0.9; }
    }
    // Where the storm strikes: a ring on the ground first, the lightning a moment later.
    if (this.state === 'run' && level.bolts.some(z => h.x > z[0] && h.x < z[1]) && (this.storm -= dt) <= 0) {
      this.storm = 1.5 + this.rand() * 0.9; const x = h.x + h.vx * 0.9 + (this.rand() - 0.5) * 3, y = this.grid.floor(x, h.y + 2.5); if (y > -1e9) this.throwBall('bolt', x, y, 0, 0, 0.7);
    }
    if (level.boss && !this.boss && h.x > level.boss.x0 + 2.5 && h.ground && Math.abs(h.y - level.boss.y) < 5) {
      const b = level.boss; this.boss = foe('boss', b.x, b.y); this.pen = { x0: b.x0, x1: b.x1 }; this.home = { x: b.x0 + 2, y: h.y }; this.safe = { ...this.home }; bossStep(this, this.boss, b.kind, 0, true); this.add(this.boss); this.tell('boss', b.x, b.y);
    }
    for (const f of this.foes) {
      if (f.state === 9) continue;
      if (!f.awake) { if (Math.abs(f.x - h.x) < 12.5 && Math.abs(f.y - h.y) < 11) f.awake = true; else continue; }
      f.t += dt; f.hit = Math.max(0, f.hit - dt * 6);
      if (f.kind === 'boss') bossStep(this, f, level.boss!.kind, dt, false); else if (this.state === 'run') this.act(f, dt);
    }
    if (this.foes.length > 40) this.foes = this.foes.filter(f => f.state !== 9 || f.kind === 'cage');
  }

  private act(f: Foe, dt: number) {
    const h = this.hero, g = this.grid, dx = h.x - f.x, dy = h.y + 0.5 - (f.y + f.tall * 0.6), far = Math.hypot(dx, dy);
    if (f.kind === 'arm') return armStep(this, f);
    if (f.kind === 'crab') {
      // Runs down like clockwork: walks, then stands a moment.
      if (f.t % 4.2 > 3.3) return; const nx = f.x + f.dir * 1.7 * dt, ahead = nx + f.dir * f.half, floor = g.floor(ahead, f.y + 0.6);
      if (isBlock(g.at(Math.floor(ahead), Math.floor(f.y + 0.6))) || Math.abs(floor - f.y) > 0.7 || Math.abs(nx - f.home) > 6) f.dir = -f.dir; else { f.x = nx; const y = g.floor(nx, f.y + 0.6); if (y > -1e9) f.y = y; }
    } else if (f.kind === 'runner') {
      const hit = this.hitBump; f.vx = f.dir * 4.5; f.vy = Math.max(-FALL, f.vy - UP * dt);
      if (f.ground && f.vy <= 0) { const a = f.x + f.dir * 0.7, gap = g.floor(a, f.y + 0.4) < f.y - 1.2; if (gap && [2.2, 3.2, 4.2].some(q => { const y = g.floor(f.x + f.dir * q, f.y + 1.8); return y > f.y - 2; })) { f.vy = 12.5; f.ground = false; } }
      move(g, f, dt, hit, this.level.lifts, this.time);
      if (hit.wall) { if (f.ground && !g.block(hit.wx, Math.floor(f.y) + 2)) { f.vy = 13.2; f.ground = false; } else if (f.ground) f.dir = -f.dir; }
      if (f.y < 0.5 || Math.abs(dx) > 17) f.state = 9;
    } else if (f.kind === 'puffer') {
      f.x += f.dir * 2.3 * dt; f.y = f.base + Math.sin(f.t * 2.1) * 0.8; if (dx * f.dir < -15) f.state = 9;
    } else if (f.kind === 'jelly') {
      const at = f.t % ZAP.all, was = f.state; f.y = f.base + Math.sin(f.t * 1.5) * 0.3; f.state = at > ZAP.on && at < ZAP.off ? 2 : at > ZAP.warn && at <= ZAP.on ? 1 : 0;
      if (f.state === 2 && was !== 2) { const y = g.floor(f.x, f.y); f.n = Math.max(f.y - ZAP.deep, y); this.tell('zap', f.x, f.y); }
    } else if (f.kind === 'turret') {
      const want = Math.atan2(dy, dx); f.aim = turnTo(f.aim, want, dt * 2.4); f.dir = Math.cos(f.aim) < 0 ? -1 : 1;
      if (f.state === 0) { if (f.t > 1.5 && far < 9 && Math.abs(dx) < 7.6 && Math.abs(Math.atan2(Math.sin(want - f.aim), Math.cos(want - f.aim))) < 0.2) { f.state = 1; f.t = 0; } }
      else if (f.t > 0.4) { f.state = 0; f.t = 0; this.throwBall('ball', f.x + Math.cos(f.aim) * 0.75, f.y + 0.55 + Math.sin(f.aim) * 0.75, Math.cos(f.aim) * 5.4, Math.sin(f.aim) * 5.4); }
    } else if (f.kind === 'bot' || f.kind === 'thrower') {
      f.dir = dx < 0 ? -1 : 1;
      if (f.state === 0) { if (f.t > (f.kind === 'bot' ? 1.6 : 2) && far < 9.5 && Math.abs(dx) < 7.6) { f.state = 1; f.t = 0; const o = OCT[Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) & 7]; f.aim = Math.atan2(o[1], o[0]); } }
      else if (f.t > 0.5) {
        f.state = 0; f.t = 0;
        if (f.kind === 'bot') this.throwBall('ball', f.x + Math.cos(f.aim) * 0.6, f.y + 0.7 + Math.sin(f.aim) * 0.6, Math.cos(f.aim) * 6, Math.sin(f.aim) * 6);
        else this.lob(f.x + f.dir * 0.3, f.y + 1.2, h.x + h.vx * 0.25, h.y + 0.4);
      }
    }
  }
  /** Throws a nut so that it comes down at (x, y). */
  lob(x0: number, y0: number, x: number, y: number, kind: BallKind = 'nut') { const t = 0.85 + Math.abs(x - x0) * 0.045 + Math.max(0, y - y0) * 0.08; this.throwBall(kind, x0, y0, (x - x0) / t, (y - y0) / t + 7 * t, kind === 'ink' ? 0.24 : 0.26); }

  /* ---------- What flies ---------- */

  private solid(x: number, y: number) { const cx = Math.floor(x), cy = Math.floor(y), c = this.grid.at(cx, cy); return isBlock(c) || (isRamp(c) && y - cy < this.grid.rise(c, x - cx)); }

  private fly(dt: number) {
    const h = this.hero;
    this.shots = this.shots.filter(s => {
      s.t += dt; if (s.t > s.life) { this.tell('fizz', s.x, s.y, s.r, s.kind); return false; }
      if (s.kind === 'seek') {
        let goal: Foe | null = null, near = 9; for (const f of this.foes) if (open(f) && f.awake && f.kind !== 'crate') { const d = Math.hypot(f.x - s.x, f.y + f.tall / 2 - s.y); if (d < near) { near = d; goal = f; } }
        if (goal) { const a = turnTo(Math.atan2(s.vy, s.vx), Math.atan2(goal.y + Math.min(goal.tall / 2, 1.6) - s.y, goal.x - s.x), dt * 8), v = Math.hypot(s.vx, s.vy); s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v; }
      }
      s.x += s.vx * dt; s.y += s.vy * dt;
      for (const f of this.foes) {
        if (!open(f) || !f.awake || s.last === f.id || (f.kind === 'boss' && f.state === 8)) continue;
        if (Math.abs(s.x - f.x) > f.half + s.r || s.y < f.y - s.r || s.y > f.y + f.tall + s.r) continue;
        this.wound(f, s.hurt); if (s.kind === 'big') { s.last = f.id; continue; } this.tell('burst', s.x, s.y, s.r, s.kind); return false;
      }
      if (s.kind === 'big') { const n = this.balls.length; this.balls = this.balls.filter(b => b.kind === 'bolt' || b.kind === 'wave' || Math.hypot(b.x - s.x, b.y - s.y) > b.r + s.r); if (this.balls.length < n) this.tell('burst', s.x, s.y, 0.2, 'bubble'); }
      const reach = Math.min(s.r, 0.2); if (!this.solid(s.x + Math.sign(s.vx) * reach, s.y) && !this.solid(s.x, s.y)) return true;
      const cx = Math.floor(s.x + Math.sign(s.vx) * reach), cy = Math.floor(s.y); if (this.grid.at(cx, cy) === CRATE) { this.grid.set(cx, cy, AIR); this.points += 20; this.tell('crate', cx + 0.5, cy + 0.5); }
      this.tell('burst', s.x, s.y, s.r, s.kind); return false;
    });
    const shot = (b: Ball) => this.shots.some(s => { if (Math.hypot(s.x - b.x, s.y - b.y) > s.r + b.r) return false; if (s.kind !== 'big') s.t = 99; return true; });
    this.balls = this.balls.filter(b => {
      b.t += dt;
      if (b.kind === 'bolt') { if (b.t >= 1 && b.t - dt < 1) this.tell('strike', b.x, b.y); if (b.t > 1 && b.t < 1.3 && this.state === 'run' && Math.abs(h.x - b.x) < 0.75 && h.y > b.y - 1) this.hurt(b.x); return b.t < 1.4; }
      if (b.kind === 'nut' || b.kind === 'ink') b.vy -= 14 * dt;
      else if (b.kind === 'fish') { const a = turnTo(Math.atan2(b.vy, b.vx), Math.atan2(h.y + 0.6 - b.y, h.x - b.x), dt * (b.t < 4 ? 1.7 : 0)); b.vx = Math.cos(a) * 4.2; b.vy = Math.sin(a) * 4.2; }
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (this.state === 'run' && Math.hypot(Math.max(0, Math.abs(b.x - h.x) - h.half + 0.06), Math.max(0, b.y > h.y + h.tall ? b.y - h.y - h.tall + 0.06 : h.y - b.y + 0.06)) < b.r) { this.hurt(b.x); if (b.kind !== 'wave') { this.tell('puff', b.x, b.y, 0, b.kind); return false; } }
      if (b.kind === 'wave') { const floor = this.grid.floor(b.x, b.y + 0.4); if (b.t > 4 || floor < b.y - 1.1 || this.solid(b.x + Math.sign(b.vx) * 0.3, b.y + 0.1)) { this.tell('puff', b.x, b.y, 0, b.kind); return false; } return true; }
      if (b.kind !== 'ball' && shot(b)) { this.points += 10; this.tell('puff', b.x, b.y, 0, b.kind); return false; }
      if (b.t > 7 || this.solid(b.x, b.y) || b.y < 0) { this.tell('puff', b.x, b.y, 0, b.kind); return false; }
      return true;
    });
  }
}

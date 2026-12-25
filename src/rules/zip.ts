/**
 * Zip's runs: running over hills and roofs, jet shoes, a turbo dash, zip lines and everything that lives in a level.
 * Rules only. The picture reads the fields and `events`; `keys` holds what the player presses.
 */
import { AIR, BONUS, CRATE, Grid, LOOSE, ROCK, SPENT, bump, liftX, liftY, move, type Body, type Lift } from './tiles';

export type ItemKind = 'pearl' | 'shell' | 'magnet' | 'shield' | 'star' | 'heart';
export type PropKind = 'spike' | 'spring' | 'boost' | 'jet' | 'stone' | 'lantern' | 'goal';
export type FoeKind = 'crab' | 'jelly' | 'puffer' | 'robot';
export interface Item { kind: ItemKind; x: number; y: number }
export interface Prop { kind: PropKind; x: number; y: number }
export interface Rope { x0: number; y0: number; x1: number; y1: number }
/** `state`: 0 as usual, 1 winding up, 2 charging, 3 knocked out. `t` runs with its own life. */
export interface Foe { kind: FoeKind; x: number; y: number; vx: number; vy: number; dir: number; t: number; state: number; home: number; base: number }
export interface Level { grid: Grid; items: Item[]; props: Prop[]; foes: Foe[]; lifts: Lift[]; ropes: Rope[]; start: { x: number; y: number }; chase: number; deep: Float32Array }
export interface Keys { dir: number; jump: boolean; turbo: boolean; down: boolean }
export interface Event { what: string; x: number; y: number; n: number }

export interface Hero extends Body {
  dir: number;
  /** Time left to jump after walking off an edge, and time a press is kept before landing. */
  coyote: number; wish: number;
  jets: number; fuel: number; hover: boolean;
  turbo: number; rest: number; dashes: number; boost: number;
  safe: number; stun: number; shield: boolean; magnet: number; star: number;
  rope: number; speed: number; let: number;
}

export const RUN = 7.4, FULL = 3, TALL = 0.95;
const JUMP = 14.4, JET = 13, UP = 39, DOWN = 44, FALL = 17, HOVER = 4.5, TURBO = 13.5, SPRING = 21;
export const JET_ON = 1.3, JET_ALL = 2.9, JET_TALL = 2.6;
/** Is the fire of a jet burning now? Every jet has its own beat by its place. */
export const jetPhase = (p: Prop, t: number) => (t + p.x * 0.37) % JET_ALL;
/** Puffers are small for a while, then big and full of spikes. */
export const puffed = (f: Foe) => f.t % 4.2 > 2.5;
export const ropeY = (r: Rope, x: number) => { const k = (x - r.x0) / (r.x1 - r.x0); return r.y0 + (r.y1 - r.y0) * k - Math.sin(Math.PI * k) * 0.55; };
const toward = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));

export class Run {
  readonly keys: Keys = { dir: 0, jump: false, turbo: false, down: false };
  hero: Hero;
  grid: Grid;
  time = 0; hearts = FULL; pearls = 0; shells = [false, false, false]; clean = true; knocked = 0; points = 0;
  /** `carry` = a bubble brings Zip back after a fall, `out` = no hearts left, `won` = at the golden shell. */
  state: 'run' | 'carry' | 'out' | 'won' = 'run';
  wait = 0;
  foes: Foe[]; got: Uint8Array;
  /** Falling stones and lanterns: 0 = as built, then their own time or height. */
  props: Float32Array;
  crumbs: { x: number; y: number; t: number }[] = [];
  chase: { x: number; y: number } | null;
  events: Event[] = [];
  /** Where a bubble carries him back to, and where he starts again without hearts. */
  safe: { x: number; y: number }; home: { x: number; y: number };
  private own = false; private quiet = false; private hit = bump(); private pressed = { jump: false, turbo: false }; private from = { x: 0, y: 0 };
  private near: { items: number[][]; props: number[][] };
  private spot = -1; private dt = 0;

  constructor(readonly level: Level) {
    this.grid = level.grid; this.foes = level.foes.map(f => ({ ...f }));
    this.got = new Uint8Array(level.items.length); this.props = new Float32Array(level.props.length);
    this.safe = { ...level.start }; this.home = { ...level.start };
    this.chase = level.chase ? { x: level.start.x - 11, y: level.start.y + 2 } : null;
    this.hero = { x: level.start.x, y: level.start.y, vx: 0, vy: 0, half: 0.32, tall: TALL, ground: true, tilt: 0, lift: -1, dir: 1, coyote: 0, wish: 0, jets: 1, fuel: 0.9, hover: false, turbo: 0, rest: 0, dashes: 1, boost: 0, safe: 0, stun: 0, shield: false, magnet: 0, star: 0, rope: -1, speed: 0, let: 0 };
    const cols = <T extends { x: number }>(list: T[]) => { const out: number[][] = Array.from({ length: level.grid.w }, () => []); list.forEach((o, i) => out[Math.max(0, Math.min(level.grid.w - 1, Math.floor(o.x)))].push(i)); return out; };
    this.near = { items: cols(level.items), props: cols(level.props) };
  }

  /** The same moment once more, to try something out without changing this one; only with who is near, unless `all`. */
  fork(all = false): Run {
    const f: Run = Object.create(Run.prototype); Object.assign(f, this);
    Object.assign(f, { keys: { ...this.keys }, hero: { ...this.hero }, got: this.got.slice(), props: this.props.slice(), shells: this.shells.slice(), crumbs: this.crumbs.map(c => ({ ...c })), foes: this.foes.filter(o => o.state < 3 && (all || Math.abs(o.x - this.hero.x) < 34) && o.x > this.hero.x - 34).map(o => ({ ...o })), chase: this.chase && { ...this.chase }, safe: { ...this.safe }, home: { ...this.home }, events: [], quiet: true, own: false, hit: bump(), pressed: { ...this.pressed }, from: { ...this.from } });
    return f;
  }

  get stars() { return this.state === 'won' ? 1 + Number(this.shells.every(Boolean)) + Number(this.clean) : 0; }
  private tell(what: string, x: number, y: number, n = 0) { if (!this.quiet) this.events.push({ what, x, y, n }); }
  private change(x: number, y: number, c: number) { if (!this.own) { this.grid = this.grid.copy(); this.own = true; } this.grid.set(x, y, c); }

  step(dt: number) {
    this.time += dt; this.dt = dt;
    const h = this.hero;
    this.world(dt);
    if (this.state === 'run') {
      const k = this.keys;
      if (k.jump && !this.pressed.jump) h.wish = 0.12;
      if (k.turbo && !this.pressed.turbo) this.dash();
      for (const key of ['coyote', 'wish', 'rest', 'boost', 'safe', 'stun', 'magnet', 'star', 'let'] as const) if (h[key] > 0) h[key] = Math.max(0, h[key] - dt);
      if (h.rope >= 0) this.slide(dt); else this.walk(dt);
      this.touch();
      if (this.state === 'run') this.fight();
      if (this.state === 'run' && h.y < this.level.deep[Math.max(0, Math.min(this.grid.w - 1, Math.floor(h.x)))]) this.fall();
    } else if (this.state === 'carry') {
      this.wait -= dt;
      const k = Math.min(1, 1 - this.wait / 0.9), e = k * k * (3 - 2 * k);
      h.x = this.from.x + (this.safe.x - this.from.x) * e; h.y = this.from.y + (this.safe.y - this.from.y) * e + Math.sin(k * Math.PI) * 1.6;
      if (this.wait <= 0) { this.stand(this.safe); this.tell('back', h.x, h.y); }
    } else if (this.state === 'out') {
      this.wait -= dt;
      if (this.wait <= 0) { this.hearts = FULL; this.stand(this.home); this.safe = { ...this.home }; this.tell('again', h.x, h.y); }
    } else {
      h.vx = toward(h.vx, 0, 30 * dt); h.vy -= UP * dt; move(this.grid, h, dt, this.hit, this.level.lifts, this.time);
    }
    this.pressed.jump = this.keys.jump; this.pressed.turbo = this.keys.turbo;
  }

  private stand(at: { x: number; y: number }) {
    Object.assign(this.hero, { x: at.x, y: at.y, vx: 0, vy: 0, ground: true, tilt: 0, lift: -1, rope: -1, turbo: 0, boost: 0, stun: 0, safe: 1.6, jets: 1, fuel: 0.9, dashes: 1, hover: false });
    if (this.chase) this.chase.x = Math.min(this.chase.x, at.x - 8.5);
    this.state = 'run';
  }

  // ---------------------------------------------------------------- moving

  private dash() {
    const h = this.hero;
    if (h.rest > 0 || h.dashes <= 0 || h.stun > 0) return;
    if (this.keys.dir) h.dir = Math.sign(this.keys.dir);
    if (h.rope >= 0) this.leave(0);
    h.turbo = 0.32; h.rest = 0.6; h.dashes = 0; h.vy = 0; this.tell('turbo', h.x, h.y, h.dir);
  }

  private walk(dt: number) {
    const h = this.hero, k = this.keys, dir = h.stun > 0 ? 0 : Math.sign(k.dir);
    if (dir) h.dir = dir;
    if (h.turbo > 0) {
      h.turbo -= dt; h.vx = h.dir * TURBO; h.vy = h.ground ? -2 : 0;
      if (h.turbo <= 0) h.vx = h.dir * RUN;
    } else {
      const steep = h.tilt * dir, top = h.boost > 0 ? 14 : (h.star > 0 ? 9.2 : RUN) * (steep > 0 ? 1 - steep * 0.16 : 1 - steep * 0.28);
      if (h.stun <= 0 || h.ground) h.vx = toward(h.vx, dir * top, (dir ? (h.ground ? (Math.sign(h.vx) === -dir ? 70 : Math.abs(h.vx) > top ? 9 : 42) : 30) : h.ground ? 52 : 14) * dt);
      if (h.vy > 0) h.vy -= (k.jump ? (h.vy < 2.6 ? UP * 0.55 : UP) : UP * (h.let > 0 ? 1 : 2.3)) * dt;
      else h.vy = Math.max(-FALL, h.vy - (k.jump && h.vy > -2.6 ? UP * 0.55 : DOWN) * dt);
      h.hover = k.jump && !h.ground && h.vy < -3 && h.fuel > 0 && h.stun <= 0;
      if (h.hover) { h.fuel -= dt; h.vy = toward(h.vy, -HOVER, 90 * dt); }
    }
    this.leap();
    const was = h.ground, fast = h.vx;
    if (k.down && was) h.vy = Math.min(h.vy, -6.5);
    const falling = -h.vy;
    move(this.grid, h, dt, this.hit, this.level.lifts, this.time, k.down && was);
    const hit = this.hit;
    if (hit.head) this.knock(hit.hx, hit.hy);
    if (hit.wall && h.turbo > 0) {
      let broke = false;
      for (let y = Math.floor(h.y + 0.1); y <= Math.floor(h.y + h.tall - 0.05); y++) { const c = this.grid.at(hit.wx, y); if (c === CRATE || c === BONUS) { this.knock(hit.wx, y); broke = c === CRATE || broke; } }
      if (broke) h.vx = fast; else { h.turbo = 0; h.vx = -h.dir * 3; this.tell('bonk', h.x + h.dir * h.half, h.y + 0.5); }
    }
    if (h.ground) {
      h.coyote = 0.1; h.jets = 1; h.fuel = 0.9; h.hover = false;
      if (h.turbo <= 0) h.dashes = 1;
      if (!was) this.tell('land', h.x, h.y, falling);
      this.tread();
    } else if (was && h.vy <= 0) h.vy = Math.max(h.vy, -1);
    if (h.let <= 0 && h.vy < 7 && !h.ground) this.grab();
  }

  private leap() {
    const h = this.hero;
    if (h.wish <= 0 || h.stun > 0) return;
    if (h.ground || h.coyote > 0) {
      h.vy = JUMP; h.ground = false; h.lift = -1; h.coyote = 0; h.wish = 0; h.let = 0;
      if (h.turbo > 0) { h.turbo = 0; h.vx = h.dir * 10.5; }
      this.tell('jump', h.x, h.y);
    } else if (h.jets > 0 && !(h.vy < 0 && this.grid.floor(h.x, h.y) > h.y + h.vy * 0.09)) {
      h.vy = JET; h.jets--; h.wish = 0; h.let = 0; h.turbo = 0; if (this.keys.dir) h.vx = Math.sign(this.keys.dir) * Math.max(Math.abs(h.vx), RUN * 0.8);
      this.tell('jet', h.x, h.y);
    }
  }

  /** What the ground does with him: loose planks, and a safe place to come back to. */
  private tread() {
    const h = this.hero, g = this.grid, cy = Math.floor(h.y - 0.5), l = Math.floor(h.x - h.half + 0.05), r = Math.floor(h.x + h.half - 0.05);
    for (let cx = l; cx <= r; cx++) if (g.at(cx, cy) === LOOSE && !this.crumbs.some(c => c.x === cx && c.y === cy)) { this.crumbs.push({ x: cx, y: cy, t: 0 }); this.tell('crumble', cx + 0.5, cy + 1); }
    const mid = Math.floor(h.x);
    if (mid === this.spot || h.lift >= 0 || h.tilt || h.safe > 0.8) return;
    this.spot = mid;
    for (let x = mid - 1; x <= mid + 1; x++) {
      if (g.at(x, cy) !== ROCK || g.block(x, cy + 1)) return;
      for (const i of this.near.props[Math.max(0, Math.min(g.w - 1, x))]) if (this.level.props[i].kind !== 'lantern' && Math.abs(this.level.props[i].y - h.y) < 3) return;
    }
    this.safe.x = mid + 0.5; this.safe.y = h.y;
  }

  private knock(x: number, y: number) {
    const c = this.grid.at(x, y);
    if (c === CRATE) { this.change(x, y, AIR); this.points += 10; this.tell('crate', x + 0.5, y + 0.5); }
    else if (c === BONUS) { this.change(x, y, SPENT); this.pearls += 5; this.points += 50; this.tell('bonus', x + 0.5, y + 0.5, 5); }
    else this.tell('bonk', x + 0.5, y);
  }

  private grab() {
    const h = this.hero, hands = h.y + h.tall + 0.12;
    this.level.ropes.forEach((r, i) => {
      if (h.rope >= 0 || (h.x - r.x0) * (h.x - r.x1) > 0) return;
      if (Math.abs(ropeY(r, h.x) - hands) > 0.34) return;
      const dir = Math.sign(r.x1 - r.x0);
      Object.assign(h, { rope: i, speed: Math.max(6.5, h.vx * dir), dir, jets: 1, fuel: 0.9, dashes: 1, hover: false, turbo: 0, vy: 0 }); this.tell('rope', h.x, hands);
    });
  }
  private slide(dt: number) {
    const h = this.hero, r = this.level.ropes[h.rope], dir = Math.sign(r.x1 - r.x0), slope = (ropeY(r, h.x + dir * 0.2) - ropeY(r, h.x)) / 0.2;
    h.speed = Math.max(5.5, Math.min(13, h.speed - slope * 16 * dt));
    const x = h.x + dir * h.speed * dt / Math.sqrt(1 + slope * slope), y = ropeY(r, x) - h.tall - 0.12;
    if (h.wish > 0) { h.wish = 0; this.leave(12.6); this.tell('jump', h.x, h.y); return; }
    if ((x - r.x1) * dir > -0.35 || this.grid.block(Math.floor(x + dir * h.half), Math.floor(y + 0.3)) || this.grid.block(Math.floor(x + dir * h.half), Math.floor(y + h.tall - 0.1))) { this.leave(4); return; }
    h.x = x; h.y = y; h.vx = dir * h.speed; h.vy = 0; h.ground = false; h.lift = -1; h.tilt = 0;
  }
  private leave(up: number) { const h = this.hero, r = this.level.ropes[h.rope]; h.rope = -1; h.vx = Math.sign(r.x1 - r.x0) * h.speed; h.vy = up; h.let = 0.3; h.coyote = 0; }

  // ---------------------------------------------------------------- the things around him

  private world(dt: number) {
    const h = this.hero;
    for (let i = this.crumbs.length - 1; i >= 0; i--) {
      const c = this.crumbs[i], was = c.t; c.t += dt;
      if (was < 0.5 && c.t >= 0.5) { this.change(c.x, c.y, AIR); this.tell('drop', c.x + 0.5, c.y + 1); }
      else if (c.t > 3.4 && !(Math.abs(h.x - c.x - 0.5) < 1 && Math.abs(h.y - c.y) < 1.6)) { this.change(c.x, c.y, LOOSE); this.crumbs.splice(i, 1); }
    }
    for (const f of this.foes) if (f.state < 3 && Math.abs(f.x - h.x) < 17) this.live(f, dt);
    if (this.chase && this.state === 'run') {
      const c = this.chase;
      c.x = Math.max(c.x + this.level.chase * (this.time < 1.5 ? 0 : 1) * dt, h.x - 11.5);
      c.y += (Math.max(h.y + 0.7, 1) - c.y) * Math.min(1, dt * 1.7);
    }
  }

  private live(f: Foe, dt: number) {
    const g = this.grid, h = this.hero;
    f.t += dt;
    if (f.kind === 'jelly') { f.y = f.base + Math.sin(f.t * 1.9) * 1.15; return; }
    if (f.kind === 'puffer') { f.x = f.home + Math.sin(f.t * 0.8) * 1.7; f.y = f.base + Math.sin(f.t * 2.2) * 0.22; f.dir = Math.cos(f.t * 0.8) < 0 ? -1 : 1; return; }
    const fast = f.kind === 'robot' ? (f.state === 2 ? 8.4 : 1.3) : 1.7;
    if (f.kind === 'robot') {
      const sees = Math.abs(h.y - f.y) < 1.2 && Math.abs(h.x - f.x) < 6.5 && this.state === 'run';
      if (f.state === 0 && sees && f.vx <= 0) { f.state = 1; f.vx = 0.55; f.dir = h.x < f.x ? -1 : 1; this.tell('wind', f.x, f.y); }
      else if (f.state === 1) { f.vx -= dt; if (f.vx <= 0) { f.state = 2; f.vx = 1.1; } return; }
      else if (f.state === 2) { f.vx -= dt; if (f.vx <= 0) { f.state = 0; f.vx = 1.4; } }
      else if (f.vx > 0) f.vx -= dt;
    }
    const x = f.x + f.dir * fast * dt, ahead = Math.floor(x + f.dir * 0.42), foot = Math.floor(f.y - 0.5);
    if (g.block(ahead, foot + 1) || g.at(ahead, foot) === AIR || this.near.props[Math.max(0, Math.min(g.w - 1, ahead))].some(i => this.level.props[i].kind === 'spike' && Math.abs(this.level.props[i].y - f.y) < 1)) { f.dir = -f.dir; if (f.state === 2) { f.state = 0; f.vx = 1.4; } } else f.x = x;
  }

  private touch() {
    const h = this.hero, mid = h.y + 0.5, items = this.level.items, props = this.level.props, wide = h.magnet > 0 ? 4 : 1, w = this.grid.w, cx = Math.floor(h.x);
    for (let c = Math.max(0, cx - wide); c <= Math.min(w - 1, cx + wide); c++) for (const i of this.near.items[c]) {
      if (this.got[i]) continue;
      const it = items[i], dx = Math.abs(it.x - h.x), dy = Math.abs(it.y - mid);
      if (!(dx < 0.72 && dy < 0.88) && !(h.magnet > 0 && it.kind === 'pearl' && dx * dx + dy * dy < 15)) continue;
      this.got[i] = 1; this.take(it, i);
    }
    for (let c = Math.max(0, cx - 3); c <= Math.min(w - 1, cx + 3); c++) for (const i of this.near.props[c]) {
      const p = props[i], dx = Math.abs(p.x - h.x), up = h.y - p.y;
      if (p.kind === 'spike') { if (dx < 0.56 && up < 0.42 && up > -0.8) this.hurt(p.x); }
      else if (p.kind === 'spring') { if (dx < 0.68 && up < 0.72 && up > -0.05 && h.vy <= 0 && h.let <= 0) { Object.assign(h, { vy: SPRING, ground: false, lift: -1, jets: 1, fuel: 0.9, dashes: 1, turbo: 0, let: 0.6 }); this.tell('spring', p.x, p.y, i); } }
      else if (p.kind === 'boost') { if (dx < 0.7 && up < 0.3 && up > -0.3 && h.boost < 0.4) { h.vx = 14; h.dir = 1; h.boost = 0.6; this.tell('boost', p.x, p.y, i); } }
      else if (p.kind === 'jet') { if (dx < 0.52 && up < JET_TALL && up > -h.tall && jetPhase(p, this.time) < JET_ON) this.hurt(p.x); }
      else if (p.kind === 'lantern') { if (!this.props[i] && dx < 0.8 && Math.abs(up) < 3) { this.props[i] = 1; this.home = { x: p.x, y: p.y }; this.tell('lantern', p.x, p.y, i); } }
      else if (p.kind === 'goal') { if (dx < 0.9 && Math.abs(up) < 4) { this.state = 'won'; this.points += 500 + this.hearts * 100; this.tell('goal', p.x, p.y); return; } }
      else if (p.kind === 'stone') this.stone(p, i, dx, up);
    }
  }
  /** A pointed stone at the ceiling: it shakes when he comes near, then it drops. Its value: time shaken, or 1 + how far it fell. */
  private stone(p: Prop, i: number, dx: number, up: number) {
    const v = this.props[i];
    if (v < 0) return;
    if (v === 0) { if (dx < 1.7 && up < 0 && up > -9) { this.props[i] = 0.01; this.tell('shake', p.x, p.y, i); } return; }
    if (v < 1) { this.props[i] = Math.min(1.001, v + this.dt * 2.4); return; }
    const y = p.y - (v - 1);
    if (dx < 0.6 && h1(this.hero, y)) this.hurt(p.x);
    if (this.grid.at(Math.floor(p.x), Math.floor(y - 0.9)) !== AIR || y < 0) { this.props[i] = -1; this.tell('crack', p.x, y - 0.4, i); return; }
    this.props[i] = v + Math.min(16, 3 + (v - 1) * 5.4) * this.dt;
  }

  private take(it: Item, i: number) {
    const h = this.hero;
    if (it.kind === 'pearl') { this.pearls++; this.points += 10; }
    else if (it.kind === 'shell') { const n = this.level.items.slice(0, i).filter(o => o.kind === 'shell').length; this.shells[n] = true; this.points += 500; }
    else if (it.kind === 'heart') { if (this.hearts < FULL) this.hearts++; else this.points += 200; }
    else if (it.kind === 'shield') h.shield = true;
    else if (it.kind === 'magnet') h.magnet = 11;
    else h.star = 7;
    this.tell(it.kind, it.x, it.y, i);
  }

  private fight() {
    const h = this.hero, c = this.chase;
    if (c && h.x - c.x < 2.2 && h.turbo <= 0) { c.x -= 7; h.safe = 0; this.hurt(c.x); h.vx = 9; h.stun = 0; this.tell('bite', h.x, h.y); if (this.state !== 'run') return; }
    for (const f of this.foes) {
      if (f.state === 3) continue;
      const dx = Math.abs(f.x - h.x);
      if (dx > 1.2) continue;
      const big = f.kind === 'puffer' && puffed(f), wide = big ? 0.86 : 0.66, low = f.kind === 'crab' || f.kind === 'robot' ? 0 : big ? -0.74 : -0.42, high = f.kind === 'crab' ? 0.6 : f.kind === 'robot' ? 0.95 : big ? 0.7 : 0.45;
      if (dx > wide || h.y > f.y + high || h.y + h.tall < f.y + low) continue;
      if (h.turbo > 0 || h.star > 0) this.out(f);
      else if (!big && h.vy < 0.5 && h.y > f.y + high - 0.62 && !h.ground) { this.out(f); Object.assign(h, { vy: this.keys.jump ? 15 : 11, jets: 1, fuel: 0.9, dashes: 1, let: this.keys.jump ? 0 : 0.4 }); }
      else this.hurt(f.x);
      if (this.state !== 'run') return;
    }
  }
  private out(f: Foe) { f.state = 3; f.t = 0; this.knocked++; this.points += 100; this.tell('out', f.x, f.y, this.foes.indexOf(f)); }

  private hurt(from: number) {
    const h = this.hero;
    if (h.safe > 0 || h.star > 0 || h.turbo > 0 || this.state !== 'run') return;
    const dir = h.x < from ? -1 : 1;
    h.safe = 1.5;
    if (h.shield) { h.shield = false; this.tell('pop', h.x, h.y); return; }
    this.hearts--; this.clean = false; this.tell('hurt', h.x, h.y);
    Object.assign(h, { vx: dir * 5, vy: 7.5, ground: false, lift: -1, stun: 0.28, rope: -1, hover: false, let: 0.4 });
    if (this.hearts <= 0) this.lost();
  }
  private fall() {
    this.hearts--; this.clean = false; this.tell('fall', this.hero.x, this.hero.y);
    if (this.hearts <= 0) { this.lost(); return; }
    this.state = 'carry'; this.wait = 0.9; this.from = { x: this.hero.x, y: this.hero.y + 0.6 };
  }
  private lost() { this.state = 'out'; this.wait = 1.5; this.tell('lost', this.hero.x, this.hero.y); }

  liftAt(i: number) { const l = this.level.lifts[i]; return { x: liftX(l, this.time), y: liftY(l, this.time) }; }
}
const h1 = (h: Hero, y: number) => h.y + h.tall > y - 0.95 && h.y < y;

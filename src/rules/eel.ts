/**
 * Electric Eel. The eel swims through a round, dark reef and grows with every pearl. When its head
 * crosses its own body (or meets its tail) the ring closes and the current runs through everything
 * inside: pearls, creatures, and the lamps that light up the reef.
 */
import type { Rng } from './rng';

export interface P { x: number; y: number; h: number }
/** Distance between two points of a body, speeds, how fast it turns, sizes, and how much body behind the head can't close a ring. */
export const GAP = 0.14, SPEED = 4.2, DASH = 7.4, TURN = 3.6, HEAD = 0.34, BODY = 0.3, NECK = 2.4, LEAST = 1.4, START = 10, SAFE = 2.2;
export const lengthOf = (size: number) => 5 + size * 0.3;
const TAU = Math.PI * 2, LOW = 0.32, HIGH = 0.86;
const wrap = (a: number) => a - TAU * Math.round(a / TAU), clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** A long body that follows its own head. */
export class Worm {
  pts: P[] = []; h = LOW; long: number;
  constructor(public x: number, public y: number, public dir: number, public size: number) {
    this.long = lengthOf(size); const n = Math.ceil(this.long / GAP) + 2;
    for (let i = 1; i <= n; i++) this.pts.push({ x: x - Math.cos(dir) * GAP * i, y: y - Math.sin(dir) * GAP * i, h: LOW });
  }
  turn(want: number | null, most: number) { if (want !== null) this.dir = wrap(this.dir + clamp(wrap(want - this.dir), -most, most)); }
  move(dt: number, speed: number, lift: boolean) {
    this.x += Math.cos(this.dir) * speed * dt; this.y += Math.sin(this.dir) * speed * dt; this.h += ((lift ? HIGH : LOW) - this.h) * Math.min(1, dt * 11); this.lay();
    this.long += (lengthOf(this.size) - this.long) * Math.min(1, dt * 2.5); const n = Math.ceil(this.long / GAP) + 2; if (this.pts.length > n) this.pts.length = n;
  }
  /** Leaves points behind the head. */
  lay() { for (let p = this.pts[0], d = far(this, p); d >= GAP; p = this.pts[0], d = far(this, p)) { const k = GAP / d; this.pts.unshift({ x: p.x + (this.x - p.x) * k, y: p.y + (this.y - p.y) * k, h: p.h + (this.h - p.h) * k }); } }
  /** The place `s` behind the middle of the head. */
  at(s: number, out: P = { x: 0, y: 0, h: 0 }): P {
    const d = far(this, this.pts[0]), last = this.pts.length - 1; let a: P = this, b = this.pts[0], k = d ? s / d : 1;
    if (s > d) { const f = Math.min(last - 0.001, (s - d) / GAP), i = Math.floor(f); a = this.pts[i]; b = this.pts[i + 1] ?? a; k = f - i; }
    out.x = a.x + (b.x - a.x) * k; out.y = a.y + (b.y - a.y) * k; out.h = a.h + (b.h - a.h) * k; return out;
  }
  /** Points that belong to the body now. */
  get count() { return Math.min(this.pts.length, Math.floor(this.long / GAP)); }
  /** The nearest point of the body to a place, from the point `from` on. */
  near(p: { x: number; y: number }, from: number, reach: number): number {
    let best = -1, d = reach * reach; const n = this.count;
    for (let i = from; i < n; i++) { const q = this.pts[i], e = (q.x - p.x) ** 2 + (q.y - p.y) ** 2; if (e < d) { d = e; best = i; } }
    return best;
  }
}

export interface Rock { x: number; y: number; r: number }
export interface Lamp extends Rock { lit: boolean; /** Lamps that must be lit together share a number. */ pair: number }
export interface Pearl { id: number; x: number; y: number; t: number; big: boolean }
export type FoeKind = 'urchin' | 'jelly' | 'puffer';
export interface Foe { id: number; kind: FoeKind; x: number; y: number; hx: number; hy: number; gx: number; gy: number; t: number; full: number; dir: number }
export type TreatKind = 'shield' | 'magnet' | 'volt' | 'heart';
export interface Treat { id: number; kind: TreatKind; x: number; y: number; t: number }
export interface Moray extends Worm { id: number; want: number; think: number; hue: number }
export type Happening =
  | { what: 'pearl'; x: number; y: number; big: boolean; chain: number; points: number }
  | { what: 'ring'; poly: P[]; pearls: Pearl[]; foes: { x: number; y: number; kind: FoeKind | 'moray' }[]; lamps: number[]; half: number[]; points: number }
  | { what: 'shock'; x: number; y: number; points: number }
  | { what: 'cut'; x: number; y: number; lost: number }
  | { what: 'hurt'; x: number; y: number; by: FoeKind | 'moray' }
  | { what: 'saved'; x: number; y: number }
  | { what: 'treat'; kind: TreatKind; x: number; y: number }
  | { what: 'bright' };

export const RADIUS: Record<FoeKind, number> = { urchin: 0.42, jelly: 0.42, puffer: 0.4 };
/** What waits in the reef of a level. */
export const planOf = (level: number) => ({
  radius: Math.min(16.5, 10 + level * 0.65), lamps: Math.min(8, 3 + Math.floor(level / 2)), pairs: level < 4 ? 0 : level < 9 ? 1 : 2, rocks: 2 + Math.min(6, level >> 1), pearls: Math.min(46, 24 + level * 2),
  urchins: Math.min(9, 1 + level), jellies: level < 2 ? 0 : Math.min(6, 1 + (level >> 1)), puffers: level < 3 ? 0 : Math.min(4, (level + 1) >> 2 || 1), morays: level < 5 ? 0 : Math.min(3, (level - 3) >> 1),
});

/** Where two pieces of line meet, or null. */
function meet(ax: number, ay: number, bx: number, by: number, c: P, d: P): boolean {
  const rx = bx - ax, ry = by - ay, sx = d.x - c.x, sy = d.y - c.y, z = rx * sy - ry * sx; if (Math.abs(z) < 1e-9) return false;
  const t = ((c.x - ax) * sy - (c.y - ay) * sx) / z, u = ((c.x - ax) * ry - (c.y - ay) * rx) / z; return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}
export function inside(poly: { x: number; y: number }[], x: number, y: number): boolean {
  let q = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) q = !q; } return q;
}
const areaOf = (p: P[]) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j].x * p[i].y - p[i].x * p[j].y; return Math.abs(a / 2); };

export class Reef {
  readonly plan: ReturnType<typeof planOf>; readonly radius: number;
  readonly hero: Worm; readonly rocks: Rock[] = []; readonly lamps: Lamp[] = []; pearls: Pearl[] = []; foes: Foe[] = []; morays: Moray[] = []; treats: Treat[] = []; events: Happening[] = [];
  want: number | null = null; dash = false; dashing = false; charge = 1; time = 0; safe = 0; shield = false; magnet = 0; volt = 0; spark = 0; bright = 0; chain = 0;
  private ids = 1; private last = 0; private tired = false; private gifts = 0; private back = 0;

  constructor(readonly level: number, private readonly rng: Rng, size = START, private readonly tempo = 1) {
    const plan = this.plan = planOf(level); this.radius = plan.radius; this.hero = new Worm(0, 0.6, -Math.PI / 2, size);
    // Lamps first, twins side by side, then plain rocks.
    const base = 0.7 + Math.min(0.5, level * 0.05); let pair = 0;
    for (let i = 0; i < plan.lamps; i++) {
      const twin = i < plan.pairs * 2, r = twin ? 0.62 : base + rng() * 0.25;
      if (twin && i % 2) { const a = this.lamps[i - 1]; for (let k = 0; k < 200; k++) { const t = rng() * TAU, d = 1.24 + 0.75 + rng() * 0.3, x = a.x + Math.cos(t) * d, y = a.y + Math.sin(t) * d; if (k > 190 || (Math.hypot(x, y) < this.radius - r - 1.9 && Math.hypot(x, y) > 3.2)) { this.lamps.push({ x, y, r, lit: false, pair }); break; } } pair++; continue; }
      const p = this.spot(r, 3.4, 2, 2.3); this.lamps.push({ ...p, r, lit: false, pair: twin ? pair : pair++ });
    }
    for (let i = 0; i < plan.rocks; i++) { const r = 0.4 + rng() * 0.5; this.rocks.push({ ...this.spot(r, 3, 0.4, 1.7), r }); }
    for (const [kind, n] of [['urchin', plan.urchins], ['jelly', plan.jellies], ['puffer', plan.puffers]] as const) for (let i = 0; i < n; i++) this.foe(kind);
    for (let i = 0; i < plan.morays; i++) this.moray();
    while (this.pearls.length < plan.pearls) this.sprout(true);
  }

  // ---- places ------------------------------------------------------------------------------------
  /** A free place: `wall` away from the edge, `room` away from rocks and lamps, `clear` of the middle. */
  private spot(r: number, clear: number, wall: number, room: number): { x: number; y: number } {
    let best = { x: 0, y: this.radius / 2 }, most = -99;
    for (let k = 0; k < 160; k++) {
      const a = this.rng() * TAU, d = Math.sqrt(this.rng()) * (this.radius - r - wall), x = Math.cos(a) * d, y = Math.sin(a) * d; let free = d - clear - r;
      for (const o of [...this.lamps, ...this.rocks]) free = Math.min(free, Math.hypot(o.x - x, o.y - y) - o.r - r - room);
      if (free > most) { most = free; best = { x, y }; } if (free >= 0) break;
    }
    return best;
  }
  private foe(kind: FoeKind) { const p = this.spot(RADIUS[kind], 4, 0.6, 0.7), a = this.rng() * TAU; this.foes.push({ id: this.ids++, kind, ...p, hx: p.x, hy: p.y, gx: p.x, gy: p.y, t: this.rng() * 20, full: 0, dir: a }); }
  private moray() { const a = this.rng() * TAU, x = Math.cos(a) * (this.radius - 1.2), y = Math.sin(a) * (this.radius - 1.2); if (far(this.hero, { x, y }) < 6) return; this.morays.push(Object.assign(new Worm(x, y, a + Math.PI, 8), { id: this.ids++, want: a + Math.PI, think: 0, hue: this.ids % 3 })); }
  private sprout(first = false) { const p = this.spot(0.2, first ? 1.2 : 0, 0.5, 0.35); if (!first && far(p, this.hero) < 2) return; this.pearls.push({ id: this.ids++, ...p, t: first ? 1 : 0, big: this.rng() < 0.08 }); }
  private scatter(at: { x: number; y: number }[], n: number, wide = 0.4) { for (let i = 0; i < n; i++) { const p = at[Math.floor((i / n) * at.length)]; this.pearls.push({ id: this.ids++, x: p.x + (this.rng() - 0.5) * wide, y: p.y + (this.rng() - 0.5) * wide, t: 0, big: false }); } }
  get lit() { return this.lamps.reduce((n, l) => n + (l.lit ? 1 : 0), 0); }

  // ---- a moment ----------------------------------------------------------------------------------
  step(dt: number) {
    const { hero } = this; this.time += dt; this.safe = Math.max(0, this.safe - dt); this.spark = Math.max(0, this.spark - dt); this.magnet = Math.max(0, this.magnet - dt); this.volt = Math.max(0, this.volt - dt); if (this.bright) this.bright += dt;
    if (this.charge <= 0) this.tired = true; else if (this.charge > 0.18) this.tired = false;
    this.dashing = this.dash && (this.volt > 0 || !this.tired); this.charge = clamp(this.charge + dt * (this.dashing ? (this.volt > 0 ? 0 : -0.42) : 0.12), 0, 1);
    const px = hero.x, py = hero.y; hero.turn(this.want, TURN * dt * (this.dashing ? 1.25 : 1));
    hero.move(dt, (this.dashing ? DASH : SPEED) * this.tempo, hero.near(hero, Math.ceil(NECK / GAP), 0.75) >= 0 || this.morays.some(m => m.near(hero, 0, 0.8) >= 0)); this.keep(hero, HEAD);
    this.ring(px, py); this.eat(dt); this.swim(dt); this.hunt(dt);
    for (const t of [...this.treats]) { t.t += dt; if (far(t, hero) < 0.85) this.take(t); else if (t.t > 16) this.drop(t); }
    if (this.pearls.length < this.plan.pearls && (this.back += dt) > 0.35) { this.back = 0; this.sprout(); }
    if (this.plan.morays > this.morays.length && !this.bright && this.rng() < dt / 9) this.moray();
  }
  /** Rocks and the edge are soft: the head slides along them. */
  private keep(w: Worm, r: number) {
    for (const o of [...this.lamps, ...this.rocks]) { const dx = w.x - o.x, dy = w.y - o.y, d = Math.hypot(dx, dy) || 1, m = o.r + r; if (d < m) { w.x = o.x + (dx / d) * m; w.y = o.y + (dy / d) * m; this.along(w, Math.atan2(dy, dx)); } }
    const d = Math.hypot(w.x, w.y), m = this.radius - r; if (d > m) { w.x *= m / d; w.y *= m / d; this.along(w, Math.atan2(-w.y, -w.x)); }
  }
  private along(w: Worm, out: number) { const off = wrap(w.dir - out); if (Math.abs(off) > Math.PI / 2) w.dir = wrap(out + Math.sign(off || 1) * (Math.PI / 2 - 0.02)); }

  /** Closes the ring when the head crosses the body or meets the tail. */
  private ring(px: number, py: number) {
    const { hero } = this, { pts } = hero, n = hero.count, from = Math.ceil(NECK / GAP); if (this.spark > 0 || n < from + 6) return;
    let at = -1; for (let i = from; i < n - 1; i++) if (meet(px, py, hero.x, hero.y, pts[i], pts[i + 1])) { at = i; break; }
    if (at < 0) { const tip = pts[n - 1]; if (far(hero, tip) < 0.6) at = n - 1; }
    if (at < 0) return;
    const poly = [{ x: hero.x, y: hero.y, h: hero.h }, ...pts.slice(0, at + 1)]; if (areaOf(poly) < LEAST) { this.spark = 0.12; return; }
    this.spark = 0.5; const got = (o: { x: number; y: number }) => inside(poly, o.x, o.y), pearls = this.pearls.filter(got), foes = this.foes.filter(got), eels = this.morays.filter(got), lamps: number[] = [], half: number[] = [];
    this.lamps.forEach((l, i) => { if (l.lit || !got(l)) return; const all = this.lamps.every(o => o.pair !== l.pair || got(o)); (all ? lamps : half).push(i); });
    this.pearls = this.pearls.filter(p => !pearls.includes(p)); this.foes = this.foes.filter(f => !foes.includes(f)); this.morays = this.morays.filter(m => !eels.includes(m));
    let points = pearls.reduce((s, p) => s + (p.big ? 100 : 20), 0), k = 0; hero.size += pearls.reduce((s, p) => s + (p.big ? 3 : 1), 0);
    for (const f of foes) { points += 100 * ++k; this.scatter([f], f.kind === 'puffer' ? 4 : 3, 0.8); } for (const m of eels) { points += 300 * ++k; this.scatter(m.pts.slice(0, m.count), Math.round(m.size * 0.7)); }
    const pairs = new Set(lamps.map(i => this.lamps[i].pair)); points += lamps.length * 500 * Math.max(1, pairs.size); this.charge = Math.min(1, this.charge + 0.1 * (k + pearls.length * 0.2) + 0.5 * pairs.size);
    for (const i of lamps) this.lamps[i].lit = true;
    for (const p of pairs) { const l = this.lamps[lamps.find(i => this.lamps[i].pair === p)!], a = Math.atan2(-l.y, -l.x) + 0.4, kinds: TreatKind[] = ['magnet', 'shield', 'volt', 'magnet', 'heart']; this.treats.push({ id: this.ids++, kind: kinds[(this.gifts++ + this.level) % kinds.length], x: l.x + Math.cos(a) * (l.r + 1.1), y: l.y + Math.sin(a) * (l.r + 1.1), t: 0 }); }
    this.events.push({ what: 'ring', poly, pearls, foes: [...foes.map(({ x, y, kind }) => ({ x, y, kind })), ...eels.map(({ x, y }) => ({ x, y, kind: 'moray' as const }))], lamps, half, points });
    if (!this.bright && this.lamps.every(l => l.lit)) { this.bright = 0.001; this.scatter(this.foes, this.foes.length * 2, 1); for (const m of this.morays) this.scatter(m.pts.slice(0, m.count), 6); this.foes = []; this.morays = []; this.events.push({ what: 'bright' }); }
  }
  private eat(dt: number) {
    const { hero } = this, reach = this.bright ? 9 : this.magnet > 0 ? 3.6 : 1.15;
    this.pearls = this.pearls.filter(p => {
      p.t += dt; const d = far(p, hero); if (p.t < 0.25 && !this.bright) return true;
      if (d < 0.5) { this.chain = this.time - this.last < 1.3 ? this.chain + 1 : 0; this.last = this.time; hero.size += p.big ? 3 : 1; this.charge = Math.min(1, this.charge + (p.big ? 0.15 : 0.04)); this.events.push({ what: 'pearl', x: p.x, y: p.y, big: p.big, chain: this.chain, points: (p.big ? 50 : 10) + Math.min(10, this.chain) }); return false; }
      if (d < reach) { const v = Math.min(d, (4.5 + (reach - d) * 4) * dt); p.x += ((hero.x - p.x) / d) * v; p.y += ((hero.y - p.y) / d) * v; } return true;
    });
  }
  /** Something dangerous touched the head. */
  private hurt(o: { x: number; y: number }, by: FoeKind | 'moray') {
    if (this.safe > 0 || this.bright) return; this.safe = SAFE;
    if (this.shield) { this.shield = false; this.events.push({ what: 'saved', x: o.x, y: o.y }); return; }
    const { hero } = this, keep = Math.max(6, Math.floor(hero.size * 0.72)), lost = hero.size - keep, from = Math.floor(lengthOf(keep) / GAP); if (lost > 0) { this.scatter(hero.pts.slice(Math.min(from, hero.pts.length - 1)), Math.ceil(lost * 0.6), 0.7); hero.size = keep; hero.long = lengthOf(keep); }
    this.events.push({ what: 'hurt', x: o.x, y: o.y, by });
  }
  private swim(dt: number) {
    const { hero } = this;
    for (const f of [...this.foes]) {
      f.t += dt; f.full = Math.max(0, f.full - dt);
      if (f.kind === 'jelly') { f.x = f.hx + Math.cos(f.t * 0.5) * 1.3; f.y = f.hy + Math.sin(f.t * 0.73) * 1.3; }
      else if (f.kind === 'puffer') {
        const back = Math.max(Math.ceil(2.6 / GAP), Math.floor(hero.count * 0.5)), i = f.full > 0 || this.safe > 0 ? -1 : hero.near(f, back, 3.2); if (i >= 0) { f.gx = hero.pts[i].x; f.gy = hero.pts[i].y; } else if (Math.hypot(f.gx - f.x, f.gy - f.y) < 0.4 || this.rng() < dt * 0.12) { const p = this.spot(0.4, 0, 0.8, 0.5); f.gx = p.x; f.gy = p.y; }
        f.dir = wrap(f.dir + clamp(wrap(Math.atan2(f.gy - f.y, f.gx - f.x) - f.dir), -2.6 * dt, 2.6 * dt)); const v = (i >= 0 ? Math.min(2.7, 1.8 + this.level * 0.07) : 1.2) * this.tempo * dt; f.x += Math.cos(f.dir) * v; f.y += Math.sin(f.dir) * v;
        for (const o of [...this.lamps, ...this.rocks]) { const d = far(f, o), m = o.r + 0.4; if (d < m) { f.x = o.x + ((f.x - o.x) / d) * m; f.y = o.y + ((f.y - o.y) / d) * m; } }
        const q = i >= 0 ? hero.near(f, back, 0.5) : -1;
        if (q >= 0) { if (this.shield) { this.shield = false; this.events.push({ what: 'saved', x: f.x, y: f.y }); } else { const size = Math.max(0, Math.floor((q * GAP - 5) / 0.3)), lost = hero.size - size; if (lost > 0) { this.scatter(hero.pts.slice(q, hero.count), Math.ceil(lost * 0.8), 0.6); hero.size = size; hero.long = q * GAP; this.events.push({ what: 'cut', x: f.x, y: f.y, lost }); } } f.full = 6; }
      }
      if (far(f, hero) < RADIUS[f.kind] + HEAD - 0.08 && this.safe <= 0 && !this.bright) { this.foes = this.foes.filter(o => o !== f); this.hurt(f, f.kind); }
    }
  }
  private hunt(dt: number) {
    const { hero } = this;
    for (const m of [...this.morays]) {
      if ((m.think -= dt) <= 0) {
        m.think = 0.2; let near: Pearl | null = null, d = 6; for (const p of this.pearls) { const e = far(p, m) + Math.abs(wrap(Math.atan2(p.y - m.y, p.x - m.x) - m.dir)) * 0.9; if (e < d) { d = e; near = p; } }
        m.want = near ? Math.atan2(near.y - m.y, near.x - m.x) : m.want + (this.rng() - 0.5) * 1.4; if (Math.hypot(m.x, m.y) > this.radius - 1.4) m.want = Math.atan2(-m.y, -m.x);
        // It looks ahead, and sometimes sees the danger.
        const eye = { x: m.x + Math.cos(m.dir) * 1.3, y: m.y + Math.sin(m.dir) * 1.3 }, i = hero.near(eye, 0, 1); if (i >= 0 && this.rng() < Math.min(0.85, 0.5 + this.level * 0.03)) { const p = hero.pts[i]; m.want = Math.atan2(m.y - p.y, m.x - p.x); m.think = 0.35; }
      }
      m.turn(m.want, 2.7 * dt); m.move(dt, 3 * this.tempo, m.near(m, Math.ceil(NECK / GAP), 0.75) >= 0); this.keep(m, 0.3);
      this.pearls = this.pearls.filter(p => { if (p.t < 0.6 || far(p, m) > 0.5) return true; m.size = Math.min(20, m.size + 1); return false; });
      if (hero.near(m, Math.ceil(0.9 / GAP), 0.5) >= 0) { this.morays = this.morays.filter(o => o !== m); this.scatter(m.pts.slice(0, m.count), Math.round(m.size * 0.7)); this.events.push({ what: 'shock', x: m.x, y: m.y, points: 300 }); }
      else if (far(m, hero) < 0.6 || m.near(hero, 0, 0.52) >= 0) this.hurt(hero, 'moray');
    }
  }
  private drop(t: Treat) { this.treats = this.treats.filter(o => o !== t); }
  private take(t: Treat) { this.drop(t); if (t.kind === 'shield') this.shield = true; else if (t.kind === 'magnet') this.magnet = 9; else if (t.kind === 'volt') { this.volt = 8; this.charge = 1; } this.events.push({ what: 'treat', kind: t.kind, x: t.x, y: t.y }); }
}

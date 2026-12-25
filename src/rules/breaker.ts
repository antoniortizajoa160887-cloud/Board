/**
 * Glass Breaker: a wall of glass tiles, a burning ball and a paddle. Plain rules without pictures.
 * One tile measures 1 × 1; x runs to the right, y runs upwards from the floor of the frame.
 */
import type { Rng } from './rng';

export const W = 10, H = 17, R = 0.27;
/** The paddle: height of its middle, thickness, usual width. */
export const PAD_Y = 1.15, PAD_H = 0.4, PAD_W = 2.3;
/** Room between the wall and the upper edge. */
export const TOP = 1;

export type Power = 'wide' | 'three' | 'fire' | 'slow' | 'catch' | 'cannon' | 'net' | 'heart' | 'small';
export const POWERS: readonly Power[] = ['wide', 'three', 'fire', 'slow', 'catch', 'cannon', 'net', 'heart', 'small'];
/** How long a power lasts, in seconds; the others work at once. */
export const LASTS: Partial<Record<Power, number>> = { wide: 16, fire: 6.5, slow: 12, catch: 14, cannon: 7, small: 9 };
const WEIGHT: Record<Power, number> = { wide: 3, three: 4, fire: 2, slow: 2, catch: 2, cannon: 2.4, net: 2.6, heart: 0.7, small: 1.7 };

export type TileKind = 'glass' | 'bomb' | 'prize' | 'steel';
export interface Tile { id: number; row: number; col: number; kind: TileKind; hue: number; hits: number; full: number }
export interface Ball { id: number; x: number; y: number; vx: number; vy: number; /** Place on the paddle while it lies there. */ stuck: number | null; /** Seconds since it touched a tile. */ dry: number }
export interface Drop { id: number; x: number; y: number; what: Power }
export interface Shot { x: number; y: number }
export interface Guest { id: number; x: number; y: number; base: number; vx: number; t: number }

export type Happening =
  | { kind: 'crack' | 'steel' | 'wall' | 'paddle' | 'boom' | 'net' | 'caught' | 'fizz'; x: number; y: number; hue?: number }
  | { kind: 'smash' | 'guest'; x: number; y: number; hue: number; points: number; chain: number }
  | { kind: 'power'; what: Power; x: number }
  | { kind: 'shot' | 'lost'; x: number }
  | { kind: 'end'; what: Power }
  | { kind: 'clear' };

/**
 * The walls. Every row is written for the left half and mirrored, or in full with ten signs.
 * p pink, a aqua, v violet, g green, o amber, b blue; capitals are thick glass; # steel, * a glass bomb, . nothing. A ~ in front lets the row slide.
 */
export const WALLS: readonly string[][] = [
  ['ppppp', 'paaaa', 'pavvv', 'pavgg', 'pavg.', 'pavg.'],
  ['...pp', '..paa', '.pavv', 'pavoo', '.pavv', '..paa', '...pp'],
  ['ooooo', '.vvvv', 'a.ppp', 'aa.oo', 'aaa.v', 'bbbb.'],
  ['goooo', 'g.v.v', 'g.v.v', 'gov*v', 'b.p.p', 'b.p.p', 'bopop'],
  ['.ppp.', 'ppppp', 'pPPpp', 'pPppp', '.pppp', '..ppp', '...pp', '....p'],
  ['....o', '.a..b', '.a.vb', 'ga.vo', 'gaovb', 'gobvo', 'gab*b'],
  ['a.v.p', '.a.v.', 'p.a.v', '.p.a.', 'v.p.a', '.v.p.', 'a.v.p'],
  ['~..ppp', '~.aaaa', '.....', '~..vvv', '~.gggg', '.....', '~..ooo', '~.bbbb'],
  ['o.#.o', 'opppo', 'ovvvo', 'oa*ao', '..#..', '.gggg', 'gbbbb'],
  ['o...o', 'oo.oo', 'ooooo', 'opOoP', 'ooooo', 'BBBBB', 'vvvvv'],
  ['....bb....', '..bbbbbb.a', '.bbobbbbaa', 'bbbbbb*baa', '.bbbbbbbaa', '..bbbbbb.a', '....bb....'],
  ['..gg..gg..', '.gggggggg.', 'gg.gggg.gg', 'g.gg..gg.g', '....OO....', '....oo....', '...oo.....', '...oo.....', 'aaaaaaaaaa'],
  ['P.........', 'pV........', 'pvA.......', 'pvaG......', 'pvagO.....', 'pvagoB....', 'pvagobP...', '###....###'],
  ['.vvvv', 'vv...', 'v.ppp', 'v.p..', 'v.p.O', 'v.p..', 'v.ppp', 'vv...', '.vvvv'],
  ['a*a.p', 'aaa.p', '...*p', 'vvvpp', 'v*v..', 'vvv.O'],
  ['v.o.p', '.vop.', '#..oo', 'bbbbO', 'bbbOO', 'aaaaa', '~.AAA.'],
  ['PPPPP', 'P....', 'P.*aa', 'P.aaa', 'P.vvv', 'P....', 'ooo..', '~..ggg'],
  ['b..bb', '~.bbbb', 'a..aa', '~.aaaa', 'g..g*', '~.gggg', 'O..OO'],
];
const HUES = 'pavgob';

/** The rows of a wall in full, with the mark for sliding rows taken off. */
export function rowsOf(wall: readonly string[]): { cells: string; slides: boolean }[] {
  return wall.map(s => {
    const slides = s.startsWith('~'), half = slides ? s.slice(1) : s;
    return { slides, cells: half.length === W ? half : half + [...half].reverse().join('') };
  });
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class Hall {
  readonly rows: (Tile | null)[][] = [];
  /** How far a sliding row has moved, and how far it may go. */
  readonly slide: number[] = [];
  private readonly reach: number[] = [];
  balls: Ball[] = [];
  drops: Drop[] = [];
  shots: Shot[] = [];
  guests: Guest[] = [];
  readonly left = {} as Partial<Record<Power, number>>;
  net = false;
  pad = { x: W / 2, w: PAD_W };
  /** Where the paddle should go, or which way a key pushes it. */
  aim: number | null = null;
  push = 0;
  /** The way the next ball leaves, swinging to and fro (radians from straight up). */
  swing = 0;
  events: Happening[] = [];
  /** Tiles in a row without touching the paddle. */
  chain = 0;
  /** Tiles that can break: all of them at the start, and those still there. */
  readonly total: number;
  todo = 0;
  private time = 0;
  private hits = 0;
  private ids = 1;
  private readonly fuse: { tile: Tile; t: number }[] = [];
  private visit: number;
  private gun = 0;
  private hearts = 1;

  constructor(readonly level: number, private readonly pace: number, private readonly rng: Rng) {
    const wall = WALLS[(level - 1) % WALLS.length], round = Math.floor((level - 1) / WALLS.length), glass: Tile[] = [];
    rowsOf(wall).forEach(({ cells, slides }, row) => {
      this.rows.push([...cells].map((ch, col) => {
        if (ch === '.') return null;
        const low = ch.toLowerCase(), hue = Math.max(0, HUES.indexOf(low)), kind: TileKind = ch === '#' ? 'steel' : ch === '*' ? 'bomb' : 'glass';
        const hits = kind !== 'glass' ? 1 : (ch !== low ? 2 : 1) + (round && (row + col) % (round > 1 ? 2 : 3) === 0 ? 1 : 0);
        const tile: Tile = { id: this.ids++, row, col, kind, hue: ch === '*' ? 4 : hue, hits, full: hits };
        if (kind !== 'steel') this.todo++;
        if (kind === 'glass' && hits === 1) glass.push(tile);
        return tile;
      }));
      const room = slides ? cells.search(/[^.]/) : 0;
      this.reach.push(room); this.slide.push(0);
    });
    for (let n = Math.min(5, 3 + Math.floor(level / 3)); n > 0 && glass.length; n--) glass.splice(Math.floor(rng() * glass.length), 1)[0].kind = 'prize';
    this.total = this.todo;
    this.visit = level > 1 ? 9 + rng() * 8 : 1e9;
    this.serve();
  }

  /** Speed of the balls in tiles a second. */
  get speed() { return this.pace * (1 + Math.min(0.45, this.hits * 0.008)) * (this.left.slow ? 0.66 : 1); }
  get waiting() { return this.balls.some(b => b.stuck !== null); }
  has(p: Power) { return !!this.left[p]; }

  /** A new ball lies on the paddle; what was running is over. */
  serve() {
    this.balls = [{ id: this.ids++, x: this.pad.x, y: PAD_Y + PAD_H / 2 + R, vx: 0, vy: 1, stuck: 0, dry: 0 }];
    for (const p of Object.keys(this.left) as Power[]) delete this.left[p];
    this.drops = []; this.shots = []; this.hits = Math.floor(this.hits / 2); this.chain = 0;
  }
  /** Throws every ball that lies on the paddle. */
  launch(): boolean {
    let any = false;
    for (const b of this.balls) if (b.stuck !== null) { const a = this.swing + b.stuck * 0.35; b.stuck = null; b.vx = Math.sin(a); b.vy = Math.cos(a); b.dry = 0; any = true; }
    return any;
  }

  step(dt: number) {
    this.time += dt; this.swing = Math.sin(this.time * 1.9) * 0.62;
    this.slide.forEach((_, i) => { if (this.reach[i]) this.slide[i] = Math.sin(this.time * (0.7 + (i % 3) * 0.14) * (i % 2 ? 1 : -1)) * this.reach[i]; });
    this.paddle(dt);
    for (const p of Object.keys(this.left) as Power[]) if ((this.left[p]! -= dt) <= 0) { delete this.left[p]; this.events.push({ kind: 'end', what: p }); if (p === 'catch') this.launch(); }
    for (const b of [...this.balls]) this.fly(b, dt);
    this.burn(dt); this.fall(dt); this.shoot(dt); this.drift(dt);
    if (!this.balls.length && this.todo > 0) this.events.push({ kind: 'lost', x: this.pad.x });
    if (this.todo <= 0 && this.total > 0) { this.todo = -1; this.events.push({ kind: 'clear' }); }
  }

  private paddle(dt: number) {
    const { pad } = this, want = PAD_W * (this.left.wide ? 1.55 : 1) * (this.left.small ? 0.66 : 1);
    pad.w += (want - pad.w) * Math.min(1, dt * 9);
    if (this.push) { pad.x += this.push * 13 * dt; this.aim = null; }
    else if (this.aim !== null) pad.x += clamp(this.aim - pad.x, -46 * dt, 46 * dt);
    pad.x = clamp(pad.x, pad.w / 2, W - pad.w / 2);
  }

  /** The tile at a place, if there is one. */
  tileAt(x: number, y: number): Tile | null {
    const row = Math.floor(H - TOP - y);
    if (row < 0 || row >= this.rows.length) return null;
    return this.rows[row][Math.floor(x - this.slide[row])] ?? null;
  }
  /** The middle of a tile. */
  place(t: Tile) { return { x: t.col + 0.5 + this.slide[t.row], y: H - TOP - t.row - 0.5 }; }

  private fly(b: Ball, dt: number) {
    const { pad } = this;
    if (b.stuck !== null) { b.x = clamp(pad.x + (b.stuck * pad.w) / 2, R, W - R); b.y = PAD_Y + PAD_H / 2 + R; return; }
    b.dry += dt;
    const way = this.speed * dt, n = Math.ceil(way / 0.1), d = way / n, q = R * 0.82;
    for (let i = 0; i < n; i++) {
      // First sideways, then up or down; each way bounces for itself.
      const sx = Math.sign(b.vx), sy = Math.sign(b.vy);
      b.x += b.vx * d;
      const a = this.tileAt(b.x + sx * q, b.y + q * 0.55) ?? this.tileAt(b.x + sx * q, b.y - q * 0.55);
      if (a && !this.strike(a, b)) { b.x -= b.vx * d; b.vx = -b.vx; }
      if (b.x < R || b.x > W - R) { b.x = clamp(b.x, R, W - R); b.vx = -b.vx; this.events.push({ kind: 'wall', x: b.x < 1 ? 0 : W, y: b.y }); }
      b.y += b.vy * d;
      const c = this.tileAt(b.x + q * 0.55, b.y + sy * q) ?? this.tileAt(b.x - q * 0.55, b.y + sy * q);
      if (c && !this.strike(c, b)) { b.y -= b.vy * d; b.vy = -b.vy; }
      if (b.y > H - R) { b.y = H - R; b.vy = -Math.abs(b.vy); this.events.push({ kind: 'wall', x: b.x, y: H }); }
      this.meet(b);
      const top = PAD_Y + PAD_H / 2;
      if (b.vy < 0 && b.y - R <= top && b.y > PAD_Y - 0.3 && Math.abs(b.x - pad.x) <= pad.w / 2 + R * 0.75) {
        const k = clamp((b.x - pad.x) / (pad.w / 2), -1, 1);
        b.y = top + R; this.hits++; this.chain = 0;
        if (this.left.catch) { b.stuck = k * 0.8; this.events.push({ kind: 'caught', x: b.x, y: b.y }); return; }
        this.bounce(b, k * 1.08); this.events.push({ kind: 'paddle', x: b.x, y: b.y });
      } else if (b.y < 0.3 && b.vy < 0 && this.net) { this.net = false; b.y = 0.3; b.vy = -b.vy; this.events.push({ kind: 'net', x: b.x, y: 0.2 }); }
      else if (b.y < -0.8) { this.balls.splice(this.balls.indexOf(b), 1); return; }
      // Never let a ball run almost level for ever.
      if (Math.abs(b.vy) < 0.22) { b.vy = (b.vy < 0 ? -1 : 1) * 0.26; const l = Math.hypot(b.vx, b.vy); b.vx /= l; b.vy /= l; }
    }
  }
  /** Leaves the paddle with this lean; when tiles are rare, it leans a little towards the nearest one. */
  private bounce(b: Ball, lean: number) {
    if (this.todo <= 6 || b.dry > 5) {
      const help = 0.09 + Math.min(0.3, Math.max(0, b.dry - 5) * 0.03); let best = help, to = lean;
      for (const row of this.rows) for (const t of row) if (t && t.kind !== 'steel') { const p = this.place(t), a = Math.atan2(p.x - b.x, p.y - b.y), k = Math.abs(a - lean); if (k < best) { best = k; to = a; } }
      lean = to;
    }
    b.vx = Math.sin(lean); b.vy = Math.cos(lean);
  }

  /** A ball meets a tile; true when it burns straight through. */
  private strike(t: Tile, b: Ball): boolean {
    b.dry = 0;
    if (t.kind === 'steel') { this.events.push({ kind: 'steel', ...this.place(t) }); return false; }
    this.harm(t, this.left.fire ? 9 : 1);
    return !!this.left.fire;
  }
  private harm(t: Tile, power: number) {
    if (t.hits <= 0 || t.kind === 'steel') return;
    t.hits -= power;
    const p = this.place(t);
    if (t.hits > 0) { this.events.push({ kind: 'crack', ...p, hue: t.hue }); return; }
    this.rows[t.row][t.col] = null; this.todo--; this.chain++;
    this.events.push({ kind: 'smash', ...p, hue: t.hue, points: 10 * t.full * Math.min(10, this.chain), chain: this.chain });
    if (t.kind === 'bomb') {
      this.events.push({ kind: 'boom', ...p });
      for (let r = t.row - 1; r <= t.row + 1; r++) for (let c = t.col - 1; c <= t.col + 1; c++) { const o = this.rows[r]?.[c]; if (o && o.kind !== 'steel') this.fuse.push({ tile: o, t: 0.06 + this.rng() * 0.1 }); }
    } else if (t.kind === 'prize' || (this.drops.length < 2 && this.rng() < 0.055)) this.drop(p.x, p.y);
  }
  private burn(dt: number) { for (let i = this.fuse.length - 1; i >= 0; i--) if ((this.fuse[i].t -= dt) <= 0) { const { tile } = this.fuse.splice(i, 1)[0]; this.harm(tile, 9); } }

  private drop(x: number, y: number) {
    const bag = POWERS.filter(p => (p !== 'small' || this.level > 2) && (p !== 'heart' || this.hearts > 0) && (p !== 'net' || !this.net) && !this.drops.some(d => d.what === p));
    let k = this.rng() * bag.reduce((s, p) => s + WEIGHT[p], 0), what = bag[0];
    for (const p of bag) { what = p; if ((k -= WEIGHT[p]) <= 0) break; }
    if (what === 'heart') this.hearts--;
    this.drops.push({ id: this.ids++, x: clamp(x, 0.6, W - 0.6), y, what });
  }
  private fall(dt: number) {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i]; d.y -= 4 * dt;
      if (Math.abs(d.y - PAD_Y) < 0.55 && Math.abs(d.x - this.pad.x) < this.pad.w / 2 + 0.4) { this.drops.splice(i, 1); this.take(d.what); }
      else if (d.y < -0.8) this.drops.splice(i, 1);
    }
  }
  take(what: Power) {
    this.events.push({ kind: 'power', what, x: this.pad.x });
    if (what === 'three') {
      const free = this.balls.filter(b => b.stuck === null);
      if (!free.length) this.launch();
      for (const b of (free.length ? free : [...this.balls])) for (const turn of [-0.42, 0.42]) {
        if (this.balls.length >= 9) break;
        const c = Math.cos(turn), s = Math.sin(turn); this.balls.push({ ...b, id: this.ids++, stuck: null, vx: b.vx * c - b.vy * s, vy: b.vx * s + b.vy * c });
      }
    } else if (what === 'net') this.net = true;
    else if (LASTS[what]) { this.left[what] = LASTS[what]; if (what === 'wide') delete this.left.small; if (what === 'small') delete this.left.wide; this.gun = 0.1; }
  }

  private shoot(dt: number) {
    if (this.left.cannon && (this.gun -= dt) <= 0) { this.gun = 0.34; const s = this.pad.w / 2 - 0.22; this.shots.push({ x: this.pad.x - s, y: PAD_Y + 0.4 }, { x: this.pad.x + s, y: PAD_Y + 0.4 }); this.events.push({ kind: 'shot', x: this.pad.x }); }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.y += 17 * dt;
      const t = this.tileAt(s.x, s.y);
      if (t) { if (t.kind === 'steel') this.events.push({ kind: 'steel', ...this.place(t) }); else this.harm(t, 1); this.shots.splice(i, 1); }
      else if (s.y > H) this.shots.splice(i, 1);
    }
  }

  /** Jellyfish drift across the free space; hitting one brings points and turns the ball. */
  private drift(dt: number) {
    if ((this.visit -= dt) <= 0) {
      this.visit = 13 + this.rng() * 10;
      const low = H - TOP - this.rows.length, dir = this.rng() < 0.5 ? 1 : -1;
      if (this.guests.length < 2) this.guests.push({ id: this.ids++, x: dir > 0 ? -1 : W + 1, y: 0, base: PAD_Y + 2.6 + this.rng() * Math.max(0.5, low - PAD_Y - 4), vx: dir * (0.9 + this.rng() * 0.5), t: this.rng() * 6 });
    }
    for (let i = this.guests.length - 1; i >= 0; i--) { const g = this.guests[i]; g.t += dt; g.x += g.vx * dt; g.y = g.base + Math.sin(g.t * 1.6) * 0.5; if (g.x < -1.2 || g.x > W + 1.2) this.guests.splice(i, 1); }
  }
  private meet(b: Ball) {
    for (let i = this.guests.length - 1; i >= 0; i--) {
      const g = this.guests[i], x = b.x - g.x, y = b.y - g.y, l = Math.hypot(x, y);
      if (l > R + 0.52 || g.x < 0 || g.x > W) continue;
      const nx = x / (l || 1), ny = y / (l || 1), k = b.vx * nx + b.vy * ny;
      if (!this.left.fire && k < 0) { b.vx -= 2 * k * nx; b.vy -= 2 * k * ny; }
      this.guests.splice(i, 1); this.chain++; b.dry = 0;
      this.events.push({ kind: 'guest', x: g.x, y: g.y, hue: 0, points: 150, chain: this.chain });
      if (this.rng() < 0.4) this.drop(g.x, g.y);
    }
  }
}

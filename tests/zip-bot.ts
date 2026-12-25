/**
 * A player for Zip's levels: it tries out a handful of moves in a copy of the world and takes the one that gets it closest.
 * `search` and `perfect` go through all ways and prove that a level can be finished with every sun shell and all hearts.
 */
import { AIR, CRATE, LOOSE, PLANK, isBlock, isRamp } from '../src/rules/tiles';
import { Run, type Level } from '../src/rules/zip';

/** What to press and when: `jumps` = [from, to] in seconds, `turbo` = when, `turn` = from then on run to the other side. */
interface Plan { dir: number; start: number; jumps: [number, number][]; turbo: number; turn: number }
const plan = (dir: number, jumps: [number, number][] = [], start = 0, turbo = -1, turn = -1): Plan => ({ dir, start, jumps, turbo, turn });

const PLANS: Plan[] = [
  plan(1), plan(1, [[0, 0.08]]), plan(1, [[0, 0.5]]), plan(1, [[0, 0.4], [0.46, 0.8]]), plan(1, [[0, 0.34], [0.36, 1.6]]), plan(1, [[0, 0.5], [0.62, 1.8]]),
  plan(1, [[0.16, 0.6]]), plan(1, [[0.16, 0.56], [0.62, 1.4]]), plan(1, [[0.32, 0.8]]), plan(1, [[0.32, 0.72], [0.8, 1.6]]), plan(1, [], 0, 0), plan(1, [[0, 0.3]], 0, 0.34),
  plan(1, [[0, 0.4], [0.46, 0.8]], 0, 0.95), plan(1, [], 0.45), plan(1, [[0.4, 0.8]], 0.4), plan(1, [[0.7, 1.1]], 0.7), plan(1, [[0, 0.4], [0.46, 0.8]], 0.5), plan(1, [[0, 0.4]], 0.3),
  plan(-1), plan(-1, [[0, 0.5]]), plan(-1, [[0, 0.4], [0.46, 0.8]]), plan(-1, [[0, 0.4]], 0, -1, 0.35), plan(-1, [[0.2, 0.6]], 0, -1, 0.2), plan(-1, [], 0, -1, 0.35),
];
const STEP = 1 / 60;

export class Bot {
  /** How far every free place is from where the bot wants to go. */
  private way!: Float32Array;
  private aim!: { x: number; y: number };
  private now: { p: Plan; t: number } | null = null;
  constructor(readonly run: Run) { this.goal(); }

  /** To the golden shell at the end, or first to some other place. */
  goal(to?: { x: number; y: number }) {
    const g = this.run.level.props.find(p => p.kind === 'goal')!;
    this.aim = to ?? { x: g.x, y: g.y + 0.5 }; this.now = null;
    const grid = this.run.grid, { w, h } = grid, way = new Float32Array(w * h).fill(1e6);
    // Round by round outwards; crates cost more because they have to be broken.
    const rings: number[][] = [[Math.floor(this.aim.y) * w + Math.floor(this.aim.x)]]; way[rings[0][0]] = 0;
    const bad = new Uint8Array(w * h); for (const p of this.run.level.props) if (p.kind === 'spike') bad[Math.floor(p.y) * w + Math.floor(p.x)] = 1;
    for (let d = 0; d < rings.length; d++) for (const i of rings[d] ?? []) {
      if (way[i] < d) continue;
      const x = i % w, y = (i - x) / w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cx = x + dx, cy = y + dy; if (cx < 0 || cx >= w || cy < 0 || cy >= h) continue;
        const c = grid.cells[cy * w + cx]; if (isBlock(c) && c !== CRATE) continue;
        // Paths through deep holes don't count.
        if (c === AIR && cy < this.run.level.deep[cx]) continue;
        const cost = d + (c === CRATE ? 5 : 2) + (bad[cy * w + cx] ? 4 : 0) + (dy === -1 && c === AIR ? 1 : 0), j = cy * w + cx;
        if (cost < way[j]) { way[j] = cost; (rings[cost] ??= []).push(j); }
      }
    }
    this.way = way;
  }

  far(r: Run) {
    const { w, h } = r.grid, x = Math.max(0, Math.min(w - 1, Math.floor(r.hero.x))), y = Math.max(0, Math.min(h - 1, Math.floor(r.hero.y + 0.5)));
    let d = this.way[y * w + x]; if (d >= 1e6) d = Math.min(this.way[Math.min(h - 1, y + 1) * w + x], this.way[y * w + Math.min(w - 1, x + 1)], this.way[y * w + Math.max(0, x - 1)]);
    return Math.min(d, 4000) / 2 + Math.hypot(r.hero.x - this.aim.x, r.hero.y + 0.5 - this.aim.y) * 0.05;
  }

  press(r: Run, p: Plan, t: number) {
    const k = r.keys;
    k.dir = t < p.start ? 0 : p.turn >= 0 && t >= p.turn ? -p.dir : p.dir;
    k.jump = p.jumps.some(([a, b]) => t >= a && t < b); k.turbo = p.turbo >= 0 && t >= p.turbo && t < p.turbo + 0.1; k.down = false;
  }

  /** How good a plan is: smaller is better. */
  private rate(p: Plan, from: number) {
    const r = this.run.fork(), hearts = r.hearts, shield = r.hero.shield; let best = this.far(r), t = from;
    for (; t < from + 1.2 || (!r.hero.ground && r.hero.rope < 0 && t < from + 2.6); t += STEP) {
      this.press(r, p, t); r.step(STEP);
      if (r.state === 'won') return -1000 + t;
      if (r.state !== 'run') return 900 + this.far(r) * 0.01;
      best = Math.min(best, this.far(r));
      if (best < 0.8) return -500 + t;
    }
    const g = r.grid.at(Math.floor(r.hero.x), Math.floor(r.hero.y - 0.5));
    return this.far(r) + (r.hearts < hearts ? 90 : 0) + (shield && !r.hero.shield ? 40 : 0) + (r.hero.ground || r.hero.rope >= 0 ? 0 : 25) + (g === LOOSE || (g === PLANK && !isRamp(g)) ? 0.4 : 0) + (p.dir * r.hero.vx < 0 ? 0.5 : 0) + p.jumps.length * 0.05;
  }

  private check = 0;
  /** Call once per 1/60 s before `run.step`; it sets the keys. */
  think() {
    if (!this.now || this.now.t >= this.check) {
      const old = this.now; let best = old, score = old ? this.rate(old.p, old.t) - 0.4 : Infinity;
      for (const p of PLANS) { const s = this.rate(p, 0); if (s < score) { score = s; best = { p, t: 0 }; } }
      this.now = best!; this.check = this.now.t + 0.2;
    }
    this.press(this.run, this.now.p, this.now.t); this.now.t += STEP;
  }
}

interface Node { run: Run; far: number }
/**
 * Looks for a way that ends with `done`, trying every plan from every place it can stand on, nearest places first.
 * Ways that cost a heart don't count. Returns the world as it is then, or null when there is no way.
 */
export function search(from: Run, to: { x: number; y: number } | null, done: (r: Run) => boolean, most = 1500): Run | null {
  const bot = new Bot(from); bot.goal(to ?? undefined);
  const timed = new Uint8Array(from.grid.w);
  for (const o of [...from.level.lifts, ...from.level.props.filter(p => p.kind === 'jet')]) timed.fill(1, Math.max(0, Math.floor(o.x) - 10), Math.floor(o.x) + 10);
  const open: Node[] = [{ run: from.fork(true), far: 0 }], seen = new Map<number, number>();
  for (let tries = 0; open.length && tries < most; tries++) {
    let at = 0; for (let i = 1; i < open.length; i++) if (open[i].far < open[at].far) at = i;
    const node = open[at]; open[at] = open[open.length - 1]; open.pop();
    for (const p of PLANS) {
      const r = node.run.fork(true), hearts = r.hearts; let t = 0;
      for (; t < 3.4; t += STEP) {
        bot.press(r, p, t); r.step(STEP);
        if (done(r)) return r;
        if (r.state !== 'run' || r.hearts < hearts) break;
        if (t > 0.3 && (r.hero.ground || r.hero.rope >= 0) && t > (p.jumps.at(-1)?.[0] ?? 0) + 0.1 && t > p.turbo + 0.34 && t > p.turn + 0.1 && t > p.start + 0.1) break;
      }
      if (r.state !== 'run' || r.hearts < hearts || t >= 3.4) continue;
      // Near moving floors and jets it matters when he is there, not only where.
      const beat = timed[Math.max(0, Math.min(timed.length - 1, Math.floor(r.hero.x)))] ? Math.floor(r.time * 1.6) % 8 : 0;
      const key = (Math.floor(r.hero.x * 1.5) * 64 + Math.floor(r.hero.y)) * 16 + beat + (r.hero.rope >= 0 ? 8 : 0), n = seen.get(key) ?? 0;
      if (n >= 3) continue;
      seen.set(key, n + 1); open.push({ run: r, far: bot.far(r) + n * 3 + tries * 0.004 });
    }
  }
  return null;
}

/** From the start over all three sun shells to the goal, without losing a heart; null when some part can't be done. */
export function perfect(level: Level): Run | null {
  let r: Run | null = new Run(level);
  level.items.filter(i => i.kind === 'shell').forEach((s, k) => { if (r) r = search(r, s, q => q.shells[k] && (q.hero.ground || q.hero.rope >= 0), 4000); });
  return r && search(r, null, q => q.state === 'won', 6000);
}

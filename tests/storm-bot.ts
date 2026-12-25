/** Finds its way through a mission of Storm Fort: first the ground alone (is every place within reach?), then the whole fight. */
import { Siege, type Fort, type Hero } from '../src/rules/storm';

const DT = 1 / 60;
/** `move` = what to do here to get to the captain soonest. */
export interface Spot { x: number; y: number; from: number; far: number; left: number; move?: Move }
/** A way to move for a moment: direction, when to jump first and again, for how long the button is held, and how long all takes. */
interface Move { x: number; y?: number; jump?: number[]; hold?: number; t: number }
const MOVES: Move[] = [-1, 1].flatMap((x): Move[] => [
  { x, t: 0.1 }, { x, t: 0.4 }, { x, jump: [0], t: 0.9 }, { x, jump: [0], hold: 0.08, t: 0.6 }, { x, jump: [0, 0.34], t: 1.5 }, { x, jump: [0, 0.2], t: 1.2 }, { x, jump: [0.25], t: 1 }, { x, jump: [0.25, 0.6], t: 1.7 },
]).concat([{ x: 0, jump: [0, 0.34], t: 1.3 }, { x: 0, y: -1, jump: [0.05], t: 0.7 }, { x: 0, t: 0.5 }]);

/** Every place where Zip can stand, from the start on; `far` = seconds from the start, `left` = seconds to the captain's place. Foes and gates are taken away. */
export function explore(level: Fort, most = 60000) {
  const grid = level.grid.copy(); for (let i = 0; i < grid.cells.length; i++) if (grid.cells[i] === 7 || grid.cells[i] === 2) grid.cells[i] = 0;
  const bare: Fort = { ...level, grid, foes: [], troops: [], boss: null }, run = new Siege(bare, () => 0.5), spots: Spot[] = [], seen = new Map<string, number>(), next: [number, number][] = [], back: [number, number, Move][][] = [];
  const hero = { ...run.hero }, key = (x: number, y: number, t: number) => `${Math.round(x * 2)},${Math.round(y * 2)}${level.lifts.some(l => Math.abs(l.x + l.dx / 2 - x) < 9 && Math.abs(l.y - y) < 7) ? `,${Math.floor((t % 5) * 2)}` : ''}`;
  const goal = level.boss ? (s: Spot) => s.x > level.boss!.x0 + 2.6 && Math.abs(s.y - level.boss!.y) < 1 : () => false;
  const add = (s: Spot, cost: number, m: Move) => { const k = key(s.x, s.y, s.far), was = seen.get(k); if (was === undefined) { seen.set(k, spots.length); spots.push(s); back.push([]); next.push([s.far, spots.length - 1]); } const i = was ?? spots.length - 1; if (s.from >= 0) back[i].push([s.from, cost, m]); };
  const state = new Map<number, { hero: Hero; t: number }>();
  add({ x: level.start.x, y: level.start.y, from: -1, far: 0, left: Infinity }, 0, MOVES[0]); state.set(0, { hero, t: 0 });
  for (let n = 0; next.length && n < most; n++) {
    const [, i] = next.shift()!, s = spots[i], b = state.get(i)!; if (goal(s)) continue;
    for (const m of MOVES) {
      Object.assign(run.hero, b.hero, { jets: 1, safe: 9, wish: 0 }); run.time = b.t; run.state = 'run'; run.hearts = 4; if (run.crumbs.length) { run.crumbs = []; run.grid.cells.set(grid.cells); } run.events.length = 0; run.props.fill(0);
      let t = 0, ok = true;
      while (t < m.t + 1.5) {
        const j = m.jump?.some(q => t >= q && t < q + (m.hold ?? 0.3)) ?? false; Object.assign(run.keys, { x: t < m.t ? m.x : 0, y: t < m.t ? m.y ?? 0 : 0, jump: j }); run.hero.safe = 9; run.step(DT); t += DT;
        // Nobody has to jump perfectly: every place must be within reach of someone who jumps a little less high and far.
        for (const e of run.events) if (e.what === 'jump' || e.what === 'jet') run.hero.vy -= 0.8; run.events.length = 0; if (!run.hero.ground) run.hero.x -= run.hero.vx * DT * 0.12;
        if (run.state !== 'run') { ok = false; break; } if (run.hero.ground && (t >= m.t || (m.jump && t > m.jump[m.jump.length - 1] + 0.12))) break;
      }
      run.keys.jump = false; const h = run.hero; if (!ok || !h.ground) continue;
      const before = spots.length; add({ x: h.x, y: h.y, from: i, far: s.far + t, left: Infinity }, t, m); if (spots.length > before) state.set(before, { hero: { ...h }, t: run.time });
    }
  }
  // Backwards from the goal: how long is it still from every place?
  const queue = spots.map((s, i) => (goal(s) ? ((s.left = 0), i) : -1)).filter(i => i >= 0);
  while (queue.length) { const i = queue.shift()!; for (const [j, cost, m] of back[i]) if (spots[i].left + cost < spots[j].left - 0.01) { spots[j].left = spots[i].left + cost; spots[j].move = m; queue.push(j); } }
  return spots;
}

/** What the player may do next: walk, stand, duck, jump once, twice or just a little, for as long as he likes or only a moment. */
const IDEAS: Move[] = [-1, 1].flatMap((x): Move[] => [
  { x, t: 9 }, { x, jump: [0], t: 9 }, { x, jump: [0, 0.34], t: 9 }, { x, jump: [0], hold: 0.08, t: 9 }, { x, jump: [0, 0.34], t: 0.25 }, { x, jump: [0], t: 0.3 },
]).concat([{ x: 0, t: 9 }, { x: 0, jump: [0], t: 9 }, { x: 0, jump: [0, 0.34], t: 9 }, { x: 0, y: -1, t: 9 }, { x: 0, y: -1, jump: [0], t: 9 }]);
/** What the fingers do at one moment of a move. */
const fingers = (m: Move, t: number) => ({ x: t < m.t ? m.x : 0, y: t < m.t ? m.y ?? 0 : 0, jump: m.jump?.some(q => t >= q && t < q + (m.hold ?? 0.3)) ?? false });

/** Plays by looking a second ahead. `slip` = how often it does something else than the best, `lag` = seconds before it sees what happens. */
export class Fighter {
  private left = new Map<number, Spot>(); private idea: Move = IDEAS[12]; private t = 9; private next = 0; private far: number;
  private tip?: Move; private best = Infinity; private calm = 0; private fell = 0;
  hurts = 0; constructor(readonly run: Siege, private slip = 0, private every = 0.15, private spots = explore(run.level)) {
    this.far = Math.max(...spots.filter(s => s.left < Infinity).map(s => s.left));
    for (const s of spots) if (s.left < Infinity) for (const dx of [-0.5, 0, 0.5]) { const k = this.cell(s.x + dx, s.y); if (s.left < (this.left.get(k)?.left ?? Infinity)) this.left.set(k, s); }
  }
  private cell(x: number, y: number) { return Math.floor(x) * 1000 + Math.floor(y + 0.05); }
  /** The place nearest to where he stands. */
  private near(x: number, y: number) { let best: Spot | undefined, d = 0.6; for (const s of this.spots) if (Math.abs(s.y - y) < 0.3 && Math.abs(s.x - x) < d) { d = Math.abs(s.x - x); best = s; } return best; }
  /** Seconds still to go from here, looking at the ground below. */
  way(x: number, y: number) { for (let k = 0; k < 9; k++) for (const dx of [0, -1, 1]) { const s = this.left.get(this.cell(x + dx, y - k)); if (s) return s.left + k * 0.12; } return this.far + 5; }
  private worth(r: Siege, was: Siege) {
    const h = r.hero, boss = r.boss; let v = r.state === 'won' ? 500 : 0;
    v -= (was.hearts - r.hearts) * 26 + (r.state === 'run' ? 0 : 22) + Math.max(0, was.hero.power - h.power) * 5 + (was.hero.shield && !h.shield ? 12 : 0);
    if (boss) { v += (was.boss ? was.boss.hp - boss.hp : 0) * 0.5; const near = Math.abs(h.x - boss.x) - boss.half; v -= near < 1.6 ? (1.6 - near) * 3 : near > 7 ? (near - 7) * 0.6 : 0; if (r.pen) v -= Math.max(0, 2.2 - Math.min(h.x - r.pen.x0, r.pen.x1 - h.x)) * 1.4; }
    else v -= this.way(h.x, h.y) * 6;
    for (const b of r.balls) if (Math.hypot(b.x - h.x, b.y - h.y - 0.5) < 1.1) v -= 2;
    for (const f of r.foes) if (f.kind === 'lock' && f.state !== 9) v -= f.hp * 1.5;
    for (const d of r.drops) if (Math.hypot(d.x - h.x, d.y - h.y) < 8) v -= Math.hypot(d.x - h.x, d.y - h.y) * 0.3; v += (r.points - was.points) * 0.004;
    return v;
  }
  think(tell = false) {
    let best = -Infinity, idea = this.idea, at = 0; const base = this.run.fork(), h = base.hero, tip = !base.pen && h.ground ? this.near(h.x, h.y)?.move : undefined;
    // Going on with what it does is one of the ideas too.
    for (const [o, from] of [[this.idea, this.t] as const, ...[...(tip ? [tip] : []), ...IDEAS].map(q => [q, 0] as const)]) {
      const r = base.fork(); let bad = 0; r.events.length = 0;
      for (let t = 0; t < (o === tip || o === this.tip ? 1.7 : 0.95) - from; t += 1 / 40) { Object.assign(r.keys, fingers(o, t + from)); r.step(1 / 40); if (r.state !== 'run') { bad = 1 - t; break; } }
      const v = this.worth(r, base) - bad * 8 + (from ? 0.4 : o === tip ? 2 : 0); if (v > best) { best = v; idea = o; at = from; } if (tell) console.log('IDEA', JSON.stringify(o), v.toFixed(1), 'way', this.way(r.hero.x, r.hero.y).toFixed(2), r.hero.x.toFixed(1), r.hero.y.toFixed(1), r.state, r.hearts);
    }
    if (this.slip && this.run.rand() < this.slip) { idea = IDEAS[Math.floor(this.run.rand() * IDEAS.length)]; at = 0; }
    // Nothing gets better? Then anything else, as people do.
    if (base.faints !== this.fell) { this.fell = base.faints; this.best = Infinity; }
    const way = this.way(h.x, h.y) + (base.boss?.hp ?? 0); if (way < this.best - 0.05) { this.best = way; this.calm = 0; } else if ((this.calm += this.every) > 2.5 && !base.pen && this.run.rand() < 0.4) { idea = IDEAS[Math.floor(this.run.rand() * IDEAS.length)]; at = 0; }
    this.idea = idea; this.t = at; if (!at) this.tip = idea === tip ? tip : undefined;
  }
  /** One step of the real run. */
  /** Sets the keys only; the game on screen moves the run by itself. */
  press(dt: number) { this.t += dt; if ((this.next -= dt) <= 0) { this.think(); this.next = this.every; } Object.assign(this.run.keys, fingers(this.idea, this.t)); }
  step(dt: number) {
    const was = this.run.hearts; this.press(dt); this.run.step(dt); if (this.run.hearts < was) this.hurts += was - this.run.hearts;
  }
}

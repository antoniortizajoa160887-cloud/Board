/** Turtle Race: two to four friends race their turtles around the lagoon to the pearl. */
import { signal } from '@preact/signals';
import * as THREE from 'three';
import { all, warm, type CharacterId } from '../../engine/assets';
import { loop, sfx } from '../../engine/audio';
import { Aborted, easeIn, easeInOut, easeOut, linear } from '../../engine/clock';
import { dispose } from '../../engine/stage';
import { Die, Toss, type DieLook } from '../../kit/dice';
import { Duel, foes, type Foe } from '../../kit/duel';
import { Host } from '../../kit/host';
import { box, sweep, wood } from '../../kit/shapes';
import { tr } from '../../lang';
import { buzz } from '../../platform';
import { apply, atHome, BONUS, endTurn, GOAL, isWhirl, moves, NEST, newRace, on, RING, roll, stoneOf, think, type Race, type Step } from '../../rules/race';
import { pref, setPref } from '../../state/save';
import type { Ctx } from '../registry';
import { course, placeOf, type Course } from './course';
import { HUB_Y, Lagoon, loadPalm, SAND_Y, STONE_Y, TEAM, Turtle } from './lagoon';

const FOES = foes([80, 150, 300],
  ['Moves the turtle she likes best', 'Mueve la tortuga que más le gusta'],
  ['Looks for bumps and safe stones', 'Busca empujones y piedras seguras'],
  ['Counts every stone before he moves', 'Cuenta cada piedra antes de mover']);
const NAMES: Record<CharacterId, string> = { zip: 'Zip', coral: 'Coral', ollie: 'Ollie', pip: 'Pip', moe: 'Moe' };
const LEVEL: Record<CharacterId, 1 | 2 | 3> = { zip: 2, coral: 1, ollie: 2, moe: 2, pip: 3 };
const shade = (c: string, k: number) => `#${new THREE.Color(c).multiplyScalar(k).getHexString()}`;
const look = (who: CharacterId): DieLook => ({ body: TEAM[who], edge: shade(TEAM[who], 0.55), pip: '#fff8e4' });
const DIE = 0.26, RAFT_Y = 0.13;
/** The grain of a log runs along it. */
const along = (g: THREE.BufferGeometry) => { const uv = g.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 0.7, uv.getX(i) * 0.8); return g; };

export interface Slot { n: number; used: boolean; can: boolean }
export interface Racer { who: CharacterId; name: string; home: number }

export class TurtleRace extends Duel {
  readonly racers = signal<Racer[]>([]);
  readonly now = signal(0);
  /** What the player has to do. */
  readonly ask = signal<'roll' | 'move' | ''>('');
  readonly slots = signal<Slot[]>([]);
  readonly chosen = signal(-1);
  readonly players = signal<number>(pref<number>('race.players', 4));
  readonly herd = signal<number>(pref<number>('race.herd', 3));

  private g: Race = newRace(4);
  private who: CharacterId[] = [];
  private c!: Course;
  private lagoon: Lagoon | null = null;
  private readonly field = new THREE.Group();
  private readonly raft = new THREE.Group();
  private dice: Die[] = [];
  private turtles: Turtle[][] = [];
  private readonly marks: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private wide = false;
  private palm!: THREE.Texture;
  private list: Step[] = [];
  private aim = -1;
  private onRoll: (() => void) | null = null;
  private onMove: ((s: Step) => void) | null = null;

  constructor(ctx: Ctx) { super(ctx, 'race', FOES); }
  override prize(f: Foe) { return Math.round((f.pay * (1 + 0.25 * (this.players.value - 2))) / 10) * 10; }

  /** How many turtles everybody has in this race. */
  get length() { return this.g.at[0].length; }
  private isWide() { const { width, height } = this.ctx.stage; return width > height * 1.1; }
  private plan() {
    // The height between the bar at the top and the dock, before they are there to be measured.
    const { width, height } = this.ctx.stage, w = (this.wide = this.isWide()), long = (((height - 262) / width) * 3.9) / 0.84;
    this.c = w ? course(3.35, 1.95, 0.44, this.g.at[0].length, true) : course(1.72, Math.max(1.72, Math.min(2.75, (long - 2.05) / 2)), 0.42, this.g.at[0].length, false);
  }
  private view(ms = 0) {
    if (!this.c) return;
    const { c } = this, x = c.a + c.gap * 0.42 + 0.05;
    this.ctx.stage.view({ pitch: this.wide ? 52 : 57, fov: 30, align: 0.1, pad: 0.012, see: [[-x, 0, c.w], [x, 0, c.w], [-x, 0, c.b * 0.8], [x, 0, c.b * 0.8], [0, 0, c.raft.z + c.raft.d / 2 + 0.08], [c.isles[1].x, c.isles[1].tall + 0.1, c.isles[1].friend[1]], [c.isles[2].x, c.isles[2].tall + 0.1, c.isles[2].friend[1]], [0, 0, -c.b - 0.3]] }, ms);
  }

  async open() {
    const { ctx } = this, { scope, stage, root, input } = ctx;
    stage.keyFrom.set(-2.6, 7, 5.2);
    await all([loadPalm().then(t => { this.palm = t; }), Turtle.herd('zip', 1), warm('zip')], ctx.loading);
    root.add(this.field, this.raft);
    const glow = this.glow();
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, depthTest: false })); m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 4; root.add(m); this.marks.push(m); }
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ visible: false })); pad.rotation.x = -Math.PI / 2; root.add(pad);
    input.tap(scope, pad, t => this.touch(t.x, t.y), { reach: 0 });
    input.key(scope, (k, down) => (down ? this.key(k) : false));
    scope.onEnd(stage.onResize(() => { if (this.lagoon && this.wide !== this.isWide()) this.ctx.scope.run(() => this.build()); else this.view(); }));
    const quiet = loop('waves', 0.1); scope.onEnd(() => quiet(1));
    scope.frame((ms, now) => {
      this.lagoon?.flow(ms, now);
      this.turtles.forEach((h, p) => h.forEach((t, i) => t.tick(now, p * 3 + i)));
      const beat = 0.5 + 0.5 * Math.sin(now * 0.006), can = this.ask.peek() === 'move' ? this.steps().map(s => this.g.at[0][s.turtle]) : [];
      (this.turtles[0] ?? []).forEach((t, i) => {
        const rel = this.g.at[0][i], hot = can.includes(rel), sel = hot && (this.aim < 0 || this.g.at[0][this.aim] === rel);
        t.halo.material.opacity += ((hot ? (sel ? 0.75 + 0.25 * beat : 0.42) : 0) - t.halo.material.opacity) * Math.min(1, ms / 90);
        t.body.position.y = hot && sel ? Math.abs(Math.sin(now * 0.005)) * 0.12 : t.body.position.y * 0.8;
      });
      for (const m of this.marks) if (m.visible) m.scale.setScalar(this.c.gap * (1.15 + 0.16 * beat));
    }, true);
    if (!this.resume()) this.start();
  }
  private glow() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
    g.lineWidth = 11; g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 12; g.setLineDash([26, 12]); g.beginPath(); g.arc(64, 64, 44, 0, 7); g.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  /* ---------- Setting up ---------- */
  private crew() {
    const first = this.foe.who, rest = (['coral', 'ollie', 'moe', 'pip'] as CharacterId[]).filter(w => w !== first);
    return ['zip', first, ...rest].slice(0, this.players.peek()) as CharacterId[];
  }
  protected override async friend() { await this.build(); }
  /** The lagoon for these players, with every turtle where it belongs. */
  private async build() {
    const { root, scope, stage } = this.ctx, { g, who } = this, round = this.round;
    const [herds] = await Promise.all([Promise.all(who.map(w => Turtle.herd(w, g.at[0].length))), ...who.map(async w => { if (!this.hosts.has(w)) this.hosts.set(w, await Host.seat(this.ctx, w, { size: 1, lean: 0, sink: -SAND_Y })); })]);
    if (round !== this.round) return;
    this.plan(); const { c } = this, teams = [0, 1, 2, 3].map(s => who[g.seats.indexOf(s)] ?? null);
    if (this.lagoon) { root.remove(this.lagoon); dispose(this.lagoon); }
    this.field.clear(); this.lagoon = new Lagoon(c, teams, box(c.a * 2 + 1.5, c.b + c.raft.z + c.raft.d / 2 + 0.95, 0.5, 9, 0, (c.raft.z + c.raft.d / 2 + 0.35 - c.b - 0.6) / 2), this.palm); root.add(this.lagoon);
    this.turtles = herds; for (const h of herds) for (const t of h) { t.scale.setScalar(this.size()); this.field.add(t); }
    for (const [w, h] of this.hosts) {
      const p = who.indexOf(w); h.visible = p >= 0; if (p < 0) continue;
      const isle = c.isles[g.seats[p]], s = isle.tall;
      h.sit({ x: isle.friend[0], z: isle.friend[1], size: s, sink: -SAND_Y, lean: 0, turn: -isle.side * 10, bubble: [-isle.side * 0.28, s * 1.02 + SAND_Y] }); h.actor.settle();
    }
    this.host = this.hosts.get(who[1])!;
    this.makeRaft(); this.place(); this.view(); stage.shadowBox(Math.max(c.a, c.b) + 0.9, 0, 0.3); scope.run(async () => { await scope.wait(40); stage.dirty(); });
    this.show();
  }
  private size() { return Math.min(0.5, this.c.gap * 0.95); }
  private makeRaft() {
    const { raft: r } = this.c, g = this.raft; dispose(g); g.clear(); g.position.set(r.x, RAFT_Y, r.z);
    const n = Math.round(r.w / 0.3), w = r.w / n;
    for (let i = 0; i < n; i++) { const b = new THREE.Mesh(along(new THREE.CylinderGeometry(0.105, 0.105, r.d + (i % 2 ? 0.05 : -0.02), 14, 1)), wood(i % 3 ? '#9a6a3c' : '#87572f', '#4a2a14', 0.6)); b.rotation.x = Math.PI / 2; b.scale.x = (w / 0.21) * 1.02; b.position.set((i - (n - 1) / 2) * w, -0.105, 0); b.castShadow = b.receiveShadow = true; g.add(b); }
    for (const z of [-0.3, 0.3]) { const band = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, r.w, 8), new THREE.MeshStandardMaterial({ color: '#d8b67c', roughness: 0.9 })); band.rotation.z = Math.PI / 2; band.position.set(0, 0.004, z * r.d * 1.3); band.receiveShadow = true; g.add(band); }
    const rim = new THREE.Mesh(sweep(box(r.w + 0.02, r.d + 0.02, 0.12, 5), [[-0.02, 0], [0, 0.05], [0.035, 0.06], [0.05, 0.02], [0.04, -0.06]]), new THREE.MeshStandardMaterial({ color: '#d8b67c', roughness: 0.85 })); rim.castShadow = rim.receiveShadow = true; g.add(rim);
    this.dice = [];
  }

  /** Where a turtle stands, among the others on the same stone. */
  private spot(p: number, t: number): { x: number; y: number; z: number; turn: number } {
    const { c, g } = this, rel = g.at[p][t], seat = g.seats[p], herd = g.at[p].length, s = this.size(), [x, z] = placeOf(c, seat, rel, t, herd), tall = 0.163 * s;
    if (rel === NEST) return { x, z, y: SAND_Y + tall, turn: Math.atan2(-x, (this.wide ? 0.4 : 1.6) - z) };
    if (rel === GOAL) return { x, z, y: HUB_Y + tall * 0.8, turn: Math.atan2(-x, -z) };
    const stone = stoneOf(seat, rel), here = stone >= 0 ? on(g, stone) : g.at[p].flatMap((r, i) => (r === rel ? [[p, i] as [number, number]] : []));
    const teams = [...new Set(here.map(h => h[0]))], team = teams.indexOf(p), high = here.filter(h => h[0] === p && h[1] < t).length;
    const next = rel < RING - 1 ? c.ring[(stone + 1) % RING] : rel < GOAL - 1 ? c.lanes[seat][rel - RING + 1] : [0, 0], back = rel > 0 && rel < RING ? c.ring[(stone + RING - 1) % RING] : [x, z];
    const turn = Math.atan2(next[0] - back[0], next[1] - back[1]), side = teams.length > 1 ? (team - (teams.length - 1) / 2) * c.gap * 0.5 : 0;
    return { x: x + Math.cos(turn) * side, z: z - Math.sin(turn) * side, y: STONE_Y + tall + high * tall * 1.75, turn };
  }
  private place() { this.turtles.forEach((h, p) => h.forEach((o, t) => { const s = this.spot(p, t); o.position.set(s.x, s.y, s.z); o.rotation.set(0, s.turn, 0); o.scale.setScalar(this.size() * (this.g.at[p][t] === GOAL ? 0.72 : 1)); o.power = 0; })); }
  /** Turtles on shared stones make room. */
  private tidy(ms = 160) {
    const { scope } = this.ctx, jobs: Promise<void>[] = [];
    this.turtles.forEach((h, p) => h.forEach((o, t) => {
      const s = this.spot(p, t), a = o.position.clone(), b = new THREE.Vector3(s.x, s.y, s.z), size = this.size() * (this.g.at[p][t] === GOAL ? 0.72 : 1), k0 = o.scale.x;
      if (a.distanceTo(b) < 0.004 && Math.abs(size - k0) < 0.004) return;
      jobs.push(scope.tween(ms, k => { o.position.lerpVectors(a, b, k); o.scale.setScalar(k0 + (size - k0) * k); }, easeInOut));
    }));
    return Promise.all(jobs);
  }

  protected begin() {
    this.show(); return this.play();
  }
  override start() {
    setPref('race.players', this.players.peek()); setPref('race.herd', this.herd.peek());
    this.against = this.rival.peek(); this.who = this.crew(); this.g = newRace(this.who.length, this.herd.peek()); this.slots.value = []; this.ask.value = ''; this.list = []; this.onMove = this.onRoll = null; this.mark();
    super.start();
  }
  private resume() {
    try {
      const s = JSON.parse(this.saved()) as { g: Race; who: CharacterId[] };
      if (!s.g || s.g.winner !== null || s.who.length !== s.g.at.length || s.who.some(w => !NAMES[w])) return false;
      this.g = s.g; this.who = s.who; this.against = s.who[1] as typeof this.against; if (!this.foes[this.against]) return false;
      this.rival.value = this.against; this.phase.value = 'busy'; this.round++;
      this.ctx.scope.run(async () => { await this.friend(); this.slots.value = this.g.dice.map(n => ({ n, used: false, can: false })); this.host.play('wave'); this.host.speak(tr('Let’s go on!', '¡Sigamos!'), undefined, 1300); await this.play(); });
      return true;
    } catch { return false; }
  }
  private keep() { this.save(JSON.stringify({ g: this.g, who: this.who })); }
  private show() { this.racers.value = this.who.map((w, p) => ({ who: w, name: p ? NAMES[w] : tr('You', 'Tú'), home: atHome(this.g, p) })); this.now.value = this.g.turn; this.mine.value = this.g.turn === 0; }

  /* ---------- A race ---------- */
  private async play() {
    const { scope } = this.ctx, { g } = this, round = this.round, ok = () => { if (round !== this.round) throw new Aborted(); };
    while (g.winner === null) {
      ok(); const p = g.turn, me = p === 0, host = this.hosts.get(this.who[p])!;
      this.show(); this.keep(); this.phase.value = me ? 'play' : 'busy';
      if (!g.rolled) {
        this.slots.value = [];
        if (me) { this.note.value = g.doubles ? tr('Doubles! Roll again.', '¡Dobles! Tira otra vez.') : tr('Your turn. Roll the dice!', 'Tu turno. ¡Tira los dados!'); this.ask.value = 'roll'; await new Promise<void>(r => { this.onRoll = r; }); ok(); this.ask.value = ''; this.note.value = ''; this.onRoll = null; }
        else { this.note.value = tr(`${NAMES[this.who[p]]} rolls the dice`, `${NAMES[this.who[p]]} tira los dados`); await scope.wait(260); ok(); }
        const two = roll(g, this.rng); await this.throw(p, two); ok();
        this.slots.value = g.dice.map(n => ({ n, used: false, can: true })); this.keep();
      } else if (!this.dice.length) {
        this.dice = g.rolled.map((n, k) => { const d = new Die(DIE, look(this.who[p])); d.position.set(k ? 0.24 : -0.2, DIE / 2, k ? 0.05 : -0.04); d.show(n, k ? 0.5 : -0.35); return d; });
        this.raft.add(...this.dice);
      }
      let moved = 0;
      while (g.dice.length && g.winner === null) {
        this.list = moves(g); this.open2();
        if (!this.list.length) { this.note.value = moved ? tr('No more moves this turn.', 'Ya no hay más jugadas.') : me ? tr('No turtle can move. A 5 or 6 brings one out.', 'Ninguna tortuga puede mover. Un 5 o 6 saca una.') : tr('No turtle can move.', 'Ninguna tortuga puede mover.'); if (me && !moved) sfx('no', { vol: 0.5 }); await scope.wait(moved ? 420 : 1150); ok(); break; }
        let s: Step;
        if (me) s = await this.choose(ok);
        else { host.look(this.c.raft.x, 0, 0.3); await scope.wait(moved ? 160 : 320); ok(); s = think(g, LEVEL[this.who[p]] === 1 ? 1 : Math.max(LEVEL[this.who[p]], this.foe.level === 3 ? 2 : 1) as 1 | 2 | 3, this.rng) ?? this.list[0]; }
        this.ask.value = ''; this.mark(); await this.go(p, s); ok(); moved++; this.show(); this.keep();
      }
      if (g.winner !== null) break;
      this.slots.value = this.slots.value.map(s => ({ ...s, can: false }));
      const again = endTurn(g); if (again && !me) await scope.wait(200); if (again) sfx('gem', { vol: 0.5 });
    }
    ok(); await this.over();
  }
  private open2() { const { g, list } = this; const can = new Set(list.map(s => g.dice[s.die])); this.slots.value = this.slots.value.map(s => ({ ...s, can: !s.used && can.has(s.n) })); }

  private async throw(p: number, two: [number, number]) {
    const { scope } = this.ctx, { c } = this, r = c.raft, isle = c.isles[this.g.seats[p]], me = p === 0;
    for (const d of this.dice) { this.raft.remove(d); d.geometry.userData.shared = true; }
    this.dice = [0, 1].map(() => new Die(DIE, look(this.who[p]))); this.raft.add(...this.dice);
    const hx = r.w / 2 - 0.06, hz = r.d / 2 - 0.05, from = me ? { x: -0.5, y: 0.7, z: 1.5 } : { x: isle.x - r.x, y: 1.2, z: isle.friend[1] - r.z + 0.3 };
    const toss = new Toss({ count: 2, size: DIE, walls: { x0: -hx, x1: hx, z0: -hz, z1: hz }, from, aim: { x: (me ? 0.1 : -Math.sign(from.x) * 0.1) + (this.rng() - 0.5) * 0.5, z: (this.rng() - 0.5) * 0.1 }, flight: me ? 0.34 : Math.min(0.6, 0.3 + Math.hypot(from.x, from.z) * 0.07) }, this.rng);
    this.hosts.get(this.who[p])!.play('cheer', { times: 1, speed: 1.5 }); sfx('whoosh', { vol: 0.25, rate: 1.3 });
    await toss.play(scope, this.dice, two);
    if (two[0] === two[1]) { this.ctx.fx.stars(this.ctx.stage.project(this.raft.localToWorld(this.dice[0].position.clone())), 7); sfx('gem', { vol: 0.45 }); }
  }

  /* ---------- The player's choice ---------- */
  /** The moves with the chosen die. */
  private steps() { const s = this.slots.peek()[this.chosen.peek()]; return s ? this.list.filter(m => this.g.dice[m.die] === s.n) : []; }
  private async choose(ok: () => void) {
    const { scope } = this.ctx, first = this.slots.peek().findIndex(s => s.can); this.chosen.value = first; this.aim = -1;
    if (this.list.length === 1) { this.ask.value = 'move'; this.mark(); this.note.value = tr(`Only one way to move ${this.g.dice[this.list[0].die]}`, `Solo hay una forma de mover ${this.g.dice[this.list[0].die]}`); await scope.wait(620); ok(); return this.list[0]; }
    this.ask.value = 'move'; this.tell(); this.mark();
    const s = await new Promise<Step>(r => { this.onMove = r; }); this.onMove = null; ok(); return s;
  }
  private tell() { const n = this.slots.peek()[this.chosen.peek()]?.n; this.note.value = n === BONUS ? tr('Tap a turtle: it swims 10 stones', 'Toca una tortuga: nada 10 piedras') : tr(`Tap a turtle to move it ${n}`, `Toca una tortuga para moverla ${n}`); }
  pick(slot: number) {
    const s = this.slots.peek()[slot]; if (this.ask.peek() !== 'move' || !s?.can || !this.onMove) return;
    sfx('pick', { vol: 0.5 }); this.chosen.value = slot; this.aim = -1; this.tell(); this.mark();
  }
  press() { if (this.ask.peek() === 'roll' && !this.sheet.peek()) { sfx('cup', { vol: 0.5 }); this.onRoll?.(); } }
  private touch(x: number, y: number) {
    if (this.sheet.peek() || this.phase.peek() === 'over') return;
    if (this.ask.peek() === 'roll') { const q = this.ctx.stage.project(this.raft.position); if (Math.hypot(q.x - x, q.y - y) < 110) this.press(); return; }
    if (this.ask.peek() !== 'move' || !this.onMove) { this.ctx.scope.hurry(); return; }
    // The nearest turtle that may move, or the nearest place one of them would go to; the chosen die comes first.
    const far = (o: THREE.Vector3) => { const q = this.ctx.stage.project(o); return Math.hypot(q.x - x, q.y - y); };
    let best: Step | null = null, near = 46;
    const mine = this.steps();
    for (const s of [...mine, ...this.list.filter(m => !mine.includes(m))]) {
      const rel = this.g.at[0][s.turtle], extra = mine.includes(s) ? 0 : 6;
      this.g.at[0].forEach((r, t) => { if (r === rel) { const d = far(this.turtles[0][t].position) + extra; if (d < near) { near = d; best = { ...s, turtle: rel === NEST ? t : s.turtle }; } } });
      if (!extra) { const d = far(this.goal(s)) + 3; if (d < near) { near = d; best = s; } }
    }
    if (best) { buzz(false); this.onMove(best); } else sfx('no', { vol: 0.25 });
  }
  private goal(s: Step) { const { c, g } = this, [x, z] = placeOf(c, g.seats[g.turn], s.end, s.turtle, g.at[0].length); return new THREE.Vector3(x, s.end === GOAL ? HUB_Y + 0.02 : 0.075, z); }
  /** Rings on the places the chosen die leads to. */
  private mark() {
    const list = this.ask.peek() === 'move' ? this.steps() : [];
    this.marks.forEach((m, i) => { const s = list[i]; m.visible = !!s && (this.aim < 0 || s.turtle === this.aim); if (s) { m.position.copy(this.goal(s)); m.material.color.set(s.hits ? '#ff5a4a' : '#ffe28a'); } });
  }
  private key(k: string) {
    if (this.sheet.peek() || this.phase.peek() !== 'play') return false;
    if (k === 'Enter' || k === ' ') { if (this.ask.peek() === 'roll') this.press(); else if (this.onMove) { const l = this.steps(), s = l.find(m => m.turtle === this.aim) ?? l[0]; if (s) this.onMove(s); } return true; }
    if (k === 'h' || k === 'H') { this.help(); return true; }
    if (/^[1-9]$/.test(k)) { this.pick(+k - 1); return true; }
    if (k.startsWith('Arrow') && this.onMove) { const l = this.steps(), i = l.findIndex(m => m.turtle === this.aim), n = k === 'ArrowLeft' || k === 'ArrowUp' ? i - 1 : i + 1; this.aim = l[(n + l.length) % l.length]?.turtle ?? -1; sfx('tick', { vol: 0.4 }); this.mark(); return true; }
    return false;
  }
  help() {
    if (this.ask.peek() === 'roll') { this.note.value = tr('Roll the dice first', 'Primero tira los dados'); return; }
    if (!this.onMove) return;
    const s = think(this.g, 3, this.rng); if (!s) return;
    this.chosen.value = this.slots.peek().findIndex(o => o.can && o.n === this.g.dice[s.die]); this.aim = s.turtle; sfx('bell', { vol: 0.4 }); this.tell(); this.mark();
  }

  /* ---------- Moving ---------- */
  private async go(p: number, s: Step) {
    const { scope, fx, stage } = this.ctx, { g, c } = this, seat = g.seats[p], me = p === 0, n = g.dice[s.die], from = g.at[p][s.turtle], herd = g.at[p].length;
    // Of a tower the turtle on top moves.
    if (from !== NEST) g.at[p].forEach((r, t) => { if (r === from) s = { ...s, turtle: Math.max(s.turtle, t) }; });
    const o = this.turtles[p][s.turtle], high = 0.163 * this.size(), hit = s.hits, slot = this.slots.peek().findIndex(x => !x.used && x.n === n), hop = me ? 150 : 118;
    this.slots.value = this.slots.value.map((x, i) => ({ ...x, used: x.used || i === slot, can: false })); this.chosen.value = -1; this.aim = -1;
    this.note.value = me ? '' : tr(`${NAMES[this.who[p]]} moves ${n}`, `${NAMES[this.who[p]]} mueve ${n}`);
    const jump = async (rel: number, ms: number, lift: number, k: number) => {
      const [x, z] = placeOf(c, seat, rel, s.turtle, herd), a = o.position.clone(), y = (rel === GOAL ? HUB_Y : STONE_Y) + high, d0 = o.rotation.y; let turn = Math.atan2(x - a.x, z - a.z); while (turn - d0 > Math.PI) turn -= 2 * Math.PI; while (turn - d0 < -Math.PI) turn += 2 * Math.PI;
      o.power = 1;
      await scope.tween(ms, t => { o.position.set(a.x + (x - a.x) * t, a.y + (y - a.y) * t + Math.sin(Math.PI * t) * lift, a.z + (z - a.z) * t); o.rotation.y = d0 + (turn - d0) * Math.min(1, t * 2.4); o.rotation.x = -Math.cos(Math.PI * t) * 0.34 * Math.min(1, lift * 4); }, linear);
      sfx('plop', { vol: 0.2 + 0.05 * Math.min(4, k), rate: 0.95 + k * 0.045 }); if (rel < RING) this.lagoon!.water.ring(x, z, 0.5);
    };
    if (from === NEST) { sfx('jump', { vol: 0.35 }); await jump(0, me ? 420 : 340, 0.55, 2); }
    else for (let r = from + 1; r <= s.to; r++) await jump(r, r > RING - 1 ? hop * 1.25 : hop, 0.17, r - from);
    if (s.end !== s.to) {
      // The current takes it along.
      const way = new THREE.CatmullRomCurve3(c.rides[Math.floor(stoneOf(seat, s.to) / 10)].map(([x, z]) => new THREE.Vector3(x, 0, z))), q = new THREE.Vector3(), y0 = o.position.y, t0 = o.rotation.y;
      sfx('whoosh', { vol: 0.4 }); sfx('splash', { vol: 0.3, delay: 60 }); if (me) buzz(false); let last = 0;
      await scope.tween(me ? 900 : 720, k => { way.getPointAt(k, q); o.position.set(q.x, y0 - 0.05 * Math.sin(Math.PI * k), q.z); const t = way.getTangentAt(k); o.rotation.y = k < 0.3 ? t0 + easeOut(k / 0.3) * Math.PI * 2 : Math.atan2(t.x, t.z); if (k - last > 0.16) { last = k; this.lagoon!.water.ring(q.x, q.z, 0.8); } }, easeInOut);
    }
    o.rotation.x = 0; o.power = 0;
    const { home, bonus } = apply(g, s);
    if (hit) await this.bump(p, hit);
    if (home) { sfx('bell', { vol: 0.6 }); sfx('gem', { vol: 0.5 }); fx.sparks(stage.project(o.position), '#ffe6a8', 18, 0.9); this.hosts.get(this.who[p])!.play('cheer', { times: 1 }); this.shine(); if (me) { buzz(true); this.cry(g.winner === 0 ? '' : tr('Home!', '¡En casa!'), 'win', 1100, bonus ? tr('10 stones more for another turtle', '10 piedras más para otra tortuga') : ''); } }
    await this.tidy();
    if (bonus) { this.slots.value = [...this.slots.value, { n: BONUS, used: false, can: true }]; const l = this.ctx.labels.add(scope, o.position.clone(), 'gain', 0.35); l.set('+10'); sfx('power', { vol: 0.35 }); scope.run(async () => { await scope.wait(1100); l.remove(); }); await scope.wait(me ? 380 : 260); }
  }
  private shine() { const m = this.lagoon!.pearl.material; this.ctx.scope.run(() => this.ctx.scope.tween(900, k => { m.emissiveIntensity = 0.4 + Math.sin(Math.PI * k) * 1.6; })); }
  /** A turtle is bumped and flies back to its beach. */
  private async bump(p: number, [q, t]: [number, number]) {
    const { scope, fx, stage } = this.ctx, o = this.turtles[q][t], a = o.position.clone(), b = this.spot(q, t), t0 = o.rotation.y;
    sfx('spring', { vol: 0.5 }); sfx('knock', { vol: 0.5 }); fx.stars(stage.project(a), 9); if (q === 0 || p === 0) buzz(true);
    const by = this.hosts.get(this.who[p])!, of = this.hosts.get(this.who[q])!;
    of.play('shrug', { times: 1 }); by.play('cheer', { times: 1 });
    if (q === 0) by.speak(tr('Oops, sorry!', '¡Uy, perdón!'), undefined, 1300); else of.speak(p === 0 ? tr('Hey! My turtle!', '¡Oye! ¡Mi tortuga!') : tr('Oh no!', '¡Oh, no!'), undefined, 1300);
    this.lagoon!.water.ring(a.x, a.z, 1.4); o.power = 1.6;
    await scope.tween(760, k => { o.position.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k + Math.sin(Math.PI * k) * 1.15, a.z + (b.z - a.z) * k); o.rotation.set(k * Math.PI * 4, t0 + (b.turn - t0) * k, 0); }, easeIn);
    o.rotation.set(0, b.turn, 0); o.power = 0; sfx('land', { vol: 0.35 });
  }

  private async over() {
    const { g } = this, won = g.winner === 0, w = this.who[g.winner!], name = NAMES[w]; this.show(); this.ask.value = ''; this.list = []; this.mark();
    this.victor = won ? null : this.hosts.get(w)!; if (won) this.hosts.get('zip')!.play('victory', { times: 1 });
    this.turtles[g.winner!].forEach((o, i) => this.ctx.scope.run(async () => { for (let k = 0; k < 4; k++) { const y = o.position.y; await this.ctx.scope.tween(300, q => { o.position.y = y + Math.sin(Math.PI * q) * 0.22; }, linear, k ? 0 : i * 90); o.position.y = y; } }));
    await this.finish(won, won ? tr('Your turtles win!', '¡Ganan tus tortugas!') : tr(`${name} wins the race`, `${name} gana la carrera`), won ? tr('All your turtles are at the pearl.', 'Todas tus tortugas están en la perla.') : tr('Your turtles were close. Try again!', 'Tus tortugas estaban cerca. ¡Otra vez!'), g.at.map((_, p) => [p ? NAMES[this.who[p]] : tr('You', 'Tú'), `${atHome(g, p)}/${g.at[p].length}`] as [string, string]));
  }
  /** For tests: whether a stone starts a current. */
  static whirl = isWhirl;
}

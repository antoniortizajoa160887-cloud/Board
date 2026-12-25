/** Solitaire: every card is a real card on the table that you pull with a finger, tap to send off, or undo. */
import * as THREE from 'three';
import { signal } from '@preact/signals';
import { all } from '../../engine/assets';
import { sfx } from '../../engine/audio';
import { announceEnd } from '../../kit/voice';
import { CardMesh, CARD_H, CARD_T, CARD_W, clearMaterial, faceMaterial, loadCards } from '../../kit/cards';
import type { Shout } from '../../kit/casino';
import { SUIT_SHAPE, stamp, fan } from '../../kit/paint';
import { box } from '../../kit/shapes';
import { deeper, feltOf, printEdge, Table, type Print } from '../../kit/table';
import { rect, trace, Zones } from '../../kit/zones';
import type { Touch } from '../../engine/input';
import type { View } from '../../engine/stage';
import { tr } from '../../lang';
import { isRed, type Card } from '../../rules/cards';
import { makeRng } from '../../rules/rng';
import { advice, allowed, atHome, copy, drawCards, HOME, HOMES, low, newSol, open, pack, pile, shift, solved, STOCK, target, unpack, WASTE, winnable, type Draw, type Move, type Pile, type Sol } from '../../rules/solitaire';
import { feat } from '../../state/progress';
import { addChips, pref, profile, setPref } from '../../state/save';
import type { Ctx } from '../registry';

interface At { x: number; z: number; y: number; turn: number; scale: number; up: boolean }
interface Going extends At { wait: number; tau: number; sound?: string; rate?: number }
interface Plan { wide: boolean; rows: number[]; top: number; row: number; end: number; stock: [number, number]; waste: [number, number, number, number]; homes: [number, number][]; view: View; table: [number, number, number, number]; shade: [number, number, number] }
const PRIZE = 5, WIN = 240;

function plan(wide: boolean): Plan {
  if (wide) {
    const rows = Array.from({ length: 7 }, (_, i) => (i - 3) * 0.83);
    return {
      wide, rows, top: 0.12, row: 0.12, end: 4.2, stock: [-3.86, 0.12], waste: [-3.86, 1.16, 0, 0.3], homes: HOMES.map((_, i) => [3.86, 0.12 + i * 1.02]),
      view: { pitch: 74, fov: 24, see: [[-4.5, 0, 0.2], [4.5, 0, 0.2], [0, 0, -0.5], [0, 0, 3.75]], align: 0, pad: 0.012 }, table: [10.2, 6.2, 0, 1.9], shade: [5, 0, 1.8],
    };
  }
  const rows = Array.from({ length: 7 }, (_, i) => (i - 3) * 0.7);
  return {
    wide, rows, top: 0, row: 1.08, end: 6.6, stock: [rows[6], 0], waste: [rows[5], 0, -0.3, 0], homes: HOMES.map((_, i) => [rows[i], 0]),
    view: { pitch: 80, fov: 20, see: [[-2.46, 0, 2.6], [2.46, 0, 2.6], [0, 0, -0.62]], align: -1, pad: 0.004 }, table: [6.4, 12, 0, 4.9], shade: [5.4, 0, 3],
  };
}

export class Solitaire {
  readonly phase = signal<'busy' | 'play' | 'over'>('busy');
  readonly moves = signal(0);
  readonly seconds = signal(0);
  readonly ready = signal(false);
  readonly past = signal(0);
  readonly shout = signal<Shout | null>(null);
  readonly sheet = signal(false);
  readonly gain = signal(0);
  readonly draw = signal<Draw>(pref<number>('solitaire.draw', 1) === 3 ? 3 : 1);
  readonly sure = signal(pref<number>('solitaire.sure', 1) === 1);
  readonly large = signal(false);

  private s!: Sol;
  private p!: Plan;
  private table!: Table;
  private zones!: Zones;
  private pad!: THREE.Mesh;
  private readonly mesh = new Map<Card, CardMesh>();
  private readonly going = new Map<CardMesh, Going>();
  private back: { s: Sol; moves: number }[] = [];
  private held: { move: Omit<Move, 'to'>; cards: CardMesh[]; dx: number; dz: number; x: number; z: number; vx: number; to: Pile[] } | null = null;
  private lit: CardMesh[] = [];
  private ms = 0;
  private party: ((dt: number) => void) | null = null;
  private readonly rng = makeRng((Math.random() * 2 ** 32) >>> 0);

  constructor(private readonly ctx: Ctx) {}

  async open() {
    const { ctx } = this, { stage, scope, input } = ctx;
    await all([loadCards()], ctx.loading);
    this.large.value = pref<number>('solitaire.large', stage.width > stage.height ? 0 : 1) === 1;
    this.build();
    scope.onEnd(stage.onResize(() => { if (this.isWide() !== this.p.wide) this.build(); else this.measure(); this.sync(0); }));
    scope.frame(dt => this.frame(dt), true);
    input.onAny = () => { if (this.phase.peek() === 'busy') scope.hurry(); };
    input.key(scope, (key, down) => {
      if (!down || this.phase.peek() !== 'play' || this.sheet.peek()) return false;
      if (key === ' ' || key === 'd') this.turn(); else if (key === 'z' || key === 'Backspace') this.undo(); else if (key === 'h') this.hint(); else return false;
      return true;
    });
    const old = unpack(pref<string>('solitaire.game', '')), meta = pref<number[]>('solitaire.meta', [0, 0]);
    if (old && !solved(old)) { this.moves.value = meta[0]; this.ms = meta[1] * 1000; this.seconds.value = meta[1]; await this.lay(old, false); } else await this.lay(this.deal(), true);
  }

  private isWide() { const { w, h } = this.ctx.stage.safe; return w > h * 1.15; }
  private deal() { return this.sure.peek() ? winnable(this.rng, this.draw.peek()) : newSol(this.rng, this.draw.peek()); }

  // ---- the table ----
  private build() {
    const { stage, root, input, scope } = this.ctx, p = this.p = plan(this.isWide());
    this.table?.removeFromParent(); this.zones?.removeFromParent(); this.pad?.removeFromParent();
    const shape = box(p.table[0], p.table[1], 0.8, 9, p.table[2], p.table[3]);
    this.table = new Table({ shape, felt: { ...deeper(feltOf('arcade'), 0.42), line: '#f0cf8a' }, rail: '#5b3413', railWidth: 0.34, print: (g, at) => { printEdge(g, at, shape, p.wide ? 0.16 : 0.1); this.print(g, at); }, detail: 120 });
    const spot = (x: number, z: number) => rect(x - CARD_W / 2, z - CARD_H / 2, x + CARD_W / 2, z + CARD_H / 2);
    this.zones = new Zones([...p.rows.map((x, i) => ({ id: `r${i}`, path: spot(x, p.row) })), ...p.homes.map(([x, z], i) => ({ id: `h${i}`, path: spot(x, z) })), { id: 's', path: spot(...p.stock) }]);
    // An empty stock can be tapped too: it turns the waste over.
    this.pad = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W * 1.15, CARD_H * 1.1), new THREE.MeshBasicMaterial({ visible: false }));
    this.pad.rotation.x = -Math.PI / 2; this.pad.position.set(p.stock[0], 0.002, p.stock[1]);
    input.tap(scope, this.pad, () => this.turn(), { when: () => this.phase.peek() === 'play' && !this.s.stock.length, reach: 20 });
    root.add(this.table, this.zones, this.pad);
    stage.shadowBox(...p.shade);
    stage.view(p.view);
    this.measure();
  }

  /** How far down the rows may reach. */
  private measure() {
    const { stage } = this.ctx, { x, y, w, h } = stage.safe;
    this.p.end = Math.min(this.p.wide ? 4.35 : 9, stage.onPlane(x + w / 2, y + h - 8)?.z ?? 5);
  }

  private print(g: CanvasRenderingContext2D, at: Print) {
    const p = this.p, s = at.s, line = at.felt.line;
    // A fine lattice with small suits, darker towards the sides, as if one lamp hung over the table.
    const step = 0.7 * s, x0 = at.x(0), y0 = at.y(p.wide ? 1.9 : 2.6);
    g.save(); g.strokeStyle = line; g.lineWidth = 0.007 * s; g.globalAlpha = 0.1; g.beginPath();
    for (let k = -at.w - at.h; k < at.w + at.h; k += step) { g.moveTo(x0 + k, 0); g.lineTo(x0 + k + at.h, at.h); g.moveTo(x0 + k, 0); g.lineTo(x0 + k - at.h, at.h); }
    g.stroke(); g.globalAlpha = 0.085;
    for (let j = 0; j * step / 2 < at.h + step; j++) for (let i = -12; i <= 12; i++) stamp(g, SUIT_SHAPE[HOMES[(i + j + 24) % 4]], x0 + (i + (j % 2) / 2) * step, (j + 0.5) * step / 2 * 1, step * 0.24, line);
    g.restore();
    const lamp = g.createRadialGradient(x0, y0, 0.6 * s, x0, y0, (p.wide ? 5.2 : 5) * s);
    lamp.addColorStop(0, 'rgba(255,226,190,.13)'); lamp.addColorStop(0.45, 'rgba(60,20,90,0)'); lamp.addColorStop(1, 'rgba(8,2,26,.62)');
    g.fillStyle = lamp; g.fillRect(0, 0, at.w, at.h);
    const frame = (x: number, z: number, power: number) => { g.save(); g.globalAlpha = power; g.strokeStyle = line; g.lineWidth = 0.014 * s; trace(g, at, box(CARD_W + 0.02, CARD_H + 0.02, 0.06, 5, x, z)); g.stroke(); g.restore(); };
    for (const x of p.rows) frame(x, p.row, 0.4);
    p.homes.forEach(([x, z], i) => { frame(x, z, 0.8); g.save(); g.globalAlpha = 0.5; stamp(g, SUIT_SHAPE[HOMES[i]], at.x(x), at.y(z), 0.36 * s, isRed({ rank: 2, suit: HOMES[i] }) ? '#ff9fb0' : line); g.restore(); });
    // The stock's place: an arrow that goes round.
    const [sx, sz] = p.stock, cx = at.x(sx), cy = at.y(sz), r = 0.17 * s;
    frame(sx, sz, 0.8);
    g.save(); g.globalAlpha = 0.75; g.strokeStyle = g.fillStyle = line; g.lineWidth = 0.035 * s; g.lineCap = 'round';
    g.beginPath(); g.arc(cx, cy, r, -0.4, Math.PI * 1.55); g.stroke();
    g.beginPath(); g.moveTo(cx + r * 0.12, cy - r * 1.5); g.lineTo(cx + r * 0.12, cy - r * 0.45); g.lineTo(cx + r * 0.95, cy - r); g.fill(); g.restore();
    // An ornament where the rows end.
    const oz = p.wide ? 2.75 : 4.6, ox = 0, big = p.wide ? 0.86 : 1.35;
    g.save(); g.globalAlpha = 0.34; g.strokeStyle = line; g.lineWidth = 0.014 * s;
    fan(g, at.x(ox), at.y(oz), big * 0.62 * s, big * s, 0, Math.PI * 2, 72);
    for (const k of [0.56, 0.6, 1.03, 1.07]) { g.beginPath(); g.arc(at.x(ox), at.y(oz), big * k * s, 0, 7); g.stroke(); }
    HOMES.forEach((suit, i) => { const a = (i / 4) * Math.PI * 2 - Math.PI / 2; stamp(g, SUIT_SHAPE[suit], at.x(ox) + Math.cos(a) * big * 0.32 * s, at.y(oz) + Math.sin(a) * big * 0.32 * s, big * 0.26 * s, line); });
    g.restore();
  }

  // ---- where everything lies ----
  private at(p: Pile, i: number): At {
    const { p: q, s } = this, y = (k: number) => 0.004 + CARD_T * 1.15 * (k + 0.5);
    if (p < HOME) {
      const row = s.rows[p], down = s.down[p], up = row.length - down, room = q.end - q.row - CARD_H / 2;
      const want = q.wide ? 0.3 : 0.39, turned = q.wide ? 0.14 : 0.2, need = down * turned + Math.max(0, up - 1) * want, k = Math.min(1, (room - 0.01) / Math.max(0.01, need));
      return { x: q.rows[p], z: q.row + (i < down ? i * turned : down * turned + (i - down) * want) * k, y: y(i), turn: 0, scale: 1, up: i >= down };
    }
    if (p < WASTE) { const [x, z] = q.homes[p - HOME]; return { x, z, y: y(i), turn: 0, scale: 1, up: true }; }
    if (p === WASTE) { const n = s.waste.length, k = Math.min(2, n - 1 - i), shown = Math.min(2, n - 1), [x, z, dx, dz] = q.waste; return { x: x + (q.wide ? 0 : k * dx), z: z + (q.wide ? (shown - k) * dz : 0), y: y(i), turn: 0, scale: 1, up: true }; }
    return { x: q.stock[0], z: q.stock[1], y: y(i), turn: 0, scale: 1, up: false };
  }

  private find(m: CardMesh): [Pile, number] {
    for (let p = 0; p <= STOCK; p++) { const i = pile(this.s, p).indexOf(m.tag as Card); if (i >= 0) return [p, i]; }
    return [STOCK, -1];
  }

  /** Sends every card to its place; what is there already stays. */
  private sync(tau = 62, o: { step?: number; sound?: string; rate?: number } = {}) {
    let k = 0;
    for (let p = 0; p <= STOCK; p++) pile(this.s, p).forEach((c, i) => {
      const m = this.mesh.get(c)!, at = this.at(p, i), was = m.userData.at as At | undefined;
      if (this.held?.cards.includes(m)) return;
      if (was && tau && Math.abs(was.x - at.x) + Math.abs(was.z - at.z) + Math.abs(was.y - at.y) < 1e-4 && was.up === at.up && !m.userData.loose) return;
      m.userData.at = at; m.userData.loose = false;
      if (!tau) { this.going.delete(m); m.position.set(at.x, at.y, at.z); m.rotation.set(0, at.turn, 0); m.scale.setScalar(at.scale); m.body.rotation.z = at.up ? 0 : Math.PI; return; }
      const far = Math.hypot(m.position.x - at.x, m.position.z - at.z) > 0.05 || (was ? was.up !== at.up : true);
      this.going.set(m, { ...at, wait: far ? (o.step ?? 0) * k++ : 0, tau, sound: far && k <= 1 ? o.sound : undefined, rate: o.rate });
    });
    this.ctx.stage.dirty();
  }

  private frame(dt: number) {
    if (this.phase.peek() === 'play' && !this.sheet.peek() && !document.hidden) {
      this.ms += Math.min(dt, 250);
      const s = Math.floor(this.ms / 1000);
      if (s !== this.seconds.peek()) this.seconds.value = s;
    }
    const h = this.held;
    if (h) {
      h.vx += ((h.x - h.cards[0].position.x) * 6 - h.vx) * Math.min(1, dt / 90);
      h.cards.forEach((m, i) => {
        const k = 1 - Math.exp(-dt / (16 + i * 9)), step = this.p.wide ? 0.3 : 0.39;
        m.position.x += (h.x - m.position.x) * k; m.position.z += (h.z + i * step - m.position.z) * k; m.position.y += (0.42 + i * CARD_T * 2.4 - m.position.y) * Math.min(1, dt / 50);
        m.rotation.z = -Math.max(-0.3, Math.min(0.3, h.vx * 0.05)); m.rotation.x = 0.05;
      });
      this.ctx.stage.dirty();
    }
    if (this.party) { this.party(dt); this.ctx.stage.dirty(); }
    if (!this.going.size) return;
    for (const [m, g] of this.going) {
      if (g.wait > 0) { g.wait -= dt; continue; }
      if (g.sound) { sfx(g.sound, { vol: 0.55, rate: g.rate }); g.sound = undefined; }
      const k = 1 - Math.exp(-dt / g.tau), q = m.position, spin = m.body.rotation, want = g.up ? 0 : Math.PI, far = Math.hypot(g.x - q.x, g.z - q.z);
      q.x += (g.x - q.x) * k; q.z += (g.z - q.z) * k;
      spin.z += (want - spin.z) * k;
      m.rotation.x += -m.rotation.x * k; m.rotation.z += -m.rotation.z * k; m.rotation.y += (g.turn - m.rotation.y) * k;
      m.scale.setScalar(m.scale.x + (g.scale - m.scale.x) * k);
      const y = g.y + Math.min(0.5, far * 0.3) + 0.34 * Math.abs(Math.sin(spin.z));
      q.y += (y - q.y) * Math.min(1, k * 2.2);
      if (far < 0.0035 && Math.abs(want - spin.z) < 0.012) { q.set(g.x, g.y, g.z); spin.z = want; m.rotation.set(0, g.turn, 0); m.scale.setScalar(g.scale); this.going.delete(m); }
    }
    this.ctx.stage.dirty();
  }

  private look(m: CardMesh) { const c = m.tag as Card; m.body.material[0] = this.large.peek() ? clearMaterial(c) : faceMaterial(c); }
  setLarge(on: boolean) { this.large.value = on; setPref('solitaire.large', on ? 1 : 0); for (const m of this.mesh.values()) this.look(m); this.ctx.stage.dirty(); }

  // ---- a game ----
  private async lay(s: Sol, fresh: boolean) {
    const { root, input, scope } = this.ctx;
    this.phase.value = 'busy'; this.party = null; this.shout.value = null; this.back = []; this.past.value = 0; this.unlight();
    this.s = s; this.held = null; this.going.clear();
    const cards = Array.from({ length: STOCK + 1 }, (_, p) => pile(s, p)).flat(), old = [...this.mesh.values()];
    this.mesh.clear();
    cards.forEach((c, i) => {
      const m = old[i] ?? new CardMesh(null);
      if (!old[i]) {
        input.drag(scope, m, { start: t => this.lift(m, t), move: t => this.carry(t), end: () => this.drop() }, { tap: () => this.tapped(m), when: () => this.phase.peek() === 'play', reach: 12 });
        root.add(m);
      }
      m.tag = c; this.look(m); m.userData.at = undefined; m.light(0);
      this.mesh.set(c, m);
    });
    if (!fresh) { this.sync(0); this.begin(); return; }
    this.moves.value = 0; this.ms = 0; this.seconds.value = 0;
    // The pack gathers at the stock, then the rows are dealt one card after the other.
    const [x, z] = this.p.stock;
    [...this.mesh.values()].forEach((m, i) => { m.position.set(x, 0.01 + CARD_T * (52 - i), z); m.rotation.set(0, 0, 0); m.scale.setScalar(1); m.body.rotation.z = Math.PI; });
    sfx('shuffle', { vol: 0.7 });
    await scope.wait(520);
    let k = 0;
    for (let i = 0; i < 7; i++) for (let r = i; r < 7; r++) {
      const m = this.mesh.get(s.rows[r][i])!, at = this.at(r, i);
      m.userData.at = at;
      this.going.set(m, { ...at, wait: k * 46, tau: 74, sound: k % 2 ? undefined : 'card' });
      k++;
    }
    s.stock.forEach((c, i) => { const m = this.mesh.get(c)!, at = this.at(STOCK, i); m.userData.at = at; m.position.y = at.y; });
    await scope.wait(k * 46 + 420);
    this.begin();
  }

  private begin() { this.phase.value = 'play'; this.ready.value = open(this.s); this.keep(); }
  private keep() {
    const on = this.phase.peek() === 'play' && !solved(this.s);
    setPref('solitaire.meta', [this.moves.peek(), this.seconds.peek()]);
    setPref('solitaire.game', on ? pack(this.s) : '');
  }

  /** The old game ends (its cards at home are paid), a new one is dealt. */
  async again() {
    this.sheet.value = false;
    if (this.phase.peek() === 'play' && this.moves.peek() > 3) { const n = atHome(this.s) * PRIZE; if (n) addChips(n); this.ctx.played({ won: false, gain: n }); }
    setPref('solitaire.draw', this.draw.peek()); setPref('solitaire.sure', this.sure.peek() ? 1 : 0);
    await this.ctx.scope.run(() => this.lay(this.deal(), true));
  }

  // ---- moves ----
  private remember() { this.back.push({ s: copy(this.s), moves: this.moves.peek() }); if (this.back.length > 400) this.back.shift(); this.past.value = this.back.length; }

  private go(m: Move) {
    this.remember(); this.unlight();
    const c = pile(this.s, m.from), first = c[c.length - m.n], turned = shift(this.s, m);
    this.moves.value++;
    this.sync(62, { sound: m.to >= HOME ? 'gem' : 'card', rate: m.to >= HOME ? 0.86 + low(first) * 0.035 : 1 });
    if (turned) sfx('flip', { vol: 0.5, delay: 0.1 });
    if (m.to >= HOME) { const at = this.at(m.to, 0), q = this.ctx.stage.project(new THREE.Vector3(at.x, 0.1, at.z)); void this.ctx.scope.wait(180).then(() => { this.ctx.fx.sparks(q, '#ffd873', 8); if (low(first) === 13) this.ctx.fx.stars(q, 8); }).catch(() => {}); }
    this.after();
  }

  private after() {
    this.ready.value = open(this.s);
    this.keep();
    if (solved(this.s)) void this.ctx.scope.run(() => this.win());
  }

  /** Taps the stock: one or three cards more, or all over again. */
  turn() {
    if (this.phase.peek() !== 'play' || this.held) return;
    if (!this.s.stock.length && !this.s.waste.length) { sfx('no'); return; }
    this.remember(); this.unlight();
    const what = drawCards(this.s);
    this.moves.value++;
    if (what === 'again') this.sync(80, { step: 9, sound: 'shuffle' }); else this.sync(70, { step: 0, sound: 'card' });
    this.after();
  }

  private tapped(m: CardMesh) {
    const [p, i] = this.find(m);
    if (p === STOCK) { this.turn(); return; }
    const n = pile(this.s, p).length - i;
    if (p >= HOME && n > 1 || p < HOME && i < this.s.down[p]) return;
    const to = p >= HOME && p < WASTE ? null : target(this.s, p, n);
    if (to === null) { this.refuse(pile(this.s, p).slice(i).map(c => this.mesh.get(c)!)); return; }
    this.go({ from: p, n, to });
  }

  private refuse(ms: CardMesh[]) {
    sfx('no', { vol: 0.7 });
    const { scope, stage } = this.ctx;
    void scope.tween(260, k => { for (const m of ms) if (!this.going.has(m)) m.rotation.y = Math.sin(k * Math.PI * 4) * 0.07 * (1 - k); stage.dirty(); }).catch(() => {});
  }

  private lift(m: CardMesh, t: Touch): boolean {
    const [p, i] = this.find(m), c = pile(this.s, p), n = c.length - i;
    if (p === STOCK || (p >= HOME && n > 1) || (p < HOME && i < this.s.down[p])) return false;
    const q = this.ctx.stage.onPlane(t.x - t.dx, t.y - t.dy, 0.3), cards = c.slice(i).map(x => this.mesh.get(x)!), at = this.at(p, i);
    if (!q) return false;
    this.unlight();
    for (const x of cards) { this.going.delete(x); x.userData.loose = true; }
    const to = Array.from({ length: WASTE }, (_, k) => k).filter(k => allowed(this.s, { from: p, n, to: k }));
    this.held = { move: { from: p, n }, cards, dx: at.x - q.x, dz: at.z - q.z, x: at.x, z: at.z, vx: 0, to };
    sfx('pick', { vol: 0.4 });
    // Where the cards may go lights up.
    for (const k of to) { const top = pile(this.s, k); if (top.length) this.shine(this.mesh.get(top[top.length - 1])!, 0.5); }
    this.zones.light(to.filter(k => !pile(this.s, k).length).map(k => (k < HOME ? `r${k}` : `h${k - HOME}`)), 0.3);
    return true;
  }

  private carry(t: Touch) {
    const q = this.ctx.stage.onPlane(t.x, t.y, 0.3), h = this.held;
    if (q && h) { h.x = q.x + h.dx; h.z = q.z + h.dz; }
  }

  private drop() {
    const h = this.held;
    if (!h) return;
    this.held = null; this.unlight();
    let to: Pile | null = null, best = 0.62;
    for (const k of h.to) {
      const top = pile(this.s, k).length, at = this.at(k, Math.max(0, top - 1)), d = k < HOME ? Math.abs(at.x - h.x) + Math.max(0, this.p.row - 0.7 - h.z) * 2 : Math.hypot(at.x - h.x, at.z - h.z);
      if (d < best) { best = d; to = k; }
    }
    if (to !== null) { this.go({ ...h.move, to }); return; }
    if (Math.hypot(h.x - this.at(...this.find(h.cards[0])).x, 0) > 0.4) sfx('no', { vol: 0.5 }); else sfx('card', { vol: 0.4 });
    this.sync(70);
  }

  undo() {
    const b = this.back.pop();
    if (!b || this.phase.peek() !== 'play') return;
    this.unlight(); this.held = null;
    this.s = b.s; this.past.value = this.back.length; this.moves.value = b.moves;
    sfx('back', { vol: 0.6 });
    this.sync(66, { step: 4 });
    this.after();
  }

  private shine(m: CardMesh, k: number, color?: string) { m.light(k, color); this.lit.push(m); }
  private unlight() { for (const m of this.lit) m.light(0); this.lit = []; this.zones?.light([]); this.ctx.stage.dirty(); }

  hint() {
    if (this.phase.peek() !== 'play') return;
    this.unlight();
    const a = advice(this.s);
    if (!a) { sfx('no', { vol: 0.6 }); this.ctx.toast(tr('No move helps any more. Undo a few, or deal again.', 'Ya ninguna jugada ayuda. Deshaz algunas o reparte otra vez.'), 'info'); return; }
    sfx('bell', { vol: 0.5 });
    if (a === 'draw') { const c = this.s.stock; if (c.length) this.shine(this.mesh.get(c[c.length - 1])!, 1); this.zones.light(['s'], 0.5); return; }
    const src = pile(this.s, a.from), dst = pile(this.s, a.to);
    for (const c of src.slice(src.length - a.n)) this.shine(this.mesh.get(c)!, 1);
    if (dst.length) this.shine(this.mesh.get(dst[dst.length - 1])!, 0.8, '#7df0dc'); else this.zones.light([a.to < HOME ? `r${a.to}` : `h${a.to - HOME}`], 0.55);
  }

  /** Everything lies open: the rest walks home by itself. */
  async finish() {
    if (this.phase.peek() !== 'play' || !open(this.s)) return;
    this.phase.value = 'busy'; this.remember(); this.unlight();
    const { scope } = this.ctx;
    for (let idle = 0; !solved(this.s) && idle < 60;) {
      const from = [0, 1, 2, 3, 4, 5, 6, WASTE].find(p => { const c = pile(this.s, p); return c.length && allowed(this.s, { from: p, n: 1, to: HOME + HOMES.indexOf(c[c.length - 1].suit) }); });
      if (from === undefined) { drawCards(this.s); idle++; this.sync(40); await scope.wait(50); continue; }
      const c = pile(this.s, from), top = c[c.length - 1];
      shift(this.s, { from, n: 1, to: HOME + HOMES.indexOf(top.suit) }); idle = 0; this.moves.value++;
      this.sync(48, { sound: 'gem', rate: 0.86 + low(top) * 0.035 });
      await scope.wait(86);
    }
    await this.win();
  }

  // ---- the end ----
  private async win() {
    const { ctx } = this, { scope, fx, stage } = ctx, time = this.seconds.peek();
    this.phase.value = 'busy'; this.ready.value = false;
    setPref('solitaire.game', '');
    const gain = 52 * PRIZE + WIN, best = pref<number>('solitaire.time', 0);
    this.gain.value = gain;
    addChips(gain);
    if (!best || time < best) setPref('solitaire.time', time);
    await scope.wait(420);
    sfx('bigwin');
    announceEnd(true);
    this.shout.value = { text: tr('All at home!', '¡Todas en casa!'), tone: 'big' };
    const ms = this.s.homes.flat().map(c => this.mesh.get(c)!), order = Array.from({ length: 13 }, (_, r) => [0, 1, 2, 3].map(h => ms[h * 13 + 12 - r])).flat(), from = order.map(m => m.position.clone());
    const cz = this.p.wide ? 1.75 : 3.1, big = this.p.wide ? 1.42 : 1.55;
    let t = 0;
    // Up in a double spiral, then down into a wheel of cards that turns slowly.
    this.party = dt => {
      t += dt / 1000;
      order.forEach((m, i) => {
        const a = Math.max(0, Math.min(1, (t - i * 0.034) / 0.7)), b = Math.max(0, Math.min(1, (t - 2.5 - i * 0.018) / 0.8)), ea = a * a * (3 - 2 * a), eb = b * b * (3 - 2 * b);
        const spin = t * 2.1 - i * 0.24 + (i % 2) * Math.PI, sx = Math.cos(spin) * 1.35, sz = cz + Math.sin(spin) * 0.95, sy = 0.5 + (i / 52) * 1.5 + 0.1 * Math.sin(t * 3 + i);
        const w = (i / 52) * Math.PI * 2 + t * 0.16, wx = Math.sin(w) * big, wz = cz - Math.cos(w) * big, wy = 0.02 + i * CARD_T * 1.1;
        const x = from[i].x + (sx - from[i].x) * ea, y = from[i].y + (sy - from[i].y) * ea, z = from[i].z + (sz - from[i].z) * ea;
        m.position.set(x + (wx - x) * eb, y + (wy - y) * eb + Math.sin(eb * Math.PI) * 0.25, z + (wz - z) * eb);
        m.rotation.set(0.35 * ea * (1 - eb) * Math.sin(spin), -w * eb + (1 - eb) * ea * Math.sin(spin) * 0.5, 0.4 * ea * (1 - eb) * Math.cos(spin * 1.3));
        m.body.rotation.z = 0;
      });
    };
    const mid = stage.project(new THREE.Vector3(0, 0.5, cz));
    fx.confetti(90);
    for (let k = 0; k < 4; k++) { await scope.wait(560); fx.stars({ x: mid.x + (k % 2 ? 1 : -1) * 70, y: mid.y - 60 + k * 20 }, 10); sfx('star', { vol: 0.5, rate: 0.9 + k * 0.08 }); }
    this.shout.value = null;
    await scope.wait(3400);
    sfx('level', { vol: 0.7 });
    ctx.played({ won: true, gain, xp: 24 });
    feat('solitaire');
    this.phase.value = 'over';
  }

  get record() { return pref<number>('solitaire.time', 0); }
  get won() { return profile.stats.won.solitaire ?? 0; }
  get games() { return profile.stats.played.solitaire ?? 0; }
  /** For the screen checks. */
  get state() { return this.s; }
  play(m: Move | 'draw') { if (m === 'draw') this.turn(); else if (allowed(this.s, m)) this.go(m); }
  put(s: Sol) { return this.lay(s, false); }
}

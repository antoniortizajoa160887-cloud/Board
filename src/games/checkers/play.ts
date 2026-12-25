/** Checkers on the harbor terrace. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sfx } from '../../engine/audio';
import { announce } from '../../kit/voice';
import { easeBounce, easeInOut } from '../../engine/clock';
import { shared } from '../../engine/stage';
import { fly, type BoardLook } from '../../kit/board8';
import { BoardDuel, ponderIn, type Piece } from '../../kit/boardgame';
import { foes } from '../../kit/duel';
import { gold, paint } from '../../kit/paint';
import { goldMetal, lacquer } from '../../kit/shapes';
import { tr } from '../../lang';
import { apply, count, legalMoves, ponder, QUIET, startBoard, type Board, type Move } from '../../rules/checkers';
import type { Ctx } from '../registry';

const R = 0.158, H = 0.062;
const FOES = foes([80, 150, 300],
  ['Learning, forgets to look twice', 'Aprende, olvida mirar dos veces'],
  ['Thinks two turns ahead', 'Piensa dos turnos por delante'],
  ['Sees traps from far away', 'Ve las trampas desde lejos']);

/** The carved top: dark grooves, a bright edge and a gold emblem. */
const TOPS = new Map<string, THREE.Material>();
function top(red: boolean) {
  const key = String(red); let m = TOPS.get(key);
  if (!m) TOPS.set(key, m = shared(new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.04, map: shared(paint(256, 256, (g, w) => {
    const c = w / 2, base = red ? '#cf3024' : '#efdcb4', deep = red ? '#6d0f0a' : '#a57b43', lit = red ? '#ff8a6d' : '#fffbe9';
    g.fillStyle = base; g.fillRect(0, 0, w, w);
    const q = g.createRadialGradient(c, c, 0, c, c, c); q.addColorStop(0, red ? '#e8503c' : '#fdf3d8'); q.addColorStop(1, base); g.fillStyle = q; g.fillRect(0, 0, w, w);
    g.lineCap = 'round';
    for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; g.strokeStyle = deep; g.globalAlpha = 0.5; g.lineWidth = 6; g.beginPath(); g.moveTo(c + Math.cos(a) * c * 0.84, c + Math.sin(a) * c * 0.84); g.lineTo(c + Math.cos(a) * c * 0.94, c + Math.sin(a) * c * 0.94); g.stroke(); }
    g.globalAlpha = 1;
    for (const [r, l] of [[0.76, 8], [0.56, 6]]) { g.strokeStyle = deep; g.lineWidth = l; g.beginPath(); g.arc(c, c, c * r, 0, 7); g.stroke(); g.strokeStyle = lit; g.globalAlpha = 0.6; g.lineWidth = 3; g.beginPath(); g.arc(c, c + 4, c * r, 0.4, 2.7); g.stroke(); g.globalAlpha = 1; }
    // A little shell in the middle.
    g.translate(c, c + 6); g.fillStyle = gold(g, -40, -50, 40, 50); g.strokeStyle = deep; g.lineWidth = 5; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(-14, 44); g.lineTo(14, 44); g.lineTo(18, 30); for (let i = 0; i <= 6; i++) { const a = 0.35 - (i / 6) * (Math.PI + 0.7); g.arc(Math.cos(a) * 40, -6 + Math.sin(a) * 34, 12, a - 0.8, a + 0.8 - Math.PI * 0.1, false); } g.closePath(); g.fill(); g.stroke();
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 3, 30); g.lineTo(i * 15, -26 + Math.abs(i) * 6); g.stroke(); }
  }, { mip: true })) })));
  return m;
}

let face: THREE.BufferGeometry, body: THREE.BufferGeometry | null = null, ring: THREE.BufferGeometry, crown: THREE.BufferGeometry, velvet: THREE.BufferGeometry;
function shapes() {
  if (body) return;
  // A turned disc with three grooves, so that it catches the light like carved wood.
  const p: [number, number][] = [[0.02, 0], [R - 0.012, 0], [R, 0.012], [R, H - 0.014], [R - 0.012, H], [R - 0.034, H], [R - 0.042, H - 0.012], [R - 0.05, H], [R - 0.066, H], [R - 0.074, H - 0.012], [R - 0.082, H - 0.002], [0.048, H - 0.004], [0.04, H - 0.014], [0.0001, H - 0.014]];
  body = new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 44);
  face = new THREE.CircleGeometry(R - 0.026, 40); face.rotateX(-Math.PI / 2); face.translate(0, H + 0.0012, 0);
  ring = new THREE.TorusGeometry(R - 0.021, 0.0072, 8, 44); ring.rotateX(Math.PI / 2); ring.translate(0, H + 0.001, 0);
  // The crown: a band with five points and pearls, two bows over a velvet cap.
  const band = new THREE.CylinderGeometry(0.128, 0.098, 0.09, 40, 1, true), y = band.getAttribute('position');
  for (let i = 0; i < y.count; i++) if (y.getY(i) > 0) { const a = Math.atan2(y.getX(i), y.getZ(i)); y.setY(i, 0.006 + 0.052 * Math.abs(Math.cos(a * 2.5)) ** 2); }
  band.translate(0, 0.045, 0);
  const bits: THREE.BufferGeometry[] = [band];
  for (let i = 0; i < 5; i++) { const q = new THREE.SphereGeometry(0.019, 10, 8), a = (i / 5) * Math.PI * 2; q.translate(Math.sin(a) * 0.128, 0.108, Math.cos(a) * 0.128); bits.push(q); }
  for (const t of [0.7, 0.7 + Math.PI / 2]) { const q = new THREE.TorusGeometry(0.093, 0.011, 8, 24, Math.PI); q.rotateY(t); q.translate(0, 0.022, 0); bits.push(q); }
  const top = new THREE.SphereGeometry(0.024, 12, 10); top.translate(0, 0.13, 0); bits.push(top);
  crown = mergeGeometries(bits.map(g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; }))!; crown.computeVertexNormals();
  velvet = new THREE.SphereGeometry(0.088, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2); velvet.translate(0, 0.02, 0);
  for (const g of [body, face, ring, crown, velvet]) g.userData.shared = true;
}
/** A disc; a second one with a crown on top makes it a king. */
class Disc extends THREE.Group implements Piece {
  cell = -1;
  private cap: THREE.Group | null = null;
  constructor(public code: number) {
    super(); shapes();
    this.add(this.disc()); if (Math.abs(code) === 2) this.king(true);
  }
  private disc() {
    const g = new THREE.Group(), m = new THREE.Mesh(body!, lacquer(this.code > 0 ? '#d8392c' : '#f3e3c0', 0.3)), r = new THREE.Mesh(ring, goldMetal());
    const t = new THREE.Mesh(face, top(this.code > 0)); t.receiveShadow = true;
    m.castShadow = m.receiveShadow = true; g.add(m, r, t); return g;
  }
  king(on: boolean) {
    this.code = Math.sign(this.code) * (on ? 2 : 1);
    if (on && !this.cap) {
      const c = this.cap = this.disc(), k = new THREE.Mesh(crown, CROWN), q = new THREE.Mesh(velvet, lacquer(this.code > 0 ? '#1d2f86' : '#8e1420', 0.75));
      c.position.y = H + 0.002; k.position.y = q.position.y = H - 0.008; k.castShadow = true; c.add(k, q); this.add(c);
    } else if (!on && this.cap) { this.cap.removeFromParent(); this.cap = null; }
    return this.cap;
  }
}
const CROWN = new THREE.MeshStandardMaterial({ color: '#f5bf52', metalness: 0.9, roughness: 0.25, emissive: '#7a4a0e', emissiveIntensity: 0.5, side: THREE.DoubleSide });
CROWN.userData.shared = true;

interface Save { b: Board; quiet: number }

export class Checkers extends BoardDuel {
  private b: Board = startBoard();
  private quiet = 0;
  private past: Save[] = [];
  private seen = new Map<string, number>();
  private moves: Move[] = [];
  /** Moves that go on from the picked piece, and the squares walked so far. */
  private open1: Move[] = [];
  private from = -1;
  private first = -1;

  constructor(ctx: Ctx) { super(ctx, 'checkers', FOES); }
  protected look(): BoardLook { return { dark: '#331710', light: '#d6c3a0', line: 'rgba(222,170,88,.8)', frame: ['#6d3520', '#2f1208'] }; }
  protected make(code: number) { return new Disc(code); }
  protected recode(p: Piece, code: number) { (p as Disc).king(Math.abs(code) === 2); return true; }

  protected resume() {
    const s = this.saved(); if (!s) return false;
    try { const o = JSON.parse(s) as Save; if (o.b.length !== 64) return false; this.b = o.b; this.quiet = o.quiet; } catch { return false; }
    this.ctx.scope.run(async () => { await this.sync(this.b, 420, 6); this.mineNow(); });
    return true;
  }
  protected async begin() {
    this.b = startBoard(); this.quiet = 0; this.past = []; this.seen.clear(); this.open1 = []; this.from = -1; this.board.unmark();
    // The two take turns with the first move.
    this.first = -this.first;
    this.tell();
    await this.sync(this.b, 480, 26);
    if (this.first > 0) this.mineNow(); else await this.his();
  }
  private tell() { this.count.value = [count(this.b, 1), count(this.b, -1)]; }

  private mineNow() {
    this.tell(); this.mine.value = true; this.moves = legalMoves(this.b, 1); this.from = -1; this.open1 = [];
    if (this.over()) return;
    this.save(JSON.stringify({ b: this.b, quiet: this.quiet }));
    this.canUndo.value = this.past.length > 0;
    const must = this.moves[0].caps.length > 0;
    if (must) this.board.mark('hint', [...new Set(this.moves.map(m => m.path[0]))]);
    this.note.value = must ? tr('You must jump! Your jumping pieces are lit.', '¡Tienes que saltar! Brillan las piezas que saltan.') : tr('Your turn: tap or drag a piece.', 'Tu turno: toca o arrastra una pieza.');
    this.phase.value = 'play';
  }
  protected can(cell: number) { return this.b[cell] > 0 && this.moves.some(m => m.path[0] === cell); }
  protected pick(cell: number) {
    const { board } = this;
    if (this.b[cell] > 0) {
      const p = board.men.get(cell)!;
      if (!this.can(cell)) {
        sfx('no'); this.shiver(p);
        this.note.value = this.moves[0].caps.length ? tr('A jump is a must. Use a lit piece.', 'Saltar es obligatorio. Usa una pieza iluminada.') : tr('That piece has no free square.', 'Esa pieza no tiene casilla libre.');
        return;
      }
      if (this.from === cell) return;
      sfx('pick'); this.from = cell; this.open1 = this.moves.filter(m => m.path[0] === cell);
      board.unmark('hint'); board.mark('from', [cell]); this.ways();
      return;
    }
    if (this.from >= 0) this.go(cell, false);
  }
  private ways() {
    this.board.mark('go', [...new Set(this.open1.map(m => m.path[m.path.length - 1]))]);
    this.board.mark('take', [...new Set(this.open1.flatMap(m => m.caps))]);
  }
  protected drop(from: number, to: number) { return to >= 0 && to !== from && this.go(to, true); }
  /** Plays the move that ends on (or passes) this square. */
  private go(to: number, held: boolean) {
    const ends = this.open1.filter(m => m.path[m.path.length - 1] === to), by = this.open1.filter(m => m.path.indexOf(to, 1) > 0), m = ends[0] ?? (by.length === 1 ? by[0] : null);
    if (!m) {
      if (by.length > 1) { this.open1 = by; this.ways(); return false; }
      if (!held) { this.from = -1; this.open1 = []; this.board.unmark('from', 'go', 'take'); if (this.moves[0].caps.length) this.board.mark('hint', [...new Set(this.moves.map(x => x.path[0]))]); }
      return false;
    }
    this.phase.value = 'busy'; this.past.push({ b: this.b, quiet: this.quiet }); this.canUndo.value = false; this.note.value = '';
    this.ctx.scope.run(async () => { await this.play(m, held && m.path[m.path.length - 1] === to); await this.his(); });
    return true;
  }

  /** Shows a move: step or jumps, the taken pieces, the crown. */
  private async play(m: Move, held: boolean) {
    const { board, ctx } = this, { scope, fx, stage } = ctx, end = m.path[m.path.length - 1], p = board.shift(m.path[0], end) as Disc, was = this.b[m.path[0]];
    board.unmark(); board.mark('last', [m.path[0], end]);
    const lost: Promise<unknown>[] = [];
    const take = (c: number, delay = 0) => { const q = board.lift(c) as Piece; lost.push((async () => { await scope.wait(delay); const at = stage.project(q.position); sfx('take', { vol: 0.8 }); fx.sparks(at, '#ffd98a', 10); await this.takeOff(q); })()); };
    if (held) { m.caps.forEach((c, i) => take(c, i * 130)); await fly(scope, p, board.at(end), 130, 0); sfx('disc'); }
    else for (let i = 1; i < m.path.length; i++) {
      const jump = m.caps.length > 0;
      const done = fly(scope, p, board.at(m.path[i]), jump ? 330 : 260, jump ? 0.34 : 0.09, easeInOut);
      if (jump) take(m.caps[i - 1], 170);
      await done; sfx('disc');
    }
    this.b = apply(this.b, m); this.quiet = m.caps.length || Math.abs(was) === 1 ? 0 : this.quiet + 1;
    const key = this.b.join(); this.seen.set(key, (this.seen.get(key) ?? 0) + 1);
    if (Math.abs(this.b[end]) === 2 && Math.abs(was) === 1) {
      const cap = p.king(true)!; sfx('star'); announce('a/crown'); const at = stage.project(p.position); fx.stars(at, 9);
      await scope.tween(420, k => { cap.position.y = H + 0.002 + (1 - k) * 0.8; }, easeBounce);
      if (was > 0) this.host.play('shrug'); else this.host.play('cheer', { times: 1 });
    }
    if (m.caps.length > 1) this.cry(m.caps.length === 2 ? tr('Double jump!', '¡Doble salto!') : tr(`${m.caps.length} at once!`, `¡${m.caps.length} de una vez!`), was > 0 ? 'win' : 'lose', 1100);
    await Promise.all(lost); this.tell();
  }

  private async his() {
    if (this.over()) return;
    const { scope } = this.ctx, round = this.round;
    this.mine.value = false; this.phase.value = 'busy'; this.note.value = tr(`${this.name} is thinking…`, `${this.name} está pensando…`);
    if (this.foe.level > 1 && legalMoves(this.b, -1).length > 1) this.host.play('think');
    const m = await ponderIn(scope, ponder(this.b, -1, this.foe.level, this.rng), 700);
    if (round !== this.round || !m) return;
    const a = this.board.at(m.path[0]); this.host.actor.settle(); this.host.point(a.x, a.z, 240); await scope.wait(240);
    await this.play(m, false); this.host.relax();
    this.mineNow();
  }
  /** Ends the game when somebody can't move, or nothing happens any more. */
  private over() {
    const me = legalMoves(this.b, 1).length, him = legalMoves(this.b, -1).length, turn = this.mine.peek() && this.phase.peek() !== 'play';
    const lines = (): [string, string][] => [[tr('Your pieces', 'Tus piezas'), `${count(this.b, 1)}`], [tr(`${this.name}'s pieces`, `Piezas de ${this.name}`), `${count(this.b, -1)}`]];
    if (!him && count(this.b, -1) === 0) { void this.finish(true, tr('You win!', '¡Ganaste!'), tr('You took every single piece.', 'Capturaste todas las piezas.'), lines()); return true; }
    if (!me && count(this.b, 1) === 0) { void this.finish(false, tr(`${this.name} wins`, `Gana ${this.name}`), tr('All your pieces are gone.', 'Ya no te quedan piezas.'), lines()); return true; }
    if (this.quiet >= QUIET || [...this.seen.values()].some(n => n >= 3)) { void this.finish(null, tr('A draw', 'Empate'), tr('The kings only go round and round.', 'Las damas solo dan vueltas.'), lines()); return true; }
    if (turn && !me) { void this.finish(false, tr(`${this.name} wins`, `Gana ${this.name}`), tr('None of your pieces can move.', 'Ninguna de tus piezas se puede mover.'), lines()); return true; }
    if (!turn && !him) { void this.finish(true, tr('You win!', '¡Ganaste!'), tr(`${this.name} can't move any more.`, `${this.name} ya no puede mover.`), lines()); return true; }
    return false;
  }

  help() {
    this.phase.value = 'busy';
    this.ctx.scope.run(async () => {
      const m = await ponderIn(this.ctx.scope, ponder(this.b, 1, 3, this.rng), 250);
      this.phase.value = 'play'; if (!m) return;
      this.from = -1; this.open1 = []; this.board.unmark('from', 'go', 'take'); this.board.mark('hint', [m.path[0], m.path[m.path.length - 1]]); sfx('pop');
      this.note.value = m.caps.length ? tr('This jump looks best.', 'Este salto parece el mejor.') : tr('This move looks best.', 'Esta jugada parece la mejor.');
    });
  }
  undo() {
    const s = this.past.pop(); if (!s) return;
    this.phase.value = 'busy'; this.b = s.b; this.quiet = s.quiet; this.board.unmark();
    this.ctx.scope.run(async () => { await this.sync(this.b, 360, 0); this.mineNow(); });
  }
  get test() { return { b: this.b, moves: this.moves }; }
}

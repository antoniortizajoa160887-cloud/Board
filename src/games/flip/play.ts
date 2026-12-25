/** Flip: discs with a white and a black side. */
import * as THREE from 'three';
import { sfx } from '../../engine/audio';
import { easeBounce, easeInOut } from '../../engine/clock';
import { fly, type BoardLook } from '../../kit/board8';
import { BoardDuel, ponderIn, type Piece } from '../../kit/boardgame';
import { foes } from '../../kit/duel';
import { fan, gold, paint } from '../../kit/paint';
import { goldMetal, lacquer } from '../../kit/shapes';
import { shared } from '../../engine/stage';
import { tr } from '../../lang';
import { discs, flips, isOver, newBoard, PASS, places, ponder, put, type Board, type Side } from '../../rules/flip';
import type { Ctx } from '../registry';

const R = 0.16, H = 0.056;
const FOES = foes([60, 120, 240],
  ['Grabs as many discs as she can', 'Agarra todos los discos que puede'],
  ['Knows that corners matter', 'Sabe que las esquinas importan'],
  ['Counts the last ten moves exactly', 'Calcula exactas las últimas diez jugadas']);

/** The face of a disc: mother of pearl or black lacquer with a gold star. */
const FACES = new Map<boolean, THREE.Material>();
function faceOf(white: boolean) {
  let m = FACES.get(white);
  if (!m) FACES.set(white, m = shared(new THREE.MeshStandardMaterial({ roughness: white ? 0.3 : 0.22, metalness: 0.05, map: shared(paint(192, 192, (g, w) => {
    const c = w / 2, q = g.createRadialGradient(c * 0.8, c * 0.7, 0, c, c, c);
    for (const [k, col] of white ? [[0, '#ffffff'], [0.55, '#f1efe4'], [1, '#cfd3cf']] as const : [[0, '#3d3a52'], [0.5, '#1b1926'], [1, '#0c0a12']] as const) q.addColorStop(k, col);
    g.fillStyle = q; g.fillRect(0, 0, w, w); g.translate(c, c);
    g.strokeStyle = white ? '#c99a45' : '#d9a552'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, c * 0.76, 0, 7); g.stroke();
    g.fillStyle = white ? '#c8923a' : '#e2b05c';
    for (const [n, r, off] of [[8, 0.3, 1], [8, 0.52, 0]]) { g.globalAlpha = off ? 0.55 : 1; for (let i = 0; i < n; i += off ? 1 : 2) { g.save(); g.rotate((i / n) * Math.PI * 2 + (off ? Math.PI / 8 : 0)); g.beginPath(); g.moveTo(0, -c * r); g.lineTo(c * 0.085, -c * 0.08); g.lineTo(0, 0); g.lineTo(-c * 0.085, -c * 0.08); g.closePath(); g.fill(); g.restore(); } }
  }, { mip: true })) })));
  return m;
}

let half: THREE.BufferGeometry | null = null, ring: THREE.BufferGeometry, face: THREE.BufferGeometry;
/** White on one side, black on the other, a gold band between them. */
class Coin extends THREE.Group implements Piece {
  cell = -1;
  readonly turnIt = new THREE.Group();
  constructor(public code: number) {
    super();
    if (!half) {
      const h = H / 2; half = new THREE.LatheGeometry([[R, 0], [R, h * 0.35], [R - 0.008, h * 0.82], [R - 0.022, h], [0.0001, h]].map(([x, y]) => new THREE.Vector2(x, y)), 44);
      ring = new THREE.TorusGeometry(R - 0.001, 0.0095, 8, 44); ring.rotateX(Math.PI / 2);
      face = new THREE.CircleGeometry(R - 0.02, 40); face.rotateX(-Math.PI / 2); face.translate(0, h * 1.06, 0);
      half.userData.shared = ring.userData.shared = face.userData.shared = true;
    }
    const up = new THREE.Mesh(half, lacquer('#eef0ea', 0.24)), down = new THREE.Mesh(half, lacquer('#15121c', 0.2)), r = new THREE.Mesh(ring, goldMetal());
    up.add(new THREE.Mesh(face, faceOf(true))); down.add(new THREE.Mesh(face, faceOf(false))); for (const m of [up, down]) m.children[0].receiveShadow = true;
    down.rotation.x = Math.PI; for (const m of [up, down]) m.castShadow = m.receiveShadow = true;
    this.turnIt.add(up, down, r); this.turnIt.position.y = H / 2 + 0.002; this.add(this.turnIt); this.show(code);
  }
  show(code: number) { this.code = code; this.turnIt.quaternion.setFromAxisAngle(X, code > 0 ? 0 : Math.PI); }
}
const X = new THREE.Vector3(1, 0, 0);

export class Flip extends BoardDuel {
  private b: Board = newBoard();
  private past: Board[] = [];
  private first: Side = -1;

  constructor(ctx: Ctx) { super(ctx, 'flip', FOES); }
  protected look(): BoardLook {
    return {
      dark: '#4d2350', light: '#5a2a5c', line: '#d9a552', frame: ['#4a2140', '#220c20'],
      // Deco fans in the four corners and the four little points of the middle.
      extra: (g, c, x0) => {
        const n = 8 * c;
        g.save(); g.beginPath(); g.rect(x0, x0, n, n); g.clip(); g.strokeStyle = gold(g, 0, 0, n, n); g.lineWidth = 3; g.globalAlpha = 0.42;
        for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) fan(g, x0 + i * n, x0 + j * n, c * 0.3, c * 1.9, 0, Math.PI * 2, 32);
        g.restore(); g.fillStyle = '#f0c46c'; for (const i of [2, 6]) for (const j of [2, 6]) { g.beginPath(); g.arc(x0 + i * c, x0 + j * c, 9, 0, 7); g.fill(); }
      },
    };
  }
  protected make(code: number) { return new Coin(code); }
  protected can() { return false; }
  protected drop() { return false; }

  protected resume() {
    const s = this.saved(); if (!s) return false;
    try { const b = JSON.parse(s) as Board; if (b.length !== 64) return false; this.b = b; } catch { return false; }
    this.ctx.scope.run(async () => { await this.lay(this.b); await this.turn(1); });
    return true;
  }
  protected async begin() {
    this.b = newBoard(); this.past = []; this.first = -this.first as Side; this.board.unmark();
    await this.lay(this.b); await this.turn(this.first);
  }
  private tell() { this.count.value = [discs(this.b, 1), discs(this.b, -1)]; }
  /** Makes the board look like `b`: discs come, go or turn over. */
  private async lay(b: Board) {
    const { scope } = this.ctx, jobs: Promise<unknown>[] = []; let n = 0;
    for (let c = 0; c < 64; c++) {
      const m = this.board.men.get(c) as Coin | undefined;
      if (m && !b[c]) { this.board.lift(c); jobs.push(scope.tween(260, k => m.scale.setScalar(1 - k), easeInOut, n++ * 8).then(() => m.removeFromParent())); }
      else if (m && m.code !== b[c]) jobs.push(this.flip(m, b[c], n++ * 12, new THREE.Vector3(1, 0, 0)));
      else if (!m && b[c]) jobs.push(this.set(c, b[c] as Side, n++ * 90));
    }
    await Promise.all(jobs); this.tell();
  }
  /** A new disc comes down on a square. */
  private async set(cell: number, side: Side, delay = 0) {
    const m = new Coin(side), to = this.board.at(cell).clone(); this.board.put(m, cell); m.position.set(to.x + side * 0.25, 0.95, to.z + side * 0.9); m.visible = false;
    await this.ctx.scope.wait(delay); m.visible = true;
    await fly(this.ctx.scope, m, to, 300, 0.12); sfx('disc', { rate: 0.95 + this.rng() * 0.1 });
  }
  private async flip(m: Coin, side: number, delay: number, way: THREE.Vector3) {
    const { scope } = this.ctx, y = this.board.high, axis = new THREE.Vector3(way.z, 0, -way.x).normalize(), a = m.turnIt.quaternion.clone(), q = new THREE.Quaternion(); let half = false;
    await scope.tween(400, k => {
      m.position.y = y + Math.sin(k * Math.PI) * 0.34; m.turnIt.quaternion.copy(q.setFromAxisAngle(axis, k * Math.PI).multiply(a));
      if (!half && k > 0.55) { half = true; sfx('tick', { vol: 0.5, rate: 0.9 + this.rng() * 0.25 }); }
    }, easeInOut, delay);
    m.show(side); m.position.y = y;
  }

  /** The next move belongs to this side, if it has one. */
  private async turn(side: Side): Promise<void> {
    this.tell();
    const round = this.round, mine = side === 1, { scope } = this.ctx;
    if (isOver(this.b)) return this.count1();
    this.mine.value = mine;
    if (!places(this.b, side).length) {
      this.cry(mine ? tr('No place for you', 'No tienes lugar') : tr(`${this.name} must pass`, `${this.name} pasa`), 'push', 1300); sfx('no'); await scope.wait(1300);
      return this.turn(-side as Side);
    }
    if (mine) {
      this.save(JSON.stringify(this.b)); this.canUndo.value = this.past.length > 0;
      this.board.mark('go', places(this.b, 1)); this.note.value = tr('Your turn: tap a gold dot.', 'Tu turno: toca un punto dorado.'); this.phase.value = 'play';
      return;
    }
    this.phase.value = 'busy'; this.note.value = tr(`${this.name} is thinking…`, `${this.name} está pensando…`);
    if (this.foe.level > 1) this.host.play('think');
    const m = await ponderIn(scope, ponder(this.b, -1, this.foe.level, this.rng), 750);
    if (round !== this.round) return;
    this.host.actor.settle();
    if (m !== PASS) { const a = this.board.at(m); this.host.point(a.x, a.z, 300); await scope.wait(180); await this.play(m, -1); this.host.relax(); }
    return this.turn(1);
  }
  protected pick(cell: number) {
    if (!flips(this.b, 1, cell).length) { if (!this.b[cell]) { sfx('no'); this.note.value = tr('There you would not trap any disc.', 'Ahí no atrapas ningún disco.'); } return; }
    this.phase.value = 'busy'; this.past.push(this.b); this.canUndo.value = false; this.note.value = '';
    this.ctx.scope.run(async () => { await this.play(cell, 1); await this.turn(-1); });
  }
  private async play(cell: number, side: Side) {
    const { fx, stage } = this.ctx, list = flips(this.b, side, cell), a = this.board.at(cell).clone(), jobs: Promise<unknown>[] = [];
    this.board.unmark(); this.board.mark('last', [cell]);
    await this.set(cell, side);
    for (const c of list) { const w = this.board.at(c).clone().sub(a), far = Math.max(Math.abs(w.x), Math.abs(w.z)) / this.board.cell; jobs.push(this.flip(this.board.men.get(c) as Coin, side, (far - 1) * 95, w)); }
    this.b = put(this.b, side, cell);
    if (list.length >= 7) this.cry(tr(`${list.length} at once!`, `¡${list.length} de una vez!`), side > 0 ? 'win' : 'lose', 1200);
    if ([0, 7, 56, 63].includes(cell)) { fx.stars(stage.project(a), 8); sfx('star', { vol: 0.7 }); if (side < 0) this.host.play('cheer', { times: 1 }); }
    await Promise.all(jobs); this.tell();
  }
  /** Everybody's discs jump one after the other while they are counted. */
  private async count1() {
    const { scope } = this.ctx, me = discs(this.b, 1), him = discs(this.b, -1); this.phase.value = 'busy'; this.board.unmark(); this.note.value = tr('Nobody can go on. Counting…', 'Nadie puede seguir. Contando…');
    for (const side of [1, -1]) {
      let n = 0;
      await Promise.all([...this.board.men.values()].filter(m => (m as Coin).code === side).sort((a, b) => a.cell - b.cell).map((m, i) => scope.tween(300, k => { m.position.y = this.board.high + Math.sin(k * Math.PI) * 0.22; }, easeBounce, i * 26).then(() => { n++; if (n % 3 === 1) sfx('tick', { vol: 0.35, rate: 1 + n / 60 }); this.count.value = side === 1 ? [n, 0] : [me, n]; })));
    }
    const lines: [string, string][] = [[tr('Your white discs', 'Tus discos blancos'), `${me}`], [tr(`${this.name}'s black discs`, `Discos negros de ${this.name}`), `${him}`]];
    if (me > him) await this.finish(true, tr('You win!', '¡Ganaste!'), tr('More white than black on the board.', 'Hay más blancos que negros en el tablero.'), lines, me);
    else if (me < him) await this.finish(false, tr(`${this.name} wins`, `Gana ${this.name}`), tr('More black than white on the board.', 'Hay más negros que blancos en el tablero.'), lines);
    else await this.finish(null, tr('A draw', 'Empate'), tr('Exactly half and half.', 'Justo mitad y mitad.'), lines);
  }
  help() {
    this.phase.value = 'busy';
    this.ctx.scope.run(async () => {
      const m = await ponderIn(this.ctx.scope, ponder(this.b, 1, 3, this.rng), 250); this.phase.value = 'play';
      this.board.mark('hint', [m]); sfx('pop'); const n = flips(this.b, 1, m).length;
      this.note.value = tr(`Best here: it turns ${n} ${n === 1 ? 'disc' : 'discs'}.`, `Lo mejor es aquí: voltea ${n} ${n === 1 ? 'disco' : 'discos'}.`);
    });
  }
  undo() {
    const b = this.past.pop(); if (!b) return;
    this.phase.value = 'busy'; this.b = b; this.board.unmark();
    this.ctx.scope.run(async () => { await this.lay(b); await this.turn(1); });
  }
  get test() { return { b: this.b, pick: (c: number) => this.pick(c) }; }
}

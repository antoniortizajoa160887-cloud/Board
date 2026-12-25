/** Chess on a marble board. */
import { signal } from '@preact/signals';
import { sfx } from '../../engine/audio';
import { announce } from '../../kit/voice';
import { easeBounce, easeInOut, easeSpring } from '../../engine/clock';
import { fly, type BoardLook } from '../../kit/board8';
import { BoardDuel, ponderIn, type Piece } from '../../kit/boardgame';
import { foes } from '../../kit/duel';
import { tr } from '../../lang';
import { BISHOP, CASTLE, Chess as Game, fromOf, kindOf, KING, KNIGHT, PASSING, PAWN, promoOf, QUEEN, ROOK, toOf, type Move, type Side } from '../../rules/chess';
import { ponder, think } from '../../rules/chessbot';
import { pref, setPref } from '../../state/save';
import type { Ctx } from '../registry';
import { Figure } from './pieces';

export type Want = 'white' | 'black' | 'turn';
export const POINTS = [0, 1, 3, 3, 5, 9, 0];
const FOES = foes([100, 200, 400],
  ['Forgets to look twice', 'Olvida mirar dos veces'],
  ['Sees every simple threat', 'Ve cada amenaza sencilla'],
  ['Plans many moves ahead', 'Planea muchas jugadas']);
/** A piece's name with its article. */
export const nameOfPiece = (kind: number) => ({ [PAWN]: tr('pawn', 'peón'), [KNIGHT]: tr('knight', 'caballo'), [BISHOP]: tr('bishop', 'alfil'), [ROOK]: tr('rook', 'torre'), [QUEEN]: tr('queen', 'dama'), [KING]: tr('king', 'rey') })[kind]!;
const the = (kind: number) => tr('the ', kind === ROOK || kind === QUEEN ? 'la ' : 'el ') + nameOfPiece(kind);

export class Chess extends BoardDuel {
  /** Which side the player wants, for the next game. */
  readonly want = signal<Want>(pref<Want>('chess.want', 'turn'));
  /** The choices for a pawn that has reached the other side. */
  readonly choice = signal<Move[] | null>(null);
  /** The player's side: 1 = white. */
  readonly me = signal<Side>(1);
  private c = new Game();
  private moves: Move[] = [];
  private from = -1;
  private held = false;
  private turnWhite = true;

  constructor(ctx: Ctx) { super(ctx, 'chess', FOES); }
  protected look(): BoardLook { return { dark: '#34406b', light: '#b3a596', line: 'rgba(226,176,92,.75)', frame: ['#2f2a4a', '#14122a'], names: true, marble: true }; }
  protected make(code: number) { return new Figure(code); }
  protected recode(p: Piece, code: number) { (p as Figure).shape(code); return true; }

  private sit(me: Side) {
    this.me.value = this.own = me; const { board } = this;
    if (board.turned !== me < 0) { board.turn(me < 0); for (const [c, m] of board.men) { const to = board.at(c).clone(); this.ctx.scope.run(() => fly(this.ctx.scope, m, to, 500, 0.3)); } }
  }
  protected resume() {
    const s = this.saved(); if (!s) return false;
    try { const o = JSON.parse(s) as { m: Move[]; me: Side }, c = new Game(); for (const m of o.m) { if (!c.moves().includes(m)) return false; c.play(m); } this.c = c; this.sit(o.me); } catch { return false; }
    this.ctx.scope.run(async () => { await this.sync(this.c.b, 460, 8); await this.next(true); });
    return true;
  }
  protected async begin() {
    const want = this.want.peek(); setPref('chess.want', want);
    const me: Side = want === 'white' || (want === 'turn' && this.turnWhite) ? 1 : -1; this.turnWhite = me < 0;
    this.choice.value = null; this.c = new Game(); this.from = -1; this.board.unmark(); this.tell(); this.upright();
    const turned = this.board.turned !== me < 0; this.sit(me); if (turned && this.board.men.size) await this.ctx.scope.wait(520);
    await this.sync(this.c.b, 520, 30); await this.next(true);
  }
  /** Stands a fallen king up again. */
  private upright() { for (const m of [...this.board.men.values(), ...this.out[0], ...this.out[1]]) m.rotation.set(0, 0, 0); }
  /** Points of the pieces each side has taken. */
  private tell() {
    const c = new Game(); let mine = 0, his = 0;
    for (const m of this.c.list) { c.play(m); const t = c.took; if (t) { if (Math.sign(t) === this.me.peek()) his += POINTS[Math.abs(t)]; else mine += POINTS[Math.abs(t)]; } }
    this.count.value = [mine, his];
  }

  /** Whose move is it now, and is the game over? */
  private async next(quiet = false) {
    const { c, board } = this, me = this.me.peek(), mine = c.side === me; this.tell();
    if (await this.over()) return;
    if (c.check) { announce('a/check'); board.mark('check', [c.kingOf(c.side)]); sfx('bell', { vol: 0.7, rate: mine ? 0.8 : 1.1 }); this.cry(tr('Check!', '¡Jaque!'), mine ? 'lose' : 'win', 1000); }
    this.mine.value = mine;
    if (!mine) return this.his();
    this.moves = c.moves(); this.from = -1; this.save(JSON.stringify({ m: c.list, me })); this.canUndo.value = c.n >= (me > 0 ? 2 : 3);
    if (c.check) this.note.value = tr('Your king is in check. Save him!', 'Tu rey está en jaque. ¡Sálvalo!');
    else if (quiet || !this.note.peek()) this.note.value = me > 0 ? tr('Your turn: you play white.', 'Tu turno: juegas con blancas.') : tr('Your turn: you play black.', 'Tu turno: juegas con negras.');
    this.phase.value = 'play';
  }

  protected can(cell: number) { return !this.choice.peek() && this.c.b[cell] * this.me.peek() > 0 && this.moves.some(m => fromOf(m) === cell); }
  protected pick(cell: number) {
    if (this.choice.peek()) return;
    const { board, c } = this, own = c.b[cell] * this.me.peek() > 0;
    if (!own) { if (this.from >= 0) this.go(cell, false); return; }
    if (!this.can(cell)) {
      sfx('no'); this.shiver(board.men.get(cell)!);
      this.note.value = c.check ? tr("That piece can't save your king.", 'Esa pieza no puede salvar a tu rey.') : c.wild([]).some(m => fromOf(m) === cell) ? tr('It must stay: it protects your king.', 'Debe quedarse: protege a tu rey.') : tr('That piece is blocked.', 'Esa pieza está bloqueada.');
      return;
    }
    if (this.from === cell) return;
    sfx('pick'); this.from = cell; const list = this.moves.filter(m => fromOf(m) === cell), takes = (m: Move) => c.b[toOf(m)] !== 0 || kindOf(m) === PASSING;
    board.unmark('hint'); board.mark('from', [cell]); board.mark('go', list.filter(m => !takes(m)).map(toOf)); board.mark('take', list.filter(takes).map(toOf));
  }
  protected drop(from: number, to: number) { return to >= 0 && to !== from && this.go(to, true); }
  private go(to: number, held: boolean) {
    const list = this.moves.filter(m => fromOf(m) === this.from && toOf(m) === to);
    if (!list.length) { if (!held) { this.from = -1; this.board.unmark('from', 'go', 'take'); } return false; }
    if (list.length > 1) { this.held = held; this.choice.value = list; this.note.value = tr('What shall your pawn become?', '¿En qué se convierte tu peón?'); sfx('star'); return true; }
    this.move(list[0], held); return true;
  }
  /** The player has picked the new piece for the pawn. */
  become(m: Move) { this.choice.value = null; this.move(m, this.held); }
  private move(m: Move, held: boolean) {
    this.phase.value = 'busy'; this.canUndo.value = false; this.note.value = '';
    this.ctx.scope.run(async () => { await this.show(m, held); await this.next(); });
  }

  /** Plays a move on the board, with everything that belongs to it. */
  private async show(m: Move, held: boolean) {
    const { board, ctx, c } = this, { scope, fx, stage } = ctx, from = fromOf(m), to = toOf(m), kind = kindOf(m), side = c.side, hit = kind === PASSING ? to + 8 * side : to, lost: Promise<unknown>[] = [];
    const q = board.men.has(hit) && c.b[hit] ? board.lift(hit) as Figure : null, p = board.shift(from, to) as Figure, knight = Math.abs(p.code) === KNIGHT;
    c.play(m); board.unmark(); board.mark('last', [from, to]);
    const step = fly(scope, p, board.at(to), held ? 130 : knight ? 420 : 340, held ? 0 : knight ? 0.5 : q ? 0.24 : 0.1, easeInOut);
    if (q) lost.push((async () => { await scope.wait(held ? 40 : 230); sfx('take', { vol: 0.8 }); fx.sparks(stage.project(q.position), q.code > 0 ? '#fff1cf' : '#c9b8ff', 12); await this.takeOff(q); })());
    await step; sfx('wood', { vol: 0.8, rate: knight ? 1.1 : 0.95 + this.rng() * 0.1 });
    if (kind === CASTLE) { const a = to > from ? to + 1 : to - 2, z = (from + to) >> 1; await fly(scope, board.shift(a, z), board.at(z), 380, 0.55); sfx('wood', { vol: 0.8 }); }
    if (promoOf(m)) {
      sfx('power', { vol: 0.8 }); const y = p.position.y;
      await scope.tween(260, k => { p.rotation.y = k * Math.PI * 2; p.scale.set(1 - 0.4 * k, 1 - 0.7 * k, 1 - 0.4 * k); });
      p.shape(promoOf(m) * side); fx.stars(stage.project(p.position), 12); fx.ring(stage.project(p.position), '#ffe39a', 60);
      await scope.tween(520, k => { p.rotation.y = 0; p.scale.set(0.6 + 0.4 * k, 0.3 + 0.7 * k, 0.6 + 0.4 * k); p.position.y = y; }, easeSpring);
    }
    await Promise.all(lost);
  }

  private async his() {
    const { c, board, name } = this, { scope } = this.ctx, round = this.round;
    this.phase.value = 'busy'; this.note.value = tr(`${name} is thinking…`, `${name} está pensando…`);
    if (this.foe.level > 1) this.host.play('think');
    const m = await ponderIn(scope, ponder(c, this.foe.level, this.rng), 800);
    if (round !== this.round || !m) return;
    const a = board.at(fromOf(m)), k = Math.abs(c.b[fromOf(m)]), t = kindOf(m) === PASSING ? PAWN : Math.abs(c.b[toOf(m)]);
    this.host.actor.settle(); this.host.point(a.x, a.z, 260); await scope.wait(260);
    await this.show(m, false); this.host.relax();
    if (t >= ROOK) this.host.play('cheer', { times: 1 });
    this.note.value = kindOf(m) === CASTLE ? tr(`${name} castles: the king is safe now.`, `${name} enroca: su rey ya está a salvo.`)
      : promoOf(m) ? tr(`${name}'s pawn becomes a ${nameOfPiece(promoOf(m))}!`, `¡El peón de ${name} ahora es ${nameOfPiece(promoOf(m))}!`)
      : t ? tr(`${name}'s ${nameOfPiece(k)} takes your ${nameOfPiece(t)}.`, `${the(k)[0].toUpperCase()}${the(k).slice(1)} de ${name} toma tu ${nameOfPiece(t)}.`)
      : tr(`${name} moves ${the(k)}. Your turn!`, `${name} mueve ${the(k)}. ¡Te toca!`);
    await this.next();
  }

  private async over(): Promise<boolean> {
    const { c, board, name } = this, end = c.end(); if (!end) return false;
    const { scope, stage, fx } = this.ctx, won = end === 'mate' ? c.side !== this.me.peek() : null, [mine, his] = this.count.peek();
    const lines: [string, string][] = [[tr('Moves', 'Jugadas'), `${Math.ceil(c.n / 2)}`], [tr('Points you took', 'Puntos que tomaste'), `${mine}`], [tr(`Points ${name} took`, `Puntos que tomó ${name}`), `${his}`]];
    this.phase.value = 'busy'; this.save('');
    if (end === 'mate') {
      // The beaten king falls over.
      const cell = c.kingOf(c.side), k = board.men.get(cell)!; board.mark('check', [cell]); sfx('bell', { rate: 0.7 }); announce('a/mate'); await scope.wait(420);
      const side = k.position.x > 0 ? -1 : 1, y = k.position.y; sfx('sink', { vol: 0.5 });
      await scope.tween(760, t => { k.rotation.z = side * -1.45 * t; k.position.y = y + 0.13 * t; }, easeBounce); fx.ring(stage.project(k.position), won ? '#ffe39a' : '#ff8f7a', 70);
      if (won) { this.ctx.feat('chess'); if (this.against === 'pip') this.ctx.feat('chesshard'); }
    }
    const why = { mate: won ? tr(`${name}'s king has nowhere to go.`, `El rey de ${name} no tiene salida.`) : tr('Your king has nowhere to go.', 'Tu rey no tiene salida.'), stuck: tr('No move is left, but the king is not in check.', 'No queda jugada, pero el rey no está en jaque.'), quiet: tr('Fifty moves without a pawn move or a capture.', 'Cincuenta jugadas sin mover peón ni tomar.'), three: tr('The same position came three times.', 'La misma posición salió tres veces.'), bare: tr('Too few pieces are left to win.', 'Quedan muy pocas piezas para ganar.') }[end];
    await this.finish(won, won === null ? (end === 'stuck' ? tr('Stalemate', 'Ahogado') : tr('A draw', 'Empate')) : tr('Checkmate!', '¡Jaque mate!'), why, lines);
    return true;
  }

  help() {
    this.phase.value = 'busy'; const c = this.c;
    this.ctx.scope.run(async () => {
      const t = await ponderIn(this.ctx.scope, think(c, { depth: 8, ms: 900 }), 250); this.phase.value = 'play'; if (!t || c !== this.c) return;
      const m = t.move, k = Math.abs(c.b[fromOf(m)]), took = Math.abs(c.b[toOf(m)]); this.from = -1; this.board.unmark('from', 'go', 'take'); this.board.mark('hint', [fromOf(m), toOf(m)]); sfx('pop');
      this.note.value = kindOf(m) === CASTLE ? tr('Castle: bring your king to safety.', 'Enroca: pon a tu rey a salvo.') : t.value > 29000 ? tr('This leads to checkmate!', '¡Esto lleva al jaque mate!') : took ? tr(`Take the ${nameOfPiece(took)} with ${the(k)}.`, `Toma ${the(took)} con ${the(k)}.`) : tr(`Try ${the(k)} here.`, `Prueba ${the(k)} aquí.`);
    });
  }
  undo() {
    if (this.c.n < 2) return;
    this.phase.value = 'busy'; this.choice.value = null; this.c.back(); this.c.back(); this.board.unmark(); this.note.value = '';
    this.upright();
    this.ctx.scope.run(async () => { await this.sync(this.c.b, 380, 0); await this.next(true); });
  }
  get test() { return { c: this.c, moves: this.moves, b: this.c.b, pick: (n: number) => this.pick(n), play: (m: Move) => { this.board.unmark(); this.move(m, false); } }; }
}

/** Sea Fleet: a battle case on the deck. Our ships float in one half, the other half is the radar. */
import { signal } from '@preact/signals';
import * as THREE from 'three';
import { all, warm } from '../../engine/assets';
import { sfx } from '../../engine/audio';
import { announce } from '../../kit/voice';
import { Duel, foes } from '../../kit/duel';
import { halfRound } from '../../kit/shapes';
import { feltOf, printEdge, Table } from '../../kit/table';
import type { Label } from '../../engine/labels';
import { tr } from '../../lang';
import { buzz } from '../../platform';
import { afloat, aimAt, CARRIER, fire, heat, isSunk, lost, N, nearest, newSea, open, placeFleet, reach, SHIPS, sonar, SPECIALS, squares, torpedo, wish, type Boat, type Sea, type Shot, type Special } from '../../rules/fleet';
import { pref, setPref } from '../../state/save';
import type { Ctx } from '../registry';
import { Show } from './show';

const FOES = foes([70, 140, 280],
  ['Fires where the water sparkles', 'Dispara donde brilla el agua'],
  ['Follows every hit he makes', 'Sigue cada golpe que acierta'],
  ['Counts every place a ship could hide', 'Cuenta cada lugar donde cabe un barco']);
export type Mode = 'classic' | 'salvo';
export const placeName = (i: number) => 'ABCDEFGHIJ'[Math.floor(i / N)] + ((i % N) + 1);
const SHIP_NAMES = [['flagship', 'buque insignia'], ['battleship', 'acorazado'], ['submarine', 'submarino'], ['destroyer', 'destructor'], ['patrol boat', 'patrullero']] as const;
const shipName = (k: number) => tr(SHIP_NAMES[k][0], SHIP_NAMES[k][1]);
interface Kept { o: Boat[]; t: Boat[]; om: Sea['marks']; tm: Sea['marks']; oe: Sea['echoes']; te: Sea['echoes']; my: Special[]; his: Special[]; mode: Mode; n: [number, number, number]; first: boolean; x: boolean }

export class Fleet extends Duel {
  readonly step = signal<'setup' | 'battle'>('setup');
  readonly mode = signal<Mode>(pref<string>('fleet.mode', 'classic') as Mode);
  readonly extra = signal(pref<number>('fleet.special', 1) === 1);
  /** The special shot that is picked now, and those that can still be used. */
  readonly special = signal<Special | null>(null);
  readonly own = signal<Special[]>([]);
  readonly gone = signal<boolean[]>(SHIPS.map(() => false));
  /** Balls left in this turn, for games with a shot for every ship. */
  readonly balls = signal(1);
  private playing: Mode = 'classic';
  get salvo() { return this.playing === 'salvo'; }
  /** This battle is played with special shots. */
  extras = true;
  private ours!: Sea;
  private theirs!: Sea;
  private mySpecials: Special[] = [];
  private hisSpecials: Special[] = [];
  private shots = 0; private hits = 0; private turns = 0;
  private first = false;
  private show!: Show;
  private wide = false;
  private cursor = 44;
  /** What the sonar has counted: the middle of the field and its number. */
  private readonly tags = new Map<number, Label>();

  constructor(ctx: Ctx) { super(ctx, 'fleet', FOES); }

  // ---- the table ----
  private isWide() { const { width, height } = this.ctx.stage; return width > height * 1.1; }
  /** There is room for both halves and the friend at once. */
  private get tall() { const { safe } = this.ctx.stage; return this.wide || safe.h > safe.w * 1.42; }
  private place() {
    this.wide = this.isWide(); const { sea, radar } = this.show;
    if (this.wide) {
      sea.sit({ x: -2.0, y: 0.2, z: 2.1, cell: 0.32, up: 0 }); radar.sit({ x: 2.05, y: 0.24, z: 1.7, cell: 0.32, up: 38 });
      this.seat = { x: -0.35, z: -2.3, turn: 4, size: 3.5, sink: 0.85, lean: 10, bubble: [-1.25, 2.35] };
    } else {
      sea.sit({ x: 0, y: 0.2, z: 2.62, cell: 0.272, up: 0 }); radar.sit({ x: 0, y: 0.3, z: -0.68, cell: 0.335, up: 72 });
      this.seat = { z: -2.85, size: 3.1, sink: -2.08, lean: 0, bubble: [1.05, 4.95] };
    }
  }
  private look(ms = 0) {
    const { sea, radar } = this.show, { stage } = this.ctx, setup = this.step.peek() === 'setup', head: [number, number, number] = [0, 4.98, -2.8];
    const corners = (h: typeof sea, rows: number[]) => rows.flatMap(z => [h.corner(-1, z), h.corner(1, z)]);
    if (this.wide) { stage.view({ pitch: 44, fov: 30, align: 0.1, pad: 0.012, see: [...corners(sea, [-1, 1]), ...corners(radar, [-1, 1]), [-0.35, 2.55, -2.2]] }, ms); return; }
    if (setup) { stage.view({ pitch: this.tall ? 50 : 62, fov: 30, align: 0.15, pad: 0.012, see: [...corners(sea, [-1, 1]), ...(this.tall ? corners(radar, [-1]) : [])] }, ms); return; }
    if (this.tall) { stage.view({ pitch: 28, fov: 30, align: 0.3, pad: 0.01, see: [...corners(sea, [-1, 1]), ...corners(radar, [-1, 1]), head] }, ms); return; }
    if (this.mine.peek()) stage.view({ pitch: 22, fov: 30, align: 0, pad: 0.01, see: [...corners(radar, [-1, 1]), [0, 4.7, -2.8]] }, ms);
    else stage.view({ pitch: 48, fov: 30, align: 0.2, pad: 0.01, see: [...corners(sea, [-1, 1]), ...corners(radar, [0.55])] }, ms);
  }

  async open() {
    const { ctx } = this, { scope, stage, root, input } = ctx, shape = halfRound(6.8, -1.5, 3.7);
    stage.keyFrom.set(2.2, 6, 6.4); this.show = new Show(ctx); this.place(); await all([this.friend()], ctx.loading);
    root.add(new Table({ shape, felt: feltOf('boards'), planks: ['#84583a', '#35190f'], rope: '#d8b67c', print: (g, at) => printEdge(g, at, shape, 0.13, 0.02) }));
    const front = new THREE.DirectionalLight('#fff1d8', 1.15); front.position.set(-2.4, 4, 9); root.add(front);
    stage.shadowBox(4.4, 0, 0.6); this.look();
    scope.onEnd(stage.onResize(() => { if (this.wide !== this.isWide()) { this.place(); for (const h of this.hosts.values()) h.sit(this.seat); this.retag(); } this.look(); }));
    this.hands(); this.keys(input);
    void warm('pip', 'ollie');
    if (!this.resume()) this.start();
  }

  // ---- fingers ----
  private get free() { return this.phase.peek() === 'play' && !this.sheet.peek(); }
  private hands() {
    const { input, stage, scope } = this.ctx, { sea, radar } = this.show;
    let ship = -1, from: Boat | null = null, grab = 0, want: Boat | null = null, moved = false, aiming = false;
    const off = new THREE.Vector3(), inSea = (x: number, y: number) => { const p = stage.onPlane(x, y, sea.position.y); return p && sea.worldToLocal(p.clone()); };
    input.raw(scope, {
      down: t => {
        if (!this.free) return;
        if (this.step.peek() === 'battle') { const i = radar.find(stage, t.x, t.y); aiming = i >= 0; if (aiming) this.aim(i); return; }
        const p = inSea(t.x, t.y); if (!p) return;
        // The closest ship within a finger's width.
        let near = 1.15; ship = -1;
        this.ours.boats.forEach((b, k) => squares(k, b).forEach((i, j) => { const q = sea.spot(i), d = Math.hypot(q.x - p.x, q.z - p.z); if (d < near) { near = d; ship = k; grab = j; } }));
        if (ship < 0) return;
        from = this.ours.boats[ship]; want = from; moved = false; const s = this.show.ships[ship]; off.copy(s.position).sub(p); this.show.held = ship; sfx('pick', { vol: 0.5 });
      },
      move: t => {
        if (this.step.peek() === 'battle') { if (aiming && this.free) { const i = radar.find(stage, t.x, t.y); if (i >= 0) this.aim(i); else radar.aim(null); } return; }
        if (ship < 0 || !from) return;
        if (!moved && Math.hypot(t.dx, t.dy) < 9) return;
        moved = true; const p = inSea(t.x, t.y); if (!p) return;
        const s = this.show.ships[ship], half = SHIPS[ship] / 2, x = p.x + off.x, z = p.z + off.z;
        s.position.set(x, 0.75, z);
        want = nearest(this.ours.boats, ship, { across: from.across, r: Math.round(z + N / 2 - (from.across ? 0.5 : half)), c: Math.round(x + N / 2 - (from.across ? half : 0.5)) });
        sea.aim(squares(ship, want), -1, 'gold');
      },
      up: t => {
        if (this.step.peek() === 'battle') { if (!aiming) return; aiming = false; const i = radar.find(stage, t.x, t.y); if (i >= 0 && this.free) this.pick(i); else radar.aim(null); return; }
        if (ship < 0 || !from || !want) return;
        const k = ship, b = from; ship = -1; from = null; sea.aim(null);
        if (!moved) want = nearest(this.ours.boats, k, b.across ? { across: false, r: b.r - grab, c: b.c + grab } : { across: true, r: b.r + grab, c: b.c - grab });
        this.put(k, want);
      },
      hover: p => { if (!this.free || this.step.peek() !== 'battle') return; const i = p ? radar.find(stage, p.x, p.y, 0) : -1; if (i >= 0) this.aim(i); else if (!aiming) radar.aim(null); },
    });
  }
  private put(k: number, b: Boat) {
    this.ours.boats[k] = b; sfx('turn', { vol: 0.4 });
    this.ctx.scope.run(async () => { await this.show.sail(k, b, 240, 0.25); if (this.show.held === k) this.show.held = -1; sfx('plop', { vol: 0.45 }); });
  }
  private keys(input: Ctx['input']) {
    input.key(this.ctx.scope, (key, down) => {
      if (!down || !this.free) return;
      const k = key.toLowerCase();
      if (this.step.peek() === 'setup') { if (k === 'enter' || k === ' ') { this.ready(); return true; } if (k === 'm') { this.mix(); return true; } return; }
      const move = { arrowleft: -1, arrowright: 1, arrowup: -N, arrowdown: N }[k];
      if (move) { const c = this.cursor + move; if (c >= 0 && c < N * N && (Math.abs(move) === N || Math.floor(c / N) === Math.floor(this.cursor / N))) this.aim(c); return true; }
      if (k === 'enter' || k === ' ') { this.pick(this.cursor); return true; }
      if (/^[1-3]$/.test(k)) { this.choose(SPECIALS[+k - 1]); return true; }
      if (k === 'h') { this.help(); return true; }
    });
  }

  // ---- before the battle ----
  protected begin() {
    this.playing = this.mode.peek(); this.first = !this.first; this.step.value = 'setup'; this.special.value = null; this.shots = this.hits = this.turns = 0;
    setPref('fleet.mode', this.playing); setPref('fleet.special', this.extra.peek() ? 1 : 0);
    this.ours = newSea(placeFleet(this.rng)); this.theirs = newSea(placeFleet(this.rng));
    this.extras = this.extra.peek(); this.mySpecials = this.extras ? [...SPECIALS] : []; this.hisSpecials = [...this.mySpecials];
    this.show.clear(); this.show.held = -1; this.dropTags(); this.show.radar.power = 0; this.tell(); this.look(500);
    this.note.value = tr('Drag a ship to move it. Tap it to turn it.', 'Arrastra un barco para moverlo. Tócalo para girarlo.');
    const round = this.round;
    this.ctx.scope.run(async () => { await this.show.launch(this.ours.boats); if (round === this.round) this.phase.value = 'play'; });
  }
  /** All ships find a new place. */
  mix() {
    if (!this.free || this.step.peek() !== 'setup') return;
    this.phase.value = 'busy'; sfx('waves', { vol: 0.35 }); this.ours = newSea(placeFleet(this.rng));
    this.ctx.scope.run(async () => { await Promise.all(this.ours.boats.map(async (b, k) => { await this.ctx.scope.wait(k * 60); await this.show.sail(k, b, 420, 0.9); })); if (this.step.peek() === 'setup') this.phase.value = 'play'; });
  }
  ready() {
    if (!this.free || this.step.peek() !== 'setup') return;
    const { scope } = this.ctx, round = this.round; this.phase.value = 'busy'; this.step.value = 'battle'; this.note.value = ''; this.mine.value = this.first; sfx('horn', { vol: 0.6 }); this.look(800);
    scope.run(async () => {
      void this.host.play('cheer'); await scope.wait(350); sfx('power', { vol: 0.6 }); await scope.tween(700, k => { this.show.radar.power = k; });
      if (round === this.round) this.turn(this.first);
    });
  }

  // ---- turns ----
  private get can() { return this.mySpecials.filter(k => !isSunk(this.ours, CARRIER[k])); }
  private tell() { this.count.value = [afloat(this.ours), afloat(this.theirs)]; this.gone.value = SHIPS.map((_, k) => isSunk(this.theirs, k)); this.own.value = this.can; }
  private turn(me: boolean) {
    this.mine.value = me; this.special.value = null; this.tell(); this.look(650);
    this.balls.value = this.salvo ? afloat(me ? this.ours : this.theirs) : 1;
    if (!me) { this.phase.value = 'busy'; this.note.value = tr(`${this.name} is aiming…`, `${this.name} está apuntando…`); this.ctx.scope.run(() => this.answer()); return; }
    this.turns++; this.keep(); this.phase.value = 'play';
    this.note.value = this.turns === 1 ? tr('Press on the screen, slide to a square and let go.', 'Presiona la pantalla, desliza a una casilla y suelta.') : tr('Your turn!', '¡Tu turno!');
  }
  private aim(i: number) {
    this.cursor = i; const k = this.special.peek(), ok = k || this.theirs.marks[i] === 0;
    this.show.radar.aim(k ? reach(k, i) : [i], k === 'torpedo' ? -1 : i, k ? 'aqua' : ok ? 'gold' : 'coral');
    this.note.value = k === 'torpedo' ? tr(`Row ${placeName(i)[0]}`, `Fila ${placeName(i)[0]}`) : placeName(i);
  }
  choose(k: Special) {
    if (!this.free || !this.mine.peek() || !this.can.includes(k)) return;
    this.special.value = this.special.peek() === k ? null : k; sfx('tap'); this.show.radar.aim(null);
    this.note.value = !this.special.peek() ? tr('Your turn!', '¡Tu turno!') : {
      sonar: tr('Counts the ship squares in a field of nine.', 'Cuenta las casillas con barco en un campo de nueve.'),
      torpedo: tr('Runs along a row from the left and hits the first ship.', 'Recorre una fila desde la izquierda y da al primer barco.'),
      barrage: tr('Five shots at once, in the shape of a plus.', 'Cinco disparos a la vez, en forma de cruz.'),
    }[k];
  }
  private pick(i: number) {
    if (!this.free || !this.mine.peek()) return;
    const k = this.special.peek();
    if (!k && this.theirs.marks[i] !== 0) { sfx('no', { vol: 0.5 }); this.note.value = this.theirs.marks[i] === 'dry' ? tr('No ship can be there.', 'Ahí no puede haber un barco.') : tr('You have fired there already.', 'Ya disparaste ahí.'); this.show.radar.aim(null); return; }
    this.phase.value = 'busy'; this.show.radar.aim(null); this.note.value = '';
    this.ctx.scope.run(() => (k ? this.mySpecial(k, i) : this.shoot(i)));
  }
  private async shoot(i: number) {
    const round = this.round, r = fire(this.theirs, i); this.shots++; if (r !== 'miss') this.hits++;
    await this.show.toRadar(this.ours, this.theirs, i, r); if (round !== this.round) return;
    this.tell(); this.cheer(r, i); this.fade();
    if (lost(this.theirs)) return this.over(true);
    const more = this.salvo ? --this.balls.value > 0 : r !== 'miss';
    if (!more) { await this.ctx.scope.wait(r === 'miss' ? 250 : 600); if (round === this.round) this.turn(false); return; }
    this.phase.value = 'play'; if (this.playing === 'classic') this.note.value = tr('Hit! Fire again.', '¡Tocado! Dispara otra vez.');
  }
  private cheer(r: Shot, i: number) {
    if (r !== 'sunk') { if (r === 'hit' && this.playing === 'classic') this.host.play('shrug'); return; }
    const k = this.theirs.boats.findIndex((b, j) => squares(j, b).includes(i));
    announce('a/sunk');
    this.cry(tr('Sunk!', '¡Hundido!'), 'win', 1300, tr(`The ${shipName(k)} goes down`, `Se hunde el ${shipName(k)}`)); this.host.play('shrug');
  }
  private async mySpecial(kind: Special, at: number) {
    const { scope } = this.ctx, { radar } = this.show, round = this.round, s = this.theirs;
    this.mySpecials = this.mySpecials.filter(k => k !== kind); this.special.value = null; this.tell();
    if (kind === 'sonar') {
      const n = sonar(s, at); await this.show.ping(radar, at); if (round !== this.round) return;
      this.show.dry(radar, s); if (n) this.tag(at, n);
      this.note.value = n ? tr(`${n} squares with a ship in this field.`, `${n} casillas con barco en este campo.`) : tr('Only water in this field.', 'Solo agua en este campo.');
      await scope.wait(900);
    } else if (kind === 'torpedo') {
      const t = torpedo(s, at), row = Math.floor(at / N); this.shots++; if (t.hit >= 0) this.hits++;
      await this.show.torpedo(radar, row, t.hit < 0 ? N : t.hit % N, i => { if (s.marks[i] === 'dry') radar.peg(i, 'dry'); }); if (round !== this.round) return;
      if (t.hit >= 0) { await this.show.toRadar(this.ours, s, t.hit, t.shot); this.cheer(t.shot, t.hit); } else this.note.value = tr('No ship in this row.', 'No hay barcos en esta fila.');
      await scope.wait(500);
    } else {
      const list = reach('barrage', at).filter(i => open(s, i)).map(i => [i, fire(s, i)] as const);
      this.shots += list.length; this.hits += list.filter(([, r]) => r !== 'miss').length;
      await Promise.all(list.map(([i, r], n) => this.show.toRadar(this.ours, s, i, r, n * 130))); if (round !== this.round) return;
      const down = list.find(([, r]) => r === 'sunk'); if (down) this.cheer('sunk', down[0]); await scope.wait(500);
    }
    if (round !== this.round) return;
    this.tell(); this.fade(); if (lost(s)) return this.over(true);
    this.turn(false);
  }

  /** The friend's turn. */
  private async answer() {
    const { scope } = this.ctx, { sea } = this.show, round = this.round, foe = this.foe, s = this.ours, from = () => new THREE.Vector3((Math.random() - 0.5) * 0.6, this.wide ? 1.7 : 4.4, this.wide ? -2.2 : -2), gone = () => round !== this.round;
    let first = true, left = this.balls.peek(); this.hisSpecials = this.hisSpecials.filter(k => !isSunk(this.theirs, CARRIER[k]));
    const w = wish(s, this.hisSpecials, foe.level, this.turns, this.rng);
    await scope.wait(620); if (gone()) return;
    if (w) {
      this.hisSpecials = this.hisSpecials.filter(k => k !== w.kind);
      if (w.kind === 'sonar') { sonar(s, w.at); this.host.speak(tr('Sonar! What do I hear?', '¡Sonar! ¿Qué oigo?')); await this.show.ping(sea, w.at); }
      else if (w.kind === 'torpedo') {
        const t = torpedo(s, w.at); this.host.speak(tr('Torpedo away!', '¡Torpedo va!'));
        await this.show.torpedo(sea, Math.floor(w.at / N), t.hit < 0 ? N : t.hit % N, i => { if (s.marks[i] === 'dry') sea.peg(i, 'dry'); }); if (gone()) return;
        if (t.hit >= 0) await this.hurt(t.hit, t.shot, from());
      } else {
        const list = reach('barrage', w.at).filter(i => open(s, i)).map(i => [i, fire(s, i)] as const); this.host.speak(tr('Fire at will!', '¡Fuego a discreción!'));
        await Promise.all(list.map(([i, r], n) => this.hurt(i, r, from(), n * 150)));
      }
      if (gone()) return; this.tell(); if (lost(s)) return this.over(false);
      await scope.wait(450); if (!gone()) this.turn(true); return;
    }
    for (;;) {
      const i = aimAt(s, foe.level, this.rng);
      this.host.speak(`${placeName(i)}!`, undefined, 900); if (first) this.host.point(0.4, 0.4); first = false; await scope.wait(this.salvo ? 260 : 420); if (gone()) return;
      const r = fire(s, i); await this.hurt(i, r, from()); if (gone()) return;
      this.show.dry(sea, s); this.tell(); if (lost(s)) return this.over(false);
      if (this.salvo) { this.balls.value = --left; if (left <= 0) break; } else if (r === 'miss') break;
      await scope.wait(r === 'miss' ? 120 : 520); if (gone()) return;
    }
    await scope.wait(380); if (!gone()) this.turn(true);
  }
  private async hurt(i: number, r: Shot, from: THREE.Vector3, delay = 0) {
    await this.show.toSea(this.ours, i, r, from, delay);
    if (r === 'miss') return;
    const k = this.ours.boats.findIndex((b, j) => squares(j, b).includes(i)); buzz();
    if (r === 'sunk') { this.cry(tr('Ship lost', 'Barco perdido'), 'lose', 1300, tr(`Your ${shipName(k)} goes down`, `Se hunde tu ${shipName(k)}`)); this.host.play('cheer'); }
    else this.note.value = tr(`${this.name} hit your ${shipName(k)}.`, `${this.name} tocó tu ${shipName(k)}.`);
  }

  // ---- numbers of the sonar ----
  private tag(at: number, n: number) { this.tags.get(at)?.remove(); const l = this.ctx.labels.add(this.ctx.scope, this.show.radar.world(at, 0.1), 'total small sonar'); l.set(`${n}`); this.tags.set(at, l); }
  private dropTags() { for (const l of this.tags.values()) l.remove(); this.tags.clear(); }
  private retag() { for (const [at, l] of this.tags) l.to(this.show.radar.world(at, 0.1)); }
  /** A number goes away when its field holds no secret any more. */
  private fade() { for (const [at, l] of [...this.tags]) if (reach('sonar', at).every(i => this.theirs.marks[i])) { l.remove(); this.tags.delete(at); } }

  help() {
    if (!this.free || !this.mine.peek()) return;
    if (this.step.peek() === 'setup') { this.mix(); return; }
    this.special.value = null; const h = heat(this.theirs), i = h.indexOf(Math.max(...h.map((v, j) => (this.theirs.marks[j] ? -1 : v))));
    if (i < 0) return;
    sfx('pop'); this.aim(i); this.note.value = tr(`${placeName(i)} fits the most ships.`, `En ${placeName(i)} caben más barcos.`);
  }

  // ---- the end, and coming back ----
  private async over(won: boolean) {
    this.tell(); const rate = this.shots ? Math.round((100 * this.hits) / this.shots) : 0, ships = afloat(won ? this.ours : this.theirs);
    if (won && ships === SHIPS.length) this.ctx.feat('fleet');
    if (won) void this.show.parade(this.ours); else void this.show.showRest(this.theirs);
    await this.finish(won, won ? tr('The sea is yours!', '¡El mar es tuyo!') : tr(`${this.name} wins`, `Gana ${this.name}`),
      won ? tr(`All five ships are down and ${ships} of yours still float.`, `Los cinco barcos están hundidos y ${ships} de los tuyos siguen a flote.`) : tr('Your fleet is down. The screen shows where the others were.', 'Tu flota se hundió. La pantalla muestra dónde estaban los demás.'),
      [[tr('Shots', 'Disparos'), `${this.shots}`], [tr('Hits', 'Aciertos'), `${rate}%`], [won ? tr('Your ships left', 'Tus barcos a flote') : tr('Ships you missed', 'Barcos sin hundir'), `${ships}/${SHIPS.length}`]], won ? 101 - this.shots : undefined);
  }
  private keep() {
    const { ours: o, theirs: t } = this, k: Kept = { o: o.boats, t: t.boats, om: o.marks, tm: t.marks, oe: o.echoes, te: t.echoes, my: this.mySpecials, his: this.hisSpecials, mode: this.playing, n: [this.shots, this.hits, this.turns - 1], first: this.first, x: this.extras };
    this.save(JSON.stringify(k));
  }
  private resume() {
    try {
      const k = JSON.parse(this.saved() || 'null') as Kept | null; if (!k || k.o.length !== SHIPS.length || k.tm.length !== N * N) return false;
      this.ours = { boats: k.o, marks: k.om, echoes: k.oe }; this.theirs = { boats: k.t, marks: k.tm, echoes: k.te }; if (lost(this.ours) || lost(this.theirs)) return false;
      this.mySpecials = k.my; this.hisSpecials = k.his; this.playing = k.mode; [this.shots, this.hits, this.turns] = k.n; this.first = k.first; this.extras = k.x;
      this.step.value = 'battle'; this.show.restore(this.ours, this.theirs); this.show.radar.power = 1; this.host.play('wave'); this.look();
      for (const e of this.theirs.echoes) this.tag(e.at, e.n); this.fade(); this.turn(true); return true;
    } catch { return false; }
  }
}

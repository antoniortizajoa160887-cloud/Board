/** Pearl Diver on the screen: who dives, how the die falls through the water, and what waits in the deep. */
import { signal } from '@preact/signals';
import * as THREE from 'three';
import { all, model } from '../../engine/assets';
import { sfx } from '../../engine/audio';
import { announceEnd } from '../../kit/voice';
import { easeBack, easeIn, easeOut } from '../../engine/clock';
import type { Fate, Shout } from '../../kit/casino';
import { Die, IVORY } from '../../kit/dice';
import { type Rival } from '../../kit/rivals';
import { Sheet } from '../../kit/sprites';
import { num, tr, two, type Two } from '../../lang';
import { CLAMS, comesUp, comeUp, dive, enough, GOAL, newDive, throwDice, wise, type Catch, type Dive } from '../../rules/pearls';
import { makeRng } from '../../rules/rng';
import { addChips, pref, setPref } from '../../state/save';
import type { Ctx } from '../registry';
import { Diver } from './diver';
import { JAR_PEARL, PICTURES, Sea, STEP, TOP } from './sea';

export type Who = 'alone' | 'coral' | 'ollie' | 'pip';
export const RIVALS: Record<Who, Rival & { hello: Two; pay: number }> = {
  alone: { who: 'moe', name: ['Alone', 'A solas'], pay: 0, hello: ['The sea is yours!', '¡El mar es tuyo!'], note: ['Only you and the sea. Fill your jar in as few dives as you can.', 'Solo tú y el mar. Llena tu frasco con las menos inmersiones que puedas.'] },
  coral: { who: 'coral', name: ['Coral', 'Coral'], pay: 100, hello: ['Not too deep, darling!', '¡No tan hondo, cariño!'], note: ['Coral fears the puffer fish and comes up early.', 'A Coral le da miedo el pez globo y sube pronto.'] },
  ollie: { who: 'ollie', name: ['Ollie', 'Ollie'], pay: 150, hello: ['Deep breath. You first!', 'Respira hondo. ¡Tú primero!'], note: ['Ollie comes up with about 20 pearls, every time.', 'Ollie sube con unas 20 perlas, siempre igual.'] },
  pip: { who: 'pip', name: ['Pip', 'Pip'], pay: 200, hello: ['I know every current.', 'Conozco cada corriente.'], note: ['Pip always knows the right moment to come up.', 'Pip siempre sabe cuándo es momento de subir.'] },
};
const TILT = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.3, 0.32, 0, 'YXZ'));

export class PearlDiver {
  readonly phase = signal<'busy' | 'play' | 'over'>('busy');
  readonly turn = signal(0);
  readonly net = signal(0);
  readonly bank = signal<number[]>([0, 0]);
  readonly dives = signal(0);
  readonly shout = signal<Shout | null>(null);
  readonly note = signal('');
  readonly hint = signal<'' | 'dive' | 'up'>('');
  readonly sheet = signal(false);
  readonly gain = signal(0);
  readonly rival = signal<Who>(pref<string>('pearl.rival', 'coral') as Who);
  readonly count = signal<number>(pref<number>('pearl.dice', 1));
  against: Who = this.rival.value;
  dice = this.count.value;
  best = 0;
  game: Dive = newDive(2);
  private sea!: Sea;
  private sheetOf!: Sheet;
  private divers: (Diver | null)[] = [null, null];
  private puffer!: THREE.Object3D;
  private readonly die: Die[] = [];
  private readonly rng = makeRng((Math.random() * 2 ** 32) >>> 0);
  private readonly eye = new THREE.Vector3();
  private readonly ahead = new THREE.Vector3();
  private level = 0;
  private goal = 0;
  private wide = false;
  private round = 0;

  constructor(readonly ctx: Ctx) {
    if (!RIVALS[this.rival.value]) this.rival.value = 'coral';
  }

  async open() {
    const { ctx } = this, { scope, stage, root } = ctx;
    this.wide = stage.width > stage.height;
    const [sheet, puffer] = await all([Sheet.make(PICTURES, 128), model('puffer')], k => ctx.loading(k * 0.4));
    this.sheetOf = sheet; this.puffer = puffer.scene; this.puffer.visible = false;
    for (let i = 0; i < 2; i++) { const d = new Die(0.54, IVORY); d.visible = false; d.renderOrder = 7; this.die.push(d); }
    root.add(this.puffer, ...this.die);
    await this.build(k => ctx.loading(0.4 + k * 0.6));
    this.look();
    stage.shadowBox(2.6, 0, 0);
    scope.onEnd(stage.onResize(() => { const w = stage.safe.w > stage.safe.h * 1.15; if (w !== this.wide) { this.wide = w; scope.run(() => this.build()); } this.look(); }));
    scope.frame(ms => this.frame(ms), true);
    ctx.input.key(scope, (k, down) => {
      if (!down || this.sheet.value) return false;
      if (k === ' ' || k === 'd') { this.go(); return true; }
      if (k === 'Enter' || k === 'u') { this.up(); return true; }
      return false;
    });
    ctx.input.onAny = () => { if (this.phase.peek() === 'busy' && this.turn.peek() === 1) scope.hurry(); };
    scope.run(() => this.begin());
  }

  private async build(step?: (k: number) => void) {
    const old = this.sea, sea = new Sea(this.wide ? 3 : 1.5, this.sheetOf);
    await sea.dress(); step?.(0.5);
    const mine = await Diver.make(this.ctx.scope, sea, 'zip', -1); step?.(0.8);
    this.sea = sea; this.divers = [mine, null];
    old?.removeFromParent();
    this.ctx.root.add(sea);
    await this.seat(); step?.(1);
    this.jars(); this.lay();
  }
  /** The friend on the other jetty. */
  private async seat() {
    const who = RIVALS[this.against].who;
    if (this.divers[1]?.who !== who) { this.divers[1]?.drop(); this.divers[1] = await Diver.make(this.ctx.scope, this.sea, who, 1); }
    this.sea.jars[1].visible = this.against !== 'alone';
  }
  private jars() { this.game.banked.forEach((n, i) => { this.sea.jars[i].count = n; }); }
  /** Pearls back on the string, and the golden line where this diver wins. */
  private lay() { this.sea.reset(); this.sea.finish(GOAL - this.game.banked[this.game.turn]); }

  private look() {
    const { stage } = this.ctx;
    stage.view({ pitch: 4, fov: 30, see: [[-1.6, -2.15, 0], [1.6, -2.15, 0], [-1.6, 2.15, 0], [1.6, 2.15, 0]], pad: 0.004 });
    this.eye.copy(stage.camera.position); this.ahead.set(0, 0, -1).applyQuaternion(stage.camera.quaternion);
  }
  private readonly at = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private frame(ms: number) {
    const { stage } = this.ctx, d = this.divers[this.turn.peek()];
    if (!d) return;
    // The camera follows the diver and looks a little ahead of them, never above the jetties.
    const y = d.body.position.y;
    this.goal = Math.min(-0.75, y > 0 ? 0 : y - 0.55);
    this.level += (this.goal - this.level) * (1 - Math.exp(-ms * 0.0042));
    this.at.copy(this.eye); this.at.y += this.level; this.to.copy(this.at).add(this.ahead);
    stage.aim(this.at, this.to, stage.camera.fov);
    this.sea.lamp.copy(d.body.position);
    this.sea.tick(ms, this.at);
  }

  private get me() { return this.game.turn === 0; }
  private name() { return two(RIVALS[this.against].name); }

  private show() { this.turn.value = this.game.turn; this.net.value = this.game.net; this.bank.value = [...this.game.banked]; this.dives.value = this.game.dives[0]; }

  /** A new game, with the friend and the dice that were chosen. */
  start() {
    this.sheet.value = false;
    setPref('pearl.rival', this.rival.value); setPref('pearl.dice', this.count.value);
    this.against = this.rival.value; this.dice = this.count.value; this.round++;
    this.phase.value = 'busy'; this.shout.value = null;
    this.ctx.scope.run(async () => { await this.seat(); for (const d of this.divers) { if (d) { d.home(); d.net.visible = false; } } for (const d of this.die) d.visible = false; this.puffer.visible = false; await this.begin(); });
  }
  private async begin() {
    this.game = newDive(this.against === 'alone' ? 1 : 2); this.gain.value = 0; this.best = pref<number>(`pearl.best${this.dice}`, 0);
    this.show(); this.jars(); this.lay(); this.level = -0.75;
    const friend = this.divers[1]!;
    friend.actor.play('wave'); this.cry(two(RIVALS[this.against].hello), '', 1500);
    await this.ctx.scope.wait(1300);
    await this.enter();
  }
  /** The next diver jumps in. */
  private async enter() {
    const mine = this.me, d = this.divers[this.game.turn]!;
    this.phase.value = 'busy'; this.hint.value = ''; this.show(); this.lay();
    this.note.value = mine ? '' : tr(`${this.name()} is diving`, `Bucea ${this.name()}`);
    await d.jump(s => sfx(s, { vol: s === 'splash' ? 0.6 : 0.5 }));
    if (mine) { this.phase.value = 'play'; return; }
    await this.friend();
  }

  private cry(text: string, sub = '', ms = 1200, tone: Fate | Shout['tone'] = 'push') {
    const s: Shout = { text, sub, tone: tone as Shout['tone'], at: this.ctx.stage.safe.y + 74 };
    this.shout.value = s;
    this.ctx.scope.run(async () => { await this.ctx.scope.wait(ms); if (this.shout.peek() === s) this.shout.value = null; });
  }

  // ---- The player's buttons ----
  go() {
    if (this.phase.peek() !== 'play') return;
    this.phase.value = 'busy'; this.hint.value = '';
    this.ctx.scope.run(async () => {
      const lost = await this.throw1();
      if (lost) return this.next();
      if (enough(this.game)) return this.home();
      this.phase.value = 'play';
    });
  }
  up() {
    if (this.phase.peek() !== 'play' || !this.game.net) return;
    this.phase.value = 'busy'; this.hint.value = '';
    this.ctx.scope.run(() => this.home());
  }
  help() {
    if (this.phase.peek() !== 'play') return;
    const now = !!this.game.net && wise(this.game, this.dice);
    this.hint.value = now ? 'up' : 'dive'; sfx('pop');
    this.cry(now ? tr('Come up now', 'Sube ahora') : tr('Dive on', 'Sigue buceando'), '', 1500);
  }

  // ---- What happens in the water ----
  private async friend() {
    const { scope } = this.ctx, nerve = this.rng(), style = this.against as 'coral' | 'ollie' | 'pip';
    for (;;) {
      await scope.wait(420);
      if (await this.throw1()) return this.next();
      if (comesUp(this.game, style, nerve, this.dice)) break;
    }
    await scope.wait(260);
    await this.home();
  }

  /** One throw, and what it brings. True when the puffer came. */
  private async throw1() {
    const mine = this.me, d = this.divers[this.game.turn]!, values = throwDice(this.rng, this.dice), from = this.game.net, caught = dive(this.game, values);
    await this.tumble(values, d);
    if (caught.kind === 'puffer') { await this.fright(d, from, caught, mine); return true; }
    const total = from + caught.n + caught.clams.length * 5, slow = this.me ? 1 : 0.8;
    if (caught.double) this.cry(tr(`Double! +${caught.n}`, `¡Dobles! +${caught.n}`), '', 1100, 'win');
    let at = from;
    while (at < total) {
      const clam = CLAMS.find(c => c > at && c <= total), stop = clam ?? total;
      await d.swim(stop, (caught.n > 9 ? 95 : 135) * slow, n => { this.sea.take(n); d.net.count = n; this.net.value = n; sfx('gem', { rate: 0.8 + Math.min(1, (n - from) / 16) * 0.75, vol: 0.45 }); });
      at = stop;
      if (clam) { await this.gold(d, clam); at = clam + 5; }
    }
    this.show();
    if (this.me && this.game.net >= 40) this.ctx.feat('diver');
    for (const x of this.die) x.visible = false;
    return false;
  }

  /** The dice sink through the water in front of the diver and show their numbers. */
  private async tumble(values: number[], diver: Diver) {
    const { scope } = this.ctx, b = diver.body.position, wide = this.wide ? 1.15 : 0.92, s = b.x > 0 ? -1 : 1;
    sfx('plop', { vol: 0.55 });
    await Promise.all(values.map(async (v, i) => {
      const d = this.die[i], end = Die.pose(v, 0).premultiply(TILT), spin = new THREE.Vector3(1, 0.6 - i, 0.4).normalize(), q = new THREE.Quaternion();
      const x = s * wide - s * i * 0.62, y = b.y + 0.42 + i * 0.12;
      d.visible = true; d.scale.setScalar(d.size);
      await scope.tween(620, k => {
        d.position.set(x - s * 0.5 * (1 - k) * Math.cos(k * 5), y + 2.7 * (1 - k), 0.75);
        d.quaternion.copy(end).premultiply(q.setFromAxisAngle(spin, (1 - k) * 9));
        if (Math.random() < 0.3) this.sea.bubble(d.position.x, d.position.y + 0.2, 1, 0.14);
      }, easeOut, i * 90);
      sfx('tick', { vol: 0.5, rate: 0.8 });
    }));
    await scope.wait(this.me ? 160 : 260);
    this.sink();
  }
  /** Lets the shown dice drift down and away while the diver moves on. */
  private sink() {
    const { scope } = this.ctx;
    for (const d of this.die) if (d.visible) scope.run(async () => { const y = d.position.y; await scope.tween(900, k => { d.position.y = y - 0.35 * k; d.scale.setScalar(d.size * Math.max(0.01, Math.min(1, (1 - k) / 0.3))); }, easeIn, 260); d.visible = false; });
  }

  /** A golden clam opens: five pearls more. */
  private async gold(d: Diver, n: number) {
    const { scope, fx, stage } = this.ctx, clam = this.sea.clams[CLAMS.indexOf(n)], pearl = clam.pearl;
    sfx('power', { vol: 0.5 });
    await scope.tween(420, k => { clam.open = k; }, easeBack);
    const from = pearl.getWorldPosition(new THREE.Vector3()), s = clam.scale.x * pearl.scale.x, fly = new THREE.Mesh(pearl.geometry, pearl.material);
    pearl.visible = false; fly.scale.setScalar(s); this.ctx.root.add(fly);
    fx.stars(stage.project(from), 8);
    await scope.tween(420, k => { fly.position.lerpVectors(from, d.net.position, k); fly.position.y += 0.4 * Math.sin(k * Math.PI); fly.scale.setScalar(s * (1 - 0.6 * k)); }, easeIn);
    fly.removeFromParent();
    d.net.count = n + 5; this.net.value = n + 5; sfx('coins', { vol: 0.4 });
    if (this.me) this.cry(tr('Gold clam! +5', '¡Almeja de oro! +5'), '', 1000, 'win');
    await d.swim(n + 5, 70, () => {});
  }

  /** The puffer pops out of the dark; the pearls are gone. */
  private async fright(d: Diver, n: number, c: Extract<Catch, { kind: 'puffer' }>, mine: boolean) {
    const { scope, stage } = this.ctx, p = this.puffer, b = d.body.position, s = b.x > 0 ? -1 : 1, x = b.x + s * 0.85, y = b.y - 0.35;
    p.visible = true; p.rotation.set(0.05, s > 0 ? -0.7 : 0.7, 0);
    sfx('hurt', { vol: 0.5, delay: 0.1 });
    await scope.tween(170, k => { p.position.set(x + s * 0.7 * (1 - k), y, 0.35); p.scale.setScalar(0.05 + 0.3 * k); }, easeOut);
    sfx('boom', { vol: 0.4 }); stage.shake(0.07, 320);
    this.sea.scatter(d.net.position, Math.max(n, 6)); d.net.count = 0; d.net.visible = false; this.net.value = 0;
    this.cry(c.all ? tr('Two 1s: the jar is empty!', 'Dos 1: ¡frasco vacío!') : mine ? tr('A 1! Pearls lost', '¡Un 1! Perlas perdidas') : tr(`${this.name()} rolled a 1`, `${this.name()} sacó un 1`), '', 1500, mine ? 'lose' : 'push');
    if (c.all) { this.jars(); this.bank.value = [...this.game.banked]; }
    let puff = 0;
    const off = scope.frame(ms => { puff += ms / 1000; p.position.y = y + 0.05 * Math.sin(puff * 6); p.rotation.z = 0.08 * Math.sin(puff * 9); });
    await scope.tween(260, k => p.scale.setScalar(0.35 + 0.75 * k), easeBack);
    for (const o of this.die) o.visible = false;
    await scope.wait(240);
    await d.rise({ hurt: true, ms: 500 + Math.min(900, -b.y * 90), sound: q => sfx(q, { vol: 0.5 }) });
    off(); p.visible = false;
    d.actor.play('shrug');
    await scope.wait(500);
  }

  /** Up with the net, and the pearls go into the jar. */
  private async home() {
    const { scope, root } = this.ctx, side = this.game.turn, d = this.divers[side]!, n = this.game.net, had = this.game.banked[side], jar = this.sea.jars[side];
    this.note.value = side === 0 ? tr('Your pearls go into the jar.', 'Tus perlas van al frasco.') : tr(`${this.name()} comes up with ${n}`, `${this.name()} sube con ${n}`);
    sfx('whoosh', { vol: 0.4 });
    await d.rise({ ms: 520 + Math.min(1100, -d.body.position.y * 110), sound: q => sfx(q, { vol: 0.5 }) });
    comeUp(this.game);
    const now = Math.min(GOAL, this.game.banked[side]), one = new THREE.SphereGeometry(JAR_PEARL, 14, 10), skin = this.sea.loose.material as THREE.Material, mouth = jar.getWorldPosition(new THREE.Vector3()); mouth.y += 0.76;
    const gap = Math.min(70, 900 / Math.max(1, n));
    sfx('coin', { vol: 0.3 });
    await Promise.all(Array.from({ length: now - had }, async (_, i) => {
      const m = new THREE.Mesh(one, skin); m.visible = false; root.add(m);
      const from = new THREE.Vector3();
      await scope.tween(360, k => {
        if (!m.visible) { m.visible = true; from.copy(d.net.position); d.net.count = Math.max(0, n - i - 1); }
        m.position.lerpVectors(from, mouth, k); m.position.y += 0.35 * Math.sin(k * Math.PI);
        if (k > 0.9) m.position.y = mouth.y - (k - 0.9) * 3 * (0.7 - jar.level);
      }, k => k, i * gap);
      m.removeFromParent(); jar.count = had + i + 1;
      this.bank.value = this.bank.peek().map((v, j) => (j === side ? had + i + 1 : v));
      if (i % 2 === 0) sfx('pick', { vol: 0.35, rate: 1 + (had + i) / 160 });
    }));
    one.dispose(); d.net.visible = false; this.net.value = 0;
    if (this.game.winner !== null) return this.end();
    this.cry(side === 0 ? tr(`${num(n)} pearls are safe`, `${num(n)} perlas a salvo`) : tr(`${this.name()} keeps ${n}`, `${this.name()} guarda ${n}`), '', 1200, side === 0 ? 'win' : 'push');
    if (side === 0) d.actor.play('cheer');
    await scope.wait(650);
    await this.next();
  }

  private async next() { this.show(); await this.enter(); }

  private async end() {
    const { ctx } = this, { scope, fx } = ctx, vs = this.against !== 'alone', won = this.game.winner === 0, n = this.game.dives[0];
    const record = !vs && (!this.best || n < this.best), gain = vs ? (won ? RIVALS[this.against].pay : 0) : Math.max(20, 160 - 10 * n);
    if (record) { this.best = n; setPref(`pearl.best${this.dice}`, n); }
    this.show(); this.gain.value = gain; if (gain) addChips(gain);
    const [a, b] = this.divers;
    announceEnd(won);
    if (won) { sfx('bigwin'); fx.confetti(100); a!.actor.play('victory', { times: 1 }); b?.actor.play('cheer'); } else { sfx('lose'); b?.actor.play('victory'); a!.actor.play('shrug'); }
    ctx.played({ won, gain, score: vs ? undefined : 200 - n });
    await scope.wait(1500);
    this.phase.value = 'over';
  }

  /** Depth of the net in the picture, for tests. */
  get depth() { return TOP - this.game.net * STEP; }
}

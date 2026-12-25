/** Harbor Tycoon: buy streets around the harbor, build on them, trade with your friends and mind the lighthouse. */
import { signal } from '@preact/signals';
import * as THREE from 'three';
import { all, type CharacterId } from '../../engine/assets';
import { loop, sfx } from '../../engine/audio';
import { Aborted, easeIn, easeInOut, easeOut } from '../../engine/clock';
import type { Label } from '../../engine/labels';
import { dispose } from '../../engine/stage';
import { Die, Toss, type DieLook } from '../../kit/dice';
import { Duel, foes, type Foe } from '../../kit/duel';
import { Host } from '../../kit/host';
import { raft } from '../../kit/raft';
import { num, tr, two, type Two } from '../../lang';
import { buzz } from '../../platform';
import {
  act, agrees, auction, bestBuild, bid, BOARD, build, buy, CARDS, danger, deal, DISTRICTS, fold, leaveFog, LOTS, mover, newHarbor, next, openCost, raise, ranking, rentOf, reopen, roll, sell, settle, shut,
  tide, wantsToBid, wantsToBuy, wealth, worth, type Deal, type Happening, type Harbor, type Phase, type Sale,
} from '../../rules/tycoon';
import { pref, setPref } from '../../state/save';
import { TEAM } from '../race/lagoon';
import type { Ctx } from '../registry';
import { Boat } from './boats';
import { CORNER, mooring, plan, type Plan } from './plan';
import { loadTown, Town, type Art } from './town';

const FOES = foes([150, 300, 600],
  ['Buys whatever she likes', 'Compra todo lo que le gusta'],
  ['Saves a little for stormy days', 'Guarda algo para los días de tormenta'],
  ['Plans every street and every trade', 'Planea cada calle y cada trato']);
export const NAMES: Record<CharacterId, string> = { zip: 'Zip', coral: 'Coral', ollie: 'Ollie', pip: 'Pip', moe: 'Moe' };
const LEVEL: Record<CharacterId, 1 | 2 | 3> = { zip: 2, coral: 1, ollie: 2, moe: 2, pip: 3 };
const DIE = 0.29, RAFT_Y = 0.075;
const shade = (c: string, k: number) => `#${new THREE.Color(c).multiplyScalar(k).getHexString()}`;
const look = (who: CharacterId): DieLook => ({ body: TEAM[who], edge: shade(TEAM[who], 0.55), pip: '#fff8e4' });

/** The sheets of the game: one place, my harbor, and an offer to a friend. */
export type Page = { k: 'place'; i: number } | { k: 'mine' } | { k: 'trade'; o: Deal; said?: Two };

export class Tycoon extends Duel {
  readonly players = signal<number>(pref<number>('tycoon.players', 3));
  readonly last = signal<number>(pref<number>('tycoon.last', 20));
  readonly fast = signal<number>(pref<number>('tycoon.fast', 0));
  /** Changes when the harbor has changed: the screens read it anew. */
  readonly rev = signal(0);
  /** The coins as shown, which run a little behind the harbor's books. */
  readonly cash = signal<number[]>([]);
  readonly now = signal(0);
  /** What the player has to decide; empty while others act. */
  readonly ask = signal<Phase | ''>('');
  /** Whether the player may build and trade now. */
  readonly free = signal(false);
  readonly page = signal<Page | null>(null);
  readonly card = signal<{ who: CharacterId; text: Two } | null>(null);
  readonly offer = signal<Deal | null>(null);
  readonly sale = signal<Sale | null>(null);
  /** Where the water in the middle of the town is on the screen, for the cards that float over it. */
  readonly mid = signal({ x: 0, y: 0, w: 0 });
  /** The button the bulb points at. */
  readonly tip = signal('');

  h: Harbor = newHarbor([{ who: 'zip', bot: 0 }, { who: 'coral', bot: 1 }], this.rng);
  who: CharacterId[] = ['zip', 'coral'];
  p!: Plan;
  town: Town | null = null;
  private art!: Art;
  private fleet = new THREE.Group();
  /** How far the tide has come up. */
  private flood = 0;
  private readonly raft = new THREE.Group();
  private boats: Boat[] = [];
  private dice: Die[] = [];
  private twice: Label | null = null;
  private seats: { x: number; z: number }[] = [];
  private reply: ((f: (g: Harbor) => void) => void) | null = null;
  private readonly queue: ((g: Harbor) => void)[] = [];
  private skip: (() => void) | null = null;
  private answer: ((yes: boolean) => void) | null = null;

  constructor(ctx: Ctx) { super(ctx, 'tycoon', FOES); }
  override prize(f: Foe) { return Math.round((f.pay * (1 + 0.25 * (this.players.value - 2))) / 10) * 10; }
  /** How a player is called. */
  called(p: number) { return p ? NAMES[this.who[p]] : tr('You', 'Tú'); }
  street(i: number) { return two(BOARD[i].name); }

  private isWide() { const { width, height } = this.ctx.stage; return width > height * 1.1; }
  private view(ms = 0) {
    if (!this.p) return;
    const { hw, hd, wide } = this.p, x = hw + 0.13;
    // The taller the phone, the steeper the look: the board then fills the height between the bars.
    const { width, height } = this.ctx.stage, steep = Math.min(63, Math.max(57, 57 + ((height - 262) / width - 1.25) * 17));
    this.ctx.stage.view({ pitch: wide ? 52 : steep, fov: 30, align: 0.15, pad: 0.01, see: [[-x, 0, hd + 0.14], [x, 0, hd + 0.14], [-x, 0, -hd - 0.1], [x, 0, -hd - 0.1], ...this.seats.map(s => [s.x, 1.04, s.z] as [number, number, number])] }, ms);
  }

  private middle() {
    const { stage } = this.ctx, { hw } = this.p, a = stage.project(new THREE.Vector3(CORNER - hw, 0, 0.1)), b = stage.project(new THREE.Vector3(hw - CORNER, 0, 0.1)), m = this.mid.peek(), x = Math.round((a.x + b.x) / 2), y = Math.round(a.y), w = Math.round(b.x - a.x);
    if (Math.abs(m.x - x) + Math.abs(m.y - y) + Math.abs(m.w - w) > 1) this.mid.value = { x, y, w };
  }

  async open() {
    const { ctx } = this, { scope, stage, root, input } = ctx;
    stage.keyFrom.set(-2.4, 7, 5.4);
    await all([loadTown().then(a => { this.art = a; })], ctx.loading);
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ visible: false })); pad.rotation.x = -Math.PI / 2; root.add(pad, this.fleet, this.raft);
    input.tap(scope, pad, t => this.touch(t.x, t.y), { reach: 0 });
    input.key(scope, (k, down) => (down ? this.key(k) : false));
    scope.onEnd(stage.onResize(() => { if (this.town && this.p.wide !== this.isWide()) scope.run(() => this.build()); else this.view(); }));
    const quiet = loop('waves', 0.12); scope.onEnd(() => quiet(1));
    scope.frame((ms, now) => {
      if (!this.town) return;
      this.town.flow(ms, now); this.boats.forEach(b => b.flow(now)); this.middle();
      // At high tide the water comes up, and the boats, the raft and the whirlpool with it.
      this.flood += ((tide(this.h) > 1 ? 0.055 : 0) - this.flood) * Math.min(1, ms / 900);
      this.town.rise(this.flood); this.fleet.position.y = this.flood; this.raft.position.y = RAFT_Y + this.flood + Math.sin(now * 0.0013) * 0.008;
    }, true);
    if (!this.resume()) this.start();
  }

  /* ---------- Setting up ---------- */
  private crew() {
    const first = this.foe.who, rest = (['ollie', 'coral', 'moe', 'pip'] as CharacterId[]).filter(w => w !== first);
    return ['zip', first, ...rest].slice(0, this.players.peek()) as CharacterId[];
  }
  protected override async friend() { await this.build(); }
  private async build() {
    const { root, scope, stage, labels } = this.ctx, { who } = this, round = this.round, mates = who.slice(1);
    await Promise.all(mates.map(async w => { if (!this.hosts.has(w)) this.hosts.set(w, await Host.seat(this.ctx, w, { z: -4, size: 1.5 })); }));
    if (round !== this.round) return;
    const wide = this.isWide(), p = (this.p = plan(wide)), tilt = ((90 - (wide ? 52 : 57)) * Math.PI) / 180, gap = wide ? 1.5 : 1.18;
    if (this.town) { root.remove(this.town); this.town.drop(); }
    this.town = new Town(p, this.art, tilt); root.add(this.town);
    dispose(this.fleet); this.fleet.clear(); this.boats = who.map(w => new Boat(w, this.art.faces[w], tilt)); this.fleet.add(...this.boats);
    dispose(this.raft); this.raft.clear(); this.raft.position.set(p.raft.x, RAFT_Y, p.raft.z); this.raft.add(raft(p.raft.w, p.raft.d)); this.dice = [];
    this.seats = mates.map((_, k) => ({ x: mates.length === 1 ? 0 : mates.length === 2 ? (k * 2 - 1) * gap * 0.62 : (k - 1) * gap, z: -p.hd - 0.62 }));
    for (const [w, h] of this.hosts) {
      const k = mates.indexOf(w); h.visible = k >= 0; if (k < 0) continue;
      const { x, z } = this.seats[k]; h.sit({ x, z, size: 1.52, sink: 0.48, lean: 14, turn: -x * 9, bubble: [x > 0.2 ? -0.36 : 0.36, 1.13] }); h.actor.settle();
    }
    this.host = this.hosts.get(who[1])!;
    this.twice?.remove(); this.twice = labels.add(scope, new THREE.Vector3(), 'x2'); this.twice.set('×2');
    this.sync(); this.moor(); this.light(); this.view();
    stage.shadowBox(Math.max(p.hw, p.hd) + 0.35, 0, 0); scope.run(async () => { await scope.wait(40); stage.dirty(); });
  }
  /** Shows the harbor as it is in the books. */
  private sync() {
    const { h, town, who } = this; if (!town) return;
    h.deeds.forEach((d, i) => town.set(i, d, d ? who[d.p] : null)); town.pot(h.cove); this.cash.value = h.players.map(s => s.cash); this.rev.value++;
    this.boats.forEach((b, p) => { b.visible = !h.players[p].out; });
  }
  private light(group = this.h.beam) { const mid = this.town!.place(LOTS[group][1]); this.twice!.to(mid.clone().setY(0.62)); this.twice!.show(true); void this.town!.point(group); }
  /** Boats at the same stop share it. */
  private berth(p: number, at: number): [number, number] {
    const here = this.h.players.map((s, q) => (!s.out && (q === p ? at : this.stop[q]) === at ? q : -1)).filter(q => q >= 0);
    return mooring(this.p.plots[at], here.indexOf(p), here.length) as [number, number];
  }
  /** Where every boat is now on the screen. */
  private stop: number[] = [];
  private moor(ms = 0) {
    const { scope } = this.ctx; if (!ms) this.stop = this.h.players.map(s => s.at);
    this.boats.forEach((b, p) => {
      const at = this.stop[p]; if (at < 0) return; const [x, z] = this.berth(p, at), fx = b.position.x, fz = b.position.z, [ax, az] = this.p.plots[at].along;
      if (!ms) { b.position.set(x, 0, z); b.head(ax, az); } else if (Math.hypot(x - fx, z - fz) > 0.01) scope.run(() => scope.tween(ms, k => { b.position.x = fx + (x - fx) * k; b.position.z = fz + (z - fz) * k; }, easeInOut));
    });
  }

  override start() {
    setPref('tycoon.players', this.players.peek()); setPref('tycoon.last', this.last.peek());
    this.against = this.rival.peek(); this.who = this.crew();
    this.h = newHarbor(this.who.map((w, k) => ({ who: w, bot: k ? (k === 1 ? this.foe.level : LEVEL[w]) : 0 })), this.rng, this.last.peek());
    this.clean(); super.start();
  }
  private clean() { this.page.value = null; this.card.value = null; this.offer.value = null; this.sale.value = null; this.ask.value = ''; this.free.value = false; this.tip.value = ''; this.reply = this.answer = this.skip = null; this.queue.length = 0; this.now.value = 0; this.cash.value = this.h.players.map(s => s.cash); }
  protected begin() { return this.play(); }
  private resume() {
    try {
      const s = JSON.parse(this.saved()) as { g: Harbor; who: CharacterId[] }; if (!s?.g?.players?.length || s.g.phase === 'over' || s.who.length !== s.g.players.length) return false;
      this.h = { ...s.g, log: [] }; this.who = s.who; const first = (Object.keys(FOES) as (keyof typeof FOES)[]).find(k => FOES[k].who === s.who[1]); if (first) this.rival.value = this.against = first;
      this.players.value = s.who.length; this.last.value = s.g.last; this.clean(); this.phase.value = 'busy'; this.round++;
      this.ctx.scope.run(async () => { await this.friend(); this.sale.value = this.h.sale; this.host.play('wave'); this.host.speak(tr('Welcome back!', '¡Hola otra vez!'), undefined, 1500); await this.play(); });
      return true;
    } catch { return false; }
  }
  private keep() { this.save(JSON.stringify({ g: { ...this.h, log: [] }, who: this.who })); }

  /* ---------- Turns ---------- */
  private get pace() { return this.fast.peek() ? 0.55 : 1; }
  private rest(ms: number) { return this.ctx.scope.wait(ms * this.pace); }
  private async play() {
    const { scope } = this.ctx, g = this.h, round = this.round, ok = () => { if (round !== this.round) throw new Aborted(); };
    await scope.wait(500); ok(); this.note.value = tr(`${two(DISTRICTS[g.beam].name)} is in the light: rents there are doubled.`, `La luz está en ${two(DISTRICTS[g.beam].name)}: allí la renta vale doble.`); if (g.round === 1 && g.turn === 0) { await scope.wait(1500); ok(); }
    for (;;) {
      await this.tell(ok); if (g.phase === 'over') break;
      const p = mover(g), me = !g.players[p].bot; this.sale.value = g.sale ? { ...g.sale, in: [...g.sale.in] } : null;
      if (this.now.peek() !== p) { this.now.value = p; if (g.phase === 'roll') sfx(me ? 'gem' : 'turn', { vol: me ? 0.35 : 0.2 }); }
      if (g.phase === 'end') { this.free.value = false; await this.rest(g.players[g.turn].bot ? 260 : 520); ok(); next(g, this.rng); this.keep(); continue; }
      if (!me) { await this.friendActs(p, ok); continue; }
      if (g.phase === 'debt' && g.players[0].cash >= g.debts[0].sum) { settle(g); this.keep(); continue; }
      const f = this.queue.shift() ?? (await this.wait()); ok(); f(g); this.keep();
    }
    ok(); await this.over();
  }
  /** Waits for a decision of the player. */
  private wait() {
    const g = this.h, first = this.ask.peek() !== g.phase; this.free.value = true; this.ask.value = g.phase; this.phase.value = 'play'; this.rev.value++;
    if (first) this.hint();
    return new Promise<(g: Harbor) => void>(r => { this.reply = f => { this.reply = null; this.tip.value = ''; this.town!.mark([]); r(f); }; });
  }
  private hint() {
    const g = this.h, s = g.players[0], i = s.at;
    if (g.phase === 'roll') this.note.value = s.fog ? tr('You are in the fog: throw a pair, or pay to leave it.', 'Estás en la niebla: saca un par o paga para salir.') : g.again ? tr('A pair! Roll again.', '¡Un par! Tira otra vez.') : tr('Your turn. Roll, build or trade.', 'Tu turno. Tira, construye o negocia.');
    else if (g.phase === 'buy') this.note.value = tr(`${this.street(i)} is free. Do you want it?`, `${this.street(i)} está libre. ¿La quieres?`);
    else if (g.phase === 'bid') this.note.value = tr('Your bid?', '¿Cuánto ofreces?');
    else if (g.phase === 'debt') this.note.value = tr('Sell floors or close places to pay.', 'Vende pisos o cierra lugares para pagar.');
  }
  /** A decision ends the waiting; building and the like leaves the sheets open. */
  do(f: (g: Harbor) => void, stay = false) {
    if (!stay) { if (this.h.phase === 'bid') this.note.value = ''; this.ask.value = ''; this.free.value = false; this.phase.value = 'busy'; this.page.value = null; this.queue.length = 0; }
    if (this.reply) this.reply(f); else if (stay && this.free.peek()) this.queue.push(f);
  }
  rollNow() { if (this.ask.peek() !== 'roll') return; this.do(g => void roll(g, this.rng)); }
  leave(horn: boolean) { this.do(g => void leaveFog(g, horn)); }
  take() { if (this.ask.peek() === 'buy' && this.h.players[0].cash >= BOARD[this.h.players[0].at].price) this.do(g => void buy(g)); }
  letGo() { if (this.ask.peek() === 'buy') this.do(g => auction(g)); }
  more(n: number) { const s = this.h.sale; if (this.ask.peek() === 'bid' && s && s.bid + n <= this.h.players[0].cash) this.do(g => void bid(g, s.bid + n)); }
  pass() { if (this.ask.peek() === 'bid') this.do(g => fold(g)); }
  change(what: 'build' | 'sell' | 'shut' | 'open', i: number) { this.do(g => void ({ build, sell, shut, open: reopen })[what](g, 0, i), true); }
  raiseAll() { if (this.ask.peek() === 'debt') this.do(g => { raise(g, 0, g.debts[0].sum); settle(g); }); }
  say(yes: boolean) { this.answer?.(yes); }
  closeCard() { this.skip?.(); }
  toggleFast() { this.fast.value = this.fast.peek() ? 0 : 1; setPref('tycoon.fast', this.fast.peek()); }

  /** The player's offer to a friend: they answer at once. */
  propose(o: Deal) {
    if (!agrees(this.h, o)) { sfx('no', { vol: 0.4 }); this.page.value = { k: 'trade', o, said: ['Hmm, no. I want a little more.', 'Mmm, no. Quiero un poco más.'] }; return; }
    this.do(g => void deal(g, o));
  }
  private async friendActs(p: number, ok: () => void) {
    const { scope } = this.ctx, g = this.h, who = this.who[p], host = this.hosts.get(who)!, [x, z] = this.p.plots[g.players[p].at].boat;
    this.phase.value = 'busy'; this.ask.value = ''; this.free.value = false; host.look(x, z, 0.1);
    if (g.phase === 'roll') this.note.value = '';
    await this.rest(g.phase === 'bid' ? 420 : g.phase === 'buy' ? 380 : 300); ok();
    let o = null as Deal | null; act(g, this.rng, d => { o = d; }); this.keep(); if (!o) return;
    this.offer.value = o; host.play('talk'); host.speak(tr('Shall we trade?', '¿Hacemos un trato?'), undefined, 2200); sfx('pop', { vol: 0.4 }); this.phase.value = 'play';
    const yes = await new Promise<boolean>(r => { this.answer = r; }); ok(); this.answer = null; this.offer.value = null; this.phase.value = 'busy';
    if (yes) deal(g, o); else { host.play('shrug', { times: 1 }); host.speak(tr('Maybe later.', 'Quizá luego.'), undefined, 1100); await scope.wait(350); }
    this.keep();
  }

  /* ---------- What happens ---------- */
  private async tell(ok: () => void) {
    const log = this.h.log.splice(0); if (!log.length) return;
    for (const e of log) { await this.happen(e); ok(); }
    this.cash.value = this.h.players.map(s => s.cash); this.town!.pot(this.h.cove); this.rev.value++;
  }
  private async happen(e: Happening): Promise<void> {
    const { scope, fx, stage } = this.ctx, town = this.town!, g = this.h, me = (p: number) => p === 0, host = (p: number) => this.hosts.get(this.who[p]), name = (p: number) => this.called(p);
    switch (e.t) {
      case 'dice': return this.throw(e.p, e.d);
      case 'sail': {
        const b = this.boats[e.p], end = e.path[e.path.length - 1], old = this.stop[e.p], each = Math.max(70, e.path.length > 12 ? 1500 / e.path.length : 150) * this.pace;
        this.stop[e.p] = -1; if (old !== end) this.moor(300); this.stop[e.p] = end; for (const h of this.hosts.values()) if (h.visible) h.look(...this.p.plots[end].boat, 0.1);
        await b.sailTo(scope, [...e.path.slice(0, -1).map(i => this.p.plots[i].boat), this.berth(e.p, end)], each, k => { sfx('step', { vol: 0.2, rate: 0.95 + Math.min(k, 12) * 0.03 }); town.water.ring(b.position.x, b.position.z, 0.35); });
        this.moor(260); town.water.ring(b.position.x, b.position.z, 0.9); sfx('drop', { vol: 0.35 }); return;
      }
      case 'hop': {
        const b = this.boats[e.p], from = this.stop[e.p]; this.stop[e.p] = e.to; const [x, z] = this.berth(e.p, e.to);
        if (BOARD[from].kind === 'whirl') { this.note.value = tr(`The whirlpool pulls ${me(e.p) ? 'you' : name(e.p)} in!`, `¡El remolino ${me(e.p) ? 'te atrapa' : `atrapa a ${name(e.p)}`}!`); sfx('spin', { vol: 0.35 }); await scope.tween(620, k => { b.scale.setScalar(1 - k * 0.9); b.rotation.y = k * 14; }, easeIn); b.position.set(x, 0, z); sfx('splash', { vol: 0.4 }); town.water.ring(x, z, 1.4); await scope.tween(420, k => { b.scale.setScalar(0.1 + 0.9 * k); b.rotation.y = (1 - k) * 6; }, easeOut); b.rotation.y = 0; }
        else { sfx('jump', { vol: 0.3 }); await b.hop(scope, x, z, 760); sfx('drop', { vol: 0.4 }); town.water.ring(x, z, 1.2); }
        b.head(...this.p.plots[e.to].along); this.moor(260); return;
      }
      case 'cash': return this.money(e.from, e.to, e.sum, e.why);
      case 'card': {
        this.card.value = { who: this.who[e.p], text: CARDS[e.card].text }; sfx('flip', { vol: 0.4 }); this.note.value = me(e.p) ? tr('A message in a bottle!', '¡Un mensaje en una botella!') : tr(`${name(e.p)} finds a message in a bottle`, `${name(e.p)} encuentra un mensaje`);
        await Promise.race([this.rest(me(e.p) ? 4600 : 2900), new Promise<void>(r => { this.skip = r; })]); this.skip = null; this.card.value = null; await scope.wait(160); return;
      }
      case 'fog': {
        this.tag(e.p, e.on ? tr('In the fog!', '¡En la niebla!') : tr('Out of the fog', 'Fuera de la niebla'), e.on ? 'bad' : ''); if (e.on) { sfx('horn', { vol: 0.25, rate: 0.8 }); if (!me(e.p)) host(e.p)!.play('shrug', { times: 1 }); }
        this.note.value = e.on ? tr(`${name(e.p)} ${me(e.p) ? 'are' : 'is'} stuck in the fog.`, me(e.p) ? 'Te quedas en la niebla.' : `${name(e.p)} se queda en la niebla.`) : ''; await this.rest(e.on ? 800 : 350); return;
      }
      case 'deed': {
        const d = g.deeds[e.space] ?? { p: e.p, level: 0, shut: false }; sfx('stamp', { vol: 0.4 }); await town.claim(scope, e.space, { ...d, p: e.p }, this.who[e.p]); this.rev.value++; town.water.ring(...this.p.plots[e.space].boat, 0.7);
        const full = BOARD[e.space].group; if (full >= 0 && LOTS[full].every(i => g.deeds[i]?.p === e.p)) { this.note.value = tr(`${two(DISTRICTS[full].name)} is complete: ${me(e.p) ? 'now you can build there' : `${name(e.p)} can build there`}!`, `¡${two(DISTRICTS[full].name)} completo! ${me(e.p) ? 'Ya puedes construir ahí.' : `${name(e.p)} ya puede construir ahí.`}`); fx.stars(stage.project(town.place(LOTS[full][1])), 12); sfx('star', { vol: 0.45 }); if (!me(e.p)) host(e.p)!.play('cheer', { times: 1 }); await this.rest(1000); }
        return;
      }
      case 'free': town.set(e.space, null, null); return;
      case 'level': {
        const d = { p: e.p, level: e.level, shut: false }, grow = town.grow(scope, e.space, d, this.who[e.p]).catch(() => undefined); sfx(e.up ? 'build' : 'brick', { vol: 0.45 }); if (me(e.p)) buzz(false);
        if (!me(e.p)) { this.note.value = e.up ? tr(`${name(e.p)} builds on ${this.street(e.space)}`, `${name(e.p)} construye en ${this.street(e.space)}`) : tr(`${name(e.p)} sells a floor on ${this.street(e.space)}`, `${name(e.p)} vende un piso en ${this.street(e.space)}`); await grow; } else await scope.wait(120);
        this.rev.value++; return;
      }
      case 'shut': { const d = g.deeds[e.space]; town.set(e.space, d ? { ...d, shut: e.shut } : null, this.who[e.p]); sfx(e.shut ? 'knock' : 'open', { vol: 0.4 }); this.rev.value++; await scope.wait(me(e.p) ? 60 : 240); return; }
      case 'beam': {
        this.twice!.show(false); sfx('whoosh', { vol: 0.25, rate: 0.7 }); const high = tide(g) > 1 && !g.last;
        this.note.value = high ? tr(`High tide: all rents ×${tide(g)}! The light turns to ${two(DISTRICTS[e.group].name)}.`, `Marea alta: ¡rentas ×${tide(g)}! La luz va a ${two(DISTRICTS[e.group].name)}.`) : tr(`Round ${g.round}${g.last ? ` of ${g.last}` : ''}. The light turns to ${two(DISTRICTS[e.group].name)}.`, `Ronda ${g.round}${g.last ? ` de ${g.last}` : ''}. La luz va a ${two(DISTRICTS[e.group].name)}.`);
        await town.point(e.group, scope); this.light(e.group); await this.rest(500); return;
      }
      case 'sale': this.sale.value = g.sale ? { ...g.sale } : { space: e.space, bid: 0, by: -1, ask: 0, in: [] }; sfx('bell', { vol: 0.35 }); this.note.value = tr(`Auction: who wants ${this.street(e.space)}?`, `Subasta: ¿quién quiere ${this.street(e.space)}?`); town.mark([e.space]); await this.rest(700); return;
      case 'bid': { const s = this.sale.peek(); if (s) this.sale.value = { ...s, bid: e.sum, by: e.p }; sfx('chip', { vol: 0.4 }); if (!me(e.p)) { host(e.p)!.speak(`${num(e.sum)}!`, undefined, 1000); await this.rest(260); } return; }
      case 'fold': if (!me(e.p)) { host(e.p)!.speak(tr('I pass', 'Paso'), undefined, 900); await this.rest(220); } return;
      case 'sold': this.sale.value = null; town.mark([]); this.note.value = e.p < 0 ? tr(`Nobody wants ${this.street(e.space)} today.`, `Hoy nadie quiere ${this.street(e.space)}.`) : tr(`${this.street(e.space)} goes to ${me(e.p) ? 'you' : name(e.p)} for ${num(e.sum)}.`, `${this.street(e.space)} es ${me(e.p) ? 'tuya' : `de ${name(e.p)}`} por ${num(e.sum)}.`); await this.rest(700); return;
      case 'horn': sfx('horn', { vol: 0.35 }); this.tag(e.p, tr('Fog horn!', '¡Sirena!')); await this.rest(400); return;
      case 'deal': { const o = e.deal; sfx('power', { vol: 0.35 }); this.note.value = tr(`${name(o.from)} and ${me(o.to) ? 'you' : name(o.to)} make a trade.`, `${name(o.from)} y ${me(o.to) ? 'tú' : name(o.to)} hacen un trato.`); for (const q of [o.from, o.to]) if (!me(q)) host(q)!.play('cheer', { times: 1 }); await this.rest(500); return; }
      case 'out': {
        const b = this.boats[e.p]; sfx('sink', { vol: 0.4 }); this.note.value = tr(`${name(e.p)} ${me(e.p) ? 'have' : 'has'} no money left.`, `${me(e.p) ? 'Te quedaste' : `${name(e.p)} se quedó`} sin dinero.`); if (!me(e.p)) { host(e.p)!.play('shrug', { times: 1 }); host(e.p)!.speak(tr('That was fun!', '¡Fue divertido!'), undefined, 1500); }
        await scope.tween(900, k => { b.position.y = -k * 0.5; b.rotation.z = k * 0.9; }, easeIn); b.visible = false; this.sync(); await this.rest(500);
      }
    }
  }

  /** Coins that fly from one to the other, with the sum over both boats. */
  private async money(from: number, to: number, sum: number, why: string) {
    const { fx, stage } = this.ctx, town = this.town!, at = this.h.players[this.h.turn].at, n = Math.min(14, 4 + Math.round(sum / 40));
    const spot = (p: number) => { if (p >= 0) { const el = document.querySelector(`[data-sailor="${p}"]`); if (el) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; } } return stage.project(town.place(p === -2 ? 14 : why === 'lap' ? 0 : at)); };
    const add = (p: number, k: number) => { this.cash.value = this.cash.peek().map((c, q) => (q === p ? c + k : c)); };
    if (why === 'rent' || why === 'lap' || why === 'cove' || why === 'fog' || why === 'card') {
      const a = this.called(from), b = this.called(to);
      this.note.value = why === 'rent' ? (from === 0 ? tr(`You pay ${b} ${num(sum)} rent.`, `Pagas ${num(sum)} de renta a ${b}.`) : tr(`${a} pays ${to === 0 ? 'you' : b} ${num(sum)} rent.`, `${a} ${to === 0 ? 'te paga' : 'paga'} ${num(sum)} de renta${to === 0 ? '' : ` a ${b}`}.`))
        : why === 'lap' ? (to === 0 ? tr(`Once around the harbor: +${num(sum)} for you.`, `Una vuelta al puerto: +${num(sum)} para ti.`) : tr(`${b} sails past the gate: +${num(sum)}.`, `${b} pasa por la puerta: +${num(sum)}.`))
        : why === 'cove' ? (to === 0 ? tr(`You open the Treasure Cove: +${num(sum)}!`, `Abres la Cala del Tesoro: +${num(sum)}.`) : tr(`${b} empties the Treasure Cove: +${num(sum)}.`, `${b} se lleva la Cala del Tesoro: +${num(sum)}.`)) : this.note.peek();
    }
    if (from >= 0) { add(from, -sum); this.tag(from, `−${num(sum)}`, 'bad'); }
    sfx(to === 0 ? 'coins' : 'take', { vol: 0.35 }); if (from !== to) fx.coins(spot(from), spot(to), n);
    if (why === 'rent') { const a = this.hosts.get(this.who[from]), b = this.hosts.get(this.who[to]); if (from && sum >= 100) { a!.play('shrug', { times: 1 }); a!.speak(tr('Ouch!', '¡Uy!'), undefined, 900); } if (to > 0) { b!.play('cheer', { times: 1 }); if (from === 0) b!.speak(tr('Thank you!', '¡Gracias!'), undefined, 1100); } if (from === 0) buzz(sum >= 150); }
    await this.rest(why === 'build' || why === 'sell' || why === 'shut' || why === 'open' ? 90 : 430);
    if (to >= 0) { add(to, sum); this.tag(to, `+${num(sum)}`); }
    town.pot(this.h.cove); await this.rest(why === 'build' || why === 'sell' || why === 'shut' || why === 'open' ? 40 : 420);
  }
  /** A word that rises from a boat. */
  private tag(p: number, text: string, cls = '') {
    const { labels, scope } = this.ctx, b = this.boats[p]; if (!b) return; const l = labels.add(scope, b.position.clone(), `gain ${cls}`, 0.62); l.set(text); l.show(true);
    scope.run(async () => { await scope.tween(1150, k => l.to(b.position, 0.62 + k * 0.35), easeOut); l.show(false); await scope.wait(200); l.remove(); });
  }
  private async throw(p: number, d: [number, number]) {
    const { scope, fx, stage, labels } = this.ctx, { raft: r } = this.p, me = p === 0, s = this.seats[p - 1];
    for (const o of this.dice) { this.raft.remove(o); o.geometry.userData.shared = true; }
    this.dice = [0, 1].map(() => new Die(DIE, look(this.who[p]))); this.raft.add(...this.dice);
    const hx = r.w / 2 - 0.06, hz = r.d / 2 - 0.05, from = me ? { x: -0.5, y: 0.8, z: 1.5 } : { x: s.x - r.x, y: 1.3, z: s.z - r.z + 0.4 }, far = Math.hypot(from.x, from.z);
    const toss = new Toss({ count: 2, size: DIE, walls: { x0: -hx, x1: hx, z0: -hz, z1: hz }, from, aim: { x: (this.rng() - 0.5) * 0.4, z: (this.rng() - 0.5) * 0.1 }, flight: me ? 0.34 : Math.min(0.62, 0.3 + far * 0.07) }, this.rng);
    this.hosts.get(this.who[p])?.play('cheer', { times: 1, speed: 1.5 }); sfx('whoosh', { vol: 0.22, rate: 1.3 }); if (me) this.note.value = '';
    await toss.play(scope, this.dice, d);
    const l = labels.add(scope, new THREE.Vector3(r.x, 0.55, r.z), 'total on'); l.set(String(d[0] + d[1])); l.show(true); scope.run(async () => { await scope.wait(1300); l.show(false); await scope.wait(200); l.remove(); });
    if (d[0] === d[1]) { fx.stars(stage.project(new THREE.Vector3(r.x, 0.3, r.z)), 7); sfx('gem', { vol: 0.4 }); this.note.value = tr('A pair!', '¡Un par!'); }
    await this.rest(260);
  }

  private async over() {
    const { h } = this, order = ranking(h), won = h.winner === 0, best = order[0], rich = (p: number) => (h.players[p].out ? tr('out', 'fuera') : num(wealth(h, p)));
    this.clean(); this.sync(); this.victor = won ? null : this.hosts.get(this.who[best]) ?? null; this.now.value = best; if (won) this.ctx.feat('tycoon');
    const lines = order.map((p, k) => [`${k + 1}. ${this.called(p)}`, rich(p)] as [string, string]), out = h.players[0].out;
    await this.finish(won, won ? tr('The harbor is yours!', '¡El puerto es tuyo!') : tr(`${this.called(best)} wins`, `Gana ${this.called(best)}`),
      won ? tr(`After ${h.round} rounds nobody has a richer harbor than you.`, `Tras ${h.round} rondas nadie tiene un puerto más rico que el tuyo.`) : out ? tr('Your harbor is sold. Next time, keep some coins for the rent.', 'Tu puerto se vendió. La próxima vez guarda monedas para la renta.') : tr('Coins, places and floors all count.', 'Cuentan las monedas, los lugares y los pisos.'), lines, won ? wealth(h, 0) : undefined);
  }

  /* ---------- Fingers and keys ---------- */
  private touch(x: number, y: number) {
    if (this.phase.peek() === 'over' || !this.town) return;
    if (this.card.peek()) return this.closeCard();
    const { stage, scope } = this.ctx, r = this.p.raft, a = stage.project(new THREE.Vector3(r.x, 0.1, r.z)); let best = -1, near = 46;
    this.p.plots.forEach((q, i) => { for (const v of [this.town!.place(i), new THREE.Vector3(q.boat[0], 0.1, q.boat[1])]) { const s = stage.project(v), d = Math.hypot(s.x - x, s.y - y); if (d < near) { near = d; best = i; } } });
    if (this.ask.peek() === 'roll' && Math.hypot(a.x - x, a.y - y) < 60 && near > 30) return this.rollNow();
    if (best >= 0) { sfx('tap', { vol: 0.35 }); this.page.value = { k: 'place', i: best }; return; }
    if (this.phase.peek() === 'busy') scope.hurry(700);
  }
  private key(k: string) {
    if (this.sheet.peek() || this.page.peek()) { if (k === 'Escape' && this.page.peek()) { this.page.value = null; return true; } return false; }
    const go = k === 'Enter' || k === ' ', no = k === 'Escape', ask = this.ask.peek();
    if (this.card.peek() && (go || no)) { this.closeCard(); return true; }
    if (this.offer.peek() && (go || no)) { this.say(go); return true; }
    if (go && ask === 'roll') { this.rollNow(); return true; }
    if (go && ask === 'buy') { this.take(); return true; }
    if (go && ask === 'bid') { this.more(10); return true; }
    if (no && ask === 'buy') { this.letGo(); return true; }
    if (no && ask === 'bid') { this.pass(); return true; }
    return false;
  }

  /** The bulb: what a careful player would do. */
  help() {
    const g = this.h, s = g.players[0], ask = this.ask.peek(); if (this.offer.peek()) { const o = this.offer.peek()!; this.tip.value = this.fair(o) ? 'yes' : 'no'; this.note.value = this.fair(o) ? tr('That is a good trade for you.', 'Es un buen trato para ti.') : tr('You would give too much.', 'Darías demasiado.'); return; }
    if (ask === 'buy') { const yes = wantsToBuy(g, 0, 3); this.tip.value = yes ? 'buy' : 'auction'; this.note.value = yes ? tr('Buy it: it is worth it.', 'Cómprala: vale la pena.') : tr('Keep your coins this time.', 'Esta vez guarda tus monedas.'); return; }
    if (ask === 'bid') { const top = Math.floor(Math.min(s.cash, worth(g, 0, g.sale!.space)) / 10) * 10, yes = !!wantsToBid(g, 0, 3, this.rng) && g.sale!.bid < top; this.tip.value = yes ? 'more' : 'pass'; this.note.value = yes ? tr(`Worth up to ${num(top)} to you.`, `Para ti vale hasta ${num(top)}.`) : tr('Too expensive now. Pass.', 'Ya es muy cara. Pasa.'); return; }
    if (ask === 'debt') { this.tip.value = 'raise'; this.note.value = tr('Close places that bring little rent first.', 'Cierra primero los lugares que dan poca renta.'); return; }
    if (ask !== 'roll') return;
    const keep = 60 + danger(g, 0), i = bestBuild(g, 0, keep);
    if (i >= 0) { this.tip.value = 'mine'; this.town!.mark([i]); this.note.value = tr(`Build on ${this.street(i)} first.`, `Primero construye en ${this.street(i)}.`); return; }
    const shutOne = g.deeds.findIndex((d, j) => d?.p === 0 && d.shut && s.cash > openCost(j) + keep);
    if (shutOne >= 0) { this.tip.value = 'mine'; this.town!.mark([shutOne]); this.note.value = tr(`Open ${this.street(shutOne)} again.`, `Abre otra vez ${this.street(shutOne)}.`); return; }
    this.tip.value = 'roll'; this.note.value = s.fog && s.cash > 400 ? tr('Pay to leave the fog, then roll.', 'Paga para salir de la niebla y tira.') : tr('Just roll.', 'Solo tira.'); if (s.fog && s.cash > 400) this.tip.value = 'leave';
  }
  /** Whether a friend's offer is good for the player. */
  fair(o: Deal) { const value = (l: number[]) => l.reduce((a, i) => a + worth(this.h, 0, i), 0); return value(o.give) + o.cash >= value(o.take) * 0.95; }
  rent(i: number) { return rentOf(this.h, i); }
}

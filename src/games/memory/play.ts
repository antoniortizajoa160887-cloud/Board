/** Memory on the beach: pairs of painted cards on a mat, alone or against a friend, and a tide that trades cards. */
import * as THREE from 'three';
import { signal } from '@preact/signals';
import { all, type CharacterId } from '../../engine/assets';
import { say, sfx } from '../../engine/audio';
import { announceEnd } from '../../kit/voice';
import type { Label } from '../../engine/labels';
import { Beach } from '../../kit/beach';
import { CARD_T, CardMesh, flipCard, loadCards, moveCard } from '../../kit/cards';
import type { Shout } from '../../kit/casino';
import { Host } from '../../kit/host';
import { loadPics, picFace } from '../../kit/pics';
import { glide } from '../../kit/nest';
import type { Rival } from '../../kit/rivals';
import { lang, tr, two, type Two } from '../../lang';
import { deal, olliePick, SIZES, stars } from '../../rules/memory';
import { PIC_IDS, picName } from '../../rules/pictures';
import { makeRng } from '../../rules/rng';
import { feat } from '../../state/progress';
import { addChips, pref, setPref } from '../../state/save';
import type { Ctx } from '../registry';

export type Who = 'alone' | 'coral' | 'ollie' | 'pip';
export const COUNTS = SIZES;
/** How much of what a friend sees stays in mind, and the chips for each pair when you win. */
export const RIVALS: Record<Who, Rival & { keep: number; pay: number; hello: Two }> = {
  alone: { who: 'zip', name: ['Alone', 'A solas'], keep: 0, pay: 0, hello: ['Find all the pairs!', '¡Encuentra todas las parejas!'], note: ['Find every pair in few turns, for up to three stars.', 'Encuentra las parejas en pocos turnos: hasta tres estrellas.'] },
  coral: { who: 'coral', name: ['Coral', 'Coral'], keep: 0.3, pay: 15, hello: ['Oh, I forget everything, darling.', 'Ay, yo todo lo olvido, cariño.'], note: ['Coral forgets a lot. Good for a start.', 'Coral olvida mucho. Bien para empezar.'] },
  ollie: { who: 'ollie', name: ['Ollie', 'Ollie'], keep: 0.62, pay: 30, hello: ['Eyes open! Good luck.', '¡Ojos abiertos! Suerte.'], note: ['Ollie remembers about two cards in three.', 'Ollie recuerda dos de cada tres cartas.'] },
  pip: { who: 'pip', name: ['Pip', 'Pip'], keep: 0.93, pay: 50, hello: ['I never forget a card.', 'Yo nunca olvido una carta.'], note: ['Pip hardly ever forgets a card.', 'A Pip casi nunca se le olvida una carta.'] },
};
const CW = 0.77, CH = 1.03, REST = 0.014;

export class Memory {
  readonly phase = signal<'busy' | 'play' | 'over'>('busy');
  readonly turn = signal<0 | 1>(0);
  readonly pairs = signal<[number, number]>([0, 0]);
  readonly turns = signal(0);
  readonly misses = signal(0);
  readonly shout = signal<Shout | null>(null);
  readonly sheet = signal(false);
  readonly gain = signal(0);
  readonly rival = signal<Who>(pref<string>('memory.rival', 'ollie') as Who);
  readonly count = signal<number>(pref<number>('memory.count', 16));
  readonly waves = signal(pref<number>('memory.tide', 1) === 1);
  /** Rows of the game on the mat now (the sheet may already show other choices). */
  size = 16;
  against: Who = 'ollie';

  private beach!: Beach;
  private readonly hosts = new Map<CharacterId, Host>();
  private host: Host | null = null;
  private plates: Label[] = [];
  private deck: number[] = [];
  private pics: string[] = [];
  private cards: CardMesh[] = [];
  private gone: boolean[] = [];
  private first = -1;
  private seen = new Map<number, number>();
  private grid = { cols: 4, rows: 4 };
  private sinceTide = 0;
  private readonly rng = makeRng((Math.random() * 2 ** 32) >>> 0);

  constructor(private readonly ctx: Ctx) {}

  get wide() { const { w, h } = this.ctx.stage.safe; return w > h * 1.15; }
  get best() { return pref<number>(`memory.best${this.size}`, 0); }

  async open() {
    const { ctx } = this, { scope, stage, root, input, labels } = ctx;
    if (!RIVALS[this.rival.peek()]) this.rival.value = 'ollie';
    this.beach = new Beach(scope); root.add(this.beach);
    await all([loadCards(), loadPics(), this.friend(RIVALS[this.rival.peek()].who)], ctx.loading);
    this.plates = [0, 1].map(() => labels.add(scope, new THREE.Vector3(), 'seat'));
    scope.onEnd(stage.onResize(() => this.settle(0)));
    let was = lang.peek();
    scope.onEnd(lang.subscribe(l => { if (l === was) return; was = l; this.cards.forEach((c, i) => { c.body.material[0] = picFace(this.pics[this.deck[i]]); }); this.names(); stage.dirty(); }));
    input.onAny = () => { if (this.phase.peek() === 'busy') scope.hurry(); };
    void scope.run(() => this.start());
  }

  private async friend(who: CharacterId) {
    let h = this.hosts.get(who);
    if (!h) { h = await Host.seat(this.ctx, who, { sink: 0, lean: 0 }); this.hosts.set(who, h); }
    for (const o of this.hosts.values()) o.visible = o === h;
    this.host = h;
  }

  // ---- places ----
  private place(i: number) { const { cols, rows } = this.grid; return { x: ((i % cols) - (cols - 1) / 2) * CW, z: (Math.floor(i / cols) - (rows - 1) / 2) * CH }; }

  /** Where a found pair goes: in front of the player and beside the friend. */
  private home(side: 0 | 1, k: number, second: number) {
    const X = (this.grid.cols * CW) / 2, Z = (this.grid.rows * CH) / 2, y = 0.02 + k * CARD_T * 1.4 + second * CARD_T;
    if (this.wide) return { x: (side ? -1 : 1) * (X + 0.78 + (k % 3) * 0.44) + second * 0.05, z: (side ? 0.55 : -Z + 0.42) + Math.floor(k / 3) * 0.5, y, scale: 0.5, turn: 0 };
    const step = Math.min(0.42, (X * 2 - 1.3) / (this.size / 2 - 1));
    return side ? { x: 0.72 + k * Math.min(0.3, (X - 0.95) / 12) + second * 0.04, z: -Z - 0.62, y, scale: 0.42, turn: 0 } : { x: -X + 0.22 + k * step + second * 0.05, z: Z + 0.62, y, scale: 0.5, turn: 0 };
  }

  /** The mat, the friend and the camera for this number of cards and this screen. */
  private settle(ms = 700) {
    const { stage } = this.ctx, wide = this.wide, n = this.size;
    // The rows and columns that give the biggest cards on this screen.
    // (measured from the screen itself: the bars around the free area may still be settling in while a game opens)
    const low = wide && stage.height < 500, w = low ? stage.width - 330 : stage.width, h = stage.height - (low ? 70 : wide ? 170 : 190);
    const side = wide ? 4.1 : 0.3, ends = wide ? 1.2 : 2.6;
    let cols = 4, most = 0;
    for (let c = 3; c <= 10; c++) if (n % c === 0) { const k = Math.min(w / (c * CW + side), h / (((n / c) * CH + ends) * 0.9)); if (k > most) { most = k; cols = c; } }
    this.grid = { cols, rows: n / cols };
    const X = (cols * CW) / 2, Z = (this.grid.rows * CH) / 2;
    this.beach.lay(X * 2 + 0.3, Z * 2 + 0.55, wide ? -Z - 0.75 : -Z - 1.35, n);
    this.host?.sit(wide ? { x: -X - 1.2, z: -Z + 1.15, turn: 24, size: 1.75, sink: 0, lean: 14, bubble: [0.8, 0.9] } : { x: -0.1, z: -Z - 0.72, turn: 0, size: 1.4, sink: 0, lean: 16, bubble: [0.75, 0.85] });
    this.cards.forEach((c, i) => { if (!this.gone[i]) { const p = this.place(i); c.position.set(p.x, REST, p.z); } });
    for (const s of [0, 1] as const) this.won[s].forEach((c, k) => { const h = this.home(s, k >> 1, k & 1); c.position.set(h.x, h.y, h.z); c.scale.setScalar(h.scale); });
    stage.shadowBox(Math.max(X, Z) + 1.4, 0, 0);
    stage.view(wide
      ? { pitch: 63, fov: 27, see: [[-X - 2.1, 0, Z + 0.1], [X + 2, 0, Z + 0.1], [0, 0, Z + 0.35], [0, 0, -Z - 0.7], [-X - 1.2, 1.5, -Z + 0.6]], align: 0.2, pad: 0.012 }
      : { pitch: 66, fov: 26, see: [[-X - 0.12, 0, Z], [X + 0.12, 0, Z], [0, 0, Z + 0.95], [0, 1.3, -Z - 1.1]], align: 0.1, pad: 0.01 }, ms);
    const at = (p: Label, x: number, z: number, y = 0) => p.to(new THREE.Vector3(x, y, z));
    if (wide) { at(this.plates[0], X + 1.22, -Z - 0.2); at(this.plates[1], -X - 1.2, -Z + 1.5); } else { at(this.plates[0], X - 0.36, Z + 0.62); at(this.plates[1], -1.12, -Z - 0.98); }
    this.names();
    stage.dirty();
  }

  private names() {
    const vs = this.against !== 'alone', t = this.turn.peek(), on = this.phase.peek() !== 'over', [a, b] = this.pairs.peek();
    if (!this.plates.length) return;
    this.plates[0].look(`seat ${on && vs && !t ? 'on' : ''}`); this.plates[1].look(`seat ${on && vs && t ? 'on' : ''}`);
    this.plates[0].set(`${tr('You', 'Tú')}\n${a}`); this.plates[1].set(vs ? `${two(RIVALS[this.against].name)}\n${b}` : '');
  }

  private won: [CardMesh[], CardMesh[]] = [[], []];

  // ---- a game ----
  async start() {
    const { ctx } = this, { scope, root, input } = ctx, r = RIVALS[this.rival.peek()];
    this.phase.value = 'busy'; this.sheet.value = false; this.shout.value = null;
    setPref('memory.rival', this.rival.peek()); setPref('memory.count', this.count.peek()); setPref('memory.tide', this.waves.peek() ? 1 : 0);
    // Last game's cards slide away under the next wave of cards.
    const old = [...this.cards];
    if (old.length) { sfx('take', { vol: 0.6 }); await Promise.all(old.map((c, i) => glide(scope, c, { x: 3.2, z: 5, y: 0.1, up: false }, 300, { delay: i * 12, sound: null }))); }
    for (const c of old) c.removeFromParent();
    this.size = this.count.peek(); this.against = this.rival.peek();
    this.cards = []; this.won = [[], []]; this.seen.clear(); this.first = -1; this.sinceTide = 0;
    this.pairs.value = [0, 0]; this.turns.value = 0; this.misses.value = 0; this.turn.value = 0;
    await this.friend(r.who);
    this.deck = deal(this.rng, this.size, PIC_IDS.length); this.pics = [...PIC_IDS]; this.gone = this.deck.map(() => false);
    this.settle();
    this.host!.play('wave', { times: 1 }); this.host!.speak(two(r.hello), undefined, 2000);
    sfx('shuffle', { vol: 0.7 });
    this.cards = this.deck.map((p, i) => {
      const c = new CardMesh(null);
      c.body.material[0] = picFace(this.pics[p]);
      c.position.set(0, 0.3 + i * CARD_T, 5.4); c.tag = i;
      root.add(c);
      input.tap(scope, c, () => { void this.tap(this.cards.indexOf(c)); }, { when: () => this.phase.peek() === 'play' && this.turn.peek() === 0 && !c.shown && !this.gone[this.cards.indexOf(c)], reach: 18 });
      return c;
    });
    await Promise.all(this.cards.map((c, i) => moveCard(scope, c, { ...this.place(i), y: REST, turn: 0, up: false }, 420, { delay: 200 + i * 46, sound: i % 2 ? null : 'card', lift: 0.5 })));
    // The phone may have been turned while the cards were on their way.
    this.cards.forEach((c, i) => { const at = this.place(i); c.position.set(at.x, REST, at.z); });
    this.begin(0);
  }

  private begin(side: 0 | 1) {
    this.turn.value = side; this.first = -1; this.names();
    if (side === 0) { this.phase.value = 'play'; this.host!.relax(); } else { this.phase.value = 'busy'; void this.ctx.scope.run(() => this.theirs()); }
  }

  private async open1(i: number) {
    const c = this.cards[i], { scope } = this.ctx;
    this.host!.look(c.position.x, c.position.z, 0.75);
    await flipCard(scope, c, true, 330, { sound: 'flip' });
    // Everybody remembers what they saw, some better than others.
    const keep = RIVALS[this.against].keep;
    if (this.rng() < keep) this.seen.set(i, this.deck[i]); else this.seen.delete(i);
  }

  async tap(i: number) {
    if (this.phase.peek() !== 'play' || this.turn.peek() !== 0 || this.gone[i] || i === this.first || i < 0) return;
    if (this.first < 0) { this.first = i; void this.ctx.scope.run(() => this.open1(i)); return; }
    this.phase.value = 'busy';
    await this.ctx.scope.run(async () => { await this.open1(i); await this.judge(this.first, i, 0); });
  }

  private async theirs() {
    const { scope } = this.ctx, h = this.host!;
    h.play('think', { times: 1 });
    await scope.wait(620);
    const shut = this.gone.map(Boolean), pick = async (first?: number) => {
      const i = olliePick(this.deck, shut, this.seen, this.rng, first), c = this.cards[i];
      h.look(c.position.x, c.position.z, 0.75); void h.point(c.position.x, c.position.z);
      await scope.wait(330); await this.open1(i); return i;
    };
    const a = await pick(); await scope.wait(460);
    const b = await pick(a);
    await this.judge(a, b, 1);
  }

  private async judge(a: number, b: number, side: 0 | 1) {
    const { ctx } = this, { scope, fx, stage } = ctx, h = this.host!, A = this.cards[a], B = this.cards[b], vs = this.against !== 'alone';
    if (!side || vs) this.turns.value++;
    this.sinceTide++;
    if (this.deck[a] === this.deck[b]) {
      const id = this.pics[this.deck[a]];
      await scope.wait(150);
      sfx('bell'); void say(`pic/${id}`, { cut: true });
      for (const c of [A, B]) { c.light(1); fx.sparks(stage.project(c.position), '#ffd873', 9); }
      this.cry(two(picName(id)), 'win', 1100);
      await scope.tween(420, k => { for (const c of [A, B]) { c.position.y = REST + Math.sin(k * Math.PI) * 0.5; c.rotation.z = Math.sin(k * Math.PI * 2) * 0.16; } });
      this.gone[a] = this.gone[b] = true; this.seen.delete(a); this.seen.delete(b);
      const k = this.pairs.peek()[side], two2 = [A, B] as const;
      this.won[side].push(A, B);
      await Promise.all(two2.map((c, j) => { c.light(0); return moveCard(scope, c, { ...this.home(side, k, j), up: true }, 460, { delay: j * 70, lift: 0.5 }); }));
      this.pairs.value = this.pairs.peek().map((n, s) => (s === side ? n + 1 : n)) as [number, number];
      sfx('gem', { rate: 0.9 + k * 0.03, vol: 0.7 });
      if (side) h.play('cheer', { times: 1 }); else if (!vs) h.play(k % 3 === 2 ? 'dance' : 'cheer', { times: 1 });
      if (this.gone.every(Boolean)) { await this.end(); return; }
      this.begin(side);
      return;
    }
    if (!side) this.misses.value++;
    await scope.wait(side ? 820 : 900);
    sfx('no', { vol: 0.35 });
    await Promise.all([flipCard(scope, A, false, 300, { sound: 'card' }), flipCard(scope, B, false, 300, { sound: null, delay: 60 })]);
    if (this.waves.peek() && this.sinceTide >= (vs ? 6 : 5) && this.gone.filter(g => !g).length > 4) await this.wave();
    this.begin(vs ? (side ? 0 : 1) : 0);
  }

  /** The tide comes in, two cards trade places, and it goes out again. */
  private async wave() {
    const { scope } = this.ctx, left = this.cards.map((_, i) => i).filter(i => !this.gone[i]), a = left[Math.floor(this.rng() * left.length)], rest = left.filter(i => i !== a), b = rest[Math.floor(this.rng() * rest.length)];
    this.sinceTide = 0;
    this.cry(tr('The tide comes in!', '¡Sube la marea!'), 'push', 3600);
    sfx('splash', { vol: 0.6 });
    const A = this.cards[a], B = this.cards[b], trade = { on: false }, bob = scope.frame((_, now) => {
      // Cards float up as soon as the water is under them.
      for (const i of left) { const c = this.cards[i], k = Math.min(1, Math.max(0, (this.beach.edge - c.position.z + 0.3) * 2)), busy = trade.on && (i === a || i === b); c.position.y = REST + k * (0.075 + 0.013 * Math.sin(now / 260 + i)) + (busy ? 0.03 : 0); c.rotation.z = k * 0.03 * Math.sin(now / 300 + i * 2); }
    }, true);
    A.light(0.9, '#7df0dc'); B.light(0.9, '#7df0dc');
    await this.beach.tide(scope, async () => {
      await scope.wait(120);
      const p = this.place(a), q = this.place(b), mid = Math.hypot(p.x - q.x, p.z - q.z) * 0.22;
      trade.on = true; sfx('slide', { vol: 0.6 });
      await scope.tween(1050, k => {
        const w = Math.sin(k * Math.PI) * mid, dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1;
        A.position.x = p.x + dx * k - (dz / l) * w; A.position.z = p.z + dz * k + (dx / l) * w; B.position.x = q.x - dx * k + (dz / l) * w; B.position.z = q.z - dz * k - (dx / l) * w;
        A.rotation.y = Math.sin(k * Math.PI) * 0.5; B.rotation.y = -A.rotation.y;
      });
      trade.on = false;
    });
    bob();
    for (const i of left) { const c = this.cards[i]; c.position.y = REST; c.rotation.set(0, 0, 0); c.light(0); }
    // The two cards belong to each other's places now.
    [this.cards[a], this.cards[b]] = [B, A]; [this.deck[a], this.deck[b]] = [this.deck[b], this.deck[a]];
    const sa = this.seen.get(a), sb = this.seen.get(b), saw = this.rng() < RIVALS[this.against].keep + 0.1;
    if (saw) { this.seen.delete(a); this.seen.delete(b); if (sb !== undefined) this.seen.set(a, sb); if (sa !== undefined) this.seen.set(b, sa); }
  }

  private cries = 0;
  private cry(text: string, tone: Shout['tone'], ms: number) {
    const n = ++this.cries, { stage } = this.ctx, Z = (this.grid.rows * CH) / 2;
    this.shout.value = { text, tone, at: this.wide ? stage.safe.y + 4 : stage.project(new THREE.Vector3(0, 0, -Z - 0.18)).y - 20 };
    void this.ctx.scope.wait(ms).then(() => { if (n === this.cries) this.shout.value = null; }).catch(() => {});
  }

  private async end() {
    const { ctx } = this, { scope, fx } = ctx, vs = this.against !== 'alone', [a, b] = this.pairs.peek(), won = vs ? a > b : true, half = this.size / 2;
    const s = stars(half, this.turns.peek()), gain = vs ? (a > b ? half * RIVALS[this.against].pay : a === b ? half * 5 : a * 2) : half * 5 * s;
    this.gain.value = gain; this.shout.value = null;
    addChips(gain);
    if (!vs && (!this.best || this.turns.peek() < this.best)) setPref(`memory.best${this.size}`, this.turns.peek());
    if (this.misses.peek() <= 5 && this.size >= 16 && (!vs || won)) feat('memory');
    await scope.wait(350);
    announceEnd(a === b && vs ? null : won);
    if (won) { sfx('bigwin'); fx.confetti(90); this.host!.play(vs ? 'shrug' : 'victory', { times: 1 }); } else { sfx(a === b ? 'level' : 'lose'); this.host!.play('victory', { times: 1 }); }
    ctx.played({ won: vs ? won : s >= 2, gain, score: vs ? undefined : Math.round((half / this.turns.peek()) * 1000) });
    await scope.wait(1500);
    this.phase.value = 'over'; this.names();
  }

  /** For the screen checks. */
  get test() { return { deck: this.deck, gone: this.gone, first: this.first }; }
}

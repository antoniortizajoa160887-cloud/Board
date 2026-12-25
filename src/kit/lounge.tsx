/**
 * What the family card games share: up to three friends around the table, who pays how much into the
 * pot, whose turn it is, and the strip at the bottom for setting up, playing and the result.
 */
import * as THREE from 'three';
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import type { CharacterId } from '../engine/assets';
import { sfx } from '../engine/audio';
import { announceEnd } from './voice';
import type { Label } from '../engine/labels';
import type { View } from '../engine/stage';
import type { Ctx } from '../games/registry';
import { lang, num, short, tr, two, type Two } from '../lang';
import { makeRng } from '../rules/rng';
import { addChips, chips, pref, setPref } from '../state/save';
import { BetStepper, Btn, Dock, Row, Segment } from '../ui/parts';
import { tooFew } from './bets';
import type { Shout, Tone } from './casino';
import { Host, type Seat } from './host';
import { Fan } from './nest';
import { ellipse, type P2 } from './shapes';
import { printBand, printEdge, Table, type Print, type TableOptions } from './table';

export interface Pal { who: CharacterId; name: string; size: number; hello: Two; glad: Two; sad: Two }
export const PALS: Pal[] = [
  { who: 'coral', name: 'Coral', size: 1.5, hello: ['I sorted my cards already.', 'Ya ordené mis cartas.'], glad: ['Exactly as planned!', '¡Tal como lo planeé!'], sad: ['That was not in my plan.', 'Eso no estaba en mi plan.'] },
  { who: 'pip', name: 'Pip', size: 1.36, hello: ['Can I go first? Can I?', '¿Puedo empezar yo? ¿Puedo?'], glad: ['Wheee! I did it!', '¡Yupi! ¡Lo logré!'], sad: ['Oh no, oh no!', '¡Ay no, ay no!'] },
  { who: 'zip', name: 'Zip', size: 1.44, hello: ['Fast hands, fast cards!', '¡Manos rápidas, cartas rápidas!'], glad: ['Too fast for you!', '¡Demasiado rápido para ustedes!'], sad: ['Hey! Not fair!', '¡Oye! ¡No es justo!'] },
  { who: 'moe', name: 'Moe', size: 1.56, hello: ['Take your time. I will.', 'Con calma. Yo la tendré.'], glad: ['Slow and steady.', 'Despacio y con buena letra.'], sad: ['Hm. Well, well.', 'Hum. Vaya, vaya.'] },
  { who: 'ollie', name: 'Ollie', size: 1.58, hello: ['My evening off. Deal me in!', 'Es mi noche libre. ¡Repártanme!'], glad: ['The dealer wins!', '¡Gana el crupier!'], sad: ['I only deal well.', 'Solo sé repartir.'] },
];

export interface Rival { pal: Pal; host: Host; fan: Fan; plate: Label; note: Label; spot: Spot }
export interface Spot { chair: Seat; plate: [number, number, number]; fan: { x: number; y: number; z: number; turn: number }; size: number }
export interface Around { wide: boolean; shape: P2[]; spots: Spot[]; view: View; shadow: [number, number, number]; band: number }

const RAD = Math.PI / 180;

/** Seats for `n` friends on the far side of a round table (phones) or a long one (computers). */
export function around(n: number, wide: boolean, squat = 0): Around {
  const o = wide
    ? { rx: 4.1, rz: 2.2, cz: 0.55, at: [[0], [-34, 34], [-52, 0, 52]], grow: [1.5, 1.44, 1.36], back: 0.5, fan: -0.42, size: 0.72 }
    : { rx: 2.2, rz: 2.2, cz: 1.0, at: [[0], [-23, 23], [-37 - 5 * squat, 0, 37 + 5 * squat]], grow: [1.36, 1.28, 1.16], back: 0.42, fan: -0.34, size: 0.56 };
  const ring = (deg: number, d: number): P2 => [(o.rx + d) * Math.sin(deg * RAD), o.cz - (o.rz + d) * Math.cos(deg * RAD)];
  const spots = o.at[n - 1].map((a): Spot => {
    const [x, z] = ring(a * (wide ? 1 : n > 2 ? 0.96 : 1.12), o.back), [px, pz] = ring(a, 0.08), [fx, fz] = ring(a * 0.95, o.fan), side = Math.sign(a), grow = o.grow[n - 1] - squat * [0.32, 0.2, 0][n - 1];
    return {
      chair: { x, z, turn: -a * 0.7, size: grow * 1.45, sink: grow * 0.52, lean: 30, bubble: wide ? [side ? side * 0.9 : 1.05, 0.98] : [side ? -side * 0.5 : 0.95, side ? 1.42 * grow / 1.16 : 1.1] },
      plate: [px, wide ? 0.2 : 0.16, pz + (wide ? 0.12 : 0.1)],
      fan: { x: fx, y: 0.36 * (o.size / 0.56), z: fz, turn: -a * RAD * 0.55 },
      size: o.size,
    };
  });
  return {
    wide, spots, band: wide ? 0.36 : 0.32, shape: ellipse(o.rx, o.rz, 96, 0, o.cz),
    view: wide
      ? { pitch: 57, fov: 30, see: [[-4.3, 0, 0.6], [4.3, 0, 0.6], [0, 1.5, -2.3], [0, 0, 3.05]], align: 0, pad: 0.01 }
      : { pitch: 62, fov: 32, see: [[-1.72, 0, 1.9], [1.72, 0, 1.9], [0, 1.15, -1.72], [0, 0, 2.9]], align: -0.35, pad: 0.01 },
    shadow: wide ? [4.6, 0, 0.4] : [3.4, 0, 0.6],
  };
}

export interface Result { won: boolean | null; title: string; text: string; gain: number }
export const LOUNGE_STAKES = [0, 50, 250, 1000, 5000, 25000];

export abstract class Lounge {
  readonly phase = signal<'busy' | 'setup' | 'play' | 'over'>('busy');
  readonly status = signal('');
  readonly shout = signal<Shout | null>(null);
  readonly party = signal<{ level: number; amount: number; title?: string } | null>(null);
  readonly result = signal<Result | null>(null);
  readonly wide = signal(false);
  readonly rivals: ReturnType<typeof signal<number>>;
  readonly stake: ReturnType<typeof signal<number>>;

  protected readonly rng = makeRng((Math.random() * 2 ** 32) >>> 0);
  protected table!: Table;
  protected plan!: Around;
  protected crew: Rival[] = [];
  private readonly known = new Map<CharacterId, Host>();
  private paid = 0;
  /** What lies in the middle and has to move when the table changes its shape. */
  protected abstract readonly felt: Pick<TableOptions, 'felt' | 'rail' | 'planks' | 'rope'>;
  protected abstract print(g: CanvasRenderingContext2D, at: Print): void;
  /** Puts everything in its place for the current shape. */
  protected abstract settle(): void;
  protected abstract game(): Promise<void>;

  /** `most` friends can play; the first of `order` is always there. */
  constructor(readonly ctx: Ctx, private readonly key: string, protected readonly order: CharacterId[], readonly most = 3) {
    this.rivals = signal<number>(Math.min(most, Math.max(1, pref<number>(`${key}.n`, most)))) as typeof this.rivals;
    this.stake = signal<number>(pref<number>(`${key}.stake`, 0)) as typeof this.stake;
  }

  protected get n() { return this.rivals.value as number; }
  /** Who sits at the table, from the player's left hand on. */
  get friends() { return this.order.slice(0, this.n).map(id => PALS.find(x => x.who === id)!); }
  protected get isWide() { const { w, h } = this.ctx.stage.safe; return w > h * 1.15; }

  protected live() {
    const { ctx } = this;
    ctx.input.onAny = () => { if (this.phase.peek() === 'busy') ctx.scope.hurry(500); };
    let was = lang.peek();
    ctx.scope.onEnd(lang.subscribe(l => { if (l !== was) { was = l; this.table.reprint(); this.names(); ctx.stage.dirty(); } }));
    ctx.scope.onEnd(ctx.stage.onResize(() => { if (this.isWide !== this.wide.peek()) void this.build(); }));
    // Leaving in the middle gives the stake back.
    ctx.scope.onEnd(() => { ctx.input.onAny = null; if (this.paid) { addChips(this.paid); setPref('table', 0); } });
  }

  /** The table, the friends and the camera, for this screen and this number of friends. */
  protected async build() {
    const { ctx } = this, { stage, root, scope } = ctx, wide = this.isWide, { w, h } = stage.safe;
    this.wide.value = wide;
    const p = this.plan = around(this.n, wide, wide ? 0 : Math.min(1, Math.max(0, 1.45 - h / w) / 0.35));
    this.table?.removeFromParent();
    this.table = new Table({ ...this.felt, shape: p.shape, print: (g, at) => { printBand(g, at, p.shape, p.band - 0.06, p.band + 0.06); printEdge(g, at, p.shape, p.band + 0.09, 0.01); this.print(g, at); } });
    root.add(this.table);
    stage.shadowBox(...p.shadow);
    stage.view(p.view, this.phase.peek() === 'busy' ? 0 : 420);
    const pals = this.friends;
    const hosts = await Promise.all(pals.map(async pal => this.known.get(pal.who) ?? Host.seat(ctx, pal.who, {})));
    pals.forEach((pal, i) => this.known.set(pal.who, hosts[i]));
    for (const [id, host] of this.known) host.visible = pals.some(x => x.who === id);
    const was = this.crew;
    this.crew = pals.map((pal, i): Rival => {
      const spot = p.spots[i], host = hosts[i], old = was.find(r => r.pal === pal);
      host.sit({ ...spot.chair, size: spot.chair.size! * (pal.size / 1.45) });
      const plate = old?.plate ?? ctx.labels.add(scope, new THREE.Vector3(), 'seat'), note = old?.note ?? ctx.labels.add(scope, new THREE.Vector3(), 'act');
      plate.to(new THREE.Vector3(...spot.plate));
      note.to(new THREE.Vector3(spot.plate[0], spot.plate[1] + (wide ? 0.72 : 0.62), spot.plate[2]));
      const fan = old?.fan ?? new Fan(scope, spot.fan, { size: spot.size });
      fan.sit(spot.fan);
      root.add(fan);
      return { pal, host, fan, plate, note, spot };
    });
    for (const r of was) if (!this.crew.some(c => c.pal === r.pal)) { r.plate.set(''); r.note.set(''); r.fan.removeFromParent(); r.plate.remove(); r.note.remove(); }
    this.names();
    this.settle();
    stage.dirty();
  }

  /** Writes the plates of the friends; a game adds what they hold. */
  protected names() { for (const r of this.crew) { r.plate.set(r.pal.name); r.plate.look('seat'); } }

  setRivals(n: number) {
    if (this.phase.peek() !== 'setup') return;
    const more = n > this.n;
    this.rivals.value = n; setPref(`${this.key}.n`, n);
    void this.build().then(() => { if (more) { const r = this.crew[this.crew.length - 1]; r.host.play('wave'); r.host.speak(two(r.pal.hello), undefined, 1900); } });
  }
  setStake(v: number) { this.stake.value = v; setPref(`${this.key}.stake`, v); }

  start() {
    const { ctx } = this, cost = this.stake.value as number;
    if (this.phase.peek() !== 'setup' && this.phase.peek() !== 'over') return;
    if (cost && !addChips(-cost)) { tooFew(ctx); return; }
    this.paid = cost; setPref('table', cost);
    if (cost) sfx('chips');
    this.result.value = null; this.shout.value = null;
    void ctx.scope.run(() => this.game());
  }

  /** Back to choosing friends and the pot. */
  again() { if (this.phase.peek() !== 'over') return; sfx('back'); this.result.value = null; this.shout.value = null; this.reset(); this.phase.value = 'setup'; }
  protected reset() { /* a game clears its cards here */ }

  /** Pays the pot (and a prize on top) and shows how it ended. `won` null is a tie: the stake comes back. */
  protected finish(won: boolean | null, title: string, text: string, bonus = 0) {
    const { ctx } = this, gain = won ? this.paid * (this.n + 1) + bonus : won === null ? this.paid : 0, net = gain - this.paid;
    this.paid = 0; setPref('table', 0);
    if (gain) addChips(gain);
    const tone: Tone = won ? 'big' : won === null ? 'push' : 'lose';
    this.shout.value = { text: title, tone };
    announceEnd(won);
    if (won) {
      const { x, y, w, h } = ctx.stage.safe;
      sfx('bigwin'); ctx.fx.confetti(90); ctx.fx.coins({ x: x + w / 2, y: y + h * 0.5 }, { x: x + w - 70, y: 26 }, 14);
      for (const r of this.crew) r.host.play('cheer');
    } else sfx(won === null ? 'push' : 'lose');
    this.result.value = { won, title, text, gain: Math.max(0, net) };
    this.phase.value = 'over';
    ctx.played({ won, gain: Math.max(0, net) });
  }
}

/** The strip at the bottom of a family game. */
export function LoungeDock({ t, setup, play, go = ['Deal', 'Repartir'] }: { t: Lounge; setup?: ComponentChildren; play: ComponentChildren; go?: Two }) {
  const phase = t.phase.value, r = t.result.value, cost = t.stake.value as number, n = t.rivals.value as number;
  if (phase === 'setup') {
    return (
      <Dock class="lounge">
        {t.most > 1 && <Segment value={n} label={tr('Friends at the table', 'Amigos en la mesa')} onChange={v => t.setRivals(v)}
          options={Array.from({ length: t.most }, (_, i) => [i + 1, i ? tr(`${i + 1} friends`, `${i + 1} amigos`) : tr('1 friend', '1 amigo')] as [number, string])} />}
        <Row>
          <BetStepper value={cost} steps={LOUNGE_STAKES} onChange={v => t.setStake(v)} title={cost ? tr('Each pays', 'Cada uno pone') : tr('For fun', 'Por diversión')} />
          {setup}
        </Row>
        <Btn kind="gold" size="big" wide sound={null} onClick={() => t.start()}>{two(go)}{cost ? ` · ${tr('pot', 'pozo')} ${short(cost * (n + 1))}` : ''}</Btn>
      </Dock>
    );
  }
  if (phase === 'over' && r) {
    return (
      <Dock class="lounge done">
        <p class="hint-line">{r.text}{r.gain > 0 && <b class="plus"> +{num(r.gain)}</b>}</p>
        <Row>
          <Btn kind="glass" size="big" onClick={() => t.again()}>{tr('Change', 'Cambiar')}</Btn>
          <Btn kind="gold" size="big" sound={null} disabled={cost > chips.value} onClick={() => t.start()}>{tr('Play again', 'Otra vez')}</Btn>
        </Row>
      </Dock>
    );
  }
  return <Dock class="lounge"><p class="hint-line" aria-live="polite">{t.status.value || ' '}</p>{play}</Dock>;
}

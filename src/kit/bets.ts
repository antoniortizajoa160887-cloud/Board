/** Bets on a table: chips go down where the player taps, and come back with what they won. */
import * as THREE from 'three';
import { computed, signal, type ReadonlySignal } from '@preact/signals';
import type { Ctx } from '../games/registry';
import type { Label } from '../engine/labels';
import { sfx } from '../engine/audio';
import { num, tr } from '../lang';
import { addChips, chips, profile, save, setPref } from '../state/save';
import { ChipStack, slideChips } from './chips';

export interface Spot { x: number; z: number; y?: number }
export interface BetsOptions {
  /** Where a bet of this name lies on the table. */
  spot(id: string): Spot;
  /** Where the player's chips come from and go to. */
  hand: Spot;
  /** Where the house keeps its chips. */
  house: Spot;
  /** The highest total of one bet. */
  most?: (id: string) => number;
  /** Chips high before a second column starts. */
  high?: number;
  scale?: number;
  /** Shows the amounts next to the chips. */
  labels?: boolean;
  /** Where the amount stands, seen from the middle of the chips. */
  labelAt?: Spot;
}

/** Tells the player that the chips do not reach. */
export function tooFew(ctx: Ctx) {
  sfx('no');
  ctx.toast(chips.value > 0 ? tr('Not enough chips for that.', 'No te alcanzan las fichas.') : tr('You are out of chips. The hall has free ones.', 'Te quedaste sin fichas. En la sala hay gratis.'), 'bad');
}

export class Bets {
  private readonly placed = signal<ReadonlyMap<string, number>>(new Map());
  readonly total: ReadonlySignal<number> = computed(() => [...this.placed.value.values()].reduce((a, b) => a + b, 0));
  private readonly stacks = new Map<string, ChipStack>();
  private readonly tags = new Map<string, Label>();
  private log: [id: string, amount: number][] = [];
  /** While true, leaving the game gives the chips on the table back. */
  private open = true;

  constructor(private readonly ctx: Ctx, private readonly o: BetsOptions) {
    ctx.scope.onEnd(() => { if (this.open && this.total.peek() > 0) { profile.wallet.chips += this.total.peek(); save(); } setPref('table', 0); });
  }

  get(id: string) { return this.placed.value.get(id) ?? 0; }
  ids() { return [...this.placed.peek().keys()]; }
  stack(id: string) { return this.stacks.get(id); }

  private write(id: string, amount: number) {
    const m = new Map(this.placed.peek());
    if (amount > 0) m.set(id, amount); else m.delete(id);
    this.placed.value = m;
    if (this.open) setPref('table', this.total.peek());
  }

  /** From now on the chips are in play: leaving the game leaves them on the table. */
  lock() { this.open = false; this.log = []; setPref('table', 0); }
  unlock() { this.open = true; setPref('table', this.total.peek()); }

  private draw(id: string) {
    const n = this.placed.peek().get(id) ?? 0, at = this.o.spot(id);
    let s = this.stacks.get(id);
    if (n <= 0) { s?.removeFromParent(); this.stacks.delete(id); this.tags.get(id)?.remove(); this.tags.delete(id); return; }
    if (!s) {
      s = new ChipStack(0, this.o.high ?? 10);
      s.scale.setScalar(this.o.scale ?? 1);
      this.ctx.root.add(s);
      this.stacks.set(id, s);
    }
    s.position.set(at.x, at.y ?? 0, at.z);
    s.set(n);
    if (this.o.labels !== false) {
      let t = this.tags.get(id);
      const by = this.o.labelAt ?? { x: 0, z: 0.36 };
      const place = new THREE.Vector3(at.x + by.x, (at.y ?? 0) + (by.y ?? 0), at.z + by.z);
      if (!t) this.tags.set(id, (t = this.ctx.labels.add(this.ctx.scope, place, 'bet')));
      t.to(place);
      t.set(num(n));
    }
  }

  /** Draws every bet at its place again, after the table changed its shape. */
  refresh() { for (const id of this.ids()) this.draw(id); }

  /** Puts chips from the player's pile on a bet. */
  add(id: string, amount: number, quiet = false): boolean {
    const now = this.placed.peek().get(id) ?? 0, most = this.o.most?.(id) ?? Infinity;
    if (now >= most) { sfx('no'); this.ctx.toast(tr(`The most here is ${num(most)}.`, `Aquí el máximo es ${num(most)}.`)); return false; }
    const v = Math.min(amount, most - now);
    if (!addChips(-v)) { if (!quiet) tooFew(this.ctx); return false; }
    this.log.push([id, v]);
    this.write(id, now + v);
    const at = this.o.spot(id), chip = new ChipStack(v, 10);
    chip.scale.setScalar(this.o.scale ?? 1);
    chip.position.set(this.o.hand.x + (Math.random() - 0.5) * 0.5, 0.1, this.o.hand.z);
    this.ctx.root.add(chip);
    this.ctx.scope.run(async () => {
      try { await slideChips(this.ctx.scope, chip, { x: at.x, z: at.z, y: (at.y ?? 0) + (this.stacks.get(id)?.height ?? 0) * (this.o.scale ?? 1) }, 240, { lift: 0.45 }); } finally { chip.removeFromParent(); }
      this.draw(id);
    });
    return true;
  }

  /** Puts the same bets down again; false when there are not enough chips for all of them. */
  again(list: ReadonlyMap<string, number>): boolean {
    const sum = [...list.values()].reduce((a, b) => a + b, 0);
    if (sum > profile.wallet.chips) return false;
    for (const [id, n] of list) this.add(id, n, true);
    return true;
  }
  copy(): Map<string, number> { return new Map(this.placed.peek()); }
  get canUndo() { void this.placed.value; return this.log.length > 0; }

  undo() {
    const last = this.log.pop();
    if (!last) return;
    addChips(last[1]);
    this.write(last[0], (this.placed.peek().get(last[0]) ?? 0) - last[1]);
    this.draw(last[0]);
    sfx('chip');
  }

  /** Takes the bets back before the round starts, all but those that have to stay. */
  clear(stays?: (id: string) => boolean) {
    const ids = this.ids().filter(id => !stays?.(id)), sum = ids.reduce((a, id) => a + this.get(id), 0);
    if (!sum) return;
    addChips(sum);
    this.log = [];
    for (const id of ids) { this.write(id, 0); this.leave(id, this.o.hand); }
    sfx('chips');
  }

  /** Moves a stack away and forgets it. */
  private leave(id: string, to: Spot, delay = 0) {
    const s = this.stacks.get(id);
    this.tags.get(id)?.remove();
    this.tags.delete(id);
    this.stacks.delete(id);
    if (!s) return Promise.resolve();
    return slideChips(this.ctx.scope, s, { x: to.x + (Math.random() - 0.5) * 0.3, z: to.z }, 460, { delay, sound: null }).then(() => { s.removeFromParent(); });
  }

  /** The house takes a bet. */
  async lose(id: string, delay = 0, quiet = false) {
    this.write(id, 0);
    if (!quiet) sfx('chip', { delay: delay + 60, vol: 0.7 });
    await this.leave(id, this.o.house, delay);
  }

  /** Changes a stake that stays on the table (double down). The chips were already paid for. */
  raise(id: string, by: number) { this.write(id, (this.placed.peek().get(id) ?? 0) + by); this.draw(id); }

  /** The bet wins and stays down: only the profit goes home. */
  async pay(id: string, profit: number, delay = 0) {
    if (profit > 0) await this.bring(id, profit, delay);
    addChips(profit);
    await this.gains.get(id)?.();
  }
  private readonly gains = new Map<string, () => Promise<void>>();
  /** The house puts a profit beside a bet. `gains` takes it home. */
  private async bring(id: string, profit: number, delay: number) {
    const at = this.o.spot(id), sc = this.o.scale ?? 1, gain = new ChipStack(profit, this.o.high ?? 10), { scope } = this.ctx;
    gain.scale.setScalar(sc);
    gain.position.set(this.o.house.x, 0.05, this.o.house.z);
    this.ctx.root.add(gain);
    this.gains.set(id, async () => {
      this.gains.delete(id);
      await slideChips(scope, gain, { x: this.o.hand.x + 0.2, z: this.o.hand.z }, 460, { sound: null });
      gain.removeFromParent();
      sfx('chip');
    });
    await slideChips(scope, gain, { x: at.x + 0.42 * sc, z: at.z - 0.05, y: at.y ?? 0 }, 440, { delay, sound: 'chips' });
    await scope.wait(430);
  }

  /** The bet comes back (`profit` 0) or wins: the house puts the profit beside it, then all of it goes home. */
  async win(id: string, profit: number, delay = 0) {
    const stake = this.placed.peek().get(id) ?? 0;
    if (profit > 0) await this.bring(id, profit, delay); else if (delay) await this.ctx.scope.wait(delay);
    this.write(id, 0);
    addChips(stake + profit);
    const home = this.leave(id, this.o.hand);
    if (profit > 0) await this.gains.get(id)?.(); else home.then(() => sfx('chip'));
    await home;
  }
}

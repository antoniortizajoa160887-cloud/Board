/** What Ollie calls, brought to life: balls blown out of a glass machine, or cards turned from a deck. */
import * as THREE from 'three';
import { easeInOut, easeOut } from '../engine/clock';
import { sfx } from '../engine/audio';
import type { Ctx } from '../games/registry';
import type { Show } from './calling';
import { CARD_T, CardMesh, moveCard } from './cards';
import { BigBall, Globe, Rail, type BallSet } from './globe';
import { Shoe } from './shoe';

/** Balls: up through the neck, big in front of the machine, then onto the brass rail. */
export class BallShow implements Show {
  readonly globe: Globe;
  readonly rail: Rail;
  readonly parts: THREE.Object3D[];
  private readonly big: BigBall[];
  private now = 0;
  private last = 0;
  readonly hero = new THREE.Vector3(-0.2, 0.82, 0.35);

  constructor(private readonly ctx: Ctx, set: BallSet, private readonly number: (id: string) => number) {
    this.globe = new Globe(ctx.scope, set);
    this.globe.position.set(-1.08, 0, -0.5);
    this.rail = new Rail(ctx.scope, set, 9, 0.135);
    this.rail.position.set(0, 0, 0.44);
    this.big = [new BigBall(set, 0.36), new BigBall(set, 0.36)];
    this.parts = [this.globe, this.rail, ...this.big];
  }

  async begin() {
    this.globe.blow(true);
    await this.ctx.scope.wait(900);
  }
  async reveal(id: string, ms: number) {
    this.now = 1 - this.now;
    this.last = this.number(id);
    this.ctx.scope.run(async () => { await this.ctx.scope.wait(ms * 0.42); sfx('plop', { vol: 0.4 }); });
    await this.globe.draw1(this.big[this.now], this.last, this.hero, ms);
  }
  async settle(ms: number) {
    const big = this.big[this.now];
    if (big.visible) { await this.rail.push(big, this.last, ms); sfx('ball', { vol: 0.35 }); }
  }
  end() {
    this.globe.blow(false);
    this.big.forEach(b => { b.visible = false; });
    this.rail.empty();
    this.globe.fill();
  }
}

/** Cards: from the shoe, turned over towards the player, then laid down in a row with the last ones. */
export class CardShow implements Show {
  readonly shoe = new Shoe(-1.2, -0.42, -0.5, 1.15);
  readonly parts: THREE.Object3D[] = [this.shoe];
  private readonly row: CardMesh[] = [];
  private card: CardMesh | null = null;
  private readonly slots = 6;
  readonly hero = new THREE.Vector3(-0.12, 0.62, 0.62);

  constructor(private readonly ctx: Ctx, private readonly make: (id: string) => CardMesh, private readonly backs: () => CardMesh) {}

  async begin() {
    const { scope, root } = this.ctx;
    sfx('shuffle', { vol: 0.5 });
    // Two halves of the deck are riffled together in front of the shoe.
    const cards = Array.from({ length: 14 }, () => this.backs());
    cards.forEach((c, i) => { c.body.rotation.z = Math.PI; c.position.set(i % 2 ? 0.42 : -0.42, 0.02 + i * 0.012, 0.1); c.rotation.y = i % 2 ? -0.16 : 0.16; root.add(c); });
    await Promise.all(cards.map((c, i) => moveCard(scope, c, { x: 0, z: 0.1, y: 0.02 + i * 0.012, turn: 0, up: false }, 240, { delay: i * 34, sound: null, lift: 0.08 })));
    await scope.wait(120);
    await Promise.all(cards.map((c, i) => moveCard(scope, c, { x: this.shoe.position.x, z: this.shoe.position.z, y: 0.2, turn: this.shoe.turn, up: false }, 300, { delay: i * 12, sound: null, lift: 0.25 })));
    cards.forEach(c => c.removeFromParent());
  }

  async reveal(id: string, ms: number) {
    const { scope, root } = this.ctx, c = this.make(id), from = this.shoe.mouth.clone(), to = this.hero;
    this.card = c;
    c.position.copy(from); c.rotation.set(0, this.shoe.turn, 0); c.body.rotation.z = Math.PI;
    root.add(c);
    sfx('card', { vol: 0.55 });
    const stand = Math.PI / 2 - 0.42;
    await scope.tween(ms, k => {
      const a = (1 - k) * (1 - k), b = 2 * k * (1 - k), e = k * k, up = Math.max(from.y, to.y) + 0.42;
      c.position.set(from.x * a + (from.x + to.x) / 2 * b + to.x * e, from.y * a + up * b + to.y * e, from.z * a + (from.z + to.z) / 2 * b + to.z * e);
      const t = easeInOut(Math.min(1, k * 1.1));
      c.rotation.set(stand * t, this.shoe.turn * (1 - t), 0);
      c.body.rotation.z = Math.PI * (1 - t);
      c.scale.setScalar(1 + 0.42 * k);
    }, easeOut);
  }

  async settle(ms: number) {
    const c = this.card;
    if (!c) return;
    this.card = null;
    const { scope } = this.ctx, at = (i: number) => ({ x: -0.76 + i * 0.44, z: 0.2, scale: 0.62 });
    this.row.unshift(c);
    const gone = this.row.length > this.slots ? this.row.pop()! : null;
    const start = { p: c.position.clone(), r: c.rotation.x };
    const to = at(0);
    await Promise.all([
      scope.tween(ms, k => {
        c.position.set(start.p.x + (to.x - start.p.x) * k, start.p.y * (1 - k) + CARD_T * 6 * k, start.p.z + (to.z - start.p.z) * k);
        c.rotation.x = start.r * (1 - k);
        c.scale.setScalar(1.42 + (to.scale - 1.42) * k);
      }, easeInOut),
      ...this.row.slice(1).map((o, i) => moveCard(scope, o, { ...at(i + 1), y: CARD_T * (5 - i) }, ms, { sound: null, lift: 0.02 })),
      gone ? scope.tween(ms, k => { gone.scale.setScalar(Math.max(0.001, 0.62 * (1 - k))); gone.position.x += 0.012; }) : Promise.resolve(),
    ]);
    gone?.removeFromParent();
  }

  end() {
    this.row.splice(0).forEach(c => c.removeFromParent());
    this.card?.removeFromParent();
    this.card = null;
  }
}

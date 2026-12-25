/**
 * Things held together in a hand: the player's own cards in front of the camera (Rack) and the
 * closed fan a friend holds (Fan). Every thing glides to its own place whenever the hand changes.
 */
import * as THREE from 'three';
import { easeInOut, easeOut, type Scope } from '../engine/clock';
import { sfx } from '../engine/audio';
import type { Input } from '../engine/input';
import type { Stage } from '../engine/stage';
import { CARD_H, CARD_T, CARD_W, CardMesh, type Place } from './cards';

export interface Slot { p: THREE.Vector3; q: THREE.Quaternion; s: number }

const UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0), OUT = new THREE.Vector3(0, 0, 1);
const spin = (axis: THREE.Vector3, a: number) => new THREE.Quaternion().setFromAxisAngle(axis, a);

function shadows(o: THREE.Object3D, on: boolean) {
  o.traverse(m => { if (m instanceof THREE.Mesh && m.castShadow !== undefined && !m.userData.plain) { m.castShadow = on; m.receiveShadow = on; } });
  // Seen straight from the front a card is flat: its thin edge would shine through the next card.
  if (o instanceof CardMesh) o.body.scale.y = on ? 1 : 0.02;
}

/** Lets anything fly from where it is (also from the hand) to a place on the table. */
export async function glide(scope: Scope, o: THREE.Object3D, to: Place, ms = 420, opt: { lift?: number; sound?: string | null; delay?: number } = {}) {
  const p0 = o.position.clone(), q0 = o.quaternion.clone(), s0 = o.scale.x, s1 = to.scale ?? s0, turn = to.turn ?? 0, q1 = spin(UP, turn);
  const y = to.y ?? CARD_T / 2, card = o instanceof CardMesh ? o : null;
  const r0 = card?.body.rotation.z ?? 0, r1 = to.up === undefined ? r0 : to.up ? 0 : Math.PI, lift = opt.lift ?? (r0 === r1 ? 0.25 : 0.55);
  if (opt.sound !== null) sfx(opt.sound ?? 'card', { delay: opt.delay });
  await scope.tween(ms, k => {
    const e = easeOut(k), m = easeInOut(k), up = Math.sin(Math.PI * k);
    o.position.set(p0.x + (to.x - p0.x) * e, p0.y + (y - p0.y) * m + lift * up, p0.z + (to.z - p0.z) * e);
    o.quaternion.slerpQuaternions(q0, q1, m);
    o.scale.setScalar(s0 + (s1 - s0) * e);
    if (card) { card.body.rotation.z = r0 + (r1 - r0) * m; card.bend = up * 0.5; }
  }, k => k, opt.delay ?? 0);
  o.position.set(to.x, y, to.z);
  o.rotation.set(0, turn, 0);
  if (card) { card.body.rotation.z = r1; card.bend = 0; }
}

export abstract class Nest<T extends THREE.Object3D> extends THREE.Group {
  readonly items: T[] = [];
  private readonly speed = new Map<T, THREE.Vector3>();
  private off: (() => void) | null = null;
  /** How long a thing needs to its place, in seconds. */
  protected pace = 0.1;
  /** Whether cards show their face here. */
  protected open = true;

  constructor(protected readonly scope: Scope) { super(); }

  protected abstract slots(): Slot[];

  /** Takes a thing in from wherever it is now. */
  join(item: T, at = this.items.length) {
    this.attach(item);
    this.items.splice(at, 0, item);
    this.speed.set(item, new THREE.Vector3());
    this.lay();
    return item;
  }

  /** Gives a thing away; it stays where it is until somebody moves it. */
  leave(item: T, to: THREE.Object3D) {
    const i = this.items.indexOf(item);
    if (i >= 0) this.items.splice(i, 1);
    this.speed.delete(item);
    to.attach(item);
    this.lay();
    return item;
  }

  /** Everything finds its place again; `jump` puts it there at once. */
  lay(jump = false) {
    if (jump) {
      const to = this.slots();
      this.items.forEach((o, i) => {
        o.position.copy(to[i].p); o.quaternion.copy(to[i].q); o.scale.setScalar(to[i].s);
        this.speed.get(o)?.set(0, 0, 0);
        if (o instanceof CardMesh) o.face(this.open);
      });
      return;
    }
    this.off ??= this.scope.frame(dt => this.move(Math.min(0.05, dt / 1000)));
  }

  private move(dt: number) {
    const to = this.slots(), near = 1 - Math.exp(-dt / (this.pace * 0.75));
    let busy = false;
    this.items.forEach((o, i) => {
      const v = this.speed.get(o)!, t = to[i], far = o.position.distanceTo(t.p);
      // A spring without any swinging back.
      const w = 2 / this.pace, x = w * dt, f = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
      const d = tmp.copy(o.position).sub(t.p), n = tmp2.copy(d).multiplyScalar(w).add(v).multiplyScalar(dt);
      v.addScaledVector(n, -w).multiplyScalar(f);
      o.position.copy(t.p).add(d.add(n).multiplyScalar(f));
      const turn = o.quaternion.angleTo(t.q);
      o.quaternion.slerp(t.q, near);
      const s = o.scale.x + (t.s - o.scale.x) * near;
      o.scale.setScalar(s);
      let roll = 0;
      if (o instanceof CardMesh) {
        const r = this.open ? 0 : Math.PI, z = o.body.rotation.z;
        roll = Math.abs(r - z);
        o.body.rotation.z = roll < 0.01 ? r : z + (r - z) * near;
      }
      if (far > 0.0012 || turn > 0.004 || Math.abs(t.s - s) > 0.002 || roll > 0.01) busy = true;
    });
    if (busy) return;
    this.off?.(); this.off = null;
    this.lay(true);
  }
}
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

export interface RackOptions<T> {
  /** Size of one thing in world units. */
  size?: [w: number, h: number];
  /** Tallest thing in pixels, on phones and on computers. */
  tall?: [number, number];
  tap?(item: T): void;
  /** Let go above the hand; true when the game took it. */
  drop?(item: T, at: { x: number; y: number }): boolean;
  /** Dragging sideways changes the order. */
  sort?: boolean;
  /** Things never cover each other: they get smaller, or go into two or three rows. */
  apart?: boolean;
  /** A thing is being dragged (or null: it was let go). */
  grab?(item: T | null): void;
}

/** The player's own hand, always in front of the camera at the lower edge of the free part of the screen. */
export class Rack<T extends THREE.Object3D = CardMesh> extends Nest<T> {
  /** Things that stand a little higher: what can be played or what is picked. */
  readonly high = new Set<T>();
  private held: T | null = null;
  private over: T | null = null;
  private readonly at = { x: 0, y: 0, gx: 0, gy: 0 };
  private readonly offs = new Map<T, () => void>();
  /** How much of the screen the hand covers, in pixels. */
  tall = 0;

  constructor(scope: Scope, private readonly stage: Stage, private readonly input: Input, private readonly o: RackOptions<T> = {}) {
    super(scope);
    const follow = () => { this.position.copy(stage.camera.position); this.quaternion.copy(stage.camera.quaternion); this.updateMatrixWorld(); };
    follow();
    scope.onEnd(stage.onDraw(follow));
    scope.onEnd(stage.onResize(() => { follow(); this.lay(true); stage.dirty(); }));
    input.raw(scope, { hover: at => this.hover(at) });
  }

  private get wide() { return this.stage.safe.w > this.stage.safe.h * 1.15; }

  override join(item: T, at = this.items.length) {
    super.join(item, at);
    shadows(item, false);
    this.offs.set(item, this.input.drag(this.scope, item, {
      start: t => {
        if (!this.o.drop && !this.o.sort) return false;
        const { x, y } = this.stage.project(item.getWorldPosition(tmp));
        Object.assign(this.at, { x: t.x, y: t.y, gx: x - t.x, gy: y - t.y });
        this.held = item; this.over = null;
        sfx('pick', { vol: 0.5 });
        this.lay();
        this.o.grab?.(item);
        return undefined;
      },
      move: t => { this.at.x = t.x; this.at.y = t.y; if (this.o.sort) this.swap(); this.lay(); },
      end: t => {
        this.held = null;
        const edge = this.stage.safe.y + this.stage.safe.h - this.tall;
        const taken = t.y + this.at.gy < edge - 14 && this.o.drop?.(item, { x: t.x, y: t.y });
        this.o.grab?.(null);
        if (!taken) this.lay();
      },
    }, { tap: () => this.o.tap?.(item), reach: 30 }));
    return item;
  }

  override leave(item: T, to: THREE.Object3D) {
    this.offs.get(item)?.(); this.offs.delete(item);
    this.high.delete(item);
    if (this.over === item) this.over = null;
    if (this.held === item) this.held = null;
    super.leave(item, to);
    shadows(item, true);
    return item;
  }

  /** Raises these and lowers the rest. */
  raise(items: Iterable<T>) { this.high.clear(); for (const i of items) this.high.add(i); this.lay(); }

  order(items: readonly T[]) {
    if (items.length !== this.items.length) return;
    this.items.splice(0, this.items.length, ...items);
    this.lay();
  }

  private hover(at: { x: number; y: number } | null) {
    let hit: T | null = null;
    if (at && at.y > this.stage.safe.y + this.stage.safe.h - this.tall - 20) {
      const first = this.stage.ray(at.x, at.y).intersectObjects(this.items as THREE.Object3D[], true)[0];
      for (let o: THREE.Object3D | null = first?.object ?? null; o; o = o.parent) if (this.items.includes(o as T)) { hit = o as T; break; }
    }
    if (hit !== this.over) { this.over = hit; this.lay(); }
  }

  /** Side by side in as few rows as give the biggest things. */
  private rows(n: number, most: number, room: number, [iw, ih]: [number, number]) {
    const { x, y, w, h } = this.stage.safe, gap = 5;
    let H = 0, per = n, r = 1;
    for (let k = 1; k <= 3; k++) {
      const m = Math.max(1, Math.ceil(n / k)), size = Math.min(((room - gap * (m - 1)) / m) * (ih / iw), k > 1 ? (most * 1.45 - gap * (k - 1)) / k : most);
      if (size > H + 1) { H = size; per = m; r = k; }
    }
    const W = (H * iw) / ih, base = y + h - 9 - H / 2;
    this.tall = r * (H + gap) + 20;
    return { H, ih, at: (i: number) => {
      const row = Math.floor(i / per), m = Math.min(per, n - row * per);
      return { x: x + w / 2 + ((i % per) - (m - 1) / 2) * (W + gap), y: base - (r - 1 - row) * (H + gap), tilt: 0, z: 0 };
    } };
  }

  /** Where everything lies on the screen: the middle of each thing in pixels, its tilt, and the row. */
  private plan(n = this.items.length) {
    const { x, y, w, h } = this.stage.safe, wide = this.wide, size = this.o.size ?? [CARD_W, CARD_H], [iw, ih] = size, tall = this.o.tall ?? [122, 150];
    if (this.o.apart) return this.rows(n, Math.min(tall[wide ? 1 : 0], h * (wide ? 0.22 : 0.18)), Math.min(w - 20, wide ? 820 : 620), size);
    const H = Math.min(tall[wide ? 1 : 0], h * (wide ? 0.25 : 0.21), (w * 0.23 * ih) / iw), W = (H * iw) / ih, room = Math.min(w - 22, wide ? 820 : 620);
    const step1 = n > 1 ? (room - W) / (n - 1) : W, rows = n > 5 && step1 < Math.min(38, W * 0.5) ? 2 : 1, back = rows > 1 ? Math.floor(n / 2) : 0;
    const base = y + h - 9 - H / 2;
    this.tall = H + 26 + (rows > 1 ? H * 0.5 : 0);
    return { H, ih, at: (i: number) => {
      const front = i >= back, m = front ? n - back : back, k = front ? i - back : i, step = Math.min(W * 1.05, m > 1 ? (room - W) / (m - 1) : W);
      const t = m > 1 ? (k / (m - 1)) * 2 - 1 : 0, arc = rows > 1 ? 0 : Math.min(1, m / 7);
      return { x: x + w / 2 + (k - (m - 1) / 2) * step, y: base - (front ? 0 : H * 0.5) + arc * 8 * t * t, tilt: -t * arc * 0.075, z: (front ? 0.16 : 0) + k * 0.007 };
    } };
  }

  private swap() {
    const i = this.items.indexOf(this.held!), { at } = this.plan(), px = this.at.x + this.at.gx, py = this.at.y + this.at.gy;
    let best = i, near = Infinity;
    for (let k = 0; k < this.items.length; k++) { const s = at(k), d = Math.hypot(s.x - px, (s.y - py) * 1.4); if (d < near) { near = d; best = k; } }
    if (best !== i) { this.items.splice(i, 1); this.items.splice(best, 0, this.held!); sfx('tick', { vol: 0.35 }); }
  }

  protected slots(): Slot[] {
    const far = 4.4, u = this.stage.pixel(far), { x, y, w, h } = this.stage.safe, plan = this.plan(), s = (plan.H * u) / plan.ih;
    return this.items.map((item, i) => {
      const at = plan.at(i), held = item === this.held, lifted = this.high.has(item) ? plan.H * 0.15 : 0, look = item === this.over ? plan.H * 0.07 : 0, k = (far - (held ? 0.5 : at.z)) / far;
      const px = held ? this.at.x + this.at.gx : at.x, py = held ? this.at.y + this.at.gy - 12 : at.y - lifted - look;
      return {
        p: new THREE.Vector3((px - x - w / 2) * u * k, (y + h / 2 - py) * u * k, -far * k),
        q: spin(OUT, held ? 0 : at.tilt).multiply(spin(RIGHT, Math.PI / 2)),
        s: s * k * (held ? 1.08 : 1),
      };
    });
  }
}

/** Closed cards in front of a friend: standing in a fan, their backs to the player. */
export class Fan extends Nest<CardMesh> {
  constructor(scope: Scope, at: { x: number; y?: number; z: number; turn?: number }, private readonly o: { size?: number; lean?: number; most?: number } = {}) {
    super(scope);
    this.open = false;
    this.pace = 0.13;
    this.sit(at);
  }
  /** Turns the hand around, so that the player sees what is in it. */
  show(on: boolean) { if (this.open !== on) { this.open = on; this.lay(); } }
  sit(at: { x: number; y?: number; z: number; turn?: number }) { this.position.set(at.x, at.y ?? 0.34, at.z); this.rotation.y = at.turn ?? 0; this.updateMatrixWorld(); }

  protected slots(): Slot[] {
    const n = this.items.length, size = this.o.size ?? 0.56, stand = spin(RIGHT, Math.PI / 2 - (this.o.lean ?? 0.5)), far = 1.5 * size, step = Math.min(0.17, (this.o.most ?? 1.05) / Math.max(1, n - 1));
    return this.items.map((_, i) => {
      const a = (i - (n - 1) / 2) * step;
      return { p: new THREE.Vector3(Math.sin(a) * far, i * 0.007, far - Math.cos(a) * far).applyQuaternion(stand), q: stand.clone().multiply(spin(UP, -a)), s: size };
    });
  }
}

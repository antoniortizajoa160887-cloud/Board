/** A character who sits on the far side of a table: deals, watches what happens and says a few words. */
import * as THREE from 'three';
import type { Ctx } from '../games/registry';
import { say } from '../engine/audio';
import type { CharacterId } from '../engine/assets';
import type { Label } from '../engine/labels';
import { profile } from '../state/save';
import { Actor, type Move } from './actor';
import { CARD_T, moveCard, type CardMesh, type Place } from './cards';

export interface Seat {
  x?: number;
  z?: number;
  /** Which way the character faces, in degrees: 0 looks at the player. */
  turn?: number;
  /** Height in world units. */
  size?: number;
  /** How far the feet are below the table top. */
  sink?: number;
  /** Leans back to look up at the camera, in degrees. Nobody sees the feet behind the table. */
  lean?: number;
  /** Where the speech bubble floats: to the side of the head, and above the table. */
  bubble?: [side: number, up: number];
}

const HEIGHT: Record<CharacterId, number> = { ollie: 1.6, moe: 1.6, coral: 1.4, zip: 1.3, pip: 1.2 };
const v = new THREE.Vector3();

export class Host extends THREE.Group {
  private readonly bubble: Label;
  private quiet = 0;

  private constructor(private readonly ctx: Ctx, readonly who: CharacterId, readonly actor: Actor, seat: Seat) {
    super();
    this.add(actor);
    ctx.root.add(this);
    this.bubble = ctx.labels.add(ctx.scope, new THREE.Vector3(), 'say');
    this.sit(seat);
  }

  /** Takes a place at the table; games with another table on wide screens call it again. */
  sit(seat: Seat) {
    const { x = 0, z = -1.95, turn = 0, size = 2.1, sink = 1.02, lean = 24, bubble = [0.98, 0.84] } = seat;
    this.position.set(x, -sink, z);
    // First the turn, then the lean: whoever sits at the side still stands upright on the screen.
    this.rotation.set((-lean * Math.PI) / 180, (turn * Math.PI) / 180, 0, 'XYZ');
    this.actor.scale.setScalar(size / HEIGHT[this.who]);
    const a = (turn * Math.PI) / 180, side = bubble[0];
    this.bubble.look(side < 0 ? 'say left' : 'say');
    this.bubble.to(new THREE.Vector3(x + Math.cos(a) * side + Math.sin(a) * 0.1, bubble[1], z - Math.sin(a) * side + Math.cos(a) * 0.1));
  }

  static async seat(ctx: Ctx, who: CharacterId, seat: Seat = {}) {
    return new Host(ctx, who, await Actor.make(ctx.scope, who), seat);
  }

  play(move: Move, o?: Parameters<Actor['play']>[1]) { this.actor.play(move, o); }
  look(x: number, z: number, y = 0) { this.actor.look(v.set(x, y, z).clone()); }
  relax() { this.actor.look(null); this.actor.reach(null); }

  /** Says a recorded line and shows it in a bubble. */
  speak(text: string, line?: string, ms = 1700) {
    const mine = ++this.quiet;
    this.bubble.set(text);
    this.bubble.show(true);
    if (line) void say(line, { cut: true });
    this.ctx.scope.run(async () => { await this.ctx.scope.wait(ms * (profile.settings.fast ? 1.6 : 1)); if (mine === this.quiet) this.bubble.show(false); });
  }
  silent() { this.quiet++; this.bubble.show(false); }

  /** Points at a place of the table for a moment. */
  point(x: number, z: number, ms = 260) {
    this.actor.reach(v.set(x, 0.12, z).clone());
    this.look(x, z);
    this.ctx.scope.run(async () => { await this.ctx.scope.wait(ms); this.actor.reach(null); });
  }

  /** Deals a card from `from` (usually the mouth of the shoe). */
  async deal(c: CardMesh, from: THREE.Vector3, to: Place, o: { ms?: number; turn?: number; sound?: string | null } = {}) {
    c.position.copy(from);
    c.rotation.y = o.turn ?? 0;
    if (!c.parent) this.ctx.root.add(c);
    this.point(to.x, to.z, 230);
    await moveCard(this.ctx.scope, c, { y: CARD_T / 2, ...to }, o.ms ?? 390, { sound: o.sound });
  }
}

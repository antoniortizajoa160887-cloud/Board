/** The five characters: they stand in a scene, play their moves, look around, talk and deal. */
import * as THREE from 'three';
import { onFrame, type Scope } from '../engine/clock';
import { model, type CharacterId } from '../engine/assets';

export type Move = 'idle' | 'talk' | 'cheer' | 'wave' | 'shrug' | 'think' | 'victory' | 'dance' | 'run' | 'jump';

const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3();
const FRONT = new THREE.Vector3(0, 0, 1);

export class Actor extends THREE.Group {
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private current: Move = 'idle';
  private rest: Move = 'idle';
  private backAt = 0;
  private time = 0;
  private gaze: THREE.Vector3 | null = null;
  private gazeNow = 0;
  private readonly head: THREE.Object3D | undefined;
  private readonly arm: THREE.Object3D[];
  private readonly reachTo = new THREE.Vector3();
  private reachWant = 0;
  private reachNow = 0;
  private held = false;
  readonly hand: THREE.Object3D | undefined;

  private constructor(readonly who: CharacterId, scene: THREE.Group, clips: THREE.AnimationClip[]) {
    super();
    this.add(scene);
    scene.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) o.frustumCulled = false; });
    this.mixer = new THREE.AnimationMixer(scene);
    for (const k of clips) this.actions.set(k.name, this.mixer.clipAction(k));
    const bone = (name: string) => scene.getObjectByName(name);
    this.head = bone('Head');
    this.arm = ['RightArm', 'RightForeArm', 'RightHand'].map(bone).filter((o): o is THREE.Object3D => !!o);
    this.hand = this.arm[2];
    this.actions.get('idle')?.play();
    // Two of the same character never breathe in step.
    this.mixer.update(Math.random() * 6);
  }

  static async make(scope: Scope, who: CharacterId): Promise<Actor> {
    const m = await model(who);
    const x = new Actor(who, m.scene, m.clips);
    const off = onFrame(dt => x.tick(dt), true);
    scope.onEnd(() => { off(); x.mixer.stopAllAction(); });
    return x;
  }

  /** Learns a move from another character; they all have the same bones. */
  learn(clip: THREE.AnimationClip) { if (!this.actions.has(clip.name)) this.actions.set(clip.name, this.mixer.clipAction(clip)); }

  /** Plays a move once and goes back to resting, or keeps it when `hold` is set. */
  play(move: Move, o: { hold?: boolean; fade?: number; speed?: number; times?: number } = {}) {
    const next = this.actions.get(move) ?? this.actions.get('idle');
    const last = this.actions.get(this.current);
    if (!next) return;
    const fade = o.fade ?? 0.25;
    this.held = false;
    next.reset();
    next.timeScale = o.speed ?? 1;
    next.setEffectiveWeight(1);
    next.setLoop(THREE.LoopRepeat, Infinity);
    next.play();
    if (last && last !== next) last.crossFadeTo(next, fade, false);
    this.current = move;
    if (o.hold) { this.rest = move; this.backAt = 0; }
    else this.backAt = move === this.rest ? 0 : this.time + (next.getClip().duration / next.timeScale) * (o.times ?? 1) - fade;
  }

  /** Plays the current move faster or slower. */
  pace(speed: number) { const now = this.actions.get(this.current); if (now) now.timeScale = speed; }

  /** Holds one moment of a move; called again it glides to another moment of the same move. */
  freeze(move: Move, at: number, fade = 0.1) {
    if (this.current !== move || !this.held) { this.play(move, { hold: true, fade, speed: 0 }); this.held = true; }
    const now = this.actions.get(move); if (now) now.time = at;
  }

  /** What it does between moves. */
  settle(move: Move = 'idle') { this.rest = move; if (this.current !== move) this.play(move, { hold: true }); }

  /** Turns the head towards a point of the scene (null lets it go). */
  look(at: THREE.Vector3 | null) { this.gaze = at; }

  /** Stretches the right hand to a point; `weight` 0 lets it go. */
  reach(at: THREE.Vector3 | null, weight = 1) {
    if (at) this.reachTo.copy(at);
    this.reachWant = at ? weight : 0;
  }

  private tick(ms: number) {
    const dt = Math.min(0.1, ms / 1000);
    this.time += dt;
    if (this.backAt && this.time >= this.backAt) { this.backAt = 0; this.play(this.rest, { hold: true, fade: 0.35 }); }
    this.mixer.update(dt);
    this.gazeNow += ((this.gaze ? 1 : 0) - this.gazeNow) * Math.min(1, dt * 6);
    if (this.head && this.gazeNow > 0.01) this.turnHead();
    this.reachNow += (this.reachWant - this.reachNow) * Math.min(1, dt * 11);
    if (this.arm.length === 3 && this.reachNow > 0.01) this.bendArm();
  }

  private turnHead() {
    const h = this.head!, at = this.gaze;
    h.updateWorldMatrix(true, false);
    h.getWorldPosition(a);
    if (at) t.copy(at);
    t.sub(a);
    if (t.lengthSq() < 1e-4) return;
    this.getWorldQuaternion(q1);
    n.copy(FRONT).applyQuaternion(q1);
    // A neck only turns so far, and a face that looks straight down is a face nobody sees.
    t.applyQuaternion(q3.copy(q1).invert());
    const yaw = THREE.MathUtils.clamp(Math.atan2(t.x, Math.max(0.01, t.z)), -0.75, 0.75);
    const pitch = THREE.MathUtils.clamp(Math.atan2(t.y, Math.hypot(t.x, t.z)), -0.3, 0.45);
    t.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).applyQuaternion(q1);
    q2.setFromUnitVectors(n, t);
    q3.identity().slerp(q2, this.gazeNow * 0.8);
    h.parent!.getWorldQuaternion(q1);
    h.quaternion.premultiply(q1).premultiply(q3).premultiply(q1.invert());
  }

  /** Two-bone reach: the elbow bends just enough for the hand to arrive. */
  private bendArm() {
    const [upper, fore, hand] = this.arm;
    upper.updateWorldMatrix(true, true);
    upper.getWorldPosition(a); fore.getWorldPosition(b); hand.getWorldPosition(c);
    const l1 = a.distanceTo(b), l2 = b.distanceTo(c), far = l1 + l2;
    t.copy(c).lerp(this.reachTo, this.reachNow);
    const d = Math.min(far * 0.995, Math.max(Math.abs(l1 - l2) * 1.05, a.distanceTo(t)));
    n.copy(t).sub(a).normalize();
    // The plane of the arm: keep the elbow out and down.
    const side = b.clone().sub(a), along = n.clone().multiplyScalar(side.dot(n));
    side.sub(along);
    if (side.lengthSq() < 1e-6) side.set(0, -1, 0);
    side.normalize();
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const elbow = a.clone().addScaledVector(n, x).addScaledVector(side, y), wrist = a.clone().addScaledVector(n, d);
    aimBone(upper, a, b, elbow);
    upper.updateWorldMatrix(false, true);
    fore.getWorldPosition(b); hand.getWorldPosition(c);
    aimBone(fore, b, c, wrist);
    fore.updateWorldMatrix(false, true);
  }
}

/** Turns a bone so that what was at `now` comes to lie towards `want`. */
function aimBone(bone: THREE.Object3D, from: THREE.Vector3, now: THREE.Vector3, want: THREE.Vector3) {
  const u = now.clone().sub(from).normalize(), v = want.clone().sub(from).normalize();
  q2.setFromUnitVectors(u, v);
  bone.parent!.getWorldQuaternion(q1);
  bone.quaternion.premultiply(q1).premultiply(q2).premultiply(q1.invert());
}

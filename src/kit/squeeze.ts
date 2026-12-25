/** One card that lies face down and is peeled open by a finger, to see its pips little by little. */
import * as THREE from 'three';
import { easeOut } from '../engine/clock';
import { sfx } from '../engine/audio';
import type { Ctx } from '../games/registry';
import type { Card } from '../rules/cards';
import { CARD_H, CARD_T, CARD_W, bigBack, bigFace, moveCard, type CardMesh, type Place } from './cards';

const NX = 8, NZ = 44, R = 0.085;
/** The card is held above the table, over whatever lies there. */
export const HELD = 0.42;

class Peel extends THREE.Group {
  private readonly geo = new THREE.BufferGeometry();
  private readonly pos = new Float32Array((NX + 1) * (NZ + 1) * 2 * 3);

  constructor(card: Card) {
    super();
    const uv: number[] = [], top: number[] = [], under: number[] = [], per = NX + 1;
    for (const side of [0, 1]) for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
      // Side 0 is the back on top, side 1 the face underneath. A card that lies face down is mirrored.
      uv.push(side ? 1 - i / NX : i / NX, 1 - j / NZ);
      if (i === NX || j === NZ) continue;
      const a = side * per * (NZ + 1) + j * per + i, b = a + 1, c = a + per, d = c + 1;
      (side ? under : top).push(...(side ? [a, b, c, b, d, c] : [a, c, b, b, c, d]));
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.geo.setIndex([...top, ...under]);
    this.geo.addGroup(0, top.length, 0);
    this.geo.addGroup(top.length, under.length, 1);
    const look = { roughness: 0.6, metalness: 0, envMapIntensity: 0.6, transparent: true, alphaTest: 0.5 };
    const m = new THREE.Mesh(this.geo, [new THREE.MeshStandardMaterial({ ...look, map: bigBack() }), new THREE.MeshStandardMaterial({ ...look, map: bigFace(card) })]);
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    this.add(m);
    this.pull(0);
  }

  /** How far the near edge has been pulled away from the player. At twice the card's length it has turned over. */
  pull(p: number) {
    const lift = Math.min(CARD_H + 0.001, p <= Math.PI * R ? p / 2.2 : p / 2 + (Math.PI * R * 0.5 - Math.PI * R * (0.5 - 1 / 2.2)) * Math.min(1, Math.PI * R / p) * 0.4);
    const fold = CARD_H / 2 - lift, out = this.pos;
    let k = 0;
    for (let side = 0; side < 2; side++) for (let j = 0; j <= NZ; j++) {
      const z0 = -CARD_H / 2 + (CARD_H * j) / NZ, s = z0 - fold;
      let z = z0, y = 0;
      if (s > 0) { const a = Math.min(Math.PI, s / R); z = fold + R * Math.sin(a) - Math.max(0, s - Math.PI * R); y = R * (1 - Math.cos(a)); }
      for (let i = 0; i <= NX; i++) { out[k++] = -CARD_W / 2 + (CARD_W * i) / NX; out[k++] = y + CARD_T * (side ? 0.2 : 0.8); out[k++] = z; }
    }
    this.geo.getAttribute('position').needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}

/**
 * Brings a face-down card to the player, lets them peel it, and puts it face up at `home`.
 * `over` turns it over at once (a button for people in a hurry). The camera is the game's business.
 */
export async function squeeze(ctx: Ctx, card: CardMesh, at: { x: number; z: number }, home: Place, over: Promise<unknown>) {
  const { scope, root, stage, input, labels } = ctx;
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ color: '#04061a', transparent: true, opacity: 0, depthWrite: false }));
  shade.rotation.x = -Math.PI / 2;
  shade.position.set(at.x, HELD - 0.05, at.z);
  shade.renderOrder = 5;
  root.add(shade);
  const dim = (from: number, to: number, ms: number) => scope.tween(ms, k => { shade.material.opacity = from + (to - from) * k; stage.dirty(); });
  labels.veil(true);
  void dim(0, 0.62, 460);
  await moveCard(scope, card, { ...at, y: HELD, up: false, turn: 0 }, 460);
  const peel = new Peel(card.card!);
  peel.position.set(at.x, HELD, at.z);
  root.add(peel);
  card.visible = false;
  let p = 0, busy = false, from = 0, done!: () => void;
  const finished = new Promise<void>(r => { done = r; });
  const set = (v: number) => { p = Math.max(0, v); peel.pull(p); stage.dirty(); };
  const glide = (to: number, ms: number) => { busy = true; const a = p; return scope.tween(ms, k => set(a + (to - a) * k), easeOut).then(() => { busy = false; }); };
  const finish = async () => {
    off();
    sfx('flip');
    await glide(CARD_H * 2, 260);
    done();
  };
  const reach = (x: number, y: number) => stage.onPlane(x, y, HELD)?.z ?? at.z;
  let held = false, tick = 0;
  const off = input.raw(scope, {
    down: t => { if (busy) return; held = true; from = reach(t.x, t.y) + p; },
    move: t => {
      if (!held || busy) return;
      set((from - reach(t.x, t.y)) * 1.15);
      if (Math.abs(p - tick) > 0.12) { tick = p; sfx('slide', { vol: 0.22, rate: 1.3 }); }
      if (p > CARD_H * 1.28) { held = false; scope.run(finish); }
    },
    up: () => { if (held && !busy) { held = false; scope.run(() => glide(0, 260)); } },
  });
  // A hint for the hand: the edge lifts a little by itself.
  scope.run(async () => { await scope.wait(500); if (!held && !busy && p === 0) { await glide(0.3, 380); if (!held) await glide(0, 420); } });
  void over.then(() => scope.run(async () => { await scope.until(() => !busy); if (p < CARD_H * 1.28) await finish(); }));
  await finished;
  peel.removeFromParent();
  card.visible = true;
  card.face(true);
  // Peeled over its far edge the card lies upside down.
  card.rotation.y = Math.PI;
  card.position.set(at.x, HELD + 0.03, at.z - CARD_H);
  labels.veil(false);
  void dim(0.62, 0, 420).then(() => shade.removeFromParent());
  await moveCard(scope, card, { up: true, turn: 0, ...home }, 520);
}

/** A leather dice cup, and the tray the dice are thrown into. */
import * as THREE from 'three';
import { easeIn, easeInOut, easeOut, type Scope } from '../engine/clock';
import { sfx } from '../engine/audio';
import type { Area, Die } from './dice';
import { gold, paint, rounded } from './paint';
import { box, goldMetal, leather, sweep } from './shapes';

const R = 0.27, H = 0.56;

export class Cup extends THREE.Group {
  rest = { x: 0, z: 0 };
  moved = false;
  private readonly inside: THREE.Mesh[] = [];

  constructor(color = '#7c2a1b') {
    super();
    const hide = (o: THREE.Mesh) => { o.castShadow = o.receiveShadow = true; this.add(o); return o; };
    const line = (pts: [number, number][]) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 48);
    hide(new THREE.Mesh(line([[0, 0], [R * 0.78, 0], [R * 0.84, 0.02], [R, H - 0.03], [R, H], [R - 0.02, H + 0.012], [R - 0.045, H], [R - 0.05, H - 0.04], [R * 0.68, 0.06], [0, 0.05]]), leather(color)));
    for (const [y, k] of [[0.07, 0.862], [H - 0.09, 0.985]]) { const ring = hide(new THREE.Mesh(new THREE.TorusGeometry(R * k + 0.004, 0.013, 10, 56), goldMetal())); ring.rotation.x = Math.PI / 2; ring.position.y = y; }
    // The dark inside, so that an empty cup reads as deep.
    const dark = new THREE.Mesh(new THREE.CircleGeometry(R * 0.9, 40), new THREE.MeshBasicMaterial({ color: '#1a0708' }));
    dark.rotation.x = -Math.PI / 2; dark.position.y = H - 0.17; this.add(dark);
    this.name = 'cup';
  }

  /** Shows the tops of the dice that wait in the cup. */
  fill(material: THREE.Material[] | null) {
    for (const o of this.inside.splice(0)) o.removeFromParent();
    if (!material) return;
    for (const [x, z, a] of [[-0.09, 0.03, 0.4], [0.09, -0.07, 1.2], [0.06, 0.12, 2.2], [-0.07, -0.13, 0.9]]) {
      const o = new THREE.Mesh(die ??= new THREE.BoxGeometry(1, 1, 1), material);
      o.scale.setScalar(0.17); o.position.set(x, H - 0.13, z); o.rotation.set(a * 0.3, a, a * 0.2); this.add(o); this.inside.push(o);
    }
  }

  home() { this.position.set(this.rest.x, 0, this.rest.z); this.rotation.set(0, 0, 0); }

  async goTo(scope: Scope, at: { x: number; z: number }, slide: boolean) { this.rest = at; this.moved = true; if (slide) await this.goHome(scope, 420); else this.home(); }

  async goHome(scope: Scope, ms = 420) {
    const p = this.position.clone(), r = this.rotation.clone(), end = new THREE.Vector3(this.rest.x, 0, this.rest.z);
    await scope.tween(ms, k => { this.position.lerpVectors(p, end, k); this.position.y += Math.sin(k * Math.PI) * 0.35; this.rotation.set(r.x * (1 - k), 0, r.z * (1 - k)); }, easeInOut);
    sfx('knock', { vol: 0.35, rate: 0.8 });
  }

  /** One die jumps into the cup. */
  async catch1(scope: Scope, d: Die, delay = 0) {
    let a: THREE.Vector3 | null = null;
    const s = d.scale.x;
    await scope.tween(300, k => { a ??= d.position.clone(); d.position.set(a.x + (this.position.x - a.x) * k, a.y + (H - a.y) * k + Math.sin(k * Math.PI) * 0.5, a.z + (this.position.z - a.z) * k); d.scale.setScalar(s * (1 - 0.35 * k)); d.rotateX(0.2); }, easeInOut, delay);
    d.visible = false; d.scale.setScalar(s); sfx('knock', { vol: 0.35, rate: 1.4 });
  }

  /** Lifts the cup to a hand's place, shakes it and tips it over; the dice should fly when this ends. */
  async shake(scope: Scope, hand: { x: number; y: number; z: number }, back: number) {
    const p = this.position.clone(), end = new THREE.Vector3(hand.x, hand.y - 0.35, hand.z - back * 0.35);
    await scope.tween(260, k => { this.position.lerpVectors(p, end, k); }, easeOut);
    sfx('cup', { vol: 0.8 });
    await scope.tween(560, k => { const w = Math.sin(k * Math.PI); this.rotation.z = Math.sin(k * 38) * 0.3 * w; this.position.set(end.x + Math.sin(k * 38 + 1) * 0.07 * w, end.y + Math.cos(k * 31) * 0.06 * w, end.z); });
    await scope.tween(150, k => { this.rotation.x = -back * 1.95 * k; }, easeIn);
    this.fill(null);
  }
}
let die: THREE.BufferGeometry | null = null;

/** A padded tray with a cloth floor, and a row of places in front of it for the dice one keeps. */
export class Tray extends THREE.Group {
  constructor(a: Area, row: { slots: number; size: number; first: { x: number; z: number }; step: number }, felt = '#0d5f6e', rim = '#5a1f2c') {
    super();
    const w = a.x1 - a.x0, d = a.z1 - a.z0, cx = (a.x0 + a.x1) / 2, cz = (a.z0 + a.z1) / 2, at = (o: THREE.Object3D, y = 0) => { o.position.set(cx, y, cz); this.add(o); return o; };
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.06, d + 0.06), new THREE.MeshStandardMaterial({ map: paint(w * 200, d * 200, (g, W, H) => cloth(g, W, H, felt)), roughness: 0.95 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; at(floor, 0.004);
    const pad = new THREE.Mesh(sweep(box(w, d, 0.16), [[0, 0], [0, 0.17], [0.025, 0.215], [0.075, 0.235], [0.125, 0.215], [0.15, 0.17], [0.155, 0]], 2.2), leather(rim));
    pad.castShadow = pad.receiveShadow = true; at(pad);
    for (const [out, y] of [[-0.004, 0.125], [0.16, 0.02]]) at(new THREE.Mesh(sweep(box(w, d, 0.16), [[out - 0.012, y], [out - 0.008, y + 0.018], [out + 0.006, y + 0.022], [out + 0.018, y + 0.012], [out + 0.02, y - 0.01]]), goldMetal()));
    const cell = row.size * 1.22, len = row.step * (row.slots - 1) + cell + 0.12, bar = new THREE.Mesh(new THREE.PlaneGeometry(len, cell + 0.12), new THREE.MeshStandardMaterial({
      transparent: true, roughness: 0.8,
      map: paint(len * 220, (cell + 0.12) * 220, (g, W, H) => {
        const s = 220;
        rounded(g, 2, 2, W - 4, H - 4, 0.1 * s); g.fillStyle = 'rgba(8,10,40,.72)'; g.fill(); g.lineWidth = 0.014 * s; g.strokeStyle = gold(g, 0, 0, W, H); g.stroke();
        for (let k = 0; k < row.slots; k++) { rounded(g, (0.06 + k * row.step) * s, 0.06 * s, cell * s, cell * s, 0.07 * s); g.fillStyle = 'rgba(255,255,255,.07)'; g.fill(); g.lineWidth = 0.008 * s; g.strokeStyle = 'rgba(247,212,136,.55)'; g.stroke(); }
      }),
    }));
    bar.rotation.x = -Math.PI / 2; bar.receiveShadow = true; bar.position.set(row.first.x + (row.step * (row.slots - 1)) / 2, 0.006, row.first.z); this.add(bar);
  }
}

function cloth(g: CanvasRenderingContext2D, W: number, H: number, felt: string) {
  g.fillStyle = felt; g.fillRect(0, 0, W, H);
  const l = g.createRadialGradient(W / 2, H * 0.45, 10, W / 2, H * 0.5, W * 0.62);
  l.addColorStop(0, 'rgba(255,255,255,.13)'); l.addColorStop(1, 'rgba(0,0,0,.38)'); g.fillStyle = l; g.fillRect(0, 0, W, H);
  for (let i = 0; i < (W * H) / 26; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)'; g.fillRect(Math.random() * W, Math.random() * H, 2, 1); }
  g.strokeStyle = 'rgba(247,212,136,.5)'; g.lineWidth = 3; rounded(g, W * 0.045, H * 0.08, W * 0.91, H * 0.84, 22); g.stroke();
  g.lineWidth = 2; for (let k = 1; k <= 7; k++) { g.globalAlpha = 0.34 - k * 0.03; g.beginPath(); g.arc(W / 2, H * 0.92, k * H * 0.085, Math.PI, 0); g.stroke(); } g.globalAlpha = 1;
}

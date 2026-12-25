/** Everything that flies, burns, floats and sinks on the battle case. */
import * as THREE from 'three';
import { sfx } from '../../engine/audio';
import { easeBack, easeIn, easeInOut, easeOut, linear } from '../../engine/clock';
import { Burst, blast, splash } from '../../kit/burst';
import { buzz } from '../../platform';
import { afloat, isSunk, N, SHIPS, squares, type Boat, type Sea, type Shot } from '../../rules/fleet';
import type { Ctx } from '../registry';
import { Half, Ship } from './sea';

interface Ring { m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; age: number; size: number }

export class Show {
  readonly sea = new Half('sea');
  readonly radar = new Half('radar');
  readonly ships = SHIPS.map((_, k) => new Ship(k));
  private readonly smoke = new Burst(300);
  private readonly fire = new Burst(200, true);
  private readonly fires = new Map<number, { ship: number; next: number }>();
  private readonly ghosts: (THREE.Mesh | null)[] = SHIPS.map(() => null);
  private readonly rings: Ring[] = [];
  private readonly wake = new Map<Ship, number>();
  /** The ship in the player's hand does not rock. */
  held = -1;

  constructor(private readonly ctx: Ctx) {
    ctx.root.add(this.sea, this.radar, this.smoke, this.fire);
    this.sea.add(...this.ships);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
      m.visible = false; m.position.y = 0.06; m.renderOrder = 4; this.radar.add(m); this.rings.push({ m, age: 1e9, size: 1 });
    }
    ctx.scope.frame((ms, now) => this.tick(ms, now), true);
  }

  private tick(ms: number, now: number) {
    this.sea.tick(ms, now); this.radar.tick(ms, now);
    this.ships.forEach((s, k) => {
      if (s.sunk || k === this.held) return;
      const w = this.wake.get(s) ?? 0; if (w > 0) this.wake.set(s, Math.max(0, w - ms / 900));
      s.body.position.y = Math.sin(now / 880 + k * 1.7) * 0.022; s.body.rotation.x = Math.sin(now / 1130 + k * 2.3) * 0.028 + Math.sin(now / 60) * 0.14 * w; s.body.rotation.z = Math.sin(now / 1390 + k) * 0.012;
    });
    const cell = this.sea.cell;
    for (const [i, f] of this.fires) {
      if ((f.next -= ms) > 0) continue;
      f.next = 70 + Math.random() * 60;
      const at = this.sea.world(i, 0.42).add(new THREE.Vector3((Math.random() - 0.5) * 0.25 * cell, 0, (Math.random() - 0.5) * 0.25 * cell));
      this.fire.puff({ at, go: new THREE.Vector3(0.02, 0.32 + Math.random() * 0.2, 0), color: Math.random() < 0.5 ? '#ff7a2a' : '#ffb347', size: cell * 0.75, grow: 0.25, ms: 420, alpha: 0.95 });
      if (Math.random() < 0.55) this.smoke.puff({ at: at.clone().setY(at.y + 0.1), go: new THREE.Vector3(0.1, 0.3, -0.02), color: '#332d3a', size: cell * 0.62, grow: 2.3, ms: 1250, alpha: 0.42 });
    }
    for (const r of this.rings) {
      if (r.age > 700) { r.m.visible = false; continue; }
      r.age += ms; const k = Math.min(1, r.age / 700); r.m.visible = true; r.m.scale.setScalar(0.2 + r.size * easeOut(k)); r.m.material.opacity = (1 - k) * 0.9;
    }
    this.smoke.tick(ms); this.fire.tick(ms); this.ctx.stage.dirty();
  }
  private ripple(at: THREE.Vector3, color: string, size = 1.3) {
    const r = this.rings.reduce((a, b) => (b.age > a.age ? b : a)); r.age = 0; r.size = size; r.m.position.set(at.x, 0.06, at.z); r.m.material.color.set(color);
  }

  // ---- setting up ----
  clear() {
    this.fires.clear(); this.smoke.empty(); this.fire.empty(); this.sea.clearAll(); this.radar.clearAll();
    for (const [k, g] of this.ghosts.entries()) { g?.removeFromParent(); this.ghosts[k] = null; }
    for (const s of this.ships) { s.sunk = false; s.body.position.set(0, 0, 0); s.body.rotation.set(0, 0, 0); s.visible = true; }
  }
  /** Ships come down on the water one after the other. */
  async launch(boats: Boat[]) {
    const { scope } = this.ctx;
    for (const s of this.ships) s.visible = false;
    await Promise.all(this.ships.map(async (s, k) => {
      s.put(boats[k]); await scope.wait(k * 110); s.visible = true;
      await scope.tween(420, v => { s.position.y = (1 - v) * 9; }, easeIn); s.position.y = 0;
      sfx('plop', { vol: 0.5, rate: 1.15 - k * 0.07 }); this.touch(s);
    }));
  }
  private touch(s: Ship) { this.sea.water!.ring(s.position.x, s.position.z, 0.8); splash(this.smoke, this.sea.localToWorld(s.position.clone()), 0.28); }
  /** Moves a ship to its place, turning on the way. */
  async sail(k: number, b: Boat, ms = 260, lift = 0.5) {
    const s = this.ships[k], p = Ship.pose(k, b), a = s.position.clone(), t = s.rotation.y;
    await this.ctx.scope.tween(ms, v => { s.position.set(a.x + (p.x - a.x) * v, a.y * (1 - v) + lift * Math.sin(Math.PI * v), a.z + (p.z - a.z) * v); s.rotation.y = t + (p.turn - t) * v; }, easeInOut);
    this.touch(s);
  }

  // ---- shots ----
  private async ball(from: THREE.Vector3, to: THREE.Vector3, high: number, ms: number, size = 0.05) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(size, 12, 10), new THREE.MeshStandardMaterial({ color: '#ffd98a', emissive: '#ff9c3a', emissiveIntensity: 1.3, roughness: 0.4 })), p = new THREE.Vector3();
    let last = 0; this.ctx.root.add(b);
    await this.ctx.scope.tween(ms, k => {
      p.lerpVectors(from, to, k); p.y += high * 4 * k * (1 - k); b.position.copy(p);
      if (k - last > 0.045) { last = k; this.fire.puff({ at: p, color: '#ffae4a', size: size * 4.4, grow: 0.2, ms: 300, alpha: 0.8 }); this.smoke.puff({ at: p, color: '#cfd6ea', size: size * 2.4, grow: 1.8, ms: 420, alpha: 0.22 }); }
    }, linear);
    b.removeFromParent(); b.geometry.dispose(); b.material.dispose();
  }
  /** A place on one of our ships that still float. */
  private muzzle(sea: Sea) {
    const up = SHIPS.map((_, k) => k).filter(k => !isSunk(sea, k)), s = this.ships[up[Math.floor(Math.random() * up.length)] ?? 0];
    return this.sea.localToWorld(new THREE.Vector3(s.position.x, 0.6, s.position.z));
  }
  /** One of our balls flies to the screen. `quick` shots follow each other fast. */
  async toRadar(ours: Sea, theirs: Sea, i: number, r: Shot, delay = 0) {
    const { ctx, radar } = this; if (delay) await ctx.scope.wait(delay);
    const from = this.muzzle(ours), at = radar.world(i, 0.08), out = radar.out;
    sfx('cannon', { vol: 0.5, rate: 0.95 + Math.random() * 0.12 }); blast(this.smoke, this.fire, from, 0.16);
    await this.ball(from, at, 0.75, 560);
    if (r === 'miss') { sfx('plop', { vol: 0.8 }); this.ripple(radar.spot(i), '#8feaff', 1.25); splash(this.smoke, at, 0.3, out, '#9ff3ff'); await this.pop(radar, i, 'miss'); return; }
    sfx('boom', { vol: 0.75, rate: 1.1 }); buzz(); blast(this.smoke, this.fire, at, 0.34, out); this.ripple(radar.spot(i), '#ff8a5a', 1.7); ctx.stage.shake(0.05, 260);
    await this.pop(radar, i, 'hit'); if (r === 'sunk') await this.reveal(theirs, i);
  }
  /** A ball of the friend comes down on our sea. */
  async toSea(ours: Sea, i: number, r: Shot, from: THREE.Vector3, delay = 0) {
    const { ctx, sea } = this; if (delay) await ctx.scope.wait(delay);
    const at = sea.world(i, 0.12), p = sea.spot(i); sfx('whoosh', { vol: 0.45, rate: 0.8 });
    await this.ball(from, at, 0.9, 720, 0.06);
    if (r === 'miss') { sfx('splash', { vol: 0.6 }); sea.water!.ring(p.x, p.z, 1.6); splash(this.smoke, at, 0.5); await this.pop(sea, i, 'miss'); return; }
    sfx('boom', { vol: 0.9 }); buzz(true); blast(this.smoke, this.fire, at, 0.42); sea.water!.ring(p.x, p.z, 1.2); ctx.stage.shake(0.09, 380);
    const k = ours.boats.findIndex((b, j) => squares(j, b).includes(i)); this.wake.set(this.ships[k], 1);
    this.fires.set(i, { ship: k, next: 0 }); await this.pop(sea, i, 'hit'); if (r === 'sunk') await this.sink(k);
  }
  private pop(h: Half, i: number, kind: 'miss' | 'hit') { return this.ctx.scope.tween(240, k => h.peg(i, kind, k), easeBack); }

  /** Dots on water that must be empty. */
  dry(h: Half, s: Sea) { s.marks.forEach((m, i) => { if (m === 'dry') h.peg(i, 'dry'); }); }

  /** A ship of the friend shows on the screen. */
  private ghost(k: number, b: Boat, color: string) {
    const m = new THREE.Mesh(this.ships[k].body.geometry, new THREE.MeshBasicMaterial({ vertexColors: true, color, transparent: true, opacity: 0, toneMapped: false })), p = Ship.pose(k, b);
    m.position.set(p.x, 0.04, p.z); m.rotation.y = p.turn; m.scale.y = 0.25; m.renderOrder = 2; this.ghosts[k]?.removeFromParent(); this.ghosts[k] = m; this.radar.add(m); return m;
  }
  private async reveal(theirs: Sea, i: number) {
    const k = theirs.boats.findIndex((b, j) => squares(j, b).includes(i)), b = theirs.boats[k], cells = squares(k, b), m = this.ghost(k, b, '#ffc0b0');
    sfx('sink', { vol: 0.8 }); buzz(true);
    cells.forEach((c, j) => this.ctx.scope.run(async () => { await this.ctx.scope.wait(j * 90); blast(this.smoke, this.fire, this.radar.world(c, 0.2), 0.3, this.radar.out); }));
    await this.ctx.scope.tween(620, v => { m.material.opacity = v * 0.95; m.position.y = 0.04 + 0.6 * Math.sin(v * Math.PI); }, easeOut);
    this.dry(this.radar, theirs);
  }
  /** Shows the ships that were not found. */
  async showRest(theirs: Sea) {
    const list = SHIPS.flatMap((_, k) => (isSunk(theirs, k) ? [] : [this.ghost(k, theirs.boats[k], '#8ffff0')]));
    await this.ctx.scope.tween(700, v => { for (const m of list) (m.material as THREE.MeshBasicMaterial).opacity = v * 0.85; }, easeOut);
  }
  private async sink(k: number) {
    const s = this.ships[k]; s.sunk = true; sfx('sink'); await this.ctx.scope.wait(180);
    for (const [i, f] of this.fires) if (f.ship === k) this.fires.delete(i);
    const tip = SHIPS[k] > 3 ? 0.13 : 0.2, a = s.body.rotation.x;
    let next = 0;
    await this.ctx.scope.tween(1050, v => {
      s.body.rotation.z = tip * v; s.body.rotation.x = a * (1 - v) + 0.5 * v; s.body.position.y = -0.2 * v;
      if (v > next) { next += 0.14; const p = this.sea.localToWorld(s.position.clone()); splash(this.smoke, p.setX(p.x + (Math.random() - 0.5) * SHIPS[k] * 0.12), 0.24); }
    }, easeInOut);
  }
  /** Puts a finished sinking there at once, for a game that goes on. */
  private sunken(k: number) { const s = this.ships[k]; s.sunk = true; s.body.rotation.set(0.5, 0, SHIPS[k] > 3 ? 0.13 : 0.2); s.body.position.y = -0.2; }

  // ---- special shots ----
  async ping(h: Half, at: number) {
    const p = h.spot(at); h.listen(at);
    for (let n = 0; n < 3; n++) { sfx('bell', { vol: 0.35, rate: 0.72 }); if (h === this.radar) this.ripple(p, '#8ffff0', 2.1); else h.water!.ring(p.x, p.z, 1.3); await this.ctx.scope.wait(330); }
    h.listen(null);
  }
  /** A bubbling trail along the row. `path` are the squares it passes. */
  async torpedo(h: Half, row: number, last: number, pass: (i: number) => void) {
    const { scope } = this.ctx, out = h.out, from = h.spot(row * N); from.x -= 0.9; const p = new THREE.Vector3();
    sfx('whoosh', { vol: 0.6, rate: 0.7 }); let done = -1;
    await scope.tween(170 * (last + 2), k => {
      const x = from.x + k * (last + 0.7); p.set(x, 0.12, from.z); const c = Math.floor(x + N / 2);
      const at = h.localToWorld(p.clone()); this.fire.puff({ at, color: '#7ffff0', size: h.cell * 0.9, grow: 0.3, ms: 330, alpha: 0.9 }); this.smoke.spray(1, at, out, 0.16, 0.8, { color: '#e8ffff', size: h.cell * 0.34, grow: 1.7, ms: 520, alpha: 0.6 });
      if (c > done && c >= 0 && c < last) { done = c; pass(row * N + c); if (h.water && c % 2 === 0) h.water.ring(x, from.z, 0.7); }
    }, linear);
  }

  /** Everything as it was in a game that goes on. */
  restore(ours: Sea, theirs: Sea) {
    this.clear();
    ours.boats.forEach((b, k) => { this.ships[k].put(b); if (isSunk(ours, k)) this.sunken(k); });
    ours.marks.forEach((m, i) => { if (m) this.sea.peg(i, m); if (m === 'hit') { const k = ours.boats.findIndex((b, j) => squares(j, b).includes(i)); if (!isSunk(ours, k)) this.fires.set(i, { ship: k, next: Math.random() * 200 }); } });
    theirs.marks.forEach((m, i) => { if (m) this.radar.peg(i, m); });
    theirs.boats.forEach((b, k) => { if (isSunk(theirs, k)) this.ghost(k, b, '#ffc0b0').material.opacity = 0.95; });
  }
  /** The fleet that is left sails up and down. */
  async parade(ours: Sea) { if (!afloat(ours)) return; await Promise.all(this.ships.map((s, k) => (s.sunk ? null : this.ctx.scope.tween(520, v => { s.position.y = 1.1 * Math.sin(v * Math.PI); }, easeInOut, k * 90)))); }
}

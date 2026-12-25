/** Everything that flies: Zip's bubbles, what the toys send back, and the gifts that fall out of crates. */
import * as THREE from 'three';
import { clay, Forge, glowing } from '../../kit/forge';
import { glass } from '../../kit/globe';
import type { Lights } from '../../kit/lights';
import { Swarm } from '../../kit/swarm';
import type { Ball, Drop, Gift, Shot, Siege, Weapon } from '../../rules/storm';
import { SIGNS, TINT } from './signs';
import { BRASS, flash, GILT, INK } from './toys';

const sphere = (r: number) => new THREE.SphereGeometry(r, 20, 14);
/** A hexagonal nut lying in the picture's plane. */
function nutShape() { const s = new THREE.Shape(), hole = new THREE.Path(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; if (i) s.lineTo(Math.cos(a) * 0.3, Math.sin(a) * 0.3); else s.moveTo(0.3, 0); } s.closePath(); hole.absarc(0, 0, 0.14, 0, Math.PI * 2, true); s.holes.push(hole); return new Forge().add(new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 14 }).translate(0, 0, -0.08), '#cfd8e6').build(); }
/** A small brass torpedo that points along +x. */
const torpedo = () => new Forge().pipe(0.13, 0.34, BRASS, 0).ball(0.13, '#e2463c', 0.17, 0, 0).pipe(0.138, 0.05, GILT, 0.08).pipe(0.09, 0.1, '#8a5524', -0.21).box(0.14, 0.34, 0.03, GILT, -0.2, -0.17, 0, 0.01).box(0.14, 0.03, 0.34, GILT, -0.2, -0.015, 0, 0.01).ball(0.035, INK, 0.2, 0.05, 0.1).build();

/** So much higher he holds the blaster when he aims straight up. */
export const RAISE = 0.55;

export class Shots extends THREE.Group {
  private readonly bubbles = new Swarm(sphere(1), glass('#ffffff', 1.15), 110); private readonly balls = new Swarm(sphere(1), new THREE.MeshBasicMaterial({ color: '#ff5a48', toneMapped: false }), 70); private readonly inks = new Swarm(sphere(1), new THREE.MeshStandardMaterial({ color: '#2b0f52', roughness: 0.15, metalness: 0.1, emissive: '#5b1fb0', emissiveIntensity: 0.35 }), 24);
  private readonly nuts = new Swarm(nutShape(), clay(), 30); private readonly fish = new Swarm(torpedo(), clay(), 16);
  private readonly drops: { group: THREE.Group; gift: Gift; at: Drop | null }[] = []; private readonly tints: Record<Weapon, THREE.Color>;
  constructor() {
    super(); this.tints = Object.fromEntries((['bubble', 'fan', 'big', 'seek', 'jet'] as const).map(k => [k, new THREE.Color(TINT[k][0])])) as Record<Weapon, THREE.Color>; for (const s of [this.nuts, this.fish, this.inks]) s.castShadow = true; this.add(this.bubbles, this.balls, this.inks, this.nuts, this.fish);
  }
  clearDrops() { for (const d of this.drops) { d.at = null; d.group.visible = false; } }

  show(run: Siege, t: number, x0: number, x1: number, lights: Lights) {
    const { bubbles, balls, inks, nuts, fish } = this; for (const s of [bubbles, balls, inks, nuts, fish]) s.begin();
    for (const s of run.shots) if (s.x > x0 && s.x < x1) this.shot(s, t, lights);
    for (const b of run.balls) if (b.x > x0 - 1 && b.x < x1 + 1) this.ball(b, t, lights);
    for (const s of [bubbles, balls, inks, nuts, fish]) s.done();
    for (const d of this.drops) if (d.at && !run.drops.includes(d.at)) { d.at = null; d.group.visible = false; }
    for (const o of run.drops) this.drop(o, t, lights);
  }

  private shot(q: Shot, t: number, lights: Lights) {
    // He holds the blaster higher when he aims up than the rules know: the bubble starts there and slips into its real path.
    const s = q.vy > 1 && q.t < 0.14 ? { ...q, y: q.y + RAISE * (q.vy / Math.hypot(q.vx, q.vy)) * (1 - q.t / 0.14) } : q;
    const color = this.tints[s.kind], light = TINT[s.kind][1], turn = Math.atan2(s.vy, s.vx), grow = Math.min(1, 0.45 + s.t * 7), end = Math.min(1, s.life * 9);
    if (s.kind === 'jet') { this.bubbles.put(0, s.x, s.y, 0.15, { sx: s.r * 2.6, sy: s.r * 1.05 * end, sz: s.r, rz: turn, color }); lights.flame(s.x, s.y, 0.1, 0.62, turn - Math.PI / 2, light, 0.6 * end, 1.7); lights.dot(s.x + Math.cos(turn) * 0.24, s.y + Math.sin(turn) * 0.24, 0.3, 0.34, '#ffffff', 0.7 * end); return; }
    const wob = 1 + Math.sin(t * 22 + s.x) * 0.06, r = s.r * grow * (0.5 + 0.5 * end) * (s.kind === 'big' ? 1 : 1.12); this.bubbles.put(0, s.x, s.y, 0.15, { sx: r * wob, sy: r / wob, sz: r, rz: turn, color, glow: 0.2 });
    lights.dot(s.x, s.y, -0.1, r * 5.4, light, 0.62); lights.dot(s.x - r * 0.3, s.y + r * 0.35, 0.15 + r, r * 0.75, '#ffffff', 0.9);
    if (s.kind === 'seek') lights.flame(s.x - Math.cos(turn) * 0.34, s.y - Math.sin(turn) * 0.34, 0.1, 0.42, turn + Math.PI / 2, light, 0.7, 1.4);
    if (s.kind === 'big') lights.ring(s.x, s.y, 0.2, r * 2.5, light, 0.4);
  }

  private ball(b: Ball, t: number, lights: Lights) {
    const turn = Math.atan2(b.vy, b.vx);
    if (b.kind === 'ball') { const k = 1 + Math.sin(t * 26 + b.x) * 0.1; this.balls.put(0, b.x, b.y, 0.15, { s: b.r * 0.95 * k }); lights.dot(b.x, b.y, -0.05, b.r * 6.4, '#ff3a4a', 0.75); lights.dot(b.x, b.y, 0.15 + b.r, b.r * 1.7, '#fff0c8', 0.95); }
    else if (b.kind === 'nut') { this.nuts.put(0, b.x, b.y, 0.15, { s: b.r / 0.24, rz: t * 7 * (b.vx < 0 ? 1 : -1), rx: Math.sin(t * 5 + b.x) * 0.5, glow: 0.12 }); lights.dot(b.x, b.y, -0.1, 1.5, '#ff6a4a', 0.42); }
    else if (b.kind === 'ink') { this.inks.put(0, b.x, b.y, 0.15, { sx: b.r * 1.15, sy: b.r * 1.5, sz: b.r * 1.15, rz: turn - Math.PI / 2 }); lights.dot(b.x, b.y, -0.1, 1.7, '#a45aff', 0.6); }
    else if (b.kind === 'fish') { this.fish.put(0, b.x, b.y, 0.15, { s: 1.25, rz: turn, rx: t * 6, glow: 0.12 }); const x = b.x - Math.cos(turn) * 0.45, y = b.y - Math.sin(turn) * 0.45; lights.flame(x, y, 0.1, 0.62, turn + Math.PI / 2, '#ff8a3a', 0.95, 1.5 + Math.random() * 0.4); lights.flame(x, y, 0.12, 0.3, turn + Math.PI / 2, '#fff0b8', 0.95, 1.4); lights.dot(b.x, b.y, -0.1, 1.7, '#ff5a3a', 0.4); }
    else if (b.kind === 'wave') { const d = Math.sign(b.vx) || 1, k = Math.min(1, b.t * 6); for (let i = 0; i < 4; i++) lights.flame(b.x - d * i * 0.24, b.y + (0.5 - i * 0.09) * k, 0.55 - i * 0.05, (0.95 - i * 0.16) * k, -d * (0.42 + i * 0.12), i ? '#ff7a4a' : '#ffe0a0', 0.9 - i * 0.17, 1.6); lights.dot(b.x, b.y + 0.15, 0.6, 1.8, '#ff8a4a', 0.6); }
    else {
      // The ring shows for a second where the lightning is going to strike.
      if (b.t < 1) { const k = b.t; lights.ring(b.x, b.y + 0.2, 0.9, 2.3 - k * 1.1, '#9fc4ff', 0.4 + 0.5 * k); lights.dot(b.x, b.y + 0.1, 0.9, 1.6, '#8fb8ff', 0.4 + 0.3 * Math.sin(t * 34)); lights.flame(b.x, b.y + 5, 0.3, 0.4, 0, '#8fb8ff', 0.16 + 0.24 * k, 14); }
      else { const k = 1 - (b.t - 1) / 0.4; flash(lights, b.x + 0.4, b.y + 12, b.x, b.y, 0.5, '#8fb0ff', k, 0.8); flash(lights, b.x + 0.4, b.y + 12, b.x, b.y, 0.45, '#b9a0ff', k * 0.7, 1.3); lights.dot(b.x, b.y + 0.3, 0.7, 4.4, '#b8ccff', k); lights.dot(b.x, b.y + 0.2, 0.75, 1.6, '#ffffff', k); }
    }
  }

  private drop(o: Drop, t: number, lights: Lights) {
    let d = this.drops.find(q => q.at === o); if (!d) { d = this.drops.find(q => !q.at && q.gift === o.gift); if (!d) { d = { gift: o.gift, at: null, group: this.gift(o.gift) }; this.drops.push(d); this.add(d.group); } d.at = o; }
    const g = d.group, late = o.t > 12.5 && Math.sin(t * 24) < 0, pop = Math.min(1, o.t * 5); g.visible = !late; g.position.set(o.x, o.y + 0.45 + Math.sin(t * 2.6 + o.x) * 0.05, 0.2); g.scale.setScalar(pop); g.children[0].rotation.y = Math.sin(t * 1.9 + o.x) * 0.5; if (!late) { lights.dot(o.x, o.y + 0.45, -0.3, 2.3, TINT[o.gift][1], 0.45); lights.ring(o.x, o.y + 0.45, 0.3, 1.15 + Math.sin(t * 5) * 0.06, TINT[o.gift][1], 0.3); }
  }
  /** A gift in its ball of glass. */
  gift(kind: Gift) { const g = new THREE.Group(), sign = new THREE.Mesh(SIGNS[kind](), glowing(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.1 }))), ball = new THREE.Mesh(new THREE.SphereGeometry(0.46, 26, 18), glass(TINT[kind][0], 1.1)); sign.scale.setScalar(1.05); g.add(sign, ball); return g; }
}

/**
 * The four captains of Storm Fort. Each one shows clearly what it is about to do, does it, and is tired for a moment afterwards.
 * `state` of a captain: 0 comes in, 1 moves about, 5 dizzy (hits count double), 7 out of reach, 8 beaten; the other numbers are its own tricks.
 */
import type { Foe, Siege } from './storm';

export type BossKind = 'crab' | 'puffer' | 'robot' | 'octo';
export const CAPTAIN: Record<BossKind, { hp: number; half: number; tall: number }> = {
  crab: { hp: 120, half: 1.45, tall: 2.1 }, puffer: { hp: 130, half: 1.25, tall: 2.3 }, robot: { hp: 160, half: 1.15, tall: 2.9 }, octo: { hp: 220, half: 1.5, tall: 2.7 },
};
/** How long the tricks take: getting ready, and all of it. */
export const SLAM = { up: 0.75, all: 1.35 }, TOSS = { up: 0.5, all: 1.7 }, RUSH = { up: 0.85 }, HOP = { up: 0.5, air: 1.05, all: 2 }, BLOW = { up: 1.1, all: 2.3 }, CALL = { up: 0.6, all: 2.2 }, DIVE = { down: 0.7, all: 1.9 }, ARM = { warn: 0.95, rise: 0.3, stay: 1.9, sink: 0.45 };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** From one trick to the next. */
const to = (f: Foe, state: number) => { f.state = state; f.t = 0; f.vx = 0; };
/** Has this moment of the trick just come? */
const at = (f: Foe, t: number, dt: number) => f.t >= t && f.t - dt < t;

export function bossStep(run: Siege, f: Foe, kind: BossKind, dt: number, first: boolean) {
  const h = run.hero, pen = run.pen!, dx = h.x - f.x, weak = f.hp / f.full, low = pen.x0 + f.half + 0.2, high = pen.x1 - f.half - 0.2;
  if (first) { const c = CAPTAIN[kind]; f.hp = f.full = c.hp; f.half = c.half; f.tall = c.tall; f.base = f.y; f.home = f.x; f.state = 0; f.t = 0; f.dir = -1; if (kind === 'puffer') f.y += 9; if (kind === 'robot') f.y += 11; return; }
  if (f.state === 8) {
    f.y += dt * (f.t > 1.2 ? 1.6 : 0);
    if (Math.floor(f.t / 0.22) !== Math.floor((f.t - dt) / 0.22) && f.t < 2.4) run.tell('boom', f.x + (run.rand() - 0.5) * f.half * 2, f.y + run.rand() * f.tall);
    if (f.t > 2.8 && run.state === 'run' && (h.ground || f.t > 5)) { run.state = 'won'; run.tell('won', h.x, h.y); }
    return;
  }
  if (run.state !== 'run') { if (kind === 'puffer' && f.state === 1) f.y = f.base + 4.2; return; }
  if (f.state !== 4 && f.state !== 5 && Math.abs(dx) > 0.6) f.dir = dx < 0 ? -1 : 1;
  ({ crab, puffer, robot, octo })[kind](run, f, dt, dx, weak, low, high);
}

type Mind = (run: Siege, f: Foe, dt: number, dx: number, weak: number, low: number, high: number) => void;

/** Giant wind-up crab: walks, slams its claws so that waves run along the floor, tosses coconuts, and rushes when it is cross. */
const crab: Mind = (run, f, dt, dx, weak, low, high) => {
  if (f.state === 0) { if (f.t > 1.1) to(f, 1); }
  else if (f.state === 1) {
    if (Math.abs(dx) > 1.2) f.x = clamp(f.x + f.dir * (weak < 0.5 ? 2.5 : 1.9) * dt, low, high);
    if (f.t > (weak < 0.5 ? 1.1 : 1.6)) { f.n++; to(f, weak < 0.55 && f.n % 3 === 0 ? 4 : f.n % 2 ? 2 : 3); }
  } else if (f.state === 2) {
    if (at(f, SLAM.up, dt)) { run.tell('slam', f.x, f.y); for (const s of [-1, 1]) run.throwBall('wave', f.x + s * f.half, f.y, s * 6.4, 0, 0.42); }
    if (weak < 0.3 && at(f, SLAM.up + 0.55, dt)) { run.tell('slam', f.x, f.y); for (const s of [-1, 1]) run.throwBall('wave', f.x + s * f.half, f.y, s * 6.4, 0, 0.42); }
    if (f.t > SLAM.all + (weak < 0.3 ? 0.55 : 0)) to(f, 1);
  } else if (f.state === 3) {
    const n = weak < 0.5 ? 4 : 3; for (let i = 0; i < n; i++) if (at(f, TOSS.up + i * 0.22, dt)) run.lob(f.x, f.y + f.tall, clamp(run.hero.x + (i - (n - 1) / 2) * 2.4, low - 1, high + 1), f.base + 0.3);
    if (f.t > TOSS.all) to(f, 1);
  } else if (f.state === 4) {
    if (f.t < RUSH.up) return; f.x += f.dir * 8 * dt;
    if (f.x <= low || f.x >= high) { f.x = clamp(f.x, low, high); run.tell('slam', f.x + f.dir * f.half, f.y); to(f, 5); }
  } else if (f.t > 2) to(f, 1);
};

/** Giant pufferfish above the tower: drops coconuts on its way, blows itself up and shoots its spikes, then sinks down out of breath. */
const puffer: Mind = (run, f, dt, dx, weak, low, high) => {
  const sky = f.base + 4.2;
  if (f.state === 0) { f.y = sky + 5 * Math.max(0, 1 - f.t / 1.5) ** 2; if (f.t > 1.6) { f.aim = f.dir; to(f, 1); } }
  else if (f.state === 1) {
    f.x += f.aim * (weak < 0.5 ? 4.4 : 3.4) * dt; if (f.x < low || f.x > high) { f.aim = f.x < low ? 1 : -1; f.x = clamp(f.x, low, high); }
    f.y += (sky + Math.sin(f.t * 2.4) * 0.5 - f.y) * Math.min(1, dt * 5);
    const beat = weak < 0.5 ? 0.62 : 0.85; if (Math.floor(f.t / beat) !== Math.floor((f.t - dt) / beat)) run.throwBall('nut', f.x, f.y - 0.1, 0, -1, 0.26);
    if (f.t > 4.2) { f.n++; to(f, weak < 0.6 && f.n % 2 === 0 ? 4 : 2); }
  } else if (f.state === 2) {
    const rings = weak < 0.35 ? 3 : 2, n = 9;
    for (let r = 0; r < rings; r++) if (at(f, BLOW.up + r * 0.5, dt)) { run.tell('ring', f.x, f.y + f.tall / 2); for (let i = 0; i < n; i++) { const a = ((i + (r % 2) / 2) / n) * Math.PI * 2; run.throwBall('ball', f.x + Math.cos(a) * 1.2, f.y + 1.1 + Math.sin(a) * 1.2, Math.cos(a) * 4.6, Math.sin(a) * 4.6); } }
    if (f.t > BLOW.up + rings * 0.5 + 0.3) to(f, 5);
  } else if (f.state === 4) {
    // Swoops from one side to the other, deepest in the middle.
    if (f.t < 0.7) { f.home = f.x; f.aim = f.x < (low + high) / 2 ? 1 : -1; f.dir = f.aim; f.y += Math.sin(f.t * 50) * 0.012; return; }
    const end = f.aim > 0 ? high : low, k = Math.min(1, (f.t - 0.7) / 1.5), e = k * k * (3 - 2 * k); f.x = f.home + (end - f.home) * e; f.y = sky - Math.sin(Math.PI * e) * (sky - f.base - 0.15); f.dir = f.aim;
    if (k >= 1) to(f, 1);
  } else {
    f.y = Math.max(f.base, f.y - dt * 4); if (f.t > 2.9) to(f, 1);
  }
  void dx;
};

/** Giant robot: jumps to where Zip stands, sends toy torpedoes and calls the lightning. */
const robot: Mind = (run, f, dt, dx, weak, low, high) => {
  if (f.state === 0) { const k = Math.min(1, f.t / 0.8); f.y = f.base + 11 * (1 - k * k); if (k >= 1) { run.tell('slam', f.x, f.y); to(f, 1); } }
  else if (f.state === 1) {
    f.y = f.base; if (Math.abs(dx) > 2) f.x = clamp(f.x + f.dir * 1.3 * dt, low, high);
    if (f.t > (weak < 0.5 ? 0.8 : 1.3)) { f.n++; to(f, [2, 3, 2, 6][f.n % 4]); }
  } else if (f.state === 2) {
    if (f.t < HOP.up) { f.home = f.x; f.aim = clamp(run.hero.x + run.hero.vx * 0.35, low, high); return; }
    const k = Math.min(1, (f.t - HOP.up) / HOP.air); f.x = f.home + (f.aim - f.home) * k; f.y = f.base + Math.sin(Math.PI * k) * 4.6;
    if (at(f, HOP.up + HOP.air, dt)) { f.y = f.base; run.tell('slam', f.x, f.y); for (const s of [-1, 1]) run.throwBall('wave', f.x + s * f.half, f.y, s * 6.8, 0, 0.42); }
    if (f.t > HOP.all) { if (weak < 0.4 && f.vy < 1) { to(f, 2); f.vy = 1; } else { f.vy = 0; to(f, 1); } }
  } else if (f.state === 3) {
    const n = weak < 0.5 ? 4 : 3; for (let i = 0; i < n; i++) if (at(f, TOSS.up + i * 0.32, dt)) run.throwBall('fish', f.x + (i % 2 ? 0.8 : -0.8), f.y + 2.6, i % 2 ? 1.5 : -1.5, 4, 0.26);
    if (f.t > TOSS.up + n * 0.32 + 0.5) to(f, 1);
  } else if (f.state === 6) {
    const n = weak < 0.5 ? 5 : 4; for (let i = 0; i < n; i++) if (at(f, CALL.up + i * 0.34, dt)) run.throwBall('bolt', i % 2 ? clamp(run.hero.x + run.hero.vx * 0.5, low - 1, high + 1) : low - 1 + run.rand() * (high - low + 2), f.base, 0, 0, 0.7);
    if (f.t > CALL.up + n * 0.34 + 1.1) to(f, 5);
  } else if (f.t > 1.9) to(f, 1);
};

/** The Octopus Captain: ink in high arcs, arms through the floor, torpedoes, and a ring of bubbles when he is cross. Dives and comes up somewhere else. */
const octo: Mind = (run, f, dt, dx, weak, low, high) => {
  const up = () => { f.y = f.base; f.tall = CAPTAIN.octo.tall; };
  if (f.state === 0) { if (f.t > 1.4) to(f, 1); }
  else if (f.state === 1) {
    up(); if (f.t < (weak < 0.5 ? 0.6 : 0.95)) return; f.n++;
    const plan = weak < 0.3 ? [2, 3, 6, 4, 7] : weak < 0.6 ? [2, 3, 7, 6, 3, 7] : [2, 3, 7]; to(f, plan[f.n % plan.length]);
  } else if (f.state === 2) {
    const n = weak < 0.5 ? 5 : 4; for (let i = 0; i < n; i++) if (at(f, TOSS.up + i * 0.2, dt)) run.lob(f.x + f.dir * 0.8, f.y + 2, run.hero.x + (i - (n - 1) / 2) * 2.1, f.base + 0.2, 'ink');
    if (f.t > TOSS.up + n * 0.2 + 0.7) to(f, 1);
  } else if (f.state === 3) {
    if (at(f, 0.35, dt)) for (const x of arms(run, f, weak < 0.45 ? 4 : 3, low, high)) run.add(armAt(run, x, f.base));
    if (f.t > 2.5) to(f, 1);
  } else if (f.state === 6) {
    const n = weak < 0.3 ? 4 : 3; for (let i = 0; i < n; i++) if (at(f, TOSS.up + i * 0.35, dt)) run.throwBall('fish', f.x + f.dir * 0.6, f.y + 2.4, f.dir * 1.5, 4, 0.26);
    if (f.t > TOSS.up + n * 0.35 + 0.6) to(f, 1);
  } else if (f.state === 4) {
    for (let r = 0; r < 3; r++) if (at(f, BLOW.up + r * 0.55, dt)) { run.tell('ring', f.x, f.y + 1.4); for (let i = 0; i < 9; i++) { const a = ((i + (r % 2) / 2) / 9) * Math.PI; run.throwBall('ball', f.x + Math.cos(a) * 1.3, f.y + 1.2 + Math.sin(a) * 1.3, Math.cos(a) * 4.8, Math.sin(a) * 4.8); } }
    if (f.t > BLOW.up + 2) to(f, 5);
  } else if (f.state === 7) {
    // Below the floor nothing reaches him; bubbles show where he will come up.
    if (f.t < DIVE.down) { f.tall = CAPTAIN.octo.tall * (1 - f.t / DIVE.down); return; }
    if (at(f, DIVE.down, dt)) { const mid = (low + high) / 2, spots = [low + 0.4, mid, high - 0.4].filter(x => Math.abs(x - f.x) > 2 && Math.abs(x - run.hero.x) > 2.6); f.x = spots.length ? spots[Math.floor(run.rand() * spots.length)] : f.x < mid ? high - 0.4 : low + 0.4; run.tell('bubbling', f.x, f.base); }
    if (f.t > DIVE.all) { up(); run.tell('splash', f.x, f.base); to(f, 1); }
  } else if (f.t > 2.1) to(f, 1);
  void dx;
};
/** Places for arms: one under Zip, the others spread out, none under the captain. */
function arms(run: Siege, f: Foe, n: number, low: number, high: number) {
  const list = [clamp(run.hero.x, low - 0.8, high + 0.8)];
  for (let i = 0; list.length < n && i < 40; i++) { const x = low - 0.8 + run.rand() * (high - low + 1.6); if (list.every(q => Math.abs(q - x) > 2.6) && Math.abs(x - f.x) > f.half + 0.8) list.push(x); }
  return list.filter(x => Math.abs(x - f.x) > f.half + 0.4);
}
const armAt = (run: Siege, x: number, y: number) => run.make('arm', x, y);

/** An arm: bubbles on the floor, up, waving, down again. */
export function armStep(run: Siege, f: Foe) {
  const top = 2.7;
  if (f.state === 0) { f.tall = 0.1; if (f.t > ARM.warn) { f.state = 1; f.t = 0; run.tell('splash', f.x, f.y); } }
  else if (f.state === 1) { const k = Math.min(1, f.t / ARM.rise); f.tall = 0.1 + (top - 0.1) * k; if (k >= 1) { f.state = 2; f.t = 0; } }
  else if (f.state === 2) { if (f.t > ARM.stay) { f.state = 3; f.t = 0; } }
  else if (f.state === 3) { f.tall = top * Math.max(0, 1 - f.t / ARM.sink); if (f.t > ARM.sink) f.state = 9; }
}

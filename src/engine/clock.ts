/**
 * Game time. Every pause and animation in the app runs on this one clock, so a hand can be sped up
 * by the player, stopped when a game is left, and stepped by hand in tests.
 */

/** Thrown into a game's script when the game is left. `Scope.run` swallows it. */
export class Aborted extends Error {
  constructor() { super('aborted'); }
}

export type Ease = (k: number) => number;
export const linear: Ease = k => k;
export const easeIn: Ease = k => k * k;
export const easeOut: Ease = k => 1 - (1 - k) ** 3;
export const easeInOut: Ease = k => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
export const easeSine: Ease = k => 0.5 - Math.cos(Math.PI * k) / 2;
export const easeBack: Ease = k => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;
export const easeSpring: Ease = k => (k >= 1 ? 1 : 1 - Math.cos(k * 11) * Math.exp(-5.2 * k));
export const easeBounce: Ease = k => {
  if (k < 1 / 2.75) return 7.5625 * k * k;
  if (k < 2 / 2.75) return 7.5625 * (k -= 1.5 / 2.75) * k + 0.75;
  if (k < 2.5 / 2.75) return 7.5625 * (k -= 2.25 / 2.75) * k + 0.9375;
  return 7.5625 * (k -= 2.625 / 2.75) * k + 0.984375;
};

/** Returns true when it is done. `dt` is in game milliseconds. */
type Step = (dt: number) => boolean;

const steps = new Set<Step>();
const frames = new Set<{ fn: (dt: number, now: number) => void; ambient: boolean; wait: number }>();
let now = 0;
let speed = 1;

export const clock = {
  now: () => now,
  /** The player's speed setting: 1 is normal. */
  setSpeed(s: number) { speed = s; },
  /** Moves time on. Says whether anything needs a new picture. */
  advance(ms: number): boolean {
    const dt = ms * speed;
    now += ms;
    let busy = steps.size > 0;
    for (const s of [...steps]) if (s(dt)) steps.delete(s);
    for (const f of [...frames]) {
      if (!f.ambient) { f.fn(ms, now); busy = true; continue; }
      // Background movement (idle characters, water) is drawn at about 30 pictures a second.
      f.wait += ms;
      if (busy || f.wait >= 31) { f.fn(f.wait, now); f.wait = 0; busy = true; }
    }
    return busy;
  },
  get idle() { return steps.size === 0; },
};

/** Runs `fn` on every picture until the returned function is called. */
export function onFrame(fn: (dt: number, now: number) => void, ambient = false) {
  const f = { fn, ambient, wait: 0 };
  frames.add(f);
  return () => { frames.delete(f); };
}

/** Everything that belongs to one game or screen: its pauses, animations and frame callbacks. */
export class Scope {
  private dead = false;
  private hurryUntil = 0;
  private readonly cancels = new Set<() => void>();
  private readonly cleanups: (() => void)[] = [];

  get ended() { return this.dead; }

  private step(update: (dt: number) => boolean): Promise<void> {
    if (this.dead) return Promise.reject(new Aborted());
    return new Promise((resolve, reject) => {
      const s: Step = dt => {
        const fast = now < this.hurryUntil ? 5 : 1;
        if (!update(dt * fast)) return false;
        this.cancels.delete(cancel);
        resolve();
        return true;
      };
      const cancel = () => { steps.delete(s); reject(new Aborted()); };
      this.cancels.add(cancel);
      steps.add(s);
    });
  }

  wait(ms: number): Promise<void> {
    let left = ms;
    return this.step(dt => (left -= dt) <= 0);
  }

  /** Calls `fn` with 0 to 1 (eased) over `ms`. */
  tween(ms: number, fn: (k: number) => void, ease: Ease = easeInOut, delay = 0): Promise<void> {
    let t = -delay;
    return this.step(dt => {
      t += dt;
      if (t < 0) return false;
      const k = ms <= 0 ? 1 : Math.min(1, t / ms);
      fn(ease(k));
      return k >= 1;
    });
  }

  /** Waits until `test` is true, checked on every picture. */
  until(test: () => boolean): Promise<void> { return this.step(() => test()); }

  frame(fn: (dt: number, now: number) => void, ambient = false) {
    const off = onFrame(fn, ambient);
    this.cleanups.push(off);
    return off;
  }

  /** Something to undo when the game is left. */
  onEnd(fn: () => void) { this.cleanups.push(fn); }

  /** The player tapped to skip ahead: everything goes five times as fast for a moment. */
  hurry(ms = 700) { this.hurryUntil = now + ms; }

  /** Starts a script. Leaving the game stops it quietly; a real error is reported. */
  run(script: () => Promise<unknown>) {
    script().catch(e => { if (!(e instanceof Aborted)) { console.error(e); } });
  }

  end() {
    if (this.dead) return;
    this.dead = true;
    for (const c of [...this.cancels]) c();
    this.cancels.clear();
    for (const c of this.cleanups.splice(0).reverse()) c();
  }
}

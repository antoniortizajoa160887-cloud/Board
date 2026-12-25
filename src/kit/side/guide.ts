/** A few words of help while running: every new thing is explained once, when it comes up for the first time. */
import { signal } from '@preact/signals';
import type { Two } from '../../lang';
import { pref, setPref } from '../../state/save';

interface Walk { time: number; state: string; hero: { x: number; y: number; dir: number } }
export interface Look { /** Not explained yet. */ fresh: (k: string) => boolean; /** In front of him and close by. */ near: (x: number, y: number, r?: number) => boolean; /** How far he has come. */ far: number }

/** The words that fit the way of playing: buttons on glass, or keys. */
export const byHand = (touch: Two, keys: Two): Two => (matchMedia('(hover: hover) and (pointer: fine) and (min-width: 760px)').matches ? keys : touch);

export class Guide<R extends Walk> {
  readonly hint = signal<Two | null>(null);
  private known: Set<string>; private quiet = 0; private until = 0; private next = 0; private x = 0;
  constructor(private readonly key: string, private readonly texts: Record<string, Two>, private readonly find: (run: R, look: Look) => string | undefined) { this.known = new Set(pref<string[]>(key, [])); }
  begin(run: R) { this.quiet = 1.9; this.until = 0; this.next = 0; this.x = run.hero.x; this.hint.value = null; }
  clear() { this.hint.value = null; }
  /** Looks around a few times a second. */
  watch(run: R) {
    const t = run.time, h = run.hero; if (this.hint.peek() && t > this.until) { this.hint.value = null; this.quiet = t + 0.9; }
    if (t < this.next || this.known.size >= Object.keys(this.texts).length) return; this.next = t + 0.15; if (run.state !== 'run' || this.hint.peek() || t < this.quiet) return;
    const k = this.find(run, { fresh: k => !this.known.has(k), near: (x, y, r = 7.5) => (x - h.x) * h.dir > -0.5 && Math.abs(x - h.x) < r && Math.abs(y - h.y) < 5, far: h.x - this.x });
    if (k) { this.known.add(k); setPref(this.key, [...this.known]); this.hint.value = this.texts[k]; this.until = t + 4.2; }
  }
}

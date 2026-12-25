/** Watches how long the frames take and says when the picture should be drawn a little coarser. */
export class Pace {
  private n = 0;
  private sum = 0;
  private slow = 0;
  private rest = 2000;
  /** The mean time of a frame before the last step down, until it is known whether the step helped. */
  private before = 0;
  private settled = false;

  /** `step` 0 is the sharpest picture, `last` the coarsest. */
  constructor(public step = 0, private readonly last = 3) {}

  /** Takes the time since the last frame; true when `step` has changed. */
  feed(dt: number): boolean {
    if (this.settled) return false;
    if (this.rest > 0) { this.rest -= dt; return false; }
    this.n++;
    this.sum += Math.min(80, dt);
    if (dt > 24) this.slow++;
    if (this.n < 50) return false;
    const mean = this.sum / this.n, slow = this.slow > this.n * 0.6, { before } = this;
    this.n = this.sum = this.slow = this.before = 0;
    // Coarser but not faster: something else sets the pace, such as a battery saver. Sharp again, for good.
    if (before && mean > before * 0.93) { this.step--; this.settled = true; return true; }
    if (!slow || this.step >= this.last) return false;
    this.before = mean;
    this.step++;
    this.rest = 700;
    return true;
  }

  /** While something loads, the frames say nothing. */
  pause(ms = 1800) {
    this.rest = Math.max(this.rest, ms);
    this.n = this.sum = this.slow = 0;
  }
}

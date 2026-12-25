/** Tells the 3D stage which strips of the screen are covered by bars, so the table always fits in between. */
import { stage } from '../app';
import { easeOut, onFrame } from '../engine/clock';
import type { Insets } from '../engine/stage';

let now: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
let goal: Insets = now;
let stop: (() => void) | null = null;
let queued = false;

function read(): Insets {
  const w = innerWidth, h = innerHeight, r: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  document.querySelectorAll<HTMLElement>('#ui [data-edge]').forEach(el => {
    const b = el.getBoundingClientRect();
    if (!b.width || !b.height) return;
    // Bars slide in, so take where they will come to rest, not where they are now.
    const css = getComputedStyle(el), m = new DOMMatrixReadOnly(css.transform);
    const top = b.top - m.m42, left = b.left - m.m41;
    // A style can move a bar to another side on wide screens (--edge), or let it float (--edge: none).
    switch (css.getPropertyValue('--edge').trim() || el.dataset.edge) {
      case 'top': r.top = Math.max(r.top, top + b.height); break;
      case 'bottom': r.bottom = Math.max(r.bottom, h - top); break;
      case 'left': r.left = Math.max(r.left, left + b.width); break;
      case 'right': r.right = Math.max(r.right, w - left); break;
    }
  });
  return r;
}

/** Styles can place things above the bottom bar (--dock) and under the top bar (--bar). */
function tell(i: Insets) {
  document.documentElement.style.setProperty('--dock', `${i.bottom}px`);
  document.documentElement.style.setProperty('--bar', `${i.top}px`);
  return i;
}

/** Measures again on the next picture. `jump` moves there without gliding. */
export function measure(jump = false) {
  if (jump) { stop?.(); stop = null; now = goal = tell(read()); stage.setInsets(now); return; }
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    const to = read();
    if ((['top', 'right', 'bottom', 'left'] as const).every(k => Math.abs(to[k] - goal[k]) < 1)) return;
    goal = tell(to);
    const from = now;
    let t = 0;
    stop?.();
    const off = onFrame(dt => {
      t += dt;
      const k = easeOut(Math.min(1, t / 260)), mix = (a: number, b: number) => a + (b - a) * k;
      now = { top: mix(from.top, to.top), right: mix(from.right, to.right), bottom: mix(from.bottom, to.bottom), left: mix(from.left, to.left) };
      stage.setInsets(now);
      if (t >= 260) { off(); if (stop === off) stop = null; }
    });
    stop = off;
  });
}

export function watchLayout(root: HTMLElement) {
  const sizes = new ResizeObserver(() => measure());
  const seen = new Set<Element>();
  const scan = () => {
    root.querySelectorAll('[data-edge]').forEach(el => { if (!seen.has(el)) { seen.add(el); sizes.observe(el); } });
    for (const el of seen) if (!el.isConnected) { seen.delete(el); sizes.unobserve(el); }
    measure();
  };
  new MutationObserver(scan).observe(root, { childList: true, subtree: true });
  scan();
}

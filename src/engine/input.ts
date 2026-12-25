/** Taps and drags on 3D things, and raw touches and keys for the arcade games. */
import * as THREE from 'three';
import type { Scope } from './clock';
import type { Stage } from './stage';

export interface Touch {
  id: number;
  /** Place on the screen in CSS pixels. */
  x: number; y: number;
  /** How far it has moved since it went down. */
  dx: number; dy: number;
  /** How long it has been down. */
  ms: number;
  /** The very thing under the finger when it went down. */
  hit?: THREE.Object3D | null;
}

export interface DragHandlers {
  /** Return false to refuse the drag. */
  start?(t: Touch): boolean | void;
  move(t: Touch): void;
  end(t: Touch): void;
}

export interface TapOptions {
  /** Only reacts while this is true. */
  when?: () => boolean;
  /** How far from the middle a finger may land when it misses the thing itself, in pixels. */
  reach?: number;
}

interface Target { object: THREE.Object3D; tap?: (t: Touch) => void; drag?: DragHandlers; when?: () => boolean; reach: number }
interface Raw {
  down?(t: Touch): void;
  move?(t: Touch): void;
  up?(t: Touch): void;
  /** The mouse moves without a button pressed, or leaves (null). */
  hover?(at: { x: number; y: number } | null): void;
}
interface Down { t: Touch; at: number; target: Target | null; dragging: boolean; x0: number; y0: number }

const p = new THREE.Vector3();

export class Input {
  private readonly targets = new Set<Target>();
  private readonly raws = new Set<Raw>();
  private readonly keys = new Set<(key: string, down: boolean) => boolean | void>();
  private readonly downs = new Map<number, Down>();
  /** Anything that wants to know that the player touched the table (skipping ahead, closing hints). */
  onAny: (() => void) | null = null;

  constructor(private readonly stage: Stage, private readonly el: HTMLElement) {
    el.addEventListener('pointerdown', e => this.down(e));
    el.addEventListener('pointermove', e => this.move(e));
    el.addEventListener('pointerup', e => this.up(e, false));
    el.addEventListener('pointercancel', e => this.up(e, true));
    el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') for (const r of [...this.raws]) r.hover?.(null); });
    el.addEventListener('contextmenu', e => e.preventDefault());
    const key = (e: KeyboardEvent, down: boolean) => {
      if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
      // A focused button keeps its own Enter and Space.
      if (e.target instanceof HTMLButtonElement && (e.key === 'Enter' || e.key === ' ')) return;
      for (const k of [...this.keys]) if (k(e.key, down)) { e.preventDefault(); break; }
    };
    window.addEventListener('keydown', e => key(e, true));
    window.addEventListener('keyup', e => key(e, false));
  }

  tap(scope: Scope, object: THREE.Object3D, fn: (t: Touch) => void, o: TapOptions = {}) {
    return this.add(scope, { object, tap: fn, when: o.when, reach: o.reach ?? 26 });
  }

  drag(scope: Scope, object: THREE.Object3D, drag: DragHandlers, o: TapOptions & { tap?: (t: Touch) => void } = {}) {
    return this.add(scope, { object, drag, tap: o.tap, when: o.when, reach: o.reach ?? 26 });
  }

  raw(scope: Scope, r: Raw) {
    this.raws.add(r);
    const off = () => { this.raws.delete(r); };
    scope.onEnd(off);
    return off;
  }

  /** The handler returns true when it used the key. */
  key(scope: Scope, fn: (key: string, down: boolean) => boolean | void) {
    this.keys.add(fn);
    const off = () => { this.keys.delete(fn); };
    scope.onEnd(off);
    return off;
  }

  private add(scope: Scope, t: Target) {
    this.targets.add(t);
    const off = () => { this.targets.delete(t); };
    scope.onEnd(off);
    return off;
  }

  private hit: THREE.Object3D | null = null;
  private find(x: number, y: number): Target | null {
    this.hit = null;
    const live = [...this.targets].filter(t => shown(t.object) && (!t.when || t.when()));
    if (!live.length) return null;
    const ray = this.stage.ray(x, y);
    const hits = ray.intersectObjects(live.map(t => t.object), true);
    for (const h of hits) {
      for (let o: THREE.Object3D | null = h.object; o; o = o.parent) {
        const t = live.find(v => v.object === o);
        if (t) { this.hit = h.object; return t; }
      }
    }
    // Fingers are wide: take the closest thing around the touch.
    let best: Target | null = null, near = Infinity;
    for (const t of live) {
      const s = this.stage.project(t.object.getWorldPosition(p));
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < t.reach && d < near) { best = t; near = d; }
    }
    return best;
  }

  private place(e: PointerEvent) {
    const r = this.el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private down(e: PointerEvent) {
    if (e.button > 0) return;
    const { x, y } = this.place(e);
    try { this.el.setPointerCapture(e.pointerId); } catch { /* already gone */ }
    const target = this.find(x, y), t: Touch = { id: e.pointerId, x, y, dx: 0, dy: 0, ms: 0, hit: this.hit };
    this.downs.set(e.pointerId, { t, at: performance.now(), target, dragging: false, x0: x, y0: y });
    this.onAny?.();
    for (const r of [...this.raws]) r.down?.(t);
  }

  private move(e: PointerEvent) {
    const d = this.downs.get(e.pointerId);
    const { x, y } = this.place(e);
    if (!d) {
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        this.el.style.cursor = this.find(x, y) ? 'pointer' : '';
        for (const r of [...this.raws]) r.hover?.({ x, y });
      }
      return;
    }
    const t = d.t;
    t.x = x; t.y = y; t.dx = x - d.x0; t.dy = y - d.y0; t.ms = performance.now() - d.at;
    if (!d.dragging && d.target?.drag && Math.hypot(t.dx, t.dy) > 7) {
      if (d.target.drag.start?.(t) === false) d.target = null;
      else d.dragging = true;
    }
    if (d.dragging) d.target!.drag!.move(t);
    for (const r of [...this.raws]) r.move?.(t);
  }

  private up(e: PointerEvent, cancelled: boolean) {
    const d = this.downs.get(e.pointerId);
    if (!d) return;
    this.downs.delete(e.pointerId);
    const t = d.t;
    t.ms = performance.now() - d.at;
    if (d.dragging) d.target!.drag!.end(t);
    else if (!cancelled && d.target?.tap && Math.hypot(t.dx, t.dy) < 16 && (!d.target.when || d.target.when())) d.target.tap(t);
    for (const r of [...this.raws]) r.up?.(t);
  }
}

/** Whether a thing is on the stage and not hidden. */
function shown(o: THREE.Object3D): boolean {
  for (let q = o; ; q = q.parent) {
    if (!q.visible) return false;
    if (!q.parent) return q instanceof THREE.Scene;
  }
}

/** Small HTML labels that follow a point of the 3D scene: hand totals, bets, names. */
import * as THREE from 'three';
import type { Scope } from './clock';
import type { Stage } from './stage';

export interface Label {
  el: HTMLElement;
  /** Changes the text ('' hides it). */
  set(text: string): void;
  show(on: boolean): void;
  /** Another look: a class name from styles/labels.css. */
  look(cls: string): void;
  /** Follows another thing or point. */
  to(at: THREE.Object3D | THREE.Vector3, up?: number): void;
  remove(): void;
}

interface Live extends Label { at: THREE.Object3D | THREE.Vector3; up: number; on: boolean; text: string; half: number; tall: number }

const p = new THREE.Vector3();

export class Labels {
  private readonly live = new Set<Live>();

  constructor(private readonly stage: Stage, private readonly root: HTMLElement) {
    stage.onDraw(() => this.place());
  }

  /** Hides all of them for a while, for a look from close by. */
  veil(on: boolean) { this.root.classList.toggle('veiled', on); }

  /** `up` lifts the label above the point, in world units. */
  add(scope: Scope, at: THREE.Object3D | THREE.Vector3, cls = '', up = 0): Label {
    const el = document.createElement('div');
    el.className = `lbl ${cls}`;
    el.style.opacity = '0';
    this.root.append(el);
    const l: Live = {
      el, at, up, on: true, text: '', half: 0, tall: 0,
      set: text => {
        if (text === l.text) return;
        l.text = text;
        // An emptied label fades out with its old words.
        if (text) { el.textContent = text; el.classList.remove('pop'); l.half = el.offsetWidth / 2; l.tall = el.offsetHeight / 2; el.classList.add('pop'); }
        this.stage.dirty();
      },
      show: on => { l.on = on; this.stage.dirty(); },
      look: c => { el.className = `lbl ${c}`; l.half = 0; },
      to: (a, u) => { l.at = a; if (u !== undefined) l.up = u; this.stage.dirty(); },
      remove: () => { el.remove(); this.live.delete(l); },
    };
    this.live.add(l);
    scope.onEnd(l.remove);
    this.stage.dirty();
    return l;
  }

  private place() {
    for (const l of this.live) {
      const visible = l.on && l.text !== '';
      l.el.style.opacity = visible ? '1' : '0';
      if (!visible) continue;
      if (l.at instanceof THREE.Vector3) p.copy(l.at); else l.at.getWorldPosition(p);
      p.y += l.up;
      const s = this.stage.project(p), w = this.stage.width;
      // A label whose place is near the side of the screen stays whole.
      if (!l.half) { l.half = l.el.offsetWidth / 2; l.tall = l.el.offsetHeight / 2; }
      const x = s.x > -30 && s.x < w + 30 ? Math.max(l.half + 4, Math.min(w - l.half - 4, s.x)) : s.x;
      // What somebody says never hides under the bar at the top.
      const y = l.el.classList.contains('say') ? Math.max(this.stage.safe.y + l.tall + 4, s.y) : s.y;
      l.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    }
  }
}

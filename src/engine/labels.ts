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

interface Live extends Label { at: THREE.Object3D | THREE.Vector3; up: number; on: boolean; text: string }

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
      el, at, up, on: true, text: '',
      set: text => {
        if (text === l.text) return;
        l.text = text;
        // An emptied label fades out with its old words.
        if (text) { el.textContent = text; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
        this.stage.dirty();
      },
      show: on => { l.on = on; this.stage.dirty(); },
      look: c => { el.className = `lbl ${c}`; },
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
      const s = this.stage.project(p);
      l.el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -50%)`;
    }
  }
}

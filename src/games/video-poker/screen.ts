/** The lit screen of the video poker machine: the pay table, with one line that can be marked. */
import * as THREE from 'three';
import { canvas, DISPLAY, fit, FONT, rounded, type G } from '../../kit/paint';
import type { Stage } from '../../engine/stage';
import type { Scope } from '../../engine/clock';

export interface Line { key: string; name: string; pay: string }

/** Pixels for one unit of the scene. */
const S = 400;

export class PayScreen extends THREE.Group {
  private readonly g: G;
  private readonly map: THREE.CanvasTexture;
  private readonly bar = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffb648', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  private lines: Line[] = [];
  private marked: string | null = null;
  private won = false;
  private time = 0;

  /** `cover` is the height at its foot that stands behind the cards. */
  constructor(private readonly stage: Stage, scope: Scope, readonly w: number, readonly h: number, private readonly cover: number) {
    super();
    const [c, g] = canvas(Math.round(w * S), Math.round(h * S));
    this.g = g;
    this.map = new THREE.CanvasTexture(c);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 4;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.map, transparent: true, depthWrite: false, toneMapped: false }));
    // It lies on the painted glass, so it comes after the picture of the machine.
    face.renderOrder = this.bar.renderOrder = 5;
    this.add(face);
    this.add(this.bar);
    scope.frame(dt => {
      if (!this.won) return;
      this.time += dt / 1000;
      this.bar.material.opacity = 0.07 + 0.07 * Math.sin(this.time * 9);
    }, true);
  }

  set(lines: Line[]) { this.lines = lines; this.draw(); }
  /** Marks what the player holds right now, or has won. */
  mark(key: string | null, won = false) {
    this.marked = key;
    this.won = won && key !== null;
    this.time = 0;
    this.bar.material.opacity = 0;
    this.draw();
  }

  private draw() {
    const { g, lines } = this, w = this.w * S, h = this.h * S;
    g.clearRect(0, 0, w, h);
    // Its light falls on the dark rim …
    g.fillStyle = 'rgba(60, 150, 255, .13)';
    rounded(g, 0, 0, w, h, 0.09 * S); g.fill();
    // … and the glass bulges a little.
    const L = 0.029 * w, M = 0.018 * w, T = 0.036 * h, U = 0.02 * h, r = 0.05 * S;
    g.save();
    g.beginPath();
    g.moveTo(L + r, T); g.quadraticCurveTo(w / 2, 2 * U - T, w - L - r, T); g.quadraticCurveTo(w - L, T, w - L, T + r);
    g.quadraticCurveTo(w - 2 * M + L, h / 2, w - L, h - T - r); g.quadraticCurveTo(w - L, h - T, w - L - r, h - T);
    g.quadraticCurveTo(w / 2, h - 2 * U + T, L + r, h - T); g.quadraticCurveTo(L, h - T, L, h - T - r);
    g.quadraticCurveTo(2 * M - L, h / 2, L, T + r); g.quadraticCurveTo(L, T, L + r, T);
    g.clip();
    const back = g.createRadialGradient(w / 2, h * 0.36, 0, w / 2, h * 0.36, w * 0.75);
    back.addColorStop(0, '#13508c'); back.addColorStop(0.55, '#0c2c68'); back.addColorStop(1, '#070f38');
    g.fillStyle = back; g.fillRect(0, 0, w, h);
    const top = 0.19 * S, room = h - this.cover * S - 0.07 * S - top, row = room / Math.max(1, lines.length), x0 = 0.24 * S, x1 = w - 0.24 * S, size = Math.min(row * 0.76, 0.155 * S);
    g.textBaseline = 'middle';
    lines.forEach((l, i) => {
      const y = top + row * i, on = l.key === this.marked, first = i === 0;
      if (on) {
        const f = g.createLinearGradient(0, y, 0, y + row);
        if (this.won) { f.addColorStop(0, '#fff0b8'); f.addColorStop(0.5, '#ffcf5e'); f.addColorStop(1, '#e8962a'); } else { f.addColorStop(0, '#2bb9b0'); f.addColorStop(1, '#12807f'); }
        g.fillStyle = f;
        rounded(g, x0 - 0.05 * S, y + row * 0.03, x1 - x0 + 0.1 * S, row * 0.94, row * 0.24); g.fill();
        this.bar.scale.set((x1 - x0 + 0.1 * S) / S, row / S, 1);
        this.bar.position.set(0, this.h / 2 - (y + row / 2) / S, 0.004);
      } else if (i % 2 === 0) {
        g.fillStyle = 'rgba(130, 210, 255, .09)';
        rounded(g, x0 - 0.05 * S, y + row * 0.03, x1 - x0 + 0.1 * S, row * 0.94, row * 0.24); g.fill();
      }
      const ink = on && this.won ? '#4a2204' : '';
      g.textAlign = 'right';
      g.font = `650 ${size}px ${FONT}`;
      const n = g.measureText(l.pay).width;
      g.fillStyle = ink || (first ? '#ffe9a6' : '#ffd66e');
      g.fillText(l.pay, x1, y + row * 0.53);
      g.textAlign = 'left';
      g.fillStyle = ink || (on ? '#ffffff' : first ? '#ffe9a6' : '#dcf3ff');
      const face = first ? DISPLAY : FONT, weight = first ? 400 : 550;
      fit(g, l.name, x1 - x0 - n - 0.12 * S, size, weight, face);
      g.fillText(l.name, x0, y + row * 0.53);
    });
    // The lines of a picture tube.
    g.fillStyle = 'rgba(2, 6, 30, .1)';
    for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 2);
    // Light on the glass, and the shade of the frame.
    g.fillStyle = 'rgba(255, 255, 255, .045)';
    for (const [x, d] of [[0.05, 0.15], [0.24, 0.035]]) { g.beginPath(); g.moveTo(w * x, 0); g.lineTo(w * (x + d), 0); g.lineTo(w * (x + d + 0.42), h); g.lineTo(w * (x + 0.42), h); g.fill(); }
    const shade = g.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, w * 0.64);
    shade.addColorStop(0, 'rgba(1, 3, 20, 0)'); shade.addColorStop(1, 'rgba(1, 3, 20, .62)');
    g.fillStyle = shade; g.fillRect(0, 0, w, h);
    g.restore();
    this.map.needsUpdate = true;
    this.stage.dirty();
  }
}

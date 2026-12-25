/** Party things on top of the whole screen: flying coins, confetti, sparks, rings and bubbles. */
import { onFrame } from './clock';
import { calm } from '../platform';

export interface Spot { x: number; y: number }

interface Bit {
  kind: 'coin' | 'paper' | 'spark' | 'ring' | 'bubble' | 'star';
  x: number; y: number; vx: number; vy: number;
  age: number; life: number; size: number; spin: number; turn: number; color: string;
  /** Coins fly along a curve to a place. */
  from?: Spot; to?: Spot; bend?: Spot; done?: () => void;
}

const PARTY = ['#ffd873', '#37e0d0', '#ff3d8b', '#8a5bff', '#ff7a59', '#ffffff'];
const R = Math.random;

export class Fx {
  private readonly g: CanvasRenderingContext2D;
  private bits: Bit[] = [];
  private off: (() => void) | null = null;
  private ratio = 1;
  private w = 1;
  private h = 1;
  private readonly sprites = new Map<string, HTMLCanvasElement>();

  constructor(private readonly canvas: HTMLCanvasElement) { this.g = canvas.getContext('2d')!; }

  resize(w: number, h: number) {
    this.w = w; this.h = h;
    this.ratio = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * this.ratio);
    this.canvas.height = Math.round(h * this.ratio);
  }

  private add(b: Partial<Bit> & Pick<Bit, 'kind' | 'x' | 'y' | 'life' | 'size'>) {
    this.bits.push({ vx: 0, vy: 0, age: 0, spin: 0, turn: R() * 6.28, color: '#ffd873', ...b });
    this.off ??= onFrame(dt => this.step(dt));
  }

  /** Coins fly from one place to another; `arrive` runs as each one lands. */
  coins(from: Spot, to: Spot, n = 12, arrive?: (i: number) => void) {
    if (calm()) { arrive?.(n - 1); return; }
    for (let i = 0; i < n; i++) {
      const a = R() * 6.28, d = 30 + R() * 70;
      this.add({
        kind: 'coin', x: from.x, y: from.y, life: 620 + R() * 260, size: 11 + R() * 5, spin: 9 + R() * 9, age: -i * 38,
        from, to, bend: { x: from.x + Math.cos(a) * d + (to.x - from.x) * 0.18, y: from.y + Math.sin(a) * d - 60 }, done: () => arrive?.(i),
      });
    }
  }

  confetti(n = 110) {
    if (calm()) return;
    for (let i = 0; i < n; i++) {
      const left = i % 2 === 0;
      this.add({
        kind: 'paper', x: left ? -10 : this.w + 10, y: this.h * (0.35 + R() * 0.25), vx: (left ? 1 : -1) * (0.25 + R() * 0.75) * Math.min(1.1, this.w / 700 + 0.35),
        vy: -0.55 - R() * 0.65, life: 2300 + R() * 1300, size: 5 + R() * 6, spin: (R() - 0.5) * 14, color: PARTY[i % PARTY.length], age: -R() * 250,
      });
    }
  }

  sparks(at: Spot, color = '#ffd873', n = 16, power = 1) {
    if (calm()) return;
    for (let i = 0; i < n; i++) {
      const a = R() * 6.28, v = (0.06 + R() * 0.26) * power;
      this.add({ kind: 'spark', x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.05, life: 380 + R() * 360, size: 7 + R() * 9, color });
    }
  }

  stars(at: Spot, n = 9, color = '#ffe9a8') {
    if (calm()) return;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28, v = 0.16 + R() * 0.12;
      this.add({ kind: 'star', x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.06, life: 620 + R() * 240, size: 9 + R() * 7, spin: (R() - 0.5) * 10, color });
    }
  }

  ring(at: Spot, color = '#ffd873', size = 70) { this.add({ kind: 'ring', x: at.x, y: at.y, life: 480, size, color }); }

  bubbles(at: Spot, n = 14) {
    if (calm()) return;
    for (let i = 0; i < n; i++) this.add({ kind: 'bubble', x: at.x + (R() - 0.5) * 60, y: at.y, vx: (R() - 0.5) * 0.06, vy: -0.08 - R() * 0.16, life: 900 + R() * 900, size: 4 + R() * 11, age: -R() * 300, color: '#bff4ff' });
  }

  clear() { this.bits = []; }

  private glow(color: string) {
    let s = this.sprites.get(color);
    if (!s) {
      s = document.createElement('canvas');
      s.width = s.height = 32;
      const c = s.getContext('2d')!, gr = c.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gr; c.fillRect(0, 0, 32, 32);
      this.sprites.set(color, s);
    }
    return s;
  }

  private step(dt: number) {
    const { g, bits } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (!bits.length) { this.off?.(); this.off = null; return; }
    g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    const keep: Bit[] = [];
    for (const b of bits) {
      b.age += dt;
      if (b.age < 0) { keep.push(b); continue; }
      const k = Math.min(1, b.age / b.life);
      b.turn += (b.spin * dt) / 1000;
      switch (b.kind) {
        case 'coin': {
          const q = k * k * (3 - 2 * k), i = 1 - q, f = b.from!, m = b.bend!, t = b.to!;
          b.x = i * i * f.x + 2 * i * q * m.x + q * q * t.x;
          b.y = i * i * f.y + 2 * i * q * m.y + q * q * t.y;
          coin(g, b.x, b.y, b.size * (1 - 0.35 * q), b.turn);
          break;
        }
        case 'paper': {
          b.vy += 0.00135 * dt; b.vx *= 1 - 0.0011 * dt; b.vy = Math.min(b.vy, 0.24);
          b.x += b.vx * dt; b.y += b.vy * dt;
          g.save(); g.globalAlpha = k > 0.8 ? (1 - k) * 5 : 1; g.translate(b.x, b.y); g.rotate(b.turn);
          g.scale(1, Math.cos(b.turn * 1.7)); g.fillStyle = b.color; g.fillRect(-b.size / 2, -b.size * 0.3, b.size, b.size * 0.6); g.restore();
          break;
        }
        case 'spark': {
          b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 0.0003 * dt;
          const s = b.size * (1 - k);
          g.globalCompositeOperation = 'lighter'; g.drawImage(this.glow(b.color), b.x - s, b.y - s, s * 2, s * 2); g.globalCompositeOperation = 'source-over';
          break;
        }
        case 'star': {
          b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 0.0002 * dt;
          g.globalAlpha = 1 - k; star(g, b.x, b.y, b.size * (1 - 0.4 * k), b.turn, b.color); g.globalAlpha = 1;
          break;
        }
        case 'ring': {
          const e = 1 - (1 - k) ** 3;
          g.globalAlpha = 1 - k; g.strokeStyle = b.color; g.lineWidth = 5 * (1 - k) + 0.5; g.beginPath(); g.arc(b.x, b.y, b.size * e, 0, 6.29); g.stroke(); g.globalAlpha = 1;
          break;
        }
        case 'bubble': {
          b.x += b.vx * dt + Math.sin(b.age / 170 + b.turn) * 0.25; b.y += b.vy * dt;
          g.globalAlpha = (1 - k) * 0.8; g.strokeStyle = b.color; g.lineWidth = 1.4; g.beginPath(); g.arc(b.x, b.y, b.size, 0, 6.29); g.stroke();
          g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(b.x - b.size * 0.35, b.y - b.size * 0.35, b.size * 0.2, 0, 6.29); g.fill(); g.globalAlpha = 1;
        }
      }
      if (k < 1) keep.push(b); else b.done?.();
    }
    this.bits = keep.concat(this.bits.slice(bits.length));
  }
}

function coin(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number) {
  const w = Math.max(0.16, Math.abs(Math.cos(a)));
  g.save(); g.translate(x, y); g.scale(w, 1);
  g.fillStyle = '#9c6a1e'; g.beginPath(); g.arc(0.9 / w, 0.8, r, 0, 6.29); g.fill();
  const gr = g.createLinearGradient(-r, -r, r, r);
  gr.addColorStop(0, '#fff2c2'); gr.addColorStop(0.45, '#f6c750'); gr.addColorStop(1, '#c6861f');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 6.29); g.fill();
  g.strokeStyle = 'rgba(140,86,14,.75)'; g.lineWidth = r * 0.12; g.beginPath(); g.arc(0, 0, r * 0.74, 0, 6.29); g.stroke();
  star(g, 0, 0, r * 0.42, -0.31, '#a86a13');
  g.restore();
}

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, color: string) {
  g.fillStyle = color; g.beginPath();
  for (let i = 0; i < 10; i++) {
    const q = a + (i * Math.PI) / 5, d = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(q) * d, y + Math.sin(q) * d);
  }
  g.closePath(); g.fill();
}

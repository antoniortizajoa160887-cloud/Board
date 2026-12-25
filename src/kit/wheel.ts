/** A prize wheel, drawn flat. Used by the daily gift and as the face of the big wheel in the casino. */
import { DISPLAY, FONT, gold, type G } from './paint';

export interface Slice { text: string; color: string; ink?: string; size?: number }
export const WHEEL_COLORS = ['#7a1f3d', '#1d2b7a', '#0f6e5a', '#55308f'];

export function drawWheel(g: G, cx: number, cy: number, r: number, slices: Slice[], turn = 0, rim = true) {
  const n = slices.length, seg = (Math.PI * 2) / n, R = rim ? r * 0.9 : r;
  g.save();
  g.translate(cx, cy);
  if (rim) {
    g.fillStyle = gold(g, -r, -r, r, r); g.beginPath(); g.arc(0, 0, r, 0, 6.29); g.fill();
    g.fillStyle = '#5a1230'; g.beginPath(); g.arc(0, 0, r * 0.965, 0, 6.29); g.fill();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, x = Math.cos(a) * r * 0.933, y = Math.sin(a) * r * 0.933, q = g.createRadialGradient(x, y, 0, x, y, r * 0.036);
      q.addColorStop(0, '#fff'); q.addColorStop(0.5, '#ffe08a'); q.addColorStop(1, 'rgba(255,190,70,0)');
      g.fillStyle = q; g.beginPath(); g.arc(x, y, r * 0.036, 0, 6.29); g.fill();
    }
  }
  // Slice 0 starts at the top.
  g.rotate(turn - Math.PI / 2);
  slices.forEach((s, i) => {
    const a = i * seg;
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, a, a + seg); g.closePath();
    g.fillStyle = s.color; g.fill();
    const q = g.createRadialGradient(0, 0, R * 0.2, 0, 0, R);
    q.addColorStop(0, 'rgba(255,255,255,.20)'); q.addColorStop(0.6, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(0,0,0,.28)');
    g.fillStyle = q; g.fill();
    g.strokeStyle = '#e8b85a'; g.lineWidth = r * 0.009; g.stroke();
    g.save();
    g.rotate(a + seg / 2);
    g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillStyle = s.ink ?? '#fff';
    const size = s.size ?? Math.min(r * 0.13, R * seg * 0.42);
    g.font = `700 ${size}px ${FONT}`;
    g.fillText(s.text, R * 0.93, 0);
    g.restore();
  });
  g.rotate(-(turn - Math.PI / 2));
  g.fillStyle = gold(g, -r * 0.2, -r * 0.2, r * 0.2, r * 0.2); g.beginPath(); g.arc(0, 0, r * 0.2, 0, 6.29); g.fill();
  g.fillStyle = '#16205c'; g.beginPath(); g.arc(0, 0, r * 0.165, 0, 6.29); g.fill();
  g.fillStyle = '#f6d484'; g.font = `${r * 0.15}px ${DISPLAY}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('LL', 0, r * 0.012);
  g.restore();
}

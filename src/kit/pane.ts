/** A painted world seen through a tall golden window: the background of the standing arcade games. A new one every three levels. */
import { picture } from '../engine/assets';
import { paint } from './paint';

/** The painted worlds outside the window: picture, middle of the piece that shows, light of the night over it. */
const VIEWS: [string, number, string, string][] = [
  ['worlds/lagoon.webp', 1330, '#8f7fdc', '#0d0a44'], ['worlds/cave.webp', 1120, '#d6d0ff', '#0a0830'], ['worlds/palace.webp', 560, '#b079cc', '#1e0a40'],
  ['worlds/storm.webp', 1010, '#d8e2ff', '#050f2c'], ['rooms/reef.webp', 800, '#b4bcf4', '#06123c'], ['rooms/sea.webp', 800, '#ab96e4', '#0a0a38'],
];
export const viewOf = (level: number) => VIEWS[Math.floor((level - 1) / 3) % VIEWS.length];
/** `ratio` = height by width; `rays` = where the golden rays start, from the top. */
export async function windowPane(level: number, ratio = 1.7, rays = 0.36) {
  const [path, x, light, dark] = viewOf(level), img = await picture(path);
  return paint(500, Math.round(500 * ratio), (g, w, h) => {
    const ih = img.naturalHeight, iw = (ih * w) / h; g.drawImage(img, Math.max(0, Math.min(img.naturalWidth - iw, x - iw / 2)), 0, iw, ih, 0, 0, w, h);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = light; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
    const low = g.createLinearGradient(0, 0, 0, h); low.addColorStop(0, `${dark}a0`); low.addColorStop(0.35, `${dark}48`); low.addColorStop(0.7, `${dark}60`); low.addColorStop(1, `${dark}c8`); g.fillStyle = low; g.fillRect(0, 0, w, h);
    // The golden rays of the window frame.
    g.strokeStyle = 'rgba(255,206,120,.2)'; g.lineWidth = 3;
    for (let k = 0; k <= 12; k++) { const a = Math.PI + (k * Math.PI) / 12; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * 130, h * rays + Math.sin(a) * 130); g.lineTo(w / 2 + Math.cos(a) * 560, h * rays + Math.sin(a) * 560); g.stroke(); }
    for (const r of [130, 230]) { g.beginPath(); g.moveTo(w / 2 - r, h); g.lineTo(w / 2 - r, h * rays); g.arc(w / 2, h * rays, r, Math.PI, 0); g.lineTo(w / 2 + r, h); g.stroke(); }
    const shade = g.createLinearGradient(0, 0, w, 0); for (const [k, a] of [[0, 0.6], [0.12, 0.08], [0.88, 0.08], [1, 0.6]]) shade.addColorStop(k, `rgba(2,2,20,${a})`); g.fillStyle = shade; g.fillRect(0, 0, w, h);
  });
}

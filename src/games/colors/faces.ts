/** The cards of Crazy Colors, drawn in code: four colors with a sign each, and the special cards. */
import type * as THREE from 'three';
import { ownFace } from '../../kit/cards';
import { FONT, rounded, stamp, type G } from '../../kit/paint';
import type { CCard, CColor } from '../../rules/colors';
import type { Two } from '../../lang';

/** Light, main and dark tone of every color. */
export const TONES: Record<CColor, [string, string, string]> = {
  coral: ['#ff8f70', '#ee3b45', '#92152f'], teal: ['#4be6d2', '#00a398', '#04534f'],
  gold: ['#ffdf6b', '#f5a00c', '#9a4c00'], violet: ['#bb96ff', '#7a3cf0', '#3a1390'],
};
export const COLOR_NAMES: Record<CColor, Two> = { coral: ['coral', 'coral'], teal: ['teal', 'turquesa'], gold: ['gold', 'dorado'], violet: ['violet', 'violeta'] };

/** One sign per color in a 100 × 100 box, so nobody has to tell the colors apart: shell, wave, sun, star. */
export const SIGNS: Record<CColor, string> = {
  coral: 'M50 92L38 84L36 74C16 66 6 48 10 32C18 20 32 11 50 11C68 11 82 20 90 32C94 48 84 66 64 74L62 84Z',
  teal: 'M4 66C20 66 22 36 44 28C64 21 82 34 80 50C74 40 60 40 58 50C56 60 70 66 96 64L96 82L4 82Z',
  gold: 'M50 4L59 24L78 13L75 35L97 37L82 53L97 69L75 71L74 91L56 80L45 98L38 79L18 85L23 64L3 58L20 44L9 26L31 28L36 7Z',
  violet: 'M50 5L62 36L95 38L69 59L78 91L50 73L22 91L31 59L5 38L38 36Z',
};
const FLAKE = 'M47 4H53V22L62 14L66 18L53 31V44L64 38L69 20L74 21L71 34L87 25L90 31L75 40L87 44L86 49L68 44L56 50L68 56L86 51L87 56L75 60L90 69L87 75L71 66L74 79L69 80L64 62L53 56V69L66 82L62 86L53 78V96H47V78L38 86L34 82L47 69V56L36 62L31 80L26 79L29 66L13 75L10 69L25 60L13 56L14 51L32 56L44 50L32 44L14 49L13 44L25 40L10 31L13 25L29 34L26 21L31 20L36 38L47 44V31L34 18L38 14L47 22Z';
const TURN = 'M50 12C31 12 16 25 13 43L2 43L20 64L38 43L26 43C29 32 38 25 50 25C57 25 63 27 68 31L77 22C70 16 60 12 50 12ZM80 36L62 57L74 57C71 68 62 75 50 75C43 75 37 73 32 69L23 78C30 84 40 88 50 88C69 88 84 75 87 57L98 57Z';

const LABEL: Record<string, string> = { plus2: '+2', wild4: '+4' };

/** The colored ground with rays rising from the lagoon and a thin golden frame. */
function ground(g: G, w: number, h: number, tones: [string, string, string]) {
  g.save();
  rounded(g, 11, 11, w - 22, h - 22, 20); g.clip();
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, tones[0]); sky.addColorStop(0.45, tones[1]); sky.addColorStop(1, tones[2]);
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  // Rays rising from the lower edge.
  g.fillStyle = 'rgba(255,255,255,.12)';
  for (let i = 0; i < 13; i++) { const a = Math.PI + (i * Math.PI) / 12.5; g.beginPath(); g.moveTo(w / 2, h * 0.96); g.arc(w / 2, h * 0.96, h * 1.1, a, a + Math.PI / 25); g.closePath(); g.fill(); }
  g.restore();
}

/** The dark window in the middle that holds the number. */
function arch(g: G, w: number, h: number, dark: string) {
  const x = 55, r = (w - x * 2) / 2, top = 74, low = h - 74;
  const path = (d: number) => { g.beginPath(); g.moveTo(x - d, low - 16); g.lineTo(x - d, top + r); g.arc(w / 2, top + r, r + d, Math.PI, 0); g.lineTo(w - x + d, low - 16); g.quadraticCurveTo(w - x + d, low + d, w - x - 16, low + d); g.lineTo(x + 16, low + d); g.quadraticCurveTo(x - d, low + d, x - d, low - 16); };
  g.save();
  g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 16; g.shadowOffsetY = 5;
  path(6); g.fillStyle = '#ffe9a8'; g.fill();
  g.restore();
  path(2); g.fillStyle = dark; g.fill();
  const glow = g.createRadialGradient(w / 2, h * 0.42, 10, w / 2, h * 0.5, 130);
  glow.addColorStop(0, 'rgba(255,255,255,.3)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
  path(2); g.fillStyle = glow; g.fill();
}

const text = (g: G, s: string, x: number, y: number, size: number, fill: string | CanvasGradient, line = 0, edge = 'rgba(0,0,0,.45)') => {
  g.font = `800 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  if (line) { g.lineJoin = 'round'; g.lineWidth = line; g.strokeStyle = edge; g.strokeText(s, x, y); }
  g.fillStyle = fill; g.fillText(s, x, y);
};

/** Small card in a corner of a picture. */
function mini(g: G, x: number, y: number, turn: number, fill: string, sign?: CColor, size = 62) {
  g.save(); g.translate(x, y); g.rotate(turn);
  g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 10; g.shadowOffsetY = 4;
  rounded(g, -size / 2, -size * 0.7, size, size * 1.4, 9); g.fillStyle = '#fffaf0'; g.fill();
  g.shadowColor = 'transparent';
  rounded(g, -size / 2 + 4, -size * 0.7 + 4, size - 8, size * 1.4 - 8, 6); g.fillStyle = fill; g.fill();
  if (sign) stamp(g, SIGNS[sign], 0, 0, size * 0.52, 'rgba(255,255,255,.92)');
  g.restore();
}

function corner(g: G, w: number, h: number, c: CCard) {
  const once = () => {
    if (LABEL[c.value] || /^\d$/.test(c.value)) text(g, LABEL[c.value] ?? c.value, LABEL[c.value] ? 54 : 41, 71, LABEL[c.value] ? 50 : 62, '#fff', 9);
    else if (c.value === 'wild') { (['coral', 'gold', 'teal', 'violet'] as CColor[]).forEach((k, i) => { g.beginPath(); g.moveTo(44, 48); g.arc(44, 48, 22, (i * Math.PI) / 2, ((i + 1) * Math.PI) / 2); g.fillStyle = TONES[k][1]; g.fill(); }); g.beginPath(); g.arc(44, 48, 22, 0, 7); g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke(); }
    else stamp(g, c.value === 'freeze' ? FLAKE : TURN, 44, 48, 46, '#fff');
    if (c.color) stamp(g, SIGNS[c.color], 42, c.value === 'freeze' || c.value === 'flip' ? 94 : 96, 29, 'rgba(255,255,255,.95)');
  };
  once();
  g.save(); g.translate(w, h); g.rotate(Math.PI); once(); g.restore();
}

function draw(g: G, w: number, h: number, c: CCard) {
  if (!c.color) return rainbow(g, w, h, c);
  const tones = TONES[c.color], pale = g.createLinearGradient(0, h * 0.3, 0, h * 0.72);
  pale.addColorStop(0, '#fff'); pale.addColorStop(0.55, '#fff4dc'); pale.addColorStop(1, tones[0]);
  ground(g, w, h, tones);
  arch(g, w, h, tones[2]);
  if (c.value === 'freeze') { g.save(); g.shadowColor = '#9fe8ff'; g.shadowBlur = 22; stamp(g, FLAKE, w / 2, h / 2 + 4, 148, '#eafaff'); g.restore(); }
  else if (c.value === 'flip') stamp(g, TURN, w / 2, h / 2 + 4, 146, pale);
  else if (c.value === 'plus2') { mini(g, w / 2 - 25, h / 2 - 34, -0.2, tones[1], c.color, 70); mini(g, w / 2 + 25, h / 2 - 22, 0.14, tones[0], c.color, 70); text(g, '+2', w / 2, h / 2 + 100, 94, pale, 12); }
  else {
    text(g, c.value, w / 2, h / 2 + 66, 206, pale, 12);
    if (c.value === '6' || c.value === '9') { g.fillStyle = pale; rounded(g, w / 2 - 38, h / 2 + 88, 76, 9, 4); g.fill(); }
    else stamp(g, SIGNS[c.color], w / 2, h / 2 + 97, 30, 'rgba(255,255,255,.5)');
  }
  corner(g, w, h, c);
}

function rainbow(g: G, w: number, h: number, c: CCard) {
  ground(g, w, h, ['#33409f', '#161c5c', '#080a2c']);
  g.save(); rounded(g, 11, 11, w - 22, h - 22, 20); g.clip();
  const y = h * 0.66;
  (['coral', 'gold', 'teal', 'violet'] as CColor[]).forEach((k, i) => {
    const r = 124 - i * 23, a = g.createLinearGradient(0, y - r, 0, y + 20);
    a.addColorStop(0, TONES[k][0]); a.addColorStop(1, TONES[k][1]);
    g.beginPath(); g.arc(w / 2, y, r, Math.PI, 0); g.arc(w / 2, y, r - 21, 0, Math.PI, true); g.closePath(); g.fillStyle = a; g.fill();
  });
  const sea = g.createLinearGradient(0, y, 0, h);
  sea.addColorStop(0, 'rgba(72,220,214,.9)'); sea.addColorStop(1, 'rgba(8,38,92,.95)');
  g.beginPath(); g.moveTo(0, y);
  for (let x = 0; x <= w; x += 6) g.lineTo(x, y + Math.sin(x / 17) * 4);
  g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fillStyle = sea; g.fill();
  g.globalAlpha = 0.35; g.fillStyle = '#fff';
  for (let i = 0; i < 5; i++) { rounded(g, w / 2 - 70 + i * 9 + (i % 2) * 14, y + 22 + i * 17, 120 - i * 18, 4, 2); g.fill(); }
  g.globalAlpha = 1;
  g.restore();
  if (c.value === 'wild4') { g.save(); g.shadowColor = 'rgba(255,214,120,.8)'; g.shadowBlur = 22; text(g, '+4', w / 2, h / 2 + 76, 156, '#fff6dc', 14, '#0b1040'); g.restore(); }
  else { g.save(); g.shadowColor = '#ffe9a0'; g.shadowBlur = 26; stamp(g, SIGNS.violet, w / 2, y - 14, 74, '#fff2c0'); g.restore(); }
  corner(g, w, h, c);
}

const made = new Map<string, THREE.MeshStandardMaterial>();
export function faceOf(c: CCard) {
  const key = `${c.color ?? ''}${c.value}`;
  let m = made.get(key);
  if (!m) made.set(key, m = ownFace((g, w, h) => draw(g, w, h, c)));
  return m;
}

const urls = new Map<string, string>();
/** The same picture for a page (help, buttons). */
export function urlOf(c: CCard): string {
  const key = `${c.color ?? ''}${c.value}`;
  let u = urls.get(key);
  if (!u) { const cv = document.createElement('canvas'); cv.width = 288; cv.height = 402; const g = cv.getContext('2d')!; rounded(g, 0, 0, 288, 402, 28); g.fillStyle = '#fffdf6'; g.fill(); draw(g, 288, 402, c); urls.set(key, u = cv.toDataURL('image/webp', 0.9)); }
  return u;
}

/** Playing cards: real 3D cards with drawn faces that bend a little as they are dealt and turned. */
import * as THREE from 'three';
import { easeInOut, easeOut, type Scope } from '../engine/clock';
import { picture } from '../engine/assets';
import { shared } from '../engine/stage';
import { sfx } from '../engine/audio';
import { profile } from '../state/save';
import type { Card, Suit } from '../rules/cards';
import { canvas, DISPLAY, fan, FONT, gold, INK, paint, rounded, stamp, SUIT_SHAPE, type G } from './paint';

export const CARD_W = 0.63;
export const CARD_H = 0.88;
export const CARD_T = 0.0075;

const PW = 288, PH = 402;
const RANK = ['', '', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const rankText = (r: number) => RANK[r];

// ---- shape --------------------------------------------------------------------------------------

/** A grid of points pulled into a rounded rectangle, so the card can bend and still has round corners. */
function cardShape(w: number, h: number, r: number): THREE.BufferGeometry {
  const lines = (half: number, steps: number) => {
    const c = half - r, out: number[] = [];
    for (const a of [90, 66, 44, 22, 0]) out.push(-(c + r * Math.sin((a * Math.PI) / 180)));
    for (let i = 1; i < steps; i++) out.push(-c + (2 * c * i) / steps);
    for (const a of [0, 22, 44, 66, 90]) out.push(c + r * Math.sin((a * Math.PI) / 180));
    return out;
  };
  const xs = lines(w / 2, 4), zs = lines(h / 2, 6), nx = xs.length, nz = zs.length;
  const pos: number[] = [], bent: number[] = [], uv: number[] = [], nor: number[] = [], front: number[] = [], back: number[] = [];
  const at = (x: number, z: number): [number, number] => {
    const cx = Math.max(-w / 2 + r, Math.min(w / 2 - r, x)), cz = Math.max(-h / 2 + r, Math.min(h / 2 - r, z));
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
    return d > r ? [cx + (dx / d) * r, cz + (dz / d) * r] : [x, z];
  };
  const bend = (z: number) => 0.13 * (1 - Math.cos((z / (h / 2)) * 1.25));
  for (const side of [1, -1]) {
    const start = pos.length / 3;
    for (const z0 of zs) for (const x0 of xs) {
      const [x, z] = at(x0, z0), u = x / w + 0.5;
      pos.push(x, (side * CARD_T) / 2, z);
      bent.push(0, bend(z), 0);
      nor.push(0, side, 0);
      uv.push(side > 0 ? u : 1 - u, 0.5 - z / h);
    }
    const into = side > 0 ? front : back;
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = start + j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      if (side > 0) into.push(a, c, b, b, c, d); else into.push(a, b, c, b, d, c);
    }
  }
  // The edge belongs to the front's picture: its margin has the colour of the paper.
  const ring: [number, number][] = [];
  for (let i = 0; i < nx; i++) ring.push(at(xs[i], zs[0]));
  for (let j = 1; j < nz; j++) ring.push(at(xs[nx - 1], zs[j]));
  for (let i = nx - 2; i >= 0; i--) ring.push(at(xs[i], zs[nz - 1]));
  for (let j = nz - 2; j > 0; j--) ring.push(at(xs[0], zs[j]));
  const e = pos.length / 3, n = ring.length;
  ring.forEach(([x, z]) => {
    const l = Math.hypot(x, z) || 1;
    for (const s of [1, -1]) { pos.push(x, (s * CARD_T) / 2, z); bent.push(0, bend(z), 0); nor.push(x / l, 0, z / l); uv.push(0.02, 0.5); }
  });
  for (let i = 0; i < n; i++) {
    const a = e + i * 2, b = a + 1, c = e + ((i + 1) % n) * 2, d = c + 1;
    front.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([...front, ...back]);
  g.addGroup(0, front.length, 0);
  g.addGroup(front.length, back.length, 1);
  g.morphAttributes.position = [new THREE.Float32BufferAttribute(bent, 3)];
  g.morphTargetsRelative = true;
  g.computeBoundingSphere();
  return shared(g);
}
let geometry: THREE.BufferGeometry | null = null;
export const cardGeometry = () => (geometry ??= cardShape(CARD_W, CARD_H, 0.045));

// ---- faces --------------------------------------------------------------------------------------

const courts = new Map<string, HTMLImageElement>();
let backs: Record<string, HTMLImageElement> = {};

/** Loads the 12 court pictures and the chosen back. Needed before the first card is made. */
export async function loadCards() {
  const names = [11, 12, 13].flatMap(r => (['S', 'H', 'D', 'C'] as Suit[]).map(s => `${RANK[r]}${s}`));
  const back = profile.look.back;
  await Promise.all([
    document.fonts.load(`700 60px Jost`), document.fonts.load('40px Limelight'),
    ...names.map(async n => { if (!courts.has(n)) courts.set(n, await picture(`cards/${n}.webp`)); }),
    (async () => {
      if (backs[back]) return;
      backs[back] = await picture(`cards/back-${back}.webp`);
      // A pack that was put on the table before its picture was there gets it now.
      const early = backMats.get(back);
      if (early) { early.map?.dispose(); early.map = backPicture(back); early.needsUpdate = true; }
    })(),
  ]);
}

function paper(g: G) {
  const q = g.createLinearGradient(0, 0, PW, PH);
  q.addColorStop(0, '#fffefa'); q.addColorStop(1, '#f7f0e1');
  g.fillStyle = q;
  g.fillRect(0, 0, PW, PH);
}

function corner(g: G, rank: string, suit: Suit, flip: boolean) {
  g.save();
  if (flip) { g.translate(PW, PH); g.rotate(Math.PI); }
  g.fillStyle = INK[suit];
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.font = `600 ${rank === '10' ? 72 : 84}px ${FONT}`;
  if (rank === '10') { g.save(); g.translate(44, 76); g.scale(0.86, 1); g.letterSpacing = '-6px'; g.fillText('10', -2, 0); g.restore(); }
  else g.fillText(rank, 42, 78);
  stamp(g, SUIT_SHAPE[suit], 42, 110, 44, INK[suit]);
  g.restore();
}

/** Places of the pips, as parts of the card. */
const L = 0.335, M = 0.5, N = 0.665;
const PIPS: Record<number, [number, number][]> = {
  2: [[M, 0.2], [M, 0.8]],
  3: [[M, 0.2], [M, 0.5], [M, 0.8]],
  4: [[L, 0.22], [N, 0.22], [L, 0.78], [N, 0.78]],
  5: [[L, 0.22], [N, 0.22], [M, 0.5], [L, 0.78], [N, 0.78]],
  6: [[L, 0.22], [N, 0.22], [L, 0.5], [N, 0.5], [L, 0.78], [N, 0.78]],
  7: [[L, 0.22], [N, 0.22], [M, 0.36], [L, 0.5], [N, 0.5], [L, 0.78], [N, 0.78]],
  8: [[L, 0.22], [N, 0.22], [M, 0.36], [L, 0.5], [N, 0.5], [M, 0.64], [L, 0.78], [N, 0.78]],
  9: [[L, 0.2], [N, 0.2], [L, 0.4], [N, 0.4], [M, 0.5], [L, 0.6], [N, 0.6], [L, 0.8], [N, 0.8]],
  10: [[L, 0.2], [N, 0.2], [M, 0.3], [L, 0.4], [N, 0.4], [L, 0.6], [N, 0.6], [M, 0.7], [L, 0.8], [N, 0.8]],
};

/** `ranks: false` leaves the corners empty, so a card that is peeled open does not tell its number at once. */
export function drawFace(g: G, c: Card, ranks = true) {
  paper(g);
  const r = RANK[c.rank], s = c.suit;
  if (c.rank >= 11 && c.rank <= 13) {
    const im = courts.get(`${r}${s}`);
    g.save();
    rounded(g, 13, 13, PW - 26, PH - 26, 15);
    g.clip();
    if (im) {
      const k = Math.max((PW - 26) / im.width, (PH - 26) / im.height), w = im.width * k, h = im.height * k;
      g.drawImage(im, (PW - w) / 2, (PH - h) / 2, w, h);
    }
    g.restore();
    // The rank stands on two tabs of paper that grow out of the corners.
    for (const flip of ranks ? [false, true] : []) {
      g.save();
      if (flip) { g.translate(PW, PH); g.rotate(Math.PI); }
      g.fillStyle = '#fffdf6';
      g.beginPath(); g.moveTo(0, 0); g.lineTo(98, 0); g.lineTo(98, 13); g.quadraticCurveTo(84, 14, 84, 28); g.lineTo(84, 122); g.quadraticCurveTo(84, 146, 60, 146); g.lineTo(28, 146); g.quadraticCurveTo(14, 146, 13, 160); g.lineTo(0, 160); g.closePath(); g.fill();
      g.strokeStyle = '#d3a03f'; g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(98, 13); g.quadraticCurveTo(84, 14, 84, 28); g.lineTo(84, 122); g.quadraticCurveTo(84, 146, 60, 146); g.lineTo(28, 146); g.quadraticCurveTo(14, 146, 13, 160); g.stroke();
      g.restore();
    }
    g.save();
    g.strokeStyle = '#d3a03f'; g.lineWidth = 2.4;
    if (!ranks) { rounded(g, 13, 13, PW - 26, PH - 26, 15); g.stroke(); g.restore(); return; }
    g.beginPath(); g.moveTo(98, 13); g.lineTo(PW - 28, 13); g.quadraticCurveTo(PW - 13, 13, PW - 13, 28); g.lineTo(PW - 13, PH - 160); g.stroke();
    g.beginPath(); g.moveTo(PW - 98, PH - 13); g.lineTo(28, PH - 13); g.quadraticCurveTo(13, PH - 13, 13, PH - 28); g.lineTo(13, 160); g.stroke();
    g.restore();
  } else {
    g.strokeStyle = 'rgba(205,156,64,.55)'; g.lineWidth = 2;
    rounded(g, 9, 9, PW - 18, PH - 18, 18); g.stroke();
    if (c.rank === 14) {
      const cx = PW / 2, cy = PH / 2;
      g.strokeStyle = 'rgba(214,164,66,.7)'; g.lineWidth = 2.2;
      fan(g, cx, cy, 96, 122, 0, Math.PI * 2, 48);
      g.lineWidth = 3; g.strokeStyle = '#d9a845'; g.beginPath(); g.arc(cx, cy, 90, 0, 6.29); g.stroke();
      g.lineWidth = 1.4; g.beginPath(); g.arc(cx, cy, 82, 0, 6.29); g.stroke();
      stamp(g, SUIT_SHAPE[s], cx, cy + 2, s === 'S' ? 128 : 116, INK[s]);
      if (s === 'S') { g.font = `17px ${DISPLAY}`; g.textAlign = 'center'; g.fillStyle = '#b57d22'; g.fillText('Lucky Lagoon', cx, cy + 150); }
    } else {
      const size = c.rank === 2 || c.rank === 3 ? 76 : c.rank < 9 ? 66 : 58;
      for (const [x, y] of PIPS[c.rank]) stamp(g, SUIT_SHAPE[s], x * PW, y * PH, size, INK[s], y > 0.52 ? Math.PI : 0);
    }
  }
  if (!ranks) return;
  corner(g, r, s, false);
  corner(g, r, s, true);
}

function drawBack(g: G, look: string) {
  g.fillStyle = '#fbf5e6'; g.fillRect(0, 0, PW, PH);
  const im = backs[look];
  g.save();
  rounded(g, 14, 14, PW - 28, PH - 28, 14); g.clip();
  g.fillStyle = '#10163f'; g.fillRect(0, 0, PW, PH);
  if (im) g.drawImage(im, 14, 14, PW - 28, PH - 28);
  g.restore();
  g.lineWidth = 5; g.strokeStyle = gold(g, 0, 0, PW, PH);
  rounded(g, 15, 15, PW - 30, PH - 30, 14); g.stroke();
}

const paperLook = { roughness: 0.68, metalness: 0, envMapIntensity: 0.6 };
const faces = new Map<string, THREE.MeshStandardMaterial>();
const backMats = new Map<string, THREE.MeshStandardMaterial>();

export function faceMaterial(c: Card): THREE.MeshStandardMaterial {
  const key = `${c.rank}${c.suit}`;
  let m = faces.get(key);
  if (!m) {
    m = shared(new THREE.MeshStandardMaterial({ ...paperLook, map: paint(PW, PH, g => drawFace(g, c), { keep: true }) }));
    faces.set(key, m);
  }
  return m;
}
/** A face for small cards that overlap: number and suit fill the strip that stays in sight. */
function drawClear(g: G, c: Card) {
  paper(g);
  const r = RANK[c.rank], ink = INK[c.suit], court = courts.get(`${r}${c.suit}`), top = 172;
  g.fillStyle = ink; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = `700 ${r === '10' ? 124 : 134}px ${FONT}`;
  g.save(); g.translate(r === '10' ? 8 : r === 'J' ? 46 : 18, r === 'J' ? 104 : 114); g.scale(r === '10' ? 0.86 : 1, 1); if (r === '10') g.letterSpacing = '-9px'; g.fillText(r, 0, 0); g.restore();
  stamp(g, SUIT_SHAPE[c.suit], PW - 66, 70, 96, ink);
  if (c.rank >= 11 && c.rank <= 13) {
    g.save(); rounded(g, 14, top, PW - 28, PH - top - 14, 15); g.clip();
    if (court) { const k = (PW - 28) / court.width; g.drawImage(court, 14, top - court.height * k * 0.09, PW - 28, court.height * k); }
    g.restore(); g.strokeStyle = '#d3a03f'; g.lineWidth = 3; rounded(g, 14, top, PW - 28, PH - top - 14, 15); g.stroke();
    return;
  }
  if (c.rank === 14) { g.strokeStyle = 'rgba(214,164,66,.8)'; g.lineWidth = 2.6; fan(g, PW / 2, 266, 100, 122, 0, Math.PI * 2, 40); }
  stamp(g, SUIT_SHAPE[c.suit], PW / 2, 266, c.rank === 14 ? 134 : 176, ink);
}
const clears = new Map<string, THREE.MeshStandardMaterial>();
export function clearMaterial(c: Card): THREE.MeshStandardMaterial {
  const key = `${c.rank}${c.suit}`;
  let m = clears.get(key);
  if (!m) { m = shared(new THREE.MeshStandardMaterial({ ...paperLook, map: paint(PW, PH, g => drawClear(g, c), { keep: true }) })); clears.set(key, m); }
  return m;
}
/** A face of the game's own on the same paper, 288 × 402. */
export function ownFace(draw: (g: G, w: number, h: number) => void): THREE.MeshStandardMaterial {
  return shared(new THREE.MeshStandardMaterial({ ...paperLook, map: paint(PW, PH, g => draw(g, PW, PH), { keep: true }) }));
}
const backPicture = (look: string) => paint(PW, PH, g => drawBack(g, look), { keep: true });
export function backMaterial(look = profile.look.back): THREE.MeshStandardMaterial {
  const have = backs[look] ? look : Object.keys(backs)[0] ?? look;
  let m = backMats.get(have);
  if (!m) {
    m = shared(new THREE.MeshStandardMaterial({ ...paperLook, roughness: 0.5, map: backPicture(have) }));
    backMats.set(have, m);
  }
  return m;
}

/** Sharper pictures for a card that is seen from close by. */
const big = (draw: (g: G) => void) => paint(PW * 2, PH * 2, g => { g.scale(2, 2); rounded(g, 0, 0, PW, PH, 22); g.clip(); draw(g); });
export const bigFace = (c: Card) => big(g => drawFace(g, c, false));
export const bigBack = () => big(g => drawBack(g, backs[profile.look.back] ? profile.look.back : Object.keys(backs)[0]));

/** A picture of a card for the parts of the screen made of HTML. */
const urls = new Map<string, string>();
export function cardUrl(c: Card | 'back'): string {
  const key = c === 'back' ? `back-${profile.look.back}` : `${c.rank}${c.suit}`;
  let u = urls.get(key);
  if (!u) {
    const [cv, g] = canvas(PW, PH);
    if (c === 'back') drawBack(g, profile.look.back); else drawFace(g, c);
    u = cv.toDataURL('image/webp', 0.9);
    urls.set(key, u);
  }
  return u;
}

/** A few cards that overlap, as one picture. */
export function rowUrl(cards: readonly Card[], step = 0.42): string {
  const w = PW * (1 + (cards.length - 1) * step) + 24, h = PH + 24, [cv, g] = canvas(Math.round(w / 2), Math.round(h / 2));
  g.scale(0.5, 0.5);
  cards.forEach((c, i) => {
    g.save();
    g.translate(12 + i * PW * step, 10);
    g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 8; g.shadowOffsetX = -2;
    rounded(g, 0, 0, PW, PH, 20); g.fillStyle = '#fbf6ea'; g.fill();
    g.shadowColor = 'transparent';
    rounded(g, 0, 0, PW, PH, 20); g.clip();
    drawFace(g, c);
    g.restore();
  });
  return cv.toDataURL('image/webp', 0.85);
}

// ---- the card -----------------------------------------------------------------------------------

/**
 * One card. The group carries its place on the table (x, z), its height and its turn (rotation.y);
 * the mesh inside carries which side is up.
 */
export class CardMesh extends THREE.Group {
  readonly body: THREE.Mesh<THREE.BufferGeometry, THREE.Material[]>;
  card: Card | null = null;
  /** Anything a game wants to remember about it. */
  tag: unknown = null;
  private halo: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;

  constructor(card: Card | null = null, up = false) {
    super();
    this.body = new THREE.Mesh(cardGeometry(), [backMaterial(), backMaterial()]);
    this.body.morphTargetInfluences = [0];
    this.body.castShadow = true;
    this.body.receiveShadow = true;
    this.add(this.body);
    this.set(card);
    this.face(up);
  }

  /** Says which card it is (it may stay face down). */
  set(card: Card | null) {
    this.card = card;
    this.body.material[0] = card ? faceMaterial(card) : backMaterial();
    return this;
  }
  face(up: boolean) { this.body.rotation.z = up ? 0 : Math.PI; return this; }
  /** A glow around the card while it lies on the table; 0 turns it off. */
  light(power: number, color = '#ffd76a') {
    if (!this.halo && power > 0) {
      this.halo = new THREE.Mesh(haloShape(), new THREE.MeshBasicMaterial({ map: haloMap(), transparent: true, depthWrite: false, toneMapped: false }));
      this.halo.position.y = -CARD_T * 0.2;
      this.halo.raycast = () => {};
      this.halo.userData.plain = true;
      this.add(this.halo);
    }
    if (!this.halo) return;
    this.halo.visible = power > 0;
    this.halo.material.opacity = power;
    this.halo.material.color.set(color);
  }
  get shown() { return Math.abs(this.body.rotation.z) < 0.01; }
  set bend(k: number) { this.body.morphTargetInfluences![0] = k; }
}

let haloPlane: THREE.BufferGeometry | null = null, haloPicture: THREE.Texture | null = null;
const haloShape = () => (haloPlane ??= shared(new THREE.PlaneGeometry(CARD_W * 1.42, CARD_H + CARD_W * 0.42).rotateX(-Math.PI / 2)));
const haloMap = () => (haloPicture ??= paint(142, 182, (g, w, h) => {
  g.shadowColor = '#fff'; g.shadowBlur = 16; g.fillStyle = 'rgba(255,255,255,.95)';
  for (let k = 0; k < 2; k++) { rounded(g, 18, 18, w - 36, h - 36, 12); g.fill(); }
}, { keep: true }));

export interface Place { x: number; z: number; y?: number; turn?: number; up?: boolean; scale?: number }

/** Slides or throws a card to a place, turning it over on the way when it must land the other way up. */
export async function moveCard(scope: Scope, c: CardMesh, to: Place, ms = 380, o: { lift?: number; sound?: string | null; delay?: number; spin?: number } = {}) {
  const from = c.position.clone(), turn0 = c.rotation.y, y = to.y ?? CARD_T / 2, turn = to.turn ?? 0;
  const roll0 = c.body.rotation.z, roll1 = to.up === undefined ? roll0 : to.up ? 0 : Math.PI, s0 = c.scale.x, s1 = to.scale ?? s0;
  const dist = Math.hypot(to.x - from.x, to.z - from.z), lift = o.lift ?? Math.min(0.55, 0.1 + dist * 0.09) + (roll0 !== roll1 ? 0.22 : 0);
  const spin = o.spin ?? 0;
  if (o.sound !== null) sfx(o.sound ?? 'card', { delay: o.delay });
  c.renderOrder = 1;
  await scope.tween(ms, k => {
    const e = easeOut(k), up = Math.sin(Math.PI * Math.min(1, k * 1.04));
    c.position.set(from.x + (to.x - from.x) * e, from.y + (y - from.y) * easeInOut(k) + lift * up, from.z + (to.z - from.z) * e);
    c.rotation.y = turn0 + (turn - turn0) * e + spin * (1 - e);
    c.body.rotation.z = roll0 + (roll1 - roll0) * easeInOut(Math.min(1, Math.max(0, (k - 0.12) / 0.72)));
    c.bend = up * 0.55;
    c.scale.setScalar(s0 + (s1 - s0) * e);
  }, k => k, o.delay ?? 0);
  c.bend = 0;
  c.position.set(to.x, y, to.z);
  c.rotation.y = turn;
  c.body.rotation.z = roll1;
  c.renderOrder = 0;
}

/** Turns a card over where it lies. */
export async function flipCard(scope: Scope, c: CardMesh, up: boolean, ms = 420, o: { sound?: string | null; delay?: number } = {}) {
  const a = c.body.rotation.z, b = up ? 0 : Math.PI, y = c.position.y;
  if (Math.abs(a - b) < 0.01) return;
  if (o.sound !== null) sfx(o.sound ?? 'flip', { delay: o.delay });
  await scope.tween(ms, k => {
    c.body.rotation.z = a + (b - a) * k;
    c.position.y = y + Math.sin(Math.PI * k) * 0.4;
    c.bend = Math.sin(Math.PI * k) * 0.7;
  }, easeInOut, o.delay ?? 0);
  c.bend = 0;
  c.position.y = y;
}

/** A pile of face-down cards that shrinks as cards are taken from it. */
export class Pile extends THREE.Group {
  private readonly top: CardMesh;
  private readonly sides: THREE.Mesh;
  count = 0;
  constructor(count: number) {
    super();
    const edge = new THREE.MeshStandardMaterial({ color: '#efe6d2', roughness: 0.8, map: edgeLines() });
    this.sides = new THREE.Mesh(new THREE.BoxGeometry(CARD_W * 0.985, 1, CARD_H * 0.985), edge);
    this.sides.castShadow = this.sides.receiveShadow = true;
    this.top = new CardMesh(null, false);
    this.add(this.sides, this.top);
    this.setCount(count);
  }
  get height() { return Math.max(1, this.count) * CARD_T * 0.8; }
  setCount(n: number) {
    this.count = n;
    this.visible = n > 0;
    const h = this.height;
    this.sides.scale.y = h;
    this.sides.position.y = h / 2;
    this.top.position.y = h + 0.001;
  }
  /** Where the top card lies, in the space of the table. */
  spot(out = new THREE.Vector3()) { return out.set(this.position.x, this.position.y + this.height, this.position.z); }
}

let lines: THREE.CanvasTexture | null = null;
const edgeLines = () => (lines ??= paint(64, 128, (g, w, h) => {
  g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 4) { g.fillStyle = `rgba(110,84,50,${0.16 + (y % 12 ? 0 : 0.14)})`; g.fillRect(0, y, w, 1.2); }
}, { keep: true }));

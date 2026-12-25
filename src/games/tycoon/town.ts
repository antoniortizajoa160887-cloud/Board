/** The harbor town: a quay with colourful streets around the water, a lighthouse, signs, badges and growing houses. */
import * as THREE from 'three';
import { all, picture, texture, type CharacterId } from '../../engine/assets';
import { easeBack, easeIn, easeInOut, type Scope } from '../../engine/clock';
import { dispose } from '../../engine/stage';
import { Burst } from '../../kit/burst';
import { canvas, FONT, gold, paint, rounded, type G } from '../../kit/paint';
import { box, goldMetal, lacquer, matte, sweep, type P2 } from '../../kit/shapes';
import { Water } from '../../kit/water';
import { BOARD, DISTRICTS, LOTS, type Deed } from '../../rules/tycoon';
import { TEAM } from '../race/lagoon';
import { garden, gate, house, LAMP_Y, lighthouse, signPost, stand, terminal } from './houses';
import { CELL, CORNER, LAND, QUAY, type Plan } from './plan';

const PICS = ['bottle', 'cove', 'ferry', 'whirl', 'fog'] as const;
export interface Art { pics: Record<(typeof PICS)[number], THREE.Texture>; palm: THREE.Texture; faces: Record<CharacterId, HTMLImageElement> }
const WHO: CharacterId[] = ['zip', 'coral', 'ollie', 'moe', 'pip'];
export async function loadTown(progress?: (k: number) => void): Promise<Art> {
  const out = { pics: {}, faces: {} } as Art;
  await all([...PICS.map(p => texture(`harbor/${p}.webp`).then(t => { out.pics[p] = t; })), texture('props/palm.webp').then(t => { out.palm = t; }), ...WHO.map(w => picture(`who/${w}-bust.webp`).then(i => { out.faces[w] = i; }))], progress);
  return out;
}
const dark = (c: string, k: number) => `#${new THREE.Color(c).multiplyScalar(k).getHexString()}`;
const light = (c: string, k: number) => `#${new THREE.Color(c).lerp(new THREE.Color('#ffffff'), k).getHexString()}`;

/** A round picture of a friend on their colour, with a gold ring. */
export function badge(faces: Art['faces'], who: CharacterId, shut = false) {
  return paint(128, 128, (g, w) => {
    const q = g.createRadialGradient(w / 2, w * 0.36, 4, w / 2, w / 2, w * 0.52); q.addColorStop(0, light(TEAM[who], 0.45)); q.addColorStop(1, dark(TEAM[who], 0.7));
    g.save(); g.beginPath(); g.arc(w / 2, w / 2, w * 0.47, 0, 7); g.fillStyle = q; g.fill(); g.clip(); g.drawImage(faces[who], w * 0.06, w * 0.08, w * 0.88, w * 0.88);
    if (shut) { g.fillStyle = 'rgba(16,20,48,.62)'; g.fillRect(0, 0, w, w); g.translate(w / 2, w / 2); g.strokeStyle = g.fillStyle = '#fff3cf'; g.lineWidth = 9; g.beginPath(); g.arc(0, -10, 16, Math.PI, 0); g.stroke(); rounded(g, -26, -8, 52, 38, 7); g.fill(); }
    g.restore(); g.lineWidth = w * 0.06; g.strokeStyle = gold(g, 0, 0, w, w); g.beginPath(); g.arc(w / 2, w / 2, w * 0.465, 0, 7); g.stroke();
  });
}

export class Town extends THREE.Group {
  readonly water: Water;
  readonly dust = new Burst(160);
  private readonly spots: { group: THREE.Group; sign: THREE.Group; token: THREE.Group; face: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; house: THREE.Object3D | null; level: number; who: string }[] = [];
  private readonly badges = new Map<string, THREE.Texture>();
  private readonly whirl: THREE.Mesh;
  private readonly clouds: THREE.Mesh[] = [];
  private readonly chest: THREE.Mesh;
  private readonly beam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly pools: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly rings: THREE.InstancedMesh;
  private readonly lamp = new THREE.Vector3();
  private aim = { x: 0, z: 1, w: 1 };
  private hot = -1;

  constructor(readonly p: Plan, readonly art: Art, tilt: number) {
    super();
    const { hw, hd } = p, outer = box(hw * 2, hd * 2, 0.24, 9), inner = box((hw - LAND) * 2, (hd - LAND) * 2, 0.13, 7);
    const put = (geo: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; this.add(o); return o; };
    this.water = new Water(1, 1, { shallow: '#1fb6b3', deep: '#0c78a6', light: '#a8fbff', scale: 1.35, foam: 0.5, mirror: 0.16, rough: 0.36 }, inner); this.add(this.water);

    // The land with everything painted on it, its curb along the water and the navy rim of the board.
    const s = new THREE.Shape(outer.map(([x, z]) => new THREE.Vector2(x, -z))); s.holes.push(new THREE.Path(inner.map(([x, z]) => new THREE.Vector2(x, -z))));
    const ground = this.ground(); ground.repeat.set(1 / (hw * 2), 1 / (hd * 2)); ground.offset.set(0.5, 0.5);
    const land = put(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: ground, roughness: 0.62 })); land.position.y = QUAY; land.castShadow = false;
    const stone = new THREE.MeshStandardMaterial({ color: '#b39c86', roughness: 0.8 });
    put(sweep(inner, [[-0.035, -0.12], [-0.03, QUAY - 0.01], [-0.018, QUAY + 0.022], [0.012, QUAY + 0.022], [0.022, QUAY - 0.005]]), stone);
    put(sweep(outer, [[-0.05, QUAY - 0.01], [-0.045, QUAY + 0.03], [-0.02, QUAY + 0.045], [0.015, QUAY + 0.04], [0.03, QUAY]]), goldMetal());
    put(sweep(outer, [[0.025, QUAY + 0.005], [0.075, QUAY - 0.03], [0.09, -0.02], [0.085, -0.22], [0.05, -0.3]]), lacquer('#1d2c74', 0.3));
    put(sweep(outer, [[0.05, -0.27], [0.085, -0.27], [0.1, -0.3], [0.09, -0.34], [0.03, -0.36]]), goldMetal()); put(sweep(outer, [[0.04, -0.34], [0.03, -0.5], [-0.05, -0.62]]), matte('#0d1440'));

    // A ring on the water for every stop.
    const dot = new THREE.RingGeometry(0.105, 0.125, 30).rotateX(-Math.PI / 2);
    this.rings = new THREE.InstancedMesh(dot, new THREE.MeshBasicMaterial({ color: '#e6fbff', transparent: true, opacity: 0.4, depthWrite: false }), p.plots.length); this.rings.frustumCulled = false; this.rings.renderOrder = 1; this.add(this.rings);
    p.plots.forEach((q, i) => this.rings.setMatrixAt(i, new THREE.Matrix4().makeTranslation(q.boat[0], 0.012, q.boat[1])));

    const lit = new THREE.CanvasTexture(this.halo()); lit.colorSpace = THREE.SRGBColorSpace;
    for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: lit, color: '#ffd77a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); m.renderOrder = 3; this.pools.push(m); this.add(m); }
    p.plots.forEach((_, i) => this.plot(i, tilt));

    const by = (i: number) => p.plots[i], stands = (map: THREE.Texture, size: number, x: number, y: number, z: number, color = '#f3e6dc') => { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map, color, alphaTest: 0.35, transparent: true })); m.position.set(x, y + size * 0.42, z); m.rotation.x = -tilt * 0.55; this.add(m); return m; };
    for (const i of [3, 12, 19]) stands(art.pics.bottle, 0.4, by(i).x, QUAY, by(i).z + 0.03);
    const g0 = gate(); g0.position.set(by(0).x * 0.985, QUAY, by(0).z - 0.03); g0.scale.setScalar(0.9); this.add(g0);
    this.chest = stands(art.pics.cove, 0.5, by(14).x, QUAY, by(14).z + 0.02, '#fff4e2');
    const [wx, wz] = by(23).boat; this.whirl = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshBasicMaterial({ map: art.pics.whirl, transparent: true, depthWrite: false })); this.whirl.rotation.x = -Math.PI / 2; this.whirl.position.set(wx, 0.02, wz); this.whirl.renderOrder = 2; this.add(this.whirl);
    const [fx, fz] = by(9).boat; [[0, 0.3, 0, 0.62], [-0.2, 0.18, 0.12, 0.42], [0.2, 0.2, 0.1, 0.38]].forEach(([x, y, z, size], k) => { const m = stands(k ? lit : art.pics.fog, size, fx + x, y, fz + z, k ? '#cfdcf4' : '#ffffff'); if (k) { m.material.alphaTest = 0; m.material.opacity = 0.75; m.material.depthWrite = false; } this.clouds.push(m); });

    const [lx, lz] = p.light, tower = lighthouse(); tower.position.set(lx, 0, lz); this.add(tower); this.lamp.set(lx, LAMP_Y, lz);
    this.beam = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ map: this.ray(), color: '#ffdf8e', transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); this.beam.frustumCulled = false; this.beam.renderOrder = 5; this.add(this.beam);
    this.beam.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); this.beam.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]), 2)); this.beam.geometry.setIndex([0, 2, 1, 1, 2, 3]);
    this.trees(tilt); this.add(this.dust);
  }

  /* ---------- Painting ---------- */
  private ground(): THREE.CanvasTexture {
    const { hw, hd, plots } = this.p, k = 1180 / (Math.max(hw, hd) * 2);
    return paint(Math.round(hw * 2 * k), Math.round(hd * 2 * k), (g, w, h) => {
      const X = (x: number) => (x + hw) * k, Y = (z: number) => (z + hd) * k;
      g.fillStyle = '#a9927a'; g.fillRect(0, 0, w, h);
      for (let y = 0, r = 0; y < h; y += 17, r++) for (let x = r % 2 ? -14 : 0; x < w; x += 28) { g.fillStyle = `rgba(${(r * 7 + x) % 5 < 2 ? '70,50,48' : '255,240,214'},${0.05 + ((x * 13 + r * 31) % 7) * 0.012})`; rounded(g, x + 1.5, y + 1.5, 25, 14, 4); g.fill(); }
      plots.forEach((q, i) => {
        const b = BOARD[i], side = q.side === 'left' || q.side === 'right', cw = (side ? LAND : CELL) - 0.045, ch = (side ? CELL : LAND) - 0.045;
        if (q.corner) return this.nook(g, i, X, Y, k);
        const x = X(q.x - cw / 2), y = Y(q.z - ch / 2), pw = cw * k, ph = ch * k, base = b.group >= 0 ? DISTRICTS[b.group].color : b.kind === 'ferry' ? '#28408f' : '#d9b985';
        const l = g.createRadialGradient(x + pw / 2, y + ph / 2, 4, x + pw / 2, y + ph / 2, pw * 0.8); l.addColorStop(0, light(base, b.kind === 'bottle' ? 0.12 : 0.06)); l.addColorStop(1, dark(base, 0.6));
        g.save(); rounded(g, x, y, pw, ph, 9); g.fillStyle = l; g.fill(); g.clip(); g.strokeStyle = 'rgba(255,244,214,.2)'; g.lineWidth = 2;
        for (let a = 0; a < 12; a++) { const t = (a / 12) * Math.PI * 2 + 0.26; g.beginPath(); g.moveTo(x + pw / 2 + Math.cos(t) * 26, y + ph / 2 + Math.sin(t) * 26); g.lineTo(x + pw / 2 + Math.cos(t) * 90, y + ph / 2 + Math.sin(t) * 90); g.stroke(); }
        if (b.kind === 'bottle') for (let a = 0; a < 26; a++) { g.fillStyle = a % 2 ? 'rgba(120,78,40,.28)' : 'rgba(255,248,226,.5)'; g.beginPath(); g.arc(x + ((a * 37) % 97) / 97 * pw, y + ((a * 53) % 89) / 89 * ph, 1.6 + (a % 3), 0, 7); g.fill(); }
        g.restore(); g.lineWidth = 3.4; g.strokeStyle = gold(g, x, y, x + pw, y + ph); rounded(g, x, y, pw, ph, 9); g.stroke();
      });
    });
  }
  /** The corners: a paved bend in its own colour. */
  private nook(g: G, i: number, X: (v: number) => number, Y: (v: number) => number, k: number) {
    const { hw, hd, plots } = this.p, q = plots[i], sx = Math.sign(q.x), sz = Math.sign(q.z), base = { 0: '#0f8f86', 9: '#5a6b93', 14: '#d2a65c', 23: '#1d5fa8' }[i] ?? '#888';
    const pt = (a: number, b: number): P2 => [X(sx * (hw - a)), Y(sz * (hd - b))], e = 0.025, l = LAND - 0.03, c = CORNER - 0.02;
    const path = new Path2D(); [pt(e, e), pt(c, e), pt(c, l), pt(l, l), pt(l, c), pt(e, c)].forEach(([x, y], n) => path[n ? 'lineTo' : 'moveTo'](x, y)); path.closePath();
    const [cx, cy] = pt(LAND * 0.6, LAND * 0.6), q2 = g.createRadialGradient(cx, cy, 6, cx, cy, 0.62 * k); q2.addColorStop(0, light(base, 0.16)); q2.addColorStop(1, dark(base, 0.62));
    g.save(); g.fillStyle = q2; g.fill(path); g.clip(path); g.strokeStyle = 'rgba(255,240,200,.32)'; g.lineWidth = 3; for (let r = 0.12; r < 0.8; r += 0.09) { g.beginPath(); g.arc(cx, cy, r * k, 0, 7); g.stroke(); }
    g.restore(); g.lineJoin = 'round'; g.lineWidth = 3.6; g.strokeStyle = gold(g, X(-hw), Y(-hd), X(hw), Y(hd)); g.stroke(path);
  }
  private halo() { const [c, g] = canvas(128, 128), q = g.createRadialGradient(64, 64, 4, 64, 64, 63); q.addColorStop(0, 'rgba(255,255,255,.95)'); q.addColorStop(0.45, 'rgba(255,255,255,.5)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return c; }
  /** Light that gets softer towards its sides and its end. */
  private ray() {
    return paint(128, 128, (g, w) => { const a = g.createLinearGradient(0, 0, w, 0); for (const [k, v] of [[0, 0], [0.12, 0.5], [0.5, 0.95], [0.88, 0.5], [1, 0]]) a.addColorStop(k, `rgba(255,255,255,${v})`); g.fillStyle = a; g.fillRect(0, 0, w, w); g.globalCompositeOperation = 'destination-in'; const b = g.createLinearGradient(0, 0, 0, w); b.addColorStop(0, 'rgba(0,0,0,1)'); b.addColorStop(0.7, 'rgba(0,0,0,.55)'); b.addColorStop(1, 'rgba(0,0,0,.18)'); g.fillStyle = b; g.fillRect(0, 0, w, w); }, { mip: false });
  }
  private price(i: number) {
    const b = BOARD[i], color = b.group >= 0 ? DISTRICTS[b.group].color : '#28408f';
    return paint(160, 92, (g, w, h) => {
      g.fillStyle = '#fff4dc'; g.fillRect(0, 0, w, h); g.fillStyle = color; g.fillRect(0, 0, w, 20); g.fillStyle = 'rgba(120,70,30,.12)'; for (let y = 38; y < h; y += 18) g.fillRect(0, y, w, 2);
      g.fillStyle = '#3a1d10'; g.font = `800 60px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(b.price), w / 2, h / 2 + 13);
    });
  }
  private trees(tilt: number) {
    const { hw, hd } = this.p, at: [number, number, number][] = [[hw - 0.14, hd - 0.52, 0.62], [-hw + 0.13, -hd + 0.62, 0.6], [hw - 0.6, -hd + 0.13, 0.56], [this.p.light[0] + 0.33, this.p.light[1] + 0.08, 0.6]];
    for (const [x, z, s] of at) { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: this.art.palm, color: '#e2cdd2', alphaTest: 0.4, transparent: true })); m.position.set(x, (x === at[3][0] ? 0.02 : QUAY) + s * 0.46, z); m.rotation.x = -tilt * 0.3; this.add(m); }
  }

  /* ---------- Places ---------- */
  /** Where the house stands and where the badge: the badge is always nearer to the viewer or to the water. */
  private plot(i: number, tilt: number) {
    const q = this.p.plots[i], b = BOARD[i], group = new THREE.Group(), sign = new THREE.Group(), token = new THREE.Group(); group.position.set(q.x, QUAY, q.z); this.add(group);
    const [ox, oz] = [-q.open[0], -q.open[1]], face = new THREE.Mesh(new THREE.CircleGeometry(0.105, 32), new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.3 }));
    this.spots.push({ group, sign, token, face, house: null, level: -1, who: '' });
    if (!b.price) return;
    if (b.kind === 'ferry') {
      const t = terminal(), boat = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map: this.art.pics.ferry, alphaTest: 0.35, transparent: true })); t.position.set(ox ? ox * 0.03 : 0, 0, -0.07); boat.position.set(ox ? -ox * 0.02 : -0.08, 0.14, 0.12); boat.rotation.x = -tilt * 0.55; group.add(t, boat);
      sign.position.set(q.side === 'left' ? 0.13 : q.side === 'right' ? -0.13 : 0.12, 0, 0.16); sign.scale.setScalar(0.72); token.position.copy(sign.position);
    } else { sign.position.set(0, 0, 0.09); token.position.set(ox ? -ox * 0.135 : 0.12, 0, oz > 0 ? 0.13 : 0.15); }
    const board = new THREE.Mesh(new THREE.PlaneGeometry(0.285, 0.164), new THREE.MeshStandardMaterial({ map: this.price(i), roughness: 0.55 })), lean = new THREE.Group(); board.position.set(0, 0.17, 0.0105);
    lean.rotation.x = -tilt * 0.55; lean.add(signPost(), board); sign.add(lean);
    const foot = stand(), back = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.02, 30).rotateX(Math.PI / 2), goldMetal()), head = new THREE.Group(); back.castShadow = true; face.position.z = 0.0115; head.add(back, face); head.position.y = 0.165; head.rotation.x = -tilt * 0.6; token.add(foot, head); token.visible = false;
    group.add(sign, token);
  }
  private yard(i: number) { const q = this.p.plots[i], [ox, oz] = [-q.open[0], -q.open[1]]; return new THREE.Vector3(ox * 0.055, 0, oz > 0 ? -0.05 : oz < 0 ? -0.06 : -0.03); }
  private badge(who: CharacterId, shut: boolean) { const key = who + shut; let t = this.badges.get(key); if (!t) this.badges.set(key, (t = badge(this.art.faces, who, shut))); return t; }
  /** Shows who owns a place and what stands on it, without any movement. */
  set(i: number, d: Deed | null, who: CharacterId | null) {
    const s = this.spots[i], b = BOARD[i]; if (!b.price) return;
    s.sign.visible = !d; s.token.visible = !!d; if (d && who) { s.face.material.map = this.badge(who, d.shut); s.face.material.needsUpdate = true; }
    if (b.kind !== 'lot') return;
    const level = d ? d.level : 0; if (level === s.level) return;
    if (s.house) s.group.remove(s.house);
    const h = level ? house(level, DISTRICTS[b.group].color, i) : garden(DISTRICTS[b.group].color, i); h.position.copy(this.yard(i)); if (!level) h.position.z -= 0.025;
    s.house = h; s.level = level; s.group.add(h);
  }
  /** The new floor grows out of a cloud of dust. */
  async grow(scope: Scope, i: number, d: Deed, who: CharacterId) {
    const s = this.spots[i], old = s.house, at = this.place(i);
    if (old) await scope.tween(130, k => old.scale.set(1 + k * 0.1, 1 - k * 0.7, 1 + k * 0.1), easeIn);
    this.set(i, d, who); const h = s.house!;
    for (let n = 0; n < 12; n++) { const a = (n / 12) * Math.PI * 2; this.dust.puff({ at: at.clone().add(new THREE.Vector3(Math.cos(a) * 0.1, 0.04, Math.sin(a) * 0.08)), go: new THREE.Vector3(Math.cos(a) * 0.32, 0.2, Math.sin(a) * 0.25), color: n % 2 ? '#fff1dc' : '#e6cda8', size: 0.13, grow: 1.9, ms: 560, alpha: 0.75 }); }
    await scope.tween(430, k => h.scale.set(1, Math.max(0.05, k), 1), easeBack); h.scale.setScalar(1);
  }
  /** The badge of a new owner drops onto its foot. */
  async claim(scope: Scope, i: number, d: Deed, who: CharacterId) {
    const s = this.spots[i], had = s.token.visible; if (!had) await scope.tween(170, k => s.sign.scale.setScalar((BOARD[i].kind === 'ferry' ? 0.72 : 1) * (1 - k * 0.95)), easeIn);
    this.set(i, d, who); s.sign.scale.setScalar(BOARD[i].kind === 'ferry' ? 0.72 : 1); const head = s.token.children[1];
    await scope.tween(420, k => { head.position.y = 0.165 + (1 - k) * 0.5; head.rotation.y = (1 - k) * 7; s.token.scale.setScalar(0.4 + 0.6 * k); }, easeBack); head.rotation.y = 0;
  }
  /** The middle of a place on the land. */
  place(i: number) { const q = this.p.plots[i]; return new THREE.Vector3(q.x, QUAY + 0.06, q.z); }

  /* ---------- Light ---------- */
  private shine() {
    const { x, z, w } = this.aim, dx = x - this.lamp.x, dz = z - this.lamp.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, pos = this.beam.geometry.getAttribute('position') as THREE.BufferAttribute;
    pos.setXYZ(0, this.lamp.x - nx * 0.03, this.lamp.y, this.lamp.z - nz * 0.03); pos.setXYZ(1, this.lamp.x + nx * 0.03, this.lamp.y, this.lamp.z + nz * 0.03); pos.setXYZ(2, x - nx * w, QUAY + 0.06, z - nz * w); pos.setXYZ(3, x + nx * w, QUAY + 0.06, z + nz * w); pos.needsUpdate = true;
  }
  private target(group: number) { const l = LOTS[group].map(i => this.place(i)), x = l.reduce((a, p) => a + p.x, 0) / 3, z = l.reduce((a, p) => a + p.z, 0) / 3, dx = x - this.lamp.x, dz = z - this.lamp.z, n = Math.hypot(dx, dz) || 1, w = Math.max(...l.map(p => Math.abs((-(p.x - x) * dz + (p.z - z) * dx) / n))) + 0.42; return { x: x + dx / n * 0.2, z: z + dz / n * 0.2, w }; }
  /** Turns the light to a district; without a scope at once. */
  async point(group: number, scope?: Scope) {
    const to = this.target(group), from = { ...this.aim }, a0 = Math.atan2(from.x - this.lamp.x, from.z - this.lamp.z), r0 = Math.hypot(from.x - this.lamp.x, from.z - this.lamp.z), r1 = Math.hypot(to.x - this.lamp.x, to.z - this.lamp.z); let a1 = Math.atan2(to.x - this.lamp.x, to.z - this.lamp.z); while (a1 < a0) a1 += Math.PI * 2;
    if (scope) { this.pools.forEach(m => { m.material.opacity = 0; }); await scope.tween(900, k => { const a = a0 + (a1 - a0) * k, r = r0 + (r1 - r0) * k; this.aim = { x: this.lamp.x + Math.sin(a) * r, z: this.lamp.z + Math.cos(a) * r, w: from.w + (to.w - from.w) * k }; this.shine(); }, easeInOut); }
    this.aim = to; this.shine(); this.hot = group; LOTS[group].forEach((i, k) => { const p = this.place(i); this.pools[k].position.set(p.x, QUAY + 0.012, p.z); });
  }
  /** Rings on the water: the stops that matter now glow. */
  mark(list: number[]) { const c = new THREE.Color(); this.p.plots.forEach((_, i) => this.rings.setColorAt(i, c.set(list.includes(i) ? '#ffe28a' : '#9fdfe6'))); this.rings.instanceColor!.needsUpdate = true; }
  /** The chest gets bigger with what is in it. */
  pot(n: number) { const k = 0.85 + Math.min(1, n / 600) * 0.45; this.chest.scale.setScalar(k); }

  /** The tide: the water comes up with everything that lies on it. */
  rise(y: number) { this.water.position.y = this.rings.position.y = y; this.whirl.position.y = 0.02 + y; }

  flow(ms: number, now: number) {
    this.water.flow(ms); this.whirl.rotation.z = -now * 0.0011; this.dust.tick(ms);
    this.clouds.forEach((m, k) => { m.position.x += Math.sin(now * 0.0006 + k * 2) * ms * 0.00002; m.position.y += Math.cos(now * 0.0009 + k) * ms * 0.000014; });
    const beat = 0.5 + 0.5 * Math.sin(now * 0.0022); this.beam.material.opacity = 0.75 + beat * 0.2; if (this.hot >= 0) for (const m of this.pools) m.material.opacity += (0.6 + beat * 0.25 - m.material.opacity) * Math.min(1, ms / 260);
  }
  drop() { dispose(this); }
}

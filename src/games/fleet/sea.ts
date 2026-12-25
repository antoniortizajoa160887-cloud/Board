/** The battle case: two framed squares of ten by ten. One holds the sea with our ships, the other is the radar. */
import * as THREE from 'three';
import type { Stage } from '../../engine/stage';
import { clay, Forge } from '../../kit/forge';
import { FONT, paint, rounded } from '../../kit/paint';
import { box, goldMetal, lacquer, sweep } from '../../kit/shapes';
import { Water } from '../../kit/water';
import { N, SHIPS, type Boat } from '../../rules/fleet';
import { shipForm } from './ships';

/** The strip with letters and numbers, and the frame around it, in squares. */
const PAD = 0.5, RIM = 0.34;
export const SPAN = N + 2 * (PAD + RIM);
const INNER = N + 2 * PAD;
export type Tint = 'gold' | 'aqua' | 'coral';
const TINTS: Record<Tint, string> = { gold: '#ffcf62', aqua: '#6ff2e0', coral: '#ff7a5c' };
const PEG = { miss: new THREE.Color('#eaf4ff'), hit: new THREE.Color('#ff2f45'), dry: new THREE.Color('#3aa7ab') };

/** Letters, numbers and lines around and over the squares. */
function lines(radar: boolean) {
  return paint(1056, 1056, (g, w) => {
    const u = w / INNER, p = PAD * u;
    g.fillStyle = radar ? '#0a1533' : '#101f52'; g.fillRect(0, 0, w, w); g.clearRect(p, p, w - 2 * p, w - 2 * p);
    g.strokeStyle = radar ? 'rgba(126,255,232,.34)' : 'rgba(255,240,205,.42)'; g.lineWidth = radar ? 2 : 2.4;
    for (let i = 0; i <= N; i++) { const v = p + i * u; g.beginPath(); g.moveTo(v, p); g.lineTo(v, w - p); g.moveTo(p, v); g.lineTo(w - p, v); g.stroke(); }
    g.strokeStyle = '#e2a94c'; g.lineWidth = 5; g.strokeRect(p, p, w - 2 * p, w - 2 * p);
    g.fillStyle = '#ffe2a0'; g.font = `600 ${u * 0.36}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < N; i++) { const v = p + (i + 0.5) * u; g.fillText(`${i + 1}`, v, p * 0.54); g.fillText('ABCDEFGHIJ'[i], p * 0.5, v + 2); }
  }, { mip: true });
}
const screen = () => paint(768, 768, (g, w) => {
  const c = w / 2, b = g.createRadialGradient(c, c, 0, c, c, w * 0.72); b.addColorStop(0, '#0e5a62'); b.addColorStop(0.55, '#08333f'); b.addColorStop(1, '#041420');
  g.fillStyle = b; g.fillRect(0, 0, w, w);
  g.strokeStyle = 'rgba(126,255,232,.2)'; g.lineWidth = 3; for (const r of [0.12, 0.24, 0.36, 0.48, 0.62]) { g.beginPath(); g.arc(c, c, r * w, 0, 7); g.stroke(); }
}, { mip: true });
const beam = () => paint(512, 512, (g, w) => {
  const c = w / 2; g.translate(c, c);
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(126,255,232,${0.5 * (1 - i / 90) ** 2})`; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, c * 1.42, -i * 0.014, -(i + 1.2) * 0.014, true); g.fill(); }
  g.strokeStyle = 'rgba(210,255,246,.9)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(c * 1.4, 0); g.stroke();
});
const halo = () => paint(96, 96, (g, w) => { const b = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); b.addColorStop(0, 'rgba(255,255,255,.95)'); b.addColorStop(0.35, 'rgba(255,255,255,.42)'); b.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = b; g.fillRect(0, 0, w, w); });
const cross = () => paint(160, 160, (g, w) => {
  g.strokeStyle = '#fff'; g.lineWidth = 13; g.lineCap = 'round'; g.lineJoin = 'round'; const a = 16, b = 52;
  for (const [x, y] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { g.save(); g.translate(w / 2, w / 2); g.scale(x, y); g.beginPath(); g.moveTo(-w / 2 + a, -w / 2 + b); g.lineTo(-w / 2 + a, -w / 2 + a); g.lineTo(-w / 2 + b, -w / 2 + a); g.stroke(); g.restore(); }
  g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 2, w / 2, 9, 0, 7); g.fill();
}, { mip: true });
const tile = () => paint(96, 96, (g, w) => { rounded(g, 5, 5, w - 10, w - 10, 14); g.fillStyle = 'rgba(255,255,255,.34)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 6; g.stroke(); });

const flat = (w: number, h = w) => new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2);
const lit = (map: THREE.Texture | null, o: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, ...o });

/** A ship on our sea. It lies on the water around its own middle. */
export class Ship extends THREE.Group {
  readonly body: THREE.Mesh;
  sunk = false;
  constructor(readonly kind: number, look: THREE.Material = clay()) { super(); this.body = new THREE.Mesh(shipForm(kind), look); this.body.castShadow = this.body.receiveShadow = true; this.add(this.body); }
  static pose(kind: number, b: Boat) { const h = SHIPS[kind] / 2; return { x: b.c - N / 2 + (b.across ? h : 0.5), z: b.r - N / 2 + (b.across ? 0.5 : h), turn: b.across ? 0 : -Math.PI / 2 }; }
  put(b: Boat) { const p = Ship.pose(this.kind, b); this.position.set(p.x, 0, p.z); this.rotation.y = p.turn; }
}

export class Half extends THREE.Group {
  readonly water: Water | null = null;
  private readonly pegs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 16, 12), new THREE.MeshStandardMaterial({ roughness: 0.16, metalness: 0.05 }), N * N);
  private readonly halos = new THREE.InstancedMesh(flat(1), lit(halo(), { blending: THREE.AdditiveBlending }), N * N);
  private readonly tiles = new THREE.InstancedMesh(flat(1), lit(tile()), 10);
  private readonly cross = new THREE.Mesh(flat(1.16), lit(cross()));
  private readonly bars = [new THREE.Mesh(flat(N, 0.94), lit(null, { opacity: 0.2 })), new THREE.Mesh(flat(0.94, N), lit(null, { opacity: 0.2 }))];
  private readonly sweepLine: THREE.Mesh | null = null;
  private readonly echo: THREE.Mesh | null = null;
  private readonly glass: THREE.MeshBasicMaterial | null = null;
  private readonly sizes = Array<number>(N * N).fill(0);

  constructor(readonly kind: 'sea' | 'radar') {
    super();
    const path = box(INNER, INNER, 0.22), radar = kind === 'radar';
    const rim = new THREE.Mesh(sweep(path, [[0, -0.12], [0, 0.12], [0.05, 0.17], [RIM - 0.07, 0.17], [RIM, 0.09], [RIM, -0.62]]), lacquer('#1d2a63', 0.3));
    const trims = [[-0.01, 0.065], [RIM - 0.06, RIM + 0.012]].map(([a, b]) => new THREE.Mesh(sweep(path, [[a, 0.15], [a, 0.195], [b, 0.195], [b, 0.05]]), goldMetal()));
    const f = new Forge(), k = INNER / 2 + RIM * 0.42;
    for (const x of [-k, k]) for (const z of [-k, k]) f.rod(0.2, 0.24, 0.07, '#e2a94c', x, 0.16, z, { glow: 0.15 }).ball(0.12, radar ? '#6ff2e0' : '#ff8a6a', x, 0.23, z, { sy: 0.6, glow: 0.5 });
    this.add(rim, ...trims, f.mesh());
    for (const m of [rim, ...trims]) m.castShadow = m.receiveShadow = true;
    if (radar) {
      this.glass = new THREE.MeshBasicMaterial({ map: screen(), toneMapped: false });
      const face = new THREE.Mesh(flat(INNER), this.glass); face.position.y = -0.02;
      this.sweepLine = new THREE.Mesh(new THREE.CircleGeometry(N / 2, 64).rotateX(-Math.PI / 2), lit(beam(), { blending: THREE.AdditiveBlending })); this.sweepLine.position.y = 0.012;
      this.echo = new THREE.Mesh(flat(3), lit(tile(), { color: TINTS.aqua, opacity: 0.6 })); this.echo.visible = false; this.echo.position.y = 0.03;
      this.add(face, this.sweepLine, this.echo);
    } else {
      this.water = new Water(1, 1, { shallow: '#11a0a4', deep: '#0b5f8e', scale: 0.62, foam: 0, mirror: 0.3, rough: 0.5 }, box(INNER, INNER, 0.05)); this.water.position.y = -0.03;
      this.add(this.water);
    }
    const print = new THREE.Mesh(flat(INNER), lit(lines(radar))); print.position.y = 0.02;
    this.halos.position.y = 0.035; this.tiles.position.y = this.cross.position.y = 0.045; for (const b of this.bars) { b.position.y = 0.04; b.visible = false; }
    this.cross.visible = false; this.tiles.count = 0; this.halos.renderOrder = 1; this.tiles.renderOrder = this.cross.renderOrder = 3;
    for (const m of [this.pegs, this.halos, this.tiles]) m.frustumCulled = false;
    this.pegs.castShadow = !radar;
    this.add(print, this.halos, this.pegs, this.tiles, ...this.bars, this.cross);
    this.clearAll();
  }

  /** Stands up by `up` degrees with its near edge at (x, y, z). One square is `cell` wide. */
  sit(o: { x: number; y: number; z: number; cell: number; up: number }) {
    const a = THREE.MathUtils.degToRad(o.up), h = (SPAN / 2) * o.cell;
    this.scale.setScalar(o.cell); this.rotation.x = a; this.position.set(o.x, o.y + h * Math.sin(a), o.z - h * Math.cos(a)); this.updateMatrixWorld(true);
  }
  get cell() { return this.scale.x; }
  spot(i: number, y = 0) { return new THREE.Vector3((i % N) - N / 2 + 0.5, y, Math.floor(i / N) - N / 2 + 0.5); }
  world(i: number, y = 0) { return this.localToWorld(this.spot(i, y)); }
  get out() { return new THREE.Vector3(0, 1, 0).transformDirection(this.matrixWorld); }
  corner(x: number, z: number, y = 0): [number, number, number] { return this.localToWorld(new THREE.Vector3((x * SPAN) / 2, y, (z * SPAN) / 2)).toArray(); }
  /** The square under a point of the screen, or -1. */
  find(stage: Stage, x: number, y: number, slack = 0.6) {
    const p = new THREE.Vector3(), ray = stage.ray(x, y).ray.clone().applyMatrix4(this.matrixWorld.clone().invert());
    if (!ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) || Math.abs(p.x) > N / 2 + slack || Math.abs(p.z) > N / 2 + slack) return -1;
    const on = (v: number) => Math.max(0, Math.min(N - 1, Math.floor(v + N / 2)));
    return on(p.z) * N + on(p.x);
  }

  // ---- marks ----
  clearAll() { for (let i = 0; i < N * N; i++) this.peg(i, null, 0); if (this.echo) this.echo.visible = false; this.aim(null); }
  /** A pearl for water, a ruby for a hit, a dot for water that is known without a shot. */
  peg(i: number, kind: keyof typeof PEG | null, size = 1) {
    const small = kind === 'dry' ? 0.34 : 1, m = new THREE.Matrix4(), s = kind ? size * small : 0;
    this.sizes[i] = s;
    m.compose(this.spot(i, kind === 'dry' ? 0.02 : this.kind === 'radar' ? 0.2 : 0.1), new THREE.Quaternion(), new THREE.Vector3(s, s * 0.8, s)); this.pegs.setMatrixAt(i, m);
    if (kind) this.pegs.setColorAt(i, PEG[kind]);
    const h = kind === 'hit' ? 1.9 * size : kind === 'miss' && this.kind === 'radar' ? 0.9 * size : 0;
    m.compose(this.spot(i), new THREE.Quaternion(), new THREE.Vector3(h, 1, h)); this.halos.setMatrixAt(i, m); this.halos.setColorAt(i, kind === 'hit' ? new THREE.Color('#ff3a2c') : new THREE.Color('#4f7f9a'));
    for (const o of [this.pegs, this.halos]) { o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; }
  }
  listen(i: number | null) { if (!this.echo) return; this.echo.visible = i !== null; if (i !== null) { const p = this.spot(i); this.echo.position.set(p.x, 0.03, p.z); } }

  /** Lights the squares a shot would reach; the cross stands on `at`. */
  aim(cells: number[] | null, at = -1, tint: Tint = 'gold') {
    const c = new THREE.Color(TINTS[tint]), one = cells?.length === 1;
    this.cross.visible = !!cells && at >= 0; for (const b of this.bars) b.visible = !!one;
    if (at >= 0) { const p = this.spot(at); this.cross.position.set(p.x, 0.05, p.z); this.bars[0].position.set(0, 0.04, p.z); this.bars[1].position.set(p.x, 0.04, 0); }
    this.tiles.count = cells && !one ? cells.length : 0;
    cells?.forEach((i, k) => { const p = this.spot(i); if (!one) this.tiles.setMatrixAt(k, new THREE.Matrix4().makeTranslation(p.x, 0, p.z)); });
    this.tiles.instanceMatrix.needsUpdate = true;
    for (const o of [this.cross, this.tiles, ...this.bars]) (o.material as THREE.MeshBasicMaterial).color.copy(c);
  }
  /** 0 = the screen is off. */
  set power(k: number) { this.glass?.color.setScalar(0.22 + 0.78 * k); if (this.sweepLine) (this.sweepLine.material as THREE.MeshBasicMaterial).opacity = k * 0.8; }

  tick(ms: number, now: number) {
    this.water?.flow(ms);
    if (this.sweepLine) this.sweepLine.rotation.y -= ms / 2600;
    if (this.cross.visible) this.cross.scale.setScalar(1 + 0.06 * Math.sin(now / 160));
  }
}

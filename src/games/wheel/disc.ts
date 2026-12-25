/** The big wheel: 24 sectors behind the gold ring, pegs that turn with them, and a pointer that the pegs bend. */
import * as THREE from 'three';
import { sfx } from '../../engine/audio';
import { easeInOut, linear, type Scope } from '../../engine/clock';
import { canvas, DISPLAY, gold, paint, type G } from '../../kit/paint';
import { darkGold, goldMetal } from '../../kit/shapes';
import { RIM, type Sector } from '../../rules/bigwheel';

export const TINT: Record<string, string> = { 1: '#2145b4', 2: '#0c8c84', 6: '#d8552c', 10: '#9d2688', 20: '#d99a2b', again: '#fff0d4' };
export const word = (v: Sector) => (v === 'again' ? '×2' : String(v));

const N = RIM.length, SEG = (Math.PI * 2) / N, SIZE = 1024;

function draw(g: G) {
  const c = SIZE / 2, R = c - 2;
  g.save();
  g.translate(c, c);
  RIM.forEach((v, i) => {
    const mid = i * SEG - Math.PI / 2;
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, mid - SEG / 2, mid + SEG / 2); g.closePath();
    g.fillStyle = v === 20 ? gold(g, -R * 0.3, -R, R * 0.3, -R * 0.3) : TINT[v]; g.fill();
    const q = g.createRadialGradient(0, 0, R * 0.25, 0, 0, R);
    q.addColorStop(0, 'rgba(6,4,30,.5)'); q.addColorStop(0.45, 'rgba(6,4,30,.06)'); q.addColorStop(0.72, 'rgba(255,255,255,.14)'); q.addColorStop(1, 'rgba(6,4,30,.18)');
    g.fillStyle = q; g.fill();
    g.save();
    g.rotate(i * SEG);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const dark = v === 20 || v === 'again', size = R * (v === 'again' ? 0.135 : 0.165);
    g.font = `${size}px ${DISPLAY}`;
    g.lineJoin = 'round'; g.lineWidth = R * 0.018; g.strokeStyle = dark ? 'rgba(255,255,255,.55)' : 'rgba(6,4,30,.55)';
    g.strokeText(word(v), 0, -R * 0.79);
    g.fillStyle = v === 'again' ? '#9c1440' : dark ? '#4a2204' : '#fff6df';
    g.fillText(word(v), 0, -R * 0.79);
    // A small fan points from the number to the hub.
    g.fillStyle = v === 'again' ? '#9c1440' : dark ? '#7a430c' : 'rgba(255,224,150,.85)';
    g.beginPath(); g.moveTo(0, -R * 0.42); g.lineTo(R * 0.022, -R * 0.62); g.arc(0, -R * 0.62, R * 0.022, 0, Math.PI, true); g.closePath(); g.fill();
    g.restore();
  });
  g.strokeStyle = '#f0c56a'; g.lineWidth = R * 0.012;
  for (let i = 0; i < N; i++) { const a = (i + 0.5) * SEG; g.beginPath(); g.moveTo(Math.cos(a) * R * 0.33, Math.sin(a) * R * 0.33); g.lineTo(Math.cos(a) * R, Math.sin(a) * R); g.stroke(); }
  // The hub: a sunburst that shows how fast it turns.
  g.fillStyle = gold(g, -R * 0.36, -R * 0.36, R * 0.36, R * 0.36); g.beginPath(); g.arc(0, 0, R * 0.36, 0, 7); g.fill();
  g.fillStyle = '#4d0f26'; g.beginPath(); g.arc(0, 0, R * 0.335, 0, 7); g.fill();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.fillStyle = i % 3 ? '#b57a2a' : '#ffe19a';
    g.beginPath(); g.moveTo(Math.cos(a - 0.17) * R * 0.1, Math.sin(a - 0.17) * R * 0.1); g.lineTo(Math.cos(a) * R * (i % 3 ? 0.27 : 0.325), Math.sin(a) * R * (i % 3 ? 0.27 : 0.325)); g.lineTo(Math.cos(a + 0.17) * R * 0.1, Math.sin(a + 0.17) * R * 0.1); g.closePath(); g.fill();
  }
  g.restore();
}

/** The same picture smeared along the way it turns. */
function smear(sharp: HTMLCanvasElement) {
  const [c, g] = canvas(SIZE / 2, SIZE / 2), h = SIZE / 4, steps = 22;
  g.translate(h, h);
  for (let i = 0; i < steps; i++) { g.save(); g.rotate((i / steps - 0.5) * SEG * 1.5); g.globalAlpha = 1 / (i + 1); g.drawImage(sharp, -h, -h, h * 2, h * 2); g.restore(); }
  return c;
}

const toTexture = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

export class BigWheel extends THREE.Group {
  readonly face: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  /** How far it has turned, clockwise, in radians. */
  turn = 0;
  private readonly disc = new THREE.Group();
  private readonly soft: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private readonly arrow = new THREE.Group();
  private readonly shade: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly beam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private bend = 0;
  private lastTick = 0;

  /** `r`: radius of the disc; `up`: where the pointer hangs, above the middle. */
  constructor(r: number, up: number, scope: Scope) {
    super();
    const [c, g] = canvas(SIZE, SIZE);
    draw(g);
    const flat = (map: THREE.Texture | null, o: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ map, toneMapped: false, ...o });
    this.face = new THREE.Mesh(new THREE.CircleGeometry(r, 72), flat(toTexture(c)));
    this.soft = new THREE.Mesh(new THREE.CircleGeometry(r, 72), flat(toTexture(smear(c)), { transparent: true, opacity: 0, depthWrite: false }));
    this.soft.position.z = 0.004;
    // Darkens everything but one sector, and lights that one.
    this.shade = new THREE.Mesh(new THREE.CircleGeometry(r, 64, Math.PI / 2 + SEG / 2, Math.PI * 2 - SEG), flat(null, { color: '#050420', transparent: true, opacity: 0, depthWrite: false }));
    this.beam = new THREE.Mesh(new THREE.CircleGeometry(r, 6, Math.PI / 2 - SEG / 2, SEG), flat(null, { color: '#ffd98a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.shade.position.z = this.beam.position.z = 0.008;
    this.shade.visible = this.beam.visible = false;
    this.disc.add(this.face, this.soft, this.shade, this.beam);

    const pegs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 14, 10), goldMetal(), N), m = new THREE.Matrix4();
    for (let i = 0; i < N; i++) { const a = (i + 0.5) * SEG; pegs.setMatrixAt(i, m.makeTranslation(Math.sin(a) * r * 0.955, Math.cos(a) * r * 0.955, 0.03)); }
    pegs.frustumCulled = false;
    this.disc.add(pegs);

    // Light from the upper left and the shadow of the ring: these do not turn.
    const gloss = new THREE.Mesh(new THREE.CircleGeometry(r * 1.01, 64), flat(paint(256, 256, (p, w) => {
      const a = p.createLinearGradient(w * 0.1, 0, w * 0.75, w); a.addColorStop(0, 'rgba(255,255,255,.26)'); a.addColorStop(0.42, 'rgba(255,255,255,0)'); a.addColorStop(1, 'rgba(4,2,24,.3)');
      p.fillStyle = a; p.fillRect(0, 0, w, w);
      const s = p.createRadialGradient(w * 0.5, w * 0.525, w * 0.4, w / 2, w * 0.525, w * 0.53); s.addColorStop(0, 'rgba(4,2,24,0)'); s.addColorStop(1, 'rgba(4,2,24,.72)');
      p.fillStyle = s; p.fillRect(0, 0, w, w);
    }), { transparent: true, depthWrite: false }));
    gloss.position.z = 0.012;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r * 0.13, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), goldMetal());
    dome.rotation.x = Math.PI / 2; dome.scale.y = 0.6; dome.position.z = 0.01;
    this.add(this.disc, gloss, dome);

    // The pointer: a gold drop with a ruby, its tip between the pegs.
    const len = up - r * 0.9, s = new THREE.Shape();
    s.moveTo(0, -len); s.lineTo(0.1, -0.1); s.absarc(0, 0, 0.142, -0.75, Math.PI + 0.75, false); s.lineTo(0, -len);
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.024, bevelSegments: 3, curveSegments: 20 }), goldMetal());
    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.084, 28, 18), new THREE.MeshStandardMaterial({ color: '#c0122f', roughness: 0.12, metalness: 0.1, emissive: '#7d0418', emissiveIntensity: 0.6 }));
    gem.scale.z = 0.5; gem.position.z = 0.06;
    const seat = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.014, 10, 32), darkGold());
    seat.position.z = 0.062;
    this.arrow.add(body, gem, seat);
    this.arrow.position.set(0, up, 0.1);
    this.add(this.arrow);

    scope.frame(dt => {
      if (this.bend < 0.001 && this.bend > -0.001) return;
      this.bend *= Math.exp(-dt / 55);
      this.arrow.rotation.z = this.bend;
    });
  }

  /** Stands still at a place, as if it had stopped there. */
  rest(a: number) { this.turn = a; this.disc.rotation.z = -a; this.soft.material.opacity = 0; }

  /** The sector under the pointer. */
  get at() { return (((Math.round(-this.turn / SEG) % N) + N) % N); }

  /** Turns to a place; the pegs that pass click and bend the pointer. */
  turnTo(a: number, dt = 16) {
    const was = this.turn, dir = Math.sign(a - was) || 1, passed = Math.abs(Math.floor(a / SEG + 0.5) - Math.floor(was / SEG + 0.5)), speed = (Math.abs(a - was) / dt) * 1000;
    this.turn = a;
    this.disc.rotation.z = -a;
    this.soft.material.opacity = Math.max(0, Math.min(1, (speed - 4) / 5));
    // How far the last peg has gone past the tip, in sectors.
    const past = ((((a * dir) / SEG + 0.5) % 1) + 1) % 1, most = 0.2;
    if (speed > 5) this.bend = dir * most * (0.72 + 0.28 * Math.sin(a * 40));
    else if (past < 0.36) this.bend = dir * most * (past / 0.36);
    this.arrow.rotation.z = this.bend;
    const now = performance.now();
    if (passed && now - this.lastTick > 42) { this.lastTick = now; sfx('tick', { vol: 0.34 + 0.2 * Math.min(1, 6 / (speed + 1)), rate: 0.92 + Math.min(0.3, speed / 40) }); }
  }

  /** Turns until this sector stands under the pointer. `aside` moves the stop away from the middle of it (-.5 to .5). */
  async spin(scope: Scope, sector: number, o: { dir?: number; ms?: number; aside?: number; pushed?: boolean; near?: () => void } = {}) {
    const { dir = 1, ms = 6200, aside = 0, pushed = false, near } = o;
    this.light(false);
    if (!pushed) { const from = this.turn; await scope.tween(420, k => this.turnTo(from - dir * 0.16 * k, 420 / 26), easeInOut); }
    const from = this.turn, goal = -sector * SEG + aside * SEG, full = Math.PI * 2;
    let way = (((goal - from) * dir) % full + full) % full;
    way += full * Math.max(3, Math.round(ms / 1450));
    let last = 0, told = false;
    await scope.tween(ms, k => {
      const dt = Math.max(4, (k - last) * ms);
      last = k;
      this.turnTo(from + dir * way * (1 - (1 - k) ** 2.6), dt);
      if (!told && k > 0.6) { told = true; near?.(); }
    }, linear);
    this.soft.material.opacity = 0;
  }

  /** Lights the sector under the pointer. */
  light(on: boolean, power = 1) {
    this.shade.visible = this.beam.visible = on;
    const z = -this.at * SEG;
    this.shade.rotation.z = this.beam.rotation.z = z;
    this.shade.material.opacity = 0.5 * power;
    this.beam.material.opacity = 0.32 * power;
  }
}

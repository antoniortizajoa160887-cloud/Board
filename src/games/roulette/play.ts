/** The roulette table: bets on numbers and on the lines between them, and a real rolling ball. */
import * as THREE from 'three';
import { signal } from '@preact/signals';
import { all } from '../../engine/assets';
import { sfx } from '../../engine/audio';
import { easeBounce } from '../../engine/clock';
import { Bets } from '../../kit/bets';
import { Casino } from '../../kit/casino';
import { Host } from '../../kit/host';
import { FONT, paint, rounded } from '../../kit/paint';
import { goldMetal, type P2 } from '../../kit/shapes';
import { deeper, feltOf, printEdge, Table, type Print } from '../../kit/table';
import { tr } from '../../lang';
import { randInt } from '../../rules/rng';
import { colorOf, covers, parseKey, ratio, wins } from '../../rules/roulette';
import { pref, setPref } from '../../state/save';
import type { Ctx } from '../registry';
import { betAt, cellOf, COLUMN, EVENS, SIDE, spotOf, X0, X1, Z0, Z1, ZERO } from './layout';
import { paintOf, RouletteWheel } from './wheel';

const WHEEL_Z = -4.42;
const colorWord = (n: number) => ({ red: tr('Red', 'Rojo'), black: tr('Black', 'Negro'), green: tr('Green', 'Verde') })[colorOf(n)];

/** What a bet is called. */
export function betName(key: string): string {
  const b = parseKey(key);
  switch (b.kind) {
    case 'number': return String(b.n);
    case 'numbers': return b.nums.length === 6 ? `${b.nums[0]} – ${b.nums[5]}` : b.nums.join(' · ');
    case 'dozen': return `${b.d * 12 + 1} – ${b.d * 12 + 12}`;
    case 'column': return tr(`Column of ${b.c + 1}`, `Columna del ${b.c + 1}`);
    case 'low': return '1 – 18';
    case 'high': return '19 – 36';
    case 'red': return tr('Red', 'Rojo');
    case 'black': return tr('Black', 'Negro');
    case 'odd': return tr('Odd', 'Impar');
    case 'even': return tr('Even', 'Par');
  }
}

export class Roulette extends Casino {
  /** The bet under the finger. */
  readonly aim = signal<string | null>(null);
  /** The last numbers, newest first. */
  readonly history = signal<number[]>(pref<number[]>('roulette.last', []));
  /** How many numbers came since the table was opened. */
  spins = 0;
  /** The number the ball just found. */
  readonly result = signal<{ n: number; text: string; gain: number } | null>(null);
  private wheel!: RouletteWheel;
  private table!: Table;
  private readonly hand = { x: 0, z: 3.9 };
  private readonly house = { x: 0, z: -3.1 };
  private wide = false;
  private away = false;
  private readonly glows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glowPaint(), 40);
  private readonly marker = new THREE.Group();

  constructor(ctx: Ctx) { super(ctx, 'roulette'); }

  async open() {
    const { ctx } = this, { root, scope, stage } = ctx;
    await all([Host.seat(ctx, 'ollie').then(h => { this.host = h; }), document.fonts.load('700 40px Jost'), document.fonts.load('40px Limelight')], ctx.loading);
    this.wide = this.isWide();
    this.table = new Table({ shape: outline(), felt: deeper(feltOf('cards'), 0.62), detail: 236, print: (g, at) => this.print(g, at) });
    this.wheel = new RouletteWheel();
    this.wheel.position.z = WHEEL_Z;
    this.glows.count = 0;
    this.glows.position.y = 0.006;
    this.glows.frustumCulled = false;
    this.makeMarker();
    root.add(this.table, this.wheel, this.glows, this.marker);
    this.bets = new Bets(ctx, { spot: spotOf, hand: this.hand, house: this.house, most: id => ('ni'.includes(id[0]) ? 5000 : 25_000), scale: 0.72, high: 8, labels: false });
    this.live(() => this.table.reprint());
    this.arrange();
    scope.onEnd(stage.onResize(() => { const w = this.isWide(); if (w !== this.wide) { this.wide = w; this.table.reprint(); this.arrange(); } }));
    ctx.input.raw(scope, {
      down: t => this.point(t.x, t.y, 0.062),
      move: t => this.point(t.x, t.y, 0.092),
      up: () => { const k = this.aim.peek(); if (k && this.phase.peek() === 'bet') this.put(k); scope.run(async () => { await scope.wait(260); if (this.aim.peek() === k) this.show(null); }); },
      hover: at => { if (at) this.point(at.x, at.y, 0.075); else this.show(null); },
    });
    this.host.play('wave');
    this.host.speak(tr('Place your bets!', '¡Hagan sus apuestas!'), 'bets', 2200);
    this.phase.value = 'bet';
  }

  // ---- views ------------------------------------------------------------------------------------

  private isWide() { const s = this.ctx.stage.safe; return s.w > s.h * 1.15; }

  /** On phones the cloth runs away from the player; on wide screens the table lies across the picture. */
  private arrange() {
    if (this.wide) {
      this.host.sit({ x: 2.86, z: -1.9, turn: -90, bubble: [1.05, 0.86] });
      Object.assign(this.hand, { x: -3.1, z: 0 });
      Object.assign(this.house, { x: 2.3, z: -1.2 });
    } else {
      this.host.sit({ x: 0, z: WHEEL_Z - 2.62 });
      Object.assign(this.hand, { x: 0, z: 3.9 });
      Object.assign(this.house, { x: 0, z: -3.1 });
    }
    this.look(0);
  }

  private look(ms: number, at: 'cloth' | 'wheel' | 'ball' = this.away ? 'wheel' : 'cloth') {
    const { stage } = this.ctx, z = WHEEL_Z, ring = (r: number, y = 0.2): [number, number, number][] => [[-r, y, z], [r, y, z], [0, y, z - r], [0, y, z + r]];
    this.away = at !== 'cloth';
    if (this.wide) {
      stage.shadowBox(at === 'cloth' ? 4.9 : 2.2, 0, at === 'cloth' ? -1.5 : z);
      stage.view(at === 'cloth'
        ? { yaw: -90, pitch: 61, fov: 30, see: [[-1.86, 0, -5.9], [-1.86, 0, 3.2], [1.9, 0, 3.2], [2.8, 1.02, -1.9]], pad: 0.012 }
        : { yaw: -90, pitch: at === 'ball' ? 63 : 52, fov: 30, see: at === 'ball' ? ring(1.5, 0.1) : [...ring(1.62), [2.8, 1.05, -2.6]], align: at === 'ball' ? -0.5 : 0, pad: 0.02 }, ms);
      return;
    }
    stage.shadowBox(at === 'cloth' ? 3.1 : 2.3, 0, at === 'cloth' ? 0.2 : z);
    stage.view(at === 'cloth'
      ? { pitch: 80, fov: 30, see: [[X0 - SIDE * 2 - 0.05, 0, Z0 - ZERO], [X1 + 0.05, 0, Z0 - ZERO], [X0 - SIDE * 2 - 0.05, 0, Z1 + COLUMN], [X1 + 0.05, 0, Z1 + COLUMN]], align: 0.2, pad: 0.012 }
      : at === 'ball' ? { pitch: 72, fov: 32, see: ring(1.3, 0.1), align: -0.92, pad: 0.02 }
        : { pitch: 46, fov: 34, see: [...ring(1.56), [0, 1.02, z - 2.62]], align: 0.1, pad: 0.02 }, ms);
  }

  // ---- the cloth --------------------------------------------------------------------------------

  private print(g: CanvasRenderingContext2D, at: Print) {
    const { s, felt } = at, line = 0.013 * s;
    printEdge(g, at, outline(), 0.1);
    /** Words stand upright for the player: along the table on phones, across it on wide screens. */
    const word = (t: string, x: number, z: number, size: number, font = FONT, weight = '650 ') => {
      g.save(); g.translate(at.x(x), at.y(z)); if (this.wide) g.rotate(Math.PI / 2);
      g.font = `${weight}${size * s}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff6df'; g.fillText(t, 0, size * s * 0.05); g.restore();
    };
    const rect = (key: string, fill?: string) => {
      const c = cellOf(key)!, x = at.x(c.x - c.w / 2), y = at.y(c.z - c.d / 2);
      if (fill) { g.fillStyle = fill; g.fillRect(x, y, c.w * s, c.d * s); }
      g.strokeStyle = felt.line; g.lineWidth = line; g.strokeRect(x, y, c.w * s, c.d * s);
      return c;
    };
    // The zero is rounded towards the wheel.
    g.beginPath();
    g.moveTo(at.x(X0), at.y(Z0)); g.lineTo(at.x(X0), at.y(Z0 - 0.16)); g.quadraticCurveTo(at.x(X0 + 0.12), at.y(Z0 - ZERO), at.x(X0 + 0.7), at.y(Z0 - ZERO));
    g.lineTo(at.x(X1 - 0.7), at.y(Z0 - ZERO)); g.quadraticCurveTo(at.x(X1 - 0.12), at.y(Z0 - ZERO), at.x(X1), at.y(Z0 - 0.16)); g.lineTo(at.x(X1), at.y(Z0)); g.closePath();
    g.fillStyle = paintOf(0); g.fill(); g.strokeStyle = felt.line; g.lineWidth = line; g.stroke();
    word('0', (X0 + X1) / 2, Z0 - ZERO / 2 + 0.01, 0.28);
    for (let n = 1; n <= 36; n++) { const c = rect(`n${n}`, paintOf(n)); word(String(n), c.x, c.z, 0.255); }
    for (let i = 0; i < 3; i++) {
      const d = rect(`d${i}`), c = rect(`c${i}`);
      word(`${i * 12 + 1}–${i * 12 + 12}`, d.x, d.z, 0.155);
      word('2 : 1', c.x, c.z, 0.165);
    }
    for (const k of EVENS) {
      const c = rect(k);
      if (k === 'red' || k === 'black') {
        g.beginPath(); g.moveTo(at.x(c.x), at.y(c.z - 0.3)); g.lineTo(at.x(c.x + 0.19), at.y(c.z)); g.lineTo(at.x(c.x), at.y(c.z + 0.3)); g.lineTo(at.x(c.x - 0.19), at.y(c.z)); g.closePath();
        g.fillStyle = paintOf(k === 'red' ? 1 : 2); g.fill(); g.lineWidth = line; g.strokeStyle = felt.line; g.stroke();
      } else word(k === 'low' ? '1–18' : k === 'high' ? '19–36' : k === 'even' ? tr('Even', 'Par') : tr('Odd', 'Impar'), c.x, c.z, 0.155);
    }
  }

  // ---- betting ----------------------------------------------------------------------------------

  private point(x: number, y: number, band: number) {
    if (this.phase.peek() !== 'bet') return;
    const p = this.ctx.stage.onPlane(x, y);
    this.show(p ? betAt(p.x, p.z, band) : null);
  }

  /** Lights up a bet and the numbers it covers. */
  private show(key: string | null) {
    if (key === this.aim.peek() && key !== null) return;
    this.aim.value = key;
    this.light(key ? [...new Set([key, ...covers(parseKey(key)).map(n => `n${n}`)])] : []);
  }
  private light(keys: string[]) {
    const m = new THREE.Matrix4();
    let i = 0;
    for (const k of keys) {
      const c = cellOf(k);
      if (c) this.glows.setMatrixAt(i++, m.makeScale(c.w - 0.03, 1, c.d - 0.03).setPosition(c.x, 0, c.z));
    }
    this.glows.count = i;
    this.glows.instanceMatrix.needsUpdate = true;
    this.ctx.stage.dirty();
  }

  // ---- the round --------------------------------------------------------------------------------

  protected async round() {
    const { scope, stage, fx } = this.ctx, n = randInt(this.rng, 37);
    this.show(null);
    this.result.value = null;
    this.marker.visible = false;
    this.host.speak(tr('No more bets!', '¡No va más!'), 'nomore', 1500);
    this.host.look(0, WHEEL_Z);
    sfx('whoosh', { vol: 0.5 });
    this.look(950, 'wheel');
    void this.wheel.nudge(scope).catch(() => {});
    await scope.wait(620);
    this.host.point(this.wide ? 1 : 0, WHEEL_Z - (this.wide ? 0 : 1), 600);
    await this.wheel.spin(scope, n, () => this.look(1100, 'ball'));

    const t = this.tally((id, amount) => { const b = parseKey(id); return wins(b, n) ? amount * ratio(b) : null; });
    const words = n === 0 ? [colorWord(n)] : [colorWord(n), n % 2 ? tr('Odd', 'Impar') : tr('Even', 'Par')];
    this.result.value = { n, text: words.join(' · '), gain: t.paid };
    this.spins++;
    this.history.value = [n, ...this.history.peek()].slice(0, 12);
    setPref('roulette.last', this.history.peek());
    const best = Math.max(0, ...t.wins.map(([id]) => ratio(parseKey(id))));
    if (best >= 11) { sfx('bigwin'); fx.confetti(90); this.host.play('victory'); this.host.speak(tr('What a hit!', '¡Qué acierto!'), 'bigwin'); } else if (t.net > 0) { sfx('win'); this.host.play('cheer'); this.host.speak(tr('Well done!', '¡Muy bien!'), 'win'); } else if (t.paid > 0) sfx('push'); else { sfx('lose'); this.host.speak(tr('Next time!', '¡La próxima!'), 'lose'); }
    if (best === 35) this.ctx.feat('straightup');
    await scope.wait(1500);
    this.look(760, 'cloth');
    await scope.wait(240);
    this.result.value = null;
    await scope.wait(380);

    // The marker drops on the number, the house sweeps the losers and pays the winners.
    const c = cellOf(`n${n}`)!, lies = this.bets.stack(`n${n}`)?.height ?? 0;
    this.light([`n${n}`]);
    this.marker.visible = true;
    this.marker.position.set(c.x, 0, c.z);
    await scope.tween(420, k => { this.marker.position.y = lies + (1 - k) * 1.1; }, easeBounce);
    sfx('stamp', { vol: 0.5 });
    if (t.wins.length) fx.sparks(stage.project(new THREE.Vector3(c.x, 0.1, c.z)), '#ffe6a3', 16);
    await t.run();
    this.light([]);
    this.host.relax();
    this.ctx.played({ won: t.net > 0, gain: Math.max(0, t.net) });
  }

  /** A little glass tower with a gold foot. */
  private makeMarker() {
    const turn = (pts: [number, number][], m: THREE.Material) => { const x = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 28), m); x.castShadow = true; return x; };
    const glass = new THREE.MeshStandardMaterial({ color: '#bfeaff', roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.55, emissive: '#5fb7ff', emissiveIntensity: 0.25 });
    this.marker.add(
      turn([[0.085, 0], [0.088, 0.02], [0.062, 0.035]], goldMetal()),
      turn([[0.062, 0.03], [0.05, 0.07], [0.04, 0.16], [0.052, 0.21], [0.052, 0.25]], glass),
      turn([[0.056, 0.24], [0.06, 0.262], [0.03, 0.285], [0.026, 0.31], [0, 0.32]], goldMetal()),
    );
    this.marker.scale.setScalar(1.55);
    this.marker.visible = false;
  }
}

/** Light on a cell: a bright frame that fades towards the middle. */
function glowPaint() {
  const map = paint(256, 160, (g, w, h) => {
    rounded(g, 4, 4, w - 8, h - 8, 14);
    g.fillStyle = 'rgba(255,214,110,.34)'; g.fill();
    g.save(); g.clip();
    g.shadowColor = '#ffd257'; g.shadowBlur = 46; g.strokeStyle = '#ffe9a8'; g.lineWidth = 12;
    rounded(g, 4, 4, w - 8, h - 8, 14); g.stroke(); g.stroke();
    g.restore();
  });
  return new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
}

/** Round behind the wheel, straight along the numbers. */
function outline(): P2[] {
  const out: P2[] = [], R = 1.94, end = 3.36, r = 0.34;
  for (let i = 0; i <= 44; i++) { const a = -(i / 44) * Math.PI; out.push([Math.cos(a) * R, WHEEL_Z + Math.sin(a) * R]); }
  for (let i = 0; i <= 8; i++) { const a = Math.PI - (i / 8) * (Math.PI / 2); out.push([-R + r + Math.cos(a) * r, end - r + Math.sin(a) * r]); }
  for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 - (i / 8) * (Math.PI / 2); out.push([R - r + Math.cos(a) * r, end - r + Math.sin(a) * r]); }
  return out;
}

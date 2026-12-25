/** Coral Cascade: symbols that fall like stones into water, burst into bubbles and let more fall in. */
import { signal } from '@preact/signals';
import * as THREE from 'three';
import { picture as load } from '../../engine/assets';
import { sfx } from '../../engine/audio';
import { announce } from '../../kit/voice';
import { linear } from '../../engine/clock';
import type { Label } from '../../engine/labels';
import { backdropOf, glassOver } from '../../kit/cabinet';
import { Machine } from '../../kit/machine';
import { DISPLAY } from '../../kit/paint';
import { glowDot, Sheet, Sprites, type Sprite } from '../../kit/sprites';
import { num, tr } from '../../lang';
import { COLS, HIGH, ORBS, REEF_STEP, SEA, spinReef, type Cell, type Reef, type ReefSpin, type Sea } from '../../rules/cascade';
import { pref, profile, setPref } from '../../state/save';
import type { Ctx } from '../registry';

export const picture = (s: Sea) => `reels/reef/${s}.webp`;
const nameOf = (c: Cell) => (c.sea === 'orb' ? `orb${c.times}` : c.sea);

/** Falling with a small bounce at the end. */
const fall = (k: number) => (k >= 1 ? 1 : k < 0.66 ? (k / 0.66) ** 2 : 1 - 0.075 * Math.sin(((k - 0.66) / 0.34) * Math.PI));

interface Falling { s: Sprite; from: number; to: number; wait: number; ms: number; col: number }

export class ReefGame extends Machine {
  /** The free spins that run now: how many are left and what the orbs add up to. */
  readonly free = signal<{ left: number; kept: number; won: number } | null>(null);
  private readonly inside = new THREE.Group();
  private sheet!: Sheet;
  private halos!: Sprites;
  private stones!: Sprites;
  private water!: Sprites;
  private wall!: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private board!: Label;
  private tag!: Label;
  /** The stones that lie in the window now, by the id of their cell. */
  private lying = new Map<number, { s: Sprite; c: number; r: number }>();
  private cw = 0;
  private ch = 0;
  private time = 0;

  constructor(ctx: Ctx) { super(ctx, 'reef', [1, 2, 5, 10, 25, 50, 100].map(n => n * REEF_STEP), 40, 'coral'); }

  async open() {
    const { ctx } = this;
    let glow!: Sheet, back!: THREE.Texture;
    const pictures = Object.fromEntries(SEA.filter(s => s !== 'orb').map(s => [s, picture(s)]));
    const orbs = load(picture('orb')).then(im => Object.fromEntries(ORBS.map(([n]) => [`orb${n}`, (g: CanvasRenderingContext2D, size: number) => {
      g.drawImage(im, 0, 0, size, size);
      g.font = `${size * (n > 9 ? 0.4 : 0.48)}px ${DISPLAY}`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineJoin = 'round'; g.lineWidth = size * 0.09; g.strokeStyle = 'rgba(58, 16, 84, .92)';
      g.strokeText(`×${n}`, size / 2, size * 0.53);
      g.fillStyle = '#fff3c4';
      g.fillText(`×${n}`, size / 2, size * 0.53);
    }])));
    await this.stand('reef', ['nights', 'classic'], [
      orbs.then(o => Sheet.make({ ...pictures, ...o }, 224)).then(s => { this.sheet = s; }),
      Sheet.make({ gold: glowDot('255,220,130'), sea: glowDot('130,255,240'), bubble: bubble }, 128, 0).then(s => { glow = s; }),
      backdropOf('rooms/reef.webp', 540, 640, [0.5, 0.55]).then(t => { back = t; }),
    ]);
    const w = this.cabinet.window;
    this.cw = (w.w * 0.985) / COLS; this.ch = (w.h * 0.985) / HIGH;
    this.wall = new THREE.Mesh(new THREE.PlaneGeometry(w.w * 1.03, w.h * 1.03), new THREE.MeshBasicMaterial({ map: back, color: '#5f7fa8', toneMapped: false }));
    this.water = new Sprites(glow, 40); this.halos = new Sprites(glow, 40, true); this.stones = new Sprites(this.sheet, 80);
    this.wall.position.z = -0.02;
    this.water.position.z = -0.01; this.halos.position.z = 0.01; this.stones.position.z = 0.02;
    const glass = glassOver(w.w * 1.03, w.h * 1.03);
    glass.position.z = 0.04;
    this.halos.renderOrder = 1; this.stones.renderOrder = 2;
    this.inside.add(this.wall, this.water, this.halos, this.stones, glass);
    this.inside.position.set(w.x, w.y, -0.16);
    this.cabinet.add(this.inside);
    this.board = ctx.labels.add(ctx.scope, this.at(0, w.h / 2 + 0.17, 0.06), 'plaque');
    this.tag = ctx.labels.add(ctx.scope, new THREE.Vector3(), 'prize');
    ctx.input.tap(ctx.scope, this.wall, () => this.press(), { reach: 0 });
    for (let i = 0; i < 16; i++) this.water.put('bubble', (Math.random() - 0.5) * w.w, (Math.random() - 0.5) * w.h, 0.05 + Math.random() * 0.13, { alpha: 0.5 });
    ctx.scope.frame(dt => this.ripple(dt), true);
    const first = spinReef(this.rng, REEF_STEP).steps.at(-1)!.reef;
    first.forEach((col, c) => col.forEach((x, r) => this.lay(x, c, r)));
    this.words(() => this.plaque());
    this.friend?.play('wave');
    const [left, won, bet, kept] = pref<number[]>('reef.free', []);
    if (left > 0) { this.bet.value = bet; ctx.scope.run(async () => { await ctx.scope.wait(700); await this.dive(left, won, bet, kept); this.phase.value = 'bet'; }); }
    else this.phase.value = 'bet';
  }

  private x(c: number) { return (c - (COLS - 1) / 2) * this.cw; }
  private y(r: number) { return ((HIGH - 1) / 2 - r) * this.ch; }
  private lay(x: Cell, c: number, r: number, y = this.y(r)) {
    const s = this.stones.put(nameOf(x), this.x(c), y, Math.min(this.cw, this.ch) * (x.sea === 'orb' || x.sea === 'chest' ? 1.02 : 0.96));
    this.lying.set(x.id, { s, c, r });
    return s;
  }

  private plaque() {
    const f = this.free.peek();
    this.board.set(f ? `${tr('Free spins', 'Giros gratis')} ${f.left}${f.kept ? `   ×${f.kept}` : ''}` : '');
  }

  private ripple(dt: number) {
    this.time += dt / 1000;
    const top = this.cabinet.window.h / 2, half = this.cabinet.window.w / 2;
    this.water.list.forEach((b, i) => {
      b.y += (dt / 1000) * (0.12 + b.w * 1.6);
      b.x += Math.sin(this.time * 1.6 + i * 2.1) * dt * 0.00006;
      if (b.y > top) { b.y = -top - 0.1; b.x = (Math.random() - 0.5) * 2 * half; }
    });
    this.lying.forEach(l => { if (l.s.cell === 'chest' || l.s.cell.startsWith('orb')) l.s.turn = Math.sin(this.time * 2.2 + l.c + l.r) * 0.05; });
    this.halos.list.forEach((h, i) => { h.alpha = 0.5 + 0.2 * Math.sin(this.time * 7 + i); });
    this.ctx.stage.dirty();
  }

  protected async round(bet: number) {
    const r = spinReef(this.rng, bet);
    this.owe(r.pay);
    if (r.free) setPref('reef.free', [r.free, 0, bet, 0]);
    await this.play(r, 0, 0);
    await this.pay(r.pay, bet);
    if (r.free) await this.dive(r.free, 0, bet, 0);
  }

  /** Free spins: the orbs of every paying drop add up and multiply all that follow. */
  private async dive(left: number, won: number, bet: number, kept: number) {
    const { scope, fx } = this.ctx, day = this.wall.material.color.clone(), deep = new THREE.Color('#c48cf0');
    this.ctx.feat('free');
    this.auto.value = 0;
    this.phase.value = 'busy';
    this.free.value = { left, kept, won };
    this.plaque();
    this.note.value = tr(`${left} free spins! The pearls add up.`, `¡${left} giros gratis! Las perlas se suman.`);
    sfx('level');
    announce('o/free');
    fx.confetti(70);
    this.friend?.play('cheer');
    await scope.tween(1900, k => this.wall.material.color.lerpColors(day, deep, k));
    while (left > 0) {
      const r = spinReef(this.rng, bet, kept);
      left += r.free - 1;
      const own = r.base > 0 ? r.orbs.reduce((a, o) => a + o.times, 0) : 0;
      this.owe(won + r.pay);
      setPref('reef.free', [left, 0, bet, kept + own]);
      this.free.value = { left, kept, won };
      this.plaque();
      this.note.value = '';
      this.won.value = won;
      await this.play(r, kept, won);
      won += r.pay;
      kept += own;
      this.won.value = won;
      if (r.free) { sfx('level'); this.note.value = tr(`${r.free} more free spins!`, `¡${r.free} giros gratis más!`); await scope.wait(1300); }
      await scope.wait(r.pay ? 800 : 260);
    }
    setPref('reef.free', []);
    this.free.value = null;
    this.plaque();
    this.note.value = tr('The free spins won', 'Los giros gratis dieron') + ' ' + num(won);
    await this.pay(won, bet, won >= bet * 10 ? undefined : 0);
    this.note.value = '';
    await scope.tween(500, k => this.wall.material.color.lerpColors(deep, day, k));
  }

  /** Lets the old stones sink, drops the new ones and plays every burst. `before` is what the free spins won so far. */
  private async play(r: ReefSpin, kept: number, before: number) {
    const { scope, fx } = this.ctx, quick = profile.settings.fast ? 0.6 : 1, floor = this.y(HIGH - 1) - this.ch * 1.5;
    this.tag.set('');
    this.cabinet.lamps = 'spin';
    sfx('whoosh', { vol: 0.4, rate: 0.8 });
    const old = [...this.lying.values()];
    this.lying.clear();
    await this.sink(old.map(l => ({ s: l.s, from: l.s.y, to: floor - (HIGH - 1 - l.r) * 0.01, wait: l.c * 34 + (HIGH - 1 - l.r) * 26, ms: 250, col: -1 })));
    old.forEach(l => this.stones.drop(l.s));
    // Three chests before the last column make it come slowly.
    const chests = r.steps[0].reef.map(col => col.filter(x => x.sea === 'chest').length), early = chests.slice(0, 4).reduce((a, b) => a + b, 0);
    await this.pour(r.steps[0].reef, new Set(), quick, early >= 3 ? 900 : 0);
    let sum = 0;
    for (const [i, step] of r.steps.entries()) {
      if (!step.groups.length) break;
      await this.burst(step.reef, step.groups, i, sum, before);
      sum += step.groups.reduce((a, g) => a + g.pay, 0);
      const after = r.steps[i + 1].reef, kept_ = new Set([...this.lying.keys()]);
      await this.pour(after, kept_, quick);
    }
    if (r.chests.length >= 4) {
      this.shine(r.chests, 'gold');
      sfx('bell'); fx.stars(this.onScreen(0, 0), 14);
      await scope.wait(900);
      this.halos.empty();
    }
    if (r.base > 0 && r.times > 1) await this.multiply(r, kept, before);
    this.halos.empty();
    await scope.wait(120 * quick);
  }

  /** Moves everything that still has to fall, then lets new stones in from above. */
  private async pour(reef: Reef, stay: Set<number>, quick: number, tease = 0) {
    const list: Falling[] = [], top = this.y(0) + this.ch * 1.15;
    reef.forEach((col, c) => {
      const fresh = col.filter(x => !stay.has(x.id)).length;
      col.forEach((x, r) => {
        const to = this.y(r), was = this.lying.get(x.id);
        if (was) {
          was.r = r;
          if (Math.abs(was.s.y - to) > 0.01) list.push({ s: was.s, from: was.s.y, to, wait: c * 18, ms: 210 + (was.s.y - to) * 130, col: c });
        } else {
          const s = this.lay(x, c, r, top);
          list.push({ s, from: top, to, wait: (stay.size ? c * 18 + 60 : c * 62) * quick + (fresh - 1 - r) * 46 * quick + (c === COLS - 1 ? tease : 0), ms: (260 + (top - to) * 105) * (quick < 1 ? 0.8 : 1), col: c });
        }
      });
    });
    if (tease) { this.halos.put('gold', this.x(COLS - 1), 0, this.ch * 7, { w: this.cw * 2.1, alpha: 0.7 }); sfx('power', { vol: 0.5 }); }
    await this.sink(list);
    if (tease) this.halos.empty();
  }

  private sink(list: Falling[]) {
    const all = Math.max(1, ...list.map(f => f.wait + f.ms)), down = new Set<number>();
    return this.ctx.scope.tween(all, k => {
      for (const f of list) {
        const t = (k * all - f.wait) / f.ms;
        f.s.y = t <= 0 ? f.from : f.from + (f.to - f.from) * (f.col < 0 ? Math.min(1, t) ** 2 : fall(Math.min(1, t)));
        if (f.col >= 0 && t >= 0.66 && !down.has(f.col)) { down.add(f.col); sfx('plop', { vol: 0.34, rate: 0.85 + f.col * 0.07 }); }
      }
      this.ctx.stage.dirty();
    }, linear);
  }

  private shine(cells: [number, number][], cell: 'gold' | 'sea') { for (const [c, r] of cells) this.halos.put(cell, this.x(c), this.y(r), this.ch * 1.7, { alpha: 0.6 }); }

  /** The winners pulse, tell what they pay and burst into bubbles. */
  private async burst(reef: Reef, groups: ReefSpin['steps'][number]['groups'], round: number, sum: number, before: number) {
    const { scope, fx } = this.ctx, win = new Set<number>();
    groups.forEach(g => g.cells.forEach(([c, r]) => win.add(reef[c][r].id)));
    this.lying.forEach((l, id) => { l.s.light = win.has(id) ? 0.06 : -0.55; });
    groups.forEach(g => this.shine(g.cells, 'sea'));
    this.cabinet.lamps = 'win';
    sfx('gem', { rate: Math.min(1.6, 0.9 + round * 0.12) });
    const gain = groups.reduce((a, g) => a + g.pay, 0), stones = [...win].map(id => this.lying.get(id)!), size = stones[0].s.w;
    const mid = groups.flatMap(g => g.cells).reduce((a, [c, r]) => [a[0] + this.x(c), a[1] + this.y(r)], [0, 0]).map(v => v / win.size);
    await scope.tween(560, k => { for (const l of stones) { l.s.w = l.s.h = size * (1 + 0.13 * Math.sin(k * Math.PI * 2) ** 2); l.s.turn = Math.sin(k * Math.PI * 4) * 0.09; } });
    this.tag.to(this.at(Math.max(-0.75, Math.min(0.75, mid[0])), mid[1], 0.05));
    this.tag.set(`+${num(gain)}`);
    sfx('pop', { vol: 0.8, rate: 0.85 + round * 0.07 }); sfx('plop', { vol: 0.5, delay: 0.05 });
    stones.forEach((l, i) => { if (i % 2 === 0) fx.bubbles(this.onScreen(this.x(l.c), this.y(l.r)), 5); });
    this.halos.empty();
    await scope.tween(190, k => { for (const l of stones) { l.s.w = l.s.h = size * (1 + k * 0.5); l.s.alpha = 1 - k; } this.won.value = before + Math.round(sum + gain * k); });
    for (const id of win) { this.stones.drop(this.lying.get(id)!.s); this.lying.delete(id); }
    this.lying.forEach(l => { l.s.light = 0; });
    await scope.wait(170);
    this.tag.set('');
  }

  /** The pearls light up one by one, and the whole win grows by what they add up to. */
  private async multiply(r: ReefSpin, kept: number, before: number) {
    const { scope, fx } = this.ctx;
    let sum = this.free.peek() ? kept : 0;
    this.lying.forEach(l => { l.s.light = l.s.cell.startsWith('orb') ? 0.1 : -0.5; });
    const middle = this.at(0, 0, 0.06);
    if (sum) { this.tag.to(middle); this.tag.set(`×${sum}`); await scope.wait(380); }
    for (const [i, o] of r.orbs.entries()) {
      const [c, row] = o.at, at = this.onScreen(this.x(c), this.y(row));
      sum += o.times;
      this.shine([o.at], 'gold');
      sfx('gem', { rate: 1 + i * 0.12 }); fx.sparks(at, '#ffe08e', 14);
      this.tag.to(middle);
      this.tag.set(`×${sum}`);
      if (this.free.peek()) { this.free.value = { ...this.free.peek()!, kept: sum }; this.plaque(); }
      await scope.wait(440);
    }
    sfx('cash');
    await scope.tween(700, k => { this.won.value = before + Math.round(r.base * (1 + (r.times - 1) * k)); });
    await scope.wait(280);
    this.tag.set('');
    this.lying.forEach(l => { l.s.light = 0; });
  }
}

const bubble = (g: CanvasRenderingContext2D, s: number) => {
  const r = g.createRadialGradient(s * 0.42, s * 0.38, s * 0.05, s / 2, s / 2, s * 0.46);
  r.addColorStop(0, 'rgba(255,255,255,.5)'); r.addColorStop(0.3, 'rgba(180,240,255,.08)'); r.addColorStop(0.82, 'rgba(180,240,255,.16)'); r.addColorStop(1, 'rgba(220,250,255,.75)');
  g.fillStyle = r; g.beginPath(); g.arc(s / 2, s / 2, s * 0.46, 0, Math.PI * 2); g.fill();
};

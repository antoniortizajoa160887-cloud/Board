/** What belongs to a fort and a storm: gates that slide up, the wall inside the tower, rain and far lightning. */
import * as THREE from 'three';
import { picture } from '../../engine/assets';
import type { Stage } from '../../engine/stage';
import { clay, Forge } from '../../kit/forge';
import { ADD, type Lights } from '../../kit/lights';
import { canvas, paint } from '../../kit/paint';
import { Swarm } from '../../kit/swarm';
import { GATE, isBlock, type Grid } from '../../rules/tiles';
import { calm } from '../../platform';

/** Iron gates. They stand in the grid as tiles; when the rules take a tile away, that piece slides up. */
export class Gates extends Swarm {
  private readonly cells: { x: number; y: number; t: number }[] = [];
  constructor(grid: Grid) {
    super(new Forge().box(0.86, 1, 0.7, '#3a4568', 0, -0.5).box(0.12, 1, 0.84, '#c98f3e', -0.42, -0.5).box(0.12, 1, 0.84, '#c98f3e', 0.42, -0.5).box(0.9, 0.12, 0.8, '#232b48', 0, -0.06).ball(0.055, '#ffdf96', -0.42, 0.25, 0.42).ball(0.055, '#ffdf96', 0.42, 0.25, 0.42).ball(0.055, '#ffdf96', -0.42, -0.25, 0.42).ball(0.055, '#ffdf96', 0.42, -0.25, 0.42).ball(0.09, '#ff9b3a', 0, 0.22, 0.34, { sz: 0.5, glow: 0.7 }).build(), clay(), 60);
    this.castShadow = this.receiveShadow = true; for (let x = 0; x < grid.w; x++) for (let y = 0; y < grid.h; y++) if (grid.at(x, y) === GATE) this.cells.push({ x, y, t: -1 });
  }
  /** Shut again, for a new try. */
  shut() { for (const c of this.cells) c.t = -1; }
  tick(grid: Grid, dt: number, x0: number, x1: number, lights: Lights) {
    this.begin();
    for (const c of this.cells) {
      if (c.t < 0 && grid.at(c.x, c.y) !== GATE) c.t = 0; if (c.t >= 0) c.t += dt; if (c.x < x0 - 1 || c.x > x1 + 1 || c.t > 0.9) continue;
      const k = c.t < 0 ? 0 : c.t / 0.9, up = k * k * 6, shake = c.t >= 0 && c.t < 0.2 ? Math.sin(c.t * 90) * 0.04 : 0; this.put(0, c.x + 0.5 + shake, c.y + 0.5 + up, -0.3, { s: 1, sz: 1 - k * 0.6 }); if (c.t < 0) lights.dot(c.x + 0.5, c.y + 0.72, 0.3, 0.8, '#ff9b3a', 0.3);
    }
    this.done();
  }
}

/** The stone wall behind the floors of the tower, with windows out into the storm. Null when a mission has no inside. */
export async function backWall(grid: Grid, top: number, tint: string): Promise<{ mesh: THREE.Mesh; torches: [number, number][] } | null> {
  const y = Math.floor(top * 0.5); let x0 = 0; while (x0 < grid.w && !isBlock(grid.at(x0, y))) x0++; let x1 = grid.w - 1; while (x1 > x0 && isBlock(grid.at(x1, y))) x1--; if (x1 - x0 < 8) return null;
  const S = 1024, P = S / 8, stone = await picture('ground/fort.webp'), map = paint(S, S, g => {
    const pat = canvas(S, S); pat[1].drawImage(stone, 0, 0, S, S); g.drawImage(pat[0], 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = tint; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over';
    // A window with a round head, stone round it and two iron bars.
    const wx = 2.1 * P, wy = 2.2 * P, w = 1.9 * P, h = 3 * P, arch = (o: number) => { g.beginPath(); g.moveTo(wx - o, wy + h + o); g.lineTo(wx - o, wy + w / 2); g.arc(wx + w / 2, wy + w / 2, w / 2 + o, Math.PI, 0); g.lineTo(wx + w + o, wy + h + o); g.closePath(); };
    g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 34; arch(30); g.fillStyle = '#4a4f78'; g.fill(); g.shadowBlur = 0; g.strokeStyle = 'rgba(160,170,225,.5)'; g.lineWidth = 4; g.stroke(); arch(12); g.strokeStyle = 'rgba(10,12,30,.6)'; g.lineWidth = 9; g.stroke();
    for (let i = 0; i < 7; i++) { const a = Math.PI + (i / 6) * Math.PI; g.beginPath(); g.moveTo(wx + w / 2 + Math.cos(a) * w * 0.54, wy + w / 2 + Math.sin(a) * w * 0.54); g.lineTo(wx + w / 2 + Math.cos(a) * w * 0.72, wy + w / 2 + Math.sin(a) * w * 0.72); g.strokeStyle = 'rgba(12,14,34,.65)'; g.lineWidth = 5; g.stroke(); }
    g.globalCompositeOperation = 'destination-out'; arch(0); g.fillStyle = '#000'; g.fill(); g.globalCompositeOperation = 'source-over'; for (const k of [0.33, 0.67]) { g.fillStyle = '#20253f'; g.fillRect(wx + w * k - 7, wy - 4, 14, h + 8); g.fillStyle = 'rgba(150,165,220,.55)'; g.fillRect(wx + w * k - 7, wy - 4, 4, h + 8); } g.fillStyle = '#20253f'; g.fillRect(wx, wy + h * 0.55, w, 14);
    // A banner with an anchor, and the bracket for the torch.
    const bx = 5.55 * P, by = 1.4 * P, bw = 1.5 * P, bh = 3.3 * P; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 24; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + bw, by); g.lineTo(bx + bw, by + bh); g.lineTo(bx + bw / 2, by + bh - 0.5 * P); g.lineTo(bx, by + bh); g.closePath(); const cloth = g.createLinearGradient(bx, 0, bx + bw, 0); cloth.addColorStop(0, '#4d1230'); cloth.addColorStop(0.3, '#7d1f45'); cloth.addColorStop(0.55, '#5c1636'); cloth.addColorStop(0.8, '#83224a'); cloth.addColorStop(1, '#46102b'); g.fillStyle = cloth; g.fill(); g.shadowBlur = 0; g.strokeStyle = '#b07f3c'; g.lineWidth = 8; g.stroke();
    g.strokeStyle = g.fillStyle = '#c99648'; g.lineWidth = 12; g.lineCap = 'round'; const ax = bx + bw / 2, ay = by + 1.25 * P; g.beginPath(); g.arc(ax, ay - 48, 15, 0, Math.PI * 2); g.moveTo(ax, ay - 32); g.lineTo(ax, ay + 62); g.moveTo(ax - 30, ay - 10); g.lineTo(ax + 30, ay - 10); g.moveTo(ax - 52, ay + 22); g.arc(ax, ay + 12, 52, Math.PI * 0.94, Math.PI * 0.06, true); g.stroke();
    const tx = 0.75 * P, ty = 3.6 * P; g.lineWidth = 14; g.strokeStyle = '#1b2038'; g.beginPath(); g.moveTo(tx, ty + 100); g.lineTo(tx, ty); g.stroke(); g.fillStyle = '#8a5a2a'; g.fillRect(tx - 22, ty - 14, 44, 24); g.fillStyle = '#c98f3e'; g.fillRect(tx - 26, ty - 18, 52, 9);
    // Darker towards the floor of every storey.
    const low = g.createLinearGradient(0, 0, 0, S); low.addColorStop(0, 'rgba(6,8,26,.28)'); low.addColorStop(0.4, 'rgba(6,8,26,0)'); low.addColorStop(1, 'rgba(6,8,26,.34)'); g.globalCompositeOperation = 'source-atop'; g.fillStyle = low; g.fillRect(0, 0, S, S);
  }, { repeat: true });
  const y0 = 4, w = x1 - x0 + 2, h = Math.floor(top) - y0, geo = new THREE.PlaneGeometry(w, h).translate(x0 + w / 2 - 0.5, y0 + h / 2, -2.02); map.repeat.set(w / 8, h / 8); map.offset.set(0, 0);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.95 })); mesh.receiveShadow = true; const torches: [number, number][] = []; for (let i = 0; i * 8 < w; i++) for (let j = 0; j * 8 < h; j++) torches.push([x0 - 0.5 + i * 8 + 0.75, y0 + j * 8 + 8 - 3.45]);
  return { mesh, torches };
}

/** Rain in two layers and now and then a soft flash far away. With calmed motion there is neither. */
export class Weather extends THREE.Group {
  private readonly far: THREE.Mesh; private readonly near: THREE.Mesh; private readonly sky: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; private next = 5; private light = 0; private readonly still = calm(); private time = 0;
  /** Told when it flashes, so that the thunder can follow. */
  onFlash: () => void = () => {};
  constructor(private readonly rain: number) {
    super(); const drops = (n: number, long: number, wide: number) => paint(256, 512, g => { for (let i = 0; i < n; i++) { const x = Math.random() * 256, y = Math.random() * 512, l = long * (0.6 + Math.random() * 0.8); for (const o of [0, -512]) { const c = g.createLinearGradient(x, y + o, x - l * 0.16, y + o + l); c.addColorStop(0, 'rgba(190,215,255,0)'); c.addColorStop(1, `rgba(205,225,255,${0.35 + Math.random() * 0.5})`); g.strokeStyle = c; g.lineWidth = wide; g.beginPath(); g.moveTo(x, y + o); g.lineTo(x - l * 0.16, y + o + l); g.stroke(); } } }, { repeat: true });
    const layer = (map: THREE.Texture, k: number, z: number, tiles: number) => { map.repeat.set(60 / tiles, 60 / (tiles * 2)); const m = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: k, depthWrite: false, toneMapped: false, ...ADD })); m.position.z = z; m.renderOrder = z > 0 ? 7 : 1; m.userData.tiles = tiles; this.add(m); return m; };
    this.far = layer(drops(46, 70, 1.4), 0.34 * rain, -2.35, 9); this.near = layer(drops(13, 150, 2.4), 0.3 * rain, 2.2, 8); this.visible = rain > 0 && !this.still;
    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshBasicMaterial({ color: '#8f9cff', transparent: true, opacity: 0, depthWrite: false, toneMapped: false, ...ADD })); this.sky.position.z = -2.4; this.sky.renderOrder = 1; this.add(this.sky);
  }
  /** `inside` = there is a wall behind him: then it only rains outside. */
  tick(dt: number, stage: Stage, x: number, y: number, inside: boolean, rim: number) {
    if (!this.visible) return; const t = (this.time += dt); this.position.set(x, y, 0);
    for (const [m, v] of [[this.far, 13], [this.near, 21]] as const) { const o = (m.material as THREE.MeshBasicMaterial).map!, w = m.userData.tiles as number; o.offset.set(((x + t * v * 0.16) / w) % 1, ((y + t * v) / (w * 2)) % 1); }
    this.near.visible = !inside; this.next -= dt; if (this.next < 0) { this.next = 8 + Math.random() * 9; this.light = 1; this.onFlash(); }
    this.light = Math.max(0, this.light - dt * 1.7); const k = this.light * this.light * this.rain; this.sky.material.opacity = 0.3 * k; stage.rim.intensity = rim * (1 + k * 1.6);
  }
}

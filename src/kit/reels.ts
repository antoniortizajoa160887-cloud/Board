/**
 * The turning drums of a slot machine. One shader draws the whole window: every drum is a real strip
 * of symbols on a cylinder, with the blur of its speed, the shine of the glass and the frame's shadow.
 */
import * as THREE from 'three';
import { sfx } from '../engine/audio';
import { linear, type Scope } from '../engine/clock';
import type { Stage } from '../engine/stage';
import type { Sheet } from './sprites';

export interface ReelLook {
  /** The strip's paper: in the middle and towards the edges. */
  paper: string;
  shade: string;
  /** How much of a cell the symbol fills. */
  fill?: number;
}

/** Symbols per second at full speed. */
const SPEED = 25;
/** How far around its drum the window shows a strip: the sine of the angle at the edge. */
const BEND = 0.7;

const VERTEX = /* glsl */`varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const FRAGMENT = /* glsl */`
uniform sampler2D map, strip, mask;
uniform float pos[COUNT], vel[COUNT], len[COUNT];
uniform vec2 grid;
uniform float rows, bend, shape, fill;
uniform vec3 paper, shade, glowColor;
varying vec2 vAt;
vec4 symbol(int r, float p, float x, vec2 gx, vec2 gy) {
  float i = floor(p + .5), y = p + .5 - i;
  vec2 q = vec2(x, y) - .5;
  if (shape < 1.) q.y /= shape; else q.x *= shape;
  q = q / fill + .5;
  if (q.x < .01 || q.x > .99 || q.y < .01 || q.y > .99) return vec4(0.);
  float n = len[r], k = floor(texelFetch(strip, ivec2(int(mod(i + n * 8., n) + .5), r), 0).r * 255. + .5);
  vec2 c = vec2(mod(k, grid.x), floor(k / grid.x));
  return textureGrad(map, vec2(c.x + q.x, grid.y - c.y - q.y) / grid, gx, gy);
}
void main() {
  float x = vAt.x * float(COUNT); int r = int(min(floor(x), float(COUNT) - 1.));
  float fx = x - float(r), side = min(fx, 1. - fx);
  float v = (vAt.y * 2. - 1.) * bend, a = asin(clamp(v, -1., 1.)), cell = 2. * asin(bend) / rows, row = -a / cell;
  vec2 k = vec2(shape < 1. ? 1. : shape, shape < 1. ? 1. / shape : 1.) / fill / grid;
  vec2 gx = vec2(dFdx(x), -dFdx(row)) * k, gy = vec2(dFdy(x), -dFdy(row)) * k;
  float around = cos(a), rim = abs(fx * 2. - 1.);
  vec3 ground = mix(shade, paper, smoothstep(1.05, .1, rim) * smoothstep(.62, 1., around));
  float at = row + rows * .5, line = clamp(floor(at), 0., rows - 1.), in_ = at - line, near = clamp(line + (in_ < .5 ? -1. : 1.), 0., rows - 1.);
  vec4 m = texelFetch(mask, ivec2(r, int(line)), 0);
  float lit = mix(texelFetch(mask, ivec2(r, int(near)), 0).r, m.r, .5 + .5 * smoothstep(0., .22, min(in_, 1. - in_)));
  vec3 col = vec3(0.);
  float speed = vel[r];
  if (abs(speed) < .02) { vec4 s = symbol(r, pos[r] + row, fx, gx, gy); col = mix(ground, s.rgb, s.a * m.g); }
  else {
    for (int j = 0; j < 9; j++) { vec4 s = symbol(r, pos[r] + row + speed * (float(j) / 8. - .5), fx, gx, gy); col += mix(ground, s.rgb, s.a); }
    col /= 9.;
  }
  col *= lit * 2.;
  col += glowColor * m.b * smoothstep(.72, .05, length(vec2(fx, in_) - .5));
  // The drum turns away at the top and the bottom, and a lamp shines on it from above.
  col *= mix(.3, 1.04, smoothstep(.66, .97, around));
  col *= 1. - .3 * pow(rim, 5.);
  col += vec3(1., .96, .88) * .09 * exp(-pow((a - .36) / .1, 2.));
  // Gold rods between the drums.
  float gap = .021, d = fx < .5 ? fx : fx - 1.;
  if (side < gap && x > gap && x < float(COUNT) - gap) {
    float c = sqrt(max(0., 1. - pow(d / gap, 2.)));
    col = mix(vec3(.16, .07, .01), vec3(.95, .62, .2), pow(c, 1.6)) + vec3(1., .85, .5) * .6 * smoothstep(.5, .0, abs(d / gap + .3));
    col *= mix(.45, 1.1, smoothstep(.6, .97, around));
  } else col *= .55 + .45 * smoothstep(gap, gap + .05, side);
  // Shadow of the frame, and two faint streaks on the glass.
  col *= .35 + .65 * smoothstep(0., .1, 1. - vAt.y);
  col *= .6 + .4 * smoothstep(0., .05, vAt.y) * smoothstep(0., .02, min(vAt.x, 1. - vAt.x));
  float g = vAt.x + (vAt.y - .5) * .55;
  col += .035 * (smoothstep(.16, .165, g) - smoothstep(.29, .295, g) + smoothstep(.32, .325, g) - smoothstep(.35, .355, g));
  gl_FragColor = vec4(col, 1.);
  #include <colorspace_fragment>
}`;

const land = (k: number) => { const u = k - 1; return 1 + 2 * u ** 3 + u * u; };
const landSpeed = (k: number) => { const u = k - 1; return 6 * u * u + 2 * u; };

export class Reels extends THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  readonly count: number;
  private readonly speed: number[];
  private readonly mask: THREE.DataTexture;

  constructor(private readonly scope: Scope, private readonly stage: Stage, readonly sheet: Sheet, private readonly strips: string[][], readonly w: number, readonly h: number, readonly rows: number, look: ReelLook) {
    const count = strips.length, longest = Math.max(...strips.map(s => s.length));
    const data = new Uint8Array(longest * count);
    strips.forEach((s, r) => s.forEach((x, i) => { data[r * longest + i] = Math.max(0, sheet.index(x)); }));
    const strip = new THREE.DataTexture(data, longest, count, THREE.RedFormat);
    strip.unpackAlignment = 1;
    strip.needsUpdate = true;
    const mask = new THREE.DataTexture(new Uint8Array(count * rows * 4), count, rows);
    super(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
      defines: { COUNT: count },
      uniforms: {
        map: { value: sheet.texture }, strip: { value: strip }, mask: { value: mask },
        pos: { value: strips.map(() => 0) }, vel: { value: strips.map(() => 0) }, len: { value: strips.map(s => s.length) },
        grid: { value: new THREE.Vector2(sheet.cols, sheet.rows) }, rows: { value: rows }, bend: { value: BEND },
        shape: { value: (w / count) / (h / rows) * 0.96 }, fill: { value: look.fill ?? 0.98 },
        paper: { value: new THREE.Color(look.paper) }, shade: { value: new THREE.Color(look.shade) }, glowColor: { value: new THREE.Color('#ffce6a') },
      },
      vertexShader: VERTEX, fragmentShader: FRAGMENT,
    }));
    this.count = count;
    this.mask = mask;
    this.speed = strips.map(() => 0);
    this.look();
    scope.frame(dt => {
      let moving = false;
      this.speed.forEach((v, r) => {
        if (!v) return;
        moving = true;
        this.speed[r] = Math.min(SPEED, v + dt * 0.13);
        this.put(r, this.pos[r] - (v * dt) / 1000, -v / 60);
      });
      if (moving) stage.dirty();
    }, true);
  }

  private get pos(): number[] { return this.material.uniforms.pos.value; }
  private put(r: number, p: number, v: number) { const n = this.strips[r].length; this.pos[r] = ((p % n) + n) % n; this.material.uniforms.vel.value[r] = v; this.stage.dirty(); }

  /** The paper changes colour, for the free spins. */
  paper(paper: string, shade: string, ms = 500) {
    const u = this.material.uniforms, a = (u.paper.value as THREE.Color).clone(), b = (u.shade.value as THREE.Color).clone(), c = new THREE.Color(paper), d = new THREE.Color(shade);
    return this.scope.tween(ms, k => { u.paper.value.lerpColors(a, c, k); u.shade.value.lerpColors(b, d, k); this.stage.dirty(); });
  }

  show(stops: number[]) { stops.forEach((s, r) => this.put(r, s, 0)); }
  get turning() { return this.speed.some(v => v > 0); }

  /** Sets the drums going, with a short pull the other way first. */
  begin(which: boolean[] = this.speed.map(() => true)) {
    which.forEach((on, r) => {
      if (!on) return;
      const p = this.pos[r];
      this.scope.run(async () => {
        await this.scope.tween(130, k => this.put(r, p + 0.2 * k, 0), k => Math.sin((k * Math.PI) / 2), r * 45);
        this.speed[r] = 6;
      });
    });
  }

  /** Brings one drum to rest with symbol `stop` in the middle row. Done when it touches its place; the bounce goes on. */
  async land(r: number, stop: number, sound = 1) {
    await this.scope.until(() => this.speed[r] > 0);
    const n = this.strips[r].length, v = Math.max(16, this.speed[r]), part = (((this.pos[r] - stop) % 1) + 1) % 1, way = Math.floor(2.4 + part) + part;
    this.speed[r] = 0;
    const ms = (4 * way * 1000) / v;
    let touched = false;
    const rest = this.scope.tween(ms, k => {
      if (k >= 0.5 && !touched) { touched = true; sfx('reel', { rate: 0.94 + r * 0.035, vol: sound }); }
      this.put(r, stop + way * (1 - land(k)) + n, k > 0.45 ? 0 : (-landSpeed(k) * way * 1000) / ms / 60);
    }, linear);
    rest.catch(() => {});
    await this.scope.until(() => touched);
  }

  /** Where the middle of a cell is, seen from the middle of the window. */
  spot(r: number, row: number): { x: number; y: number } {
    const cell = (2 * Math.asin(BEND)) / this.rows;
    return { x: ((r + 0.5) / this.count - 0.5) * this.w, y: (Math.sin(((this.rows - 1) / 2 - row) * cell) / BEND) * (this.h / 2) };
  }
  /** Size of a symbol on the drum. */
  get size() { return Math.min(this.w / this.count, (this.h / this.rows) * 1.02) * 0.98; }

  /** How each cell looks: brightness (1 as painted), whether its symbol shows, and a glow behind it. */
  look(fn: (r: number, row: number) => { light?: number; hide?: boolean; glow?: number } = () => ({})) {
    const d = this.mask.image.data as Uint8Array;
    for (let r = 0; r < this.count; r++) for (let row = 0; row < this.rows; row++) {
      const c = fn(r, row), i = (row * this.count + r) * 4;
      d[i] = Math.round((c.light ?? 1) * 127.5); d[i + 1] = c.hide ? 0 : 255; d[i + 2] = Math.round((c.glow ?? 0) * 255); d[i + 3] = 255;
    }
    this.mask.needsUpdate = true;
    this.stage.dirty();
  }
}

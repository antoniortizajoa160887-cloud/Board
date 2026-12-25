/**
 * The one 3D picture behind every screen. It owns the renderer, the camera and the lights, draws only
 * when something changed, and keeps whatever a game asked to see inside the part of the screen that
 * is not covered by buttons.
 */
import * as THREE from 'three';
import { clock, easeInOut, onFrame, type Ease } from './clock';
import { Pace } from './pace';
import { roomLook, type RoomId, type RoomLook } from './rooms';

export interface Insets { top: number; right: number; bottom: number; left: number }

/** How to look at a scene: a direction, and the points that must be in view. */
export interface View {
  /** Degrees around the table: 0 looks from the player's side. */
  yaw?: number;
  /** Degrees above the horizon: 90 looks straight down. */
  pitch: number;
  /** Up and down opening of the lens over the free part of the screen, in degrees. */
  fov?: number;
  /** World points that must stay in view: [x, y, z]. */
  see: readonly (readonly [number, number, number])[];
  /** Where the picture sits when there is room to spare: -1 top, 0 middle, 1 bottom. */
  align?: number;
  /** Free space around the points, as a part of the screen. */
  pad?: number;
}

interface Pose { pos: THREE.Vector3; quat: THREE.Quaternion; fov: number }

const RAD = Math.PI / 180;
const NONE: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/** How sharp the picture is at each step, as a part of the best one. */
const SHARP = [1, 0.8, 0.64, 0.5];

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
  /** Everything of the current game goes in here. */
  world = new THREE.Group();
  readonly key = new THREE.DirectionalLight('#ffffff', 2);
  readonly rim = new THREE.DirectionalLight('#ffffff', 1);
  readonly fill = new THREE.HemisphereLight('#ffffff', '#101030', 0.5);
  /** Where the main lamp hangs, seen from the thing it lights. */
  readonly keyFrom = new THREE.Vector3(0, 9, 4);
  private readonly keyAt = { half: 4.5, x: 0, z: 0, y: 0 };
  width = 1;
  height = 1;
  look: RoomLook = roomLook('lagoon');
  private insets: Insets = NONE;
  private current: View | null = null;
  private readonly pose: Pose = { pos: new THREE.Vector3(0, 5, 8), quat: new THREE.Quaternion(), fov: 30 };
  private stopMove: (() => void) | null = null;
  private stale = true;
  private ratio = 1;
  private lite = false;
  /** Slow phones get a coarser picture instead of a jerky one. */
  readonly pace = new Pace(0, SHARP.length - 1);
  onPace: ((step: number) => void) | null = null;
  private readonly drawn = new Set<() => void>();
  private readonly resized = new Set<() => void>();
  private shakeLeft = 0;
  private shakeSize = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0, 0);
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const s = this.key.shadow;
    s.mapSize.set(1024, 1024);
    s.bias = -0.0006;
    s.normalBias = 0.012;
    s.radius = 3;
    this.key.castShadow = true;
    this.shadowBox(4.5);
    this.scene.add(this.key, this.key.target, this.rim, this.fill, this.world);
    this.room('lagoon');
  }

  // ---- size and quality -------------------------------------------------------------------------

  setLite(on: boolean) {
    this.lite = on;
    this.key.castShadow = !on;
    this.resize(this.width, this.height);
  }

  resize(w: number, h: number) {
    this.width = Math.max(1, w);
    this.height = Math.max(1, h);
    const best = Math.min(window.devicePixelRatio || 1, this.lite ? 1.25 : 2);
    this.ratio = Math.max(Math.min(best, 0.75), best * SHARP[this.pace.step]);
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.refit();
    for (const f of this.resized) f();
  }

  /** The strips of the screen covered by bars and buttons. */
  setInsets(i: Insets) {
    const a = this.insets;
    if (a.top === i.top && a.right === i.right && a.bottom === i.bottom && a.left === i.left) return;
    this.insets = i;
    this.refit();
    for (const f of this.resized) f();
  }

  /** The free part of the screen, in CSS pixels. */
  get safe() {
    const { top, right, bottom, left } = this.insets;
    return { x: left, y: top, w: Math.max(80, this.width - left - right), h: Math.max(80, this.height - top - bottom) };
  }

  onResize(fn: () => void) { this.resized.add(fn); return () => { this.resized.delete(fn); }; }

  // ---- rooms ------------------------------------------------------------------------------------

  room(id: RoomId) {
    const l = roomLook(id);
    this.pace.pause();
    this.look = l;
    this.scene.environment = l.environment(this.renderer);
    this.scene.environmentIntensity = l.envPower;
    this.key.color.set(l.key.color);
    this.key.intensity = l.key.power;
    this.keyFrom.set(...l.key.from);
    this.shadowBox(this.keyAt.half, this.keyAt.x, this.keyAt.z, this.keyAt.y);
    this.rim.color.set(l.rim.color);
    this.rim.intensity = l.rim.power;
    this.rim.position.set(...l.rim.from);
    this.fill.color.set(l.fill.sky);
    this.fill.groundColor.set(l.fill.ground);
    this.fill.intensity = l.fill.power;
    this.dirty();
  }

  /** Half the width of the square the shadows are drawn for, and its middle. */
  shadowBox(half: number, x = 0, z = 0, y = 0) {
    const c = this.key.shadow.camera;
    c.left = c.bottom = -half;
    c.right = c.top = half;
    c.near = 0.5;
    c.far = 30;
    c.updateProjectionMatrix();
    Object.assign(this.keyAt, { half, x, z, y });
    this.key.target.position.set(x, y, z);
    this.key.position.copy(this.key.target.position).add(this.keyFrom);
    this.key.shadow.needsUpdate = true;
  }

  /** Empties the scene for the next screen. */
  clear() {
    this.stopMove?.();
    this.stopMove = null;
    this.current = null;
    this.scene.remove(this.world);
    dispose(this.world);
    this.world = new THREE.Group();
    this.scene.add(this.world);
    this.shadowBox(4.5);
    this.pace.pause();
    this.shakeLeft = 0;
    this.dirty();
  }

  // ---- camera -----------------------------------------------------------------------------------

  /** Moves the camera to a view (at once when `ms` is 0). */
  view(v: View, ms = 0, ease: Ease = easeInOut) {
    this.stopMove?.();
    this.stopMove = null;
    this.current = v;
    if (ms <= 0) { this.refit(); return; }
    const from: Pose = { pos: this.pose.pos.clone(), quat: this.pose.quat.clone(), fov: this.pose.fov };
    let t = 0;
    const off = onFrame(dt => {
      t += dt;
      const k = ease(Math.min(1, t / ms));
      const to = this.solve(v);
      this.pose.pos.lerpVectors(from.pos, to.pos, k);
      this.pose.quat.slerpQuaternions(from.quat, to.quat, k);
      this.pose.fov = from.fov + (to.fov - from.fov) * k;
      this.apply();
      if (t >= ms) { off(); if (this.stopMove === off) this.stopMove = null; }
    });
    this.stopMove = off;
  }

  /** The camera under the game's own control (arcade games). */
  aim(pos: THREE.Vector3, target: THREE.Vector3, fov: number) {
    this.current = null;
    this.pose.pos.copy(pos);
    m.lookAt(pos, target, UP);
    this.pose.quat.setFromRotationMatrix(m);
    this.pose.fov = fov;
    this.apply();
  }

  private refit() {
    if (this.current && !this.stopMove) {
      const p = this.solve(this.current);
      this.pose.pos.copy(p.pos);
      this.pose.quat.copy(p.quat);
      this.pose.fov = p.fov;
    }
    this.apply();
  }

  /**
   * The exact camera place for a view. Looking along f with side axes r and u, a point at depth z may be
   * at most tan(half opening) * z away from the middle, which gives one straight-line limit per side.
   */
  private solve(v: View): Pose {
    const { w, h } = this.safe;
    const yaw = (v.yaw ?? 0) * RAD, pitch = v.pitch * RAD, fov = v.fov ?? 30, pad = 1 + (v.pad ?? 0.04) * 2;
    const tanV = Math.tan((fov * RAD) / 2), tanH = (tanV * w) / h;
    const f = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    const r = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const u = new THREE.Vector3().crossVectors(r, f);
    const th = tanH / pad, tv = tanV / pad;
    let a1 = -Infinity, a2 = -Infinity, b1 = -Infinity, b2 = -Infinity, near = Infinity;
    for (const [x, y, z] of v.see) {
      const a = x * r.x + y * r.y + z * r.z, b = x * u.x + y * u.y + z * u.z, d = x * f.x + y * f.y + z * f.z;
      a1 = Math.max(a1, a - th * d);
      a2 = Math.max(a2, -a - th * d);
      b1 = Math.max(b1, b - tv * d);
      b2 = Math.max(b2, -b - tv * d);
      near = Math.min(near, d);
    }
    const cz = Math.min(-(a1 + a2) / (2 * th), -(b1 + b2) / (2 * tv), near - 1);
    const cx = (a1 - a2) / 2;
    // With height to spare, `align` slides the picture between touching the top and touching the bottom.
    const top = b1 + tv * cz, bottom = -(b2 + tv * cz);
    const cy = (top + bottom) / 2 + ((v.align ?? 0) * (bottom - top)) / 2;
    const pos = new THREE.Vector3().addScaledVector(r, cx).addScaledVector(u, cy).addScaledVector(f, cz);
    m.makeBasis(r, u, f.clone().negate());
    return { pos, quat: new THREE.Quaternion().setFromRotationMatrix(m), fov };
  }

  private apply() {
    const { x, y, w, h } = this.safe;
    const c = this.camera;
    c.position.copy(this.pose.pos);
    c.quaternion.copy(this.pose.quat);
    if (this.shakeLeft > 0) {
      const k = this.shakeSize * (this.shakeLeft / 1000);
      c.position.x += (Math.random() - 0.5) * k;
      c.position.y += (Math.random() - 0.5) * k;
    }
    c.fov = this.pose.fov;
    c.aspect = w / h;
    // The lens is set for the free part of the screen; the rest of the canvas shows what lies around it.
    c.setViewOffset(w, h, -x, -y, this.width, this.height);
    c.updateMatrixWorld(true);
    this.stale = true;
  }

  /** A short tremble for big moments. */
  shake(size = 0.12, ms = 420) {
    if (this.shakeLeft > 0) return;
    this.shakeSize = size;
    this.shakeLeft = ms;
    const off = onFrame(dt => {
      this.shakeLeft = Math.max(0, this.shakeLeft - dt);
      this.apply();
      if (this.shakeLeft <= 0) off();
    });
  }

  // ---- drawing ----------------------------------------------------------------------------------

  /** Something changed: draw again. */
  dirty() { this.stale = true; }

  /** Runs after every drawn picture (labels that follow 3D things). */
  onDraw(fn: () => void) { this.drawn.add(fn); this.stale = true; return () => { this.drawn.delete(fn); }; }

  /** One turn of the loop. */
  tick(dt: number, force = false) {
    const busy = clock.advance(dt);
    if (!busy && !this.stale && !force) return;
    if (this.pace.feed(dt)) { this.resize(this.width, this.height); this.onPace?.(this.pace.step); }
    this.draw();
  }

  draw() {
    this.stale = false;
    this.renderer.render(this.scene, this.camera);
    for (const f of this.drawn) f();
  }

  // ---- between the screen and the world ---------------------------------------------------------

  /** Where a world point is on the screen, in CSS pixels. */
  project(p: THREE.Vector3): { x: number; y: number; behind: boolean } {
    v1.copy(p).project(this.camera);
    return { x: ((v1.x + 1) / 2) * this.width, y: ((1 - v1.y) / 2) * this.height, behind: v1.z > 1 };
  }

  /** A line from the camera through a screen point. */
  ray(x: number, y: number, into = new THREE.Raycaster()): THREE.Raycaster {
    v2.set((x / this.width) * 2 - 1, 1 - (y / this.height) * 2);
    into.setFromCamera(v2, this.camera);
    return into;
  }

  /** Where a screen point meets the level plane at height `y`. */
  onPlane(px: number, py: number, y = 0): THREE.Vector3 | null {
    const { origin, direction } = this.ray(px, py, caster).ray;
    if (Math.abs(direction.y) < 1e-5) return null;
    const t = (y - origin.y) / direction.y;
    return t > 0 ? origin.clone().addScaledVector(direction, t) : null;
  }

  /** The world point under a screen point, `depth` units in front of the camera. */
  at(px: number, py: number, depth: number, out = new THREE.Vector3()): THREE.Vector3 {
    const { x, y, w, h } = this.safe;
    const tanV = Math.tan((this.camera.fov * RAD) / 2), tanH = (tanV * w) / h;
    out.set((((px - x) / w) * 2 - 1) * tanH * depth, (1 - ((py - y) / h) * 2) * tanV * depth, -depth);
    return out.applyMatrix4(this.camera.matrixWorld);
  }

  /** The size in world units of one CSS pixel, `depth` units in front of the camera. */
  pixel(depth: number) { return (2 * Math.tan((this.camera.fov * RAD) / 2) * depth) / this.safe.h; }
}

const UP = new THREE.Vector3(0, 1, 0);
const m = new THREE.Matrix4();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector2();
const caster = new THREE.Raycaster();

/** Frees the memory of everything below `root`, except what is shared between games. */
export function dispose(root: THREE.Object3D) {
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry && !mesh.geometry.userData.shared) mesh.geometry.dispose();
    for (const mat of Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []) disposeMaterial(mat);
    (o as THREE.SkinnedMesh).skeleton?.dispose();
    (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose();
  });
}

function disposeMaterial(mat: THREE.Material) {
  if (mat.userData.shared) return;
  for (const v of Object.values(mat)) if (v instanceof THREE.Texture && !v.userData.shared) v.dispose();
  mat.dispose();
}

/** Marks something that several games use, so leaving one game does not free it. */
export function shared<T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(x: T): T {
  x.userData.shared = true;
  return x;
}

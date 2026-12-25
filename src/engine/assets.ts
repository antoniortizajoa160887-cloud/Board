/** Loads pictures, textures and models once, and keeps them while they are needed. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { shared } from './stage';

/** The address of a file in public/art, right on the web, in the Android app and inside a sub-folder. */
export const art = (path: string) => new URL(`art/${path}`, document.baseURI).href;

const pictures = new Map<string, Promise<HTMLImageElement>>();

/** A picture ready to draw on a canvas. */
export function picture(path: string): Promise<HTMLImageElement> {
  let p = pictures.get(path);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => { (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => resolve(im)); };
      im.onerror = () => { pictures.delete(path); reject(new Error(`picture ${path}`)); };
      im.src = art(path);
    });
    pictures.set(path, p);
  }
  return p;
}

const textures = new Map<string, Promise<THREE.Texture>>();

export interface TextureUse { color?: boolean; flip?: boolean; repeat?: boolean }

/** A picture as a texture. Shared: the same file is loaded once. */
export function texture(path: string, use: TextureUse = {}): Promise<THREE.Texture> {
  const { color = true, flip = true, repeat = false } = use;
  const key = `${path}|${color}|${flip}|${repeat}`;
  let t = textures.get(key);
  if (!t) {
    t = picture(path).then(im => {
      const x = shared(new THREE.Texture(im));
      x.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      x.flipY = flip;
      x.anisotropy = 4;
      if (repeat) x.wrapS = x.wrapT = THREE.RepeatWrapping;
      x.needsUpdate = true;
      return x;
    });
    textures.set(key, t);
    t.catch(() => textures.delete(key));
  }
  return t;
}

export type CharacterId = 'ollie' | 'zip' | 'pip' | 'coral' | 'moe';
export type ThingId = 'casino' | 'cards' | 'boards' | 'arcade' | 'crab' | 'puffer' | 'jelly' | 'turtle' | 'bot' | 'octo';

export interface Model { scene: THREE.Group; clips: THREE.AnimationClip[] }

const HAS_GLOW = new Set<string>(['casino', 'cards', 'arcade']);
const CHARACTERS = new Set<string>(['ollie', 'zip', 'pip', 'coral', 'moe']);
const models = new Map<string, Promise<Model>>();
const loader = new GLTFLoader();

/** A model file is glTF as text with its numbers in base64 (tools/model-files.ts). The loader wants those as a file of their own. */
async function gltf(id: string) {
  const r = await fetch(art(`models/${id}.json`));
  if (!r.ok) throw new Error(`model ${id}`);
  const file = await r.json(), [numbers] = file.buffers, text = atob(numbers.uri.slice(numbers.uri.indexOf(',') + 1)), bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  numbers.uri = URL.createObjectURL(new Blob([bytes]));
  return loader.parseAsync(file, '').finally(() => URL.revokeObjectURL(numbers.uri));
}

function load(id: CharacterId | ThingId): Promise<Model> {
  let p = models.get(id);
  if (!p) {
    const map = (suffix: string, color = false) => texture(`models/${id}${suffix}.webp`, { color, flip: false });
    p = Promise.all([
      gltf(id),
      map('', true),
      map('-n'),
      CHARACTERS.has(id) ? null : map('-m'),
      HAS_GLOW.has(id) ? map('-e', true) : null,
    ]).then(([{ scene, animations }, color, normal, metal, glow]) => {
      scene.traverse(o => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        shared(mesh.geometry);
        const mat = shared(new THREE.MeshStandardMaterial({ map: color, normalMap: normal, roughness: metal ? 1 : 0.62, metalness: metal ? 1 : 0 }));
        if (metal) { mat.metalnessMap = metal; mat.roughnessMap = metal; }
        if (glow) { mat.emissiveMap = glow; mat.emissive.set('#ffffff'); mat.emissiveIntensity = 1.5; }
        mesh.material = mat;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      });
      return { scene, clips: animations };
    });
    models.set(id, p);
    p.catch(() => models.delete(id));
  }
  return p;
}

/** A new copy of a model; geometry, textures and clips are shared between copies. */
export async function model(id: CharacterId | ThingId): Promise<Model> {
  const src = await load(id);
  return { scene: (CHARACTERS.has(id) ? cloneRig(src.scene) : src.scene.clone(true)) as THREE.Group, clips: src.clips };
}

/** Starts loading without waiting. */
export function warm(...ids: (CharacterId | ThingId)[]) { for (const id of ids) load(id).catch(() => {}); }

/** Loads several things and reports how far it is, 0 to 1. */
export async function all<T extends readonly unknown[] | []>(jobs: T, progress?: (k: number) => void): Promise<{ -readonly [K in keyof T]: Awaited<T[K]> }> {
  let done = 0;
  for (const j of jobs as readonly unknown[]) Promise.resolve(j).then(() => progress?.(++done / (jobs as readonly unknown[]).length), () => {});
  return Promise.all(jobs) as Promise<{ -readonly [K in keyof T]: Awaited<T[K]> }>;
}

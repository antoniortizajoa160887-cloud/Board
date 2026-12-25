/** How each room is lit: the painted picture behind it, its lamps and what shiny things reflect. */
import * as THREE from 'three';

export type RoomId = 'lagoon' | 'casino' | 'cards' | 'boards' | 'arcade' | 'reef' | 'sea';

interface Lamp { color: string; power: number; from: [number, number, number] }

export interface RoomLook {
  id: RoomId;
  /** The colour the painting ends in at the bottom. */
  floor: string;
  /** How high the painting reaches on a tall phone, as a part of the screen. */
  tall: number;
  key: Lamp;
  rim: Lamp;
  fill: { sky: string; ground: string; power: number };
  envPower: number;
  environment(r: THREE.WebGLRenderer): THREE.Texture;
}

/** A glowing sheet in the little room that shiny things mirror: size, place, colour, strength. */
type Panel = [w: number, h: number, x: number, y: number, z: number, color: string, power: number];

const made = new Map<string, THREE.Texture>();

/** Paints a small room of glowing sheets and turns it into light. */
function env(id: string, wall: string, wallPower: number, panels: Panel[]) {
  return (r: THREE.WebGLRenderer): THREE.Texture => {
    const old = made.get(id);
    if (old) return old;
    const s = new THREE.Scene();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(20, 14, 20),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(wall).multiplyScalar(wallPower), side: THREE.BackSide, toneMapped: false }),
    );
    s.add(box);
    for (const [w, h, x, y, z, color, power] of panels) {
      const p = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide, toneMapped: false }),
      );
      p.position.set(x, y, z);
      p.lookAt(0, 0, 0);
      s.add(p);
    }
    const g = new THREE.PMREMGenerator(r);
    const t = g.fromScene(s, 0.035).texture;
    g.dispose();
    s.traverse(o => { const q = o as THREE.Mesh; q.geometry?.dispose(); (q.material as THREE.Material | undefined)?.dispose?.(); });
    t.userData.shared = true;
    made.set(id, t);
    return t;
  };
}

/** The pictures of light are lost with the graphics context, so they are made again after it returns. */
export const forgetEnvironments = () => made.clear();

const LOOKS: Record<RoomId, RoomLook> = {
  lagoon: {
    id: 'lagoon', floor: '#0a1030', tall: 0.62,
    key: { color: '#ffeedd', power: 2.6, from: [2.6, 6, 7] },
    rim: { color: '#ff8f5e', power: 2.2, from: [-5, 3, -7] },
    fill: { sky: '#8f93ff', ground: '#3a2a5e', power: 1.1 }, envPower: 0.8,
    environment: env('lagoon', '#3b3a86', 0.7, [[7, 7, 3, 6.5, -3, '#fff3d0', 7], [18, 2, 0, 0.6, -9.5, '#ff9466', 2.6], [9, 5, -3, 4, 9, '#ffe6c0', 3.2], [6, 3, -8, 4, 4, '#8f8dff', 2]]),
  },
  casino: {
    id: 'casino', floor: '#0a0d22', tall: 0.6,
    key: { color: '#ffeccf', power: 2.35, from: [2.2, 9, 3.4] },
    rim: { color: '#7fb4ff', power: 0.9, from: [-6, 4, -6] },
    fill: { sky: '#ffd9a8', ground: '#2a1230', power: 0.35 }, envPower: 0.62,
    environment: env('casino', '#4a2b22', 0.5, [[6, 6, 0, 6.6, -1, '#ffe0a6', 11], [3, 5, -9, 2, -3, '#ffb35a', 5], [3, 5, 9, 2, -3, '#ffb35a', 5], [10, 3, 0, 2, 9.5, '#5f78ff', 1.6]]),
  },
  cards: {
    id: 'cards', floor: '#060f0c', tall: 0.6,
    key: { color: '#ffe9c4', power: 2.4, from: [-2.4, 9, 3.4] },
    rim: { color: '#8affc6', power: 0.9, from: [6, 5, -6] },
    fill: { sky: '#fff3e2', ground: '#0d2018', power: 0.35 }, envPower: 0.6,
    environment: env('cards', '#173a2c', 0.6, [[8, 8, 0, 6.8, 0, '#fff1dc', 5], [2.5, 3, -9, 1.5, -4, '#ffc46b', 8], [2.5, 3, 9, 1.5, -4, '#ffc46b', 8], [12, 2, 0, 2, 9.5, '#ffe2ae', 1.6]]),
  },
  boards: {
    id: 'boards', floor: '#241318', tall: 0.62,
    key: { color: '#ffe6cb', power: 2.45, from: [-3.2, 8, 3] },
    rim: { color: '#ff8fae', power: 1.2, from: [5, 4, -7] },
    fill: { sky: '#ffe0d2', ground: '#4a2440', power: 0.45 }, envPower: 0.65,
    environment: env('boards', '#7a4663', 0.6, [[18, 5, 0, 2, -9.6, '#ffb06a', 5], [9, 9, 0, 6.8, 2, '#e6d3ff', 1.9], [3, 3, 7, 5, 3, '#ffe7b8', 6], [3, 3, -7, 5, 3, '#ffe7b8', 6]]),
  },
  arcade: {
    id: 'arcade', floor: '#070614', tall: 0.6,
    key: { color: '#e4dcff', power: 2.1, from: [2, 9, 5] },
    rim: { color: '#ff4fa0', power: 1.8, from: [-6, 3, -5] },
    fill: { sky: '#8fd6ff', ground: '#3a1060', power: 0.5 }, envPower: 0.7,
    environment: env('arcade', '#1f1446', 0.7, [[1, 9, -9, 2, -2, '#ff3d9a', 9], [1, 9, 9, 2, -2, '#37e0ff', 9], [10, 1, 0, 6.5, -4, '#b48aff', 8], [6, 4, 0, 5, 9, '#ffffff', 2]]),
  },
  reef: {
    id: 'reef', floor: '#cfd8c8', tall: 1,
    key: { color: '#e6fbff', power: 2.4, from: [1.5, 9, 4] },
    rim: { color: '#ffb3c4', power: 0.8, from: [-5, 3, -5] },
    fill: { sky: '#9be8ff', ground: '#cbb48a', power: 0.9 }, envPower: 0.75,
    environment: env('reef', '#2f9fc4', 0.7, [[10, 10, 0, 6.8, 0, '#d9fbff', 6], [18, 4, 0, -2, -9.5, '#ffb4b4', 1.4]]),
  },
  sea: {
    id: 'sea', floor: '#0d5c86', tall: 1,
    key: { color: '#fff0d4', power: 2.7, from: [-3, 9, 4] },
    rim: { color: '#9fe8ff', power: 0.9, from: [5, 4, -6] },
    fill: { sky: '#bff0ff', ground: '#0f6f93', power: 0.8 }, envPower: 0.7,
    environment: env('sea', '#58b6cf', 0.7, [[8, 8, -3, 6.6, -2, '#fff1cf', 7], [18, 4, 0, 1, -9.5, '#ffd9b8', 2.4]]),
  },
};

export const roomLook = (id: RoomId): RoomLook => LOOKS[id];

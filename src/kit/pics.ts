/** The 36 painted pictures as card faces: Picture Bingo's deck and Memory's pairs. */
import type * as THREE from 'three';
import { picture } from '../engine/assets';
import { lang, two } from '../lang';
import { PIC_IDS, picName } from '../rules/pictures';
import { ownFace } from './cards';
import { fit, gold, rounded } from './paint';

const art = new Map<string, HTMLImageElement>();
const faces = new Map<string, THREE.MeshStandardMaterial>();

export const loadPics = (ids: readonly string[] = PIC_IDS) => Promise.all(ids.map(async id => { if (!art.has(id)) art.set(id, await picture(`pics/${id}.webp`)); }));
export const picArt = (id: string) => art.get(id)!;

/** The painting in a gold frame, its name below. */
export function picFace(id: string) {
  const key = `${lang.peek()} ${id}`;
  let m = faces.get(key);
  if (!m) {
    m = ownFace((g, w, h) => {
      g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, h);
      g.save(); rounded(g, 16, 16, w - 32, h - 84, 16); g.clip();
      g.drawImage(picArt(id), 16 - (h - 84 - (w - 32)) / 2, 16, h - 84, h - 84);
      g.restore();
      rounded(g, 16, 16, w - 32, h - 84, 16); g.lineWidth = 5; g.strokeStyle = gold(g, 0, 0, w, h); g.stroke();
      const name = two(picName(id));
      g.fillStyle = '#1b2147'; g.textAlign = 'center'; g.textBaseline = 'middle';
      fit(g, name, w - 36, 34, 700);
      g.fillText(name, w / 2, h - 35);
    });
    faces.set(key, m);
  }
  return m;
}

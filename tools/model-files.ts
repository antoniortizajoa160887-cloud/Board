/**
 * The 3D models are kept as GLB files in `models/`, but a page on claude.ai may not hold that kind of file.
 * glTF also exists as plain text, with the numbers of the meshes and moves written in base64, and that is
 * what the game gets everywhere: `art/models/<id>.json`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

const HOME = 'models';
const ids = () => readdirSync(HOME).filter(f => f.endsWith('.glb')).map(f => f.slice(0, -4));

/** A GLB file is a header of 12 bytes, then the text and then the numbers, each with 8 bytes in front of it. */
function asText(id: string) {
  const file = readFileSync(`${HOME}/${id}.glb`), length = file.readUInt32LE(12), gltf = JSON.parse(file.toString('utf8', 20, 20 + length));
  const from = 20 + length + 8, [numbers] = gltf.buffers;
  numbers.uri = `data:application/octet-stream;base64,${file.toString('base64', from, from + numbers.byteLength)}`;
  return JSON.stringify(gltf);
}

export const modelFiles = (): Plugin => ({
  name: 'model-files',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const id = /\/art\/models\/(\w+)\.json(?:\?|$)/.exec(req.url ?? '')?.[1];
      if (!id || !ids().includes(id)) { next(); return; }
      res.setHeader('Content-Type', 'application/json');
      res.end(asText(id));
    });
  },
  generateBundle() {
    for (const id of ids()) this.emitFile({ type: 'asset', fileName: `art/models/${id}.json`, source: asText(id) });
  },
});

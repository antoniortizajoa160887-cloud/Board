/**
 * Many small sounds become a few files. Every folder of `sound/` that holds MP3s is joined into one
 * file, `art/<folder>.mp3`, and `virtual:sounds` tells the game where each sound lies in it.
 * One request brings all effects at once, and the web version stays below the 512 files a page may have.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

const HOME = 'sound', ID = 'virtual:sounds';

interface Pack { name: string; files: string[] }

function packs(dir = HOME): Pack[] {
  const all = readdirSync(dir).sort().map(n => join(dir, n)), files = all.filter(f => f.endsWith('.mp3'));
  const below = all.filter(p => statSync(p).isDirectory()).flatMap(p => packs(p));
  return files.length ? [{ name: relative(HOME, dir).split(sep).join('/'), files }, ...below] : below;
}

/** Pack → sound → its first byte and its length. */
function places() {
  const out: Record<string, Record<string, [number, number]>> = {};
  for (const { name, files } of packs()) {
    let at = 0;
    out[name] = {};
    for (const f of files) { const { size } = statSync(f); out[name][basename(f, '.mp3')] = [at, size]; at += size; }
  }
  return out;
}

const joined = (p: Pack) => Buffer.concat(p.files.map(f => readFileSync(f)));

export const soundPacks = (): Plugin => ({
  name: 'sound-packs',
  resolveId: id => (id === ID ? `\0${ID}` : null),
  load: id => (id === `\0${ID}` ? `export default ${JSON.stringify(places())}` : null),
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const name = /\/art\/(.+)\.mp3(?:\?|$)/.exec(req.url ?? '')?.[1], pack = packs().find(p => p.name === name);
      if (!pack) { next(); return; }
      res.setHeader('Content-Type', 'audio/mpeg');
      res.end(joined(pack));
    });
  },
  generateBundle() {
    for (const p of packs()) this.emitFile({ type: 'asset', fileName: `art/${p.name}.mp3`, source: joined(p) });
  },
});

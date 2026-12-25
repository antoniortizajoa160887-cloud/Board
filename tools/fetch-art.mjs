// Brings generated art and audio into the repository. Two lists:
//
// tools/art.json        single files. Entry: "path/name.webp": { "url", "w"?, "h"?, "fit"?: "cover"|"inside", "q"?: 82 }
//                       under public/art. Audio is copied as it is. A file is fetched again only when its entry changes.
// tools/art-packs.json  zip files that were already prepared (see tools/models). Every top folder of the zip
//                       goes to public/art/<folder>, or to the place named in "folders". GLB files go to models/.
//
// What was fetched is remembered in tools/fetched.json.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const readJson = async (path, fallback) => {
  try { return JSON.parse(await readFile(path, 'utf8')); } catch { return fallback; }
};
const seenPath = 'tools/fetched.json';
const seen = await readJson(seenPath, {});
let fetched = 0, failed = 0;

async function download(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

async function each(key, entry, work) {
  const mark = JSON.stringify(entry);
  if (seen[key] === mark) return;
  try {
    await work();
    seen[key] = mark;
    fetched++;
    console.log('ok', key);
  } catch (err) {
    failed++;
    console.log('FAILED', key, String(err));
  }
}

for (const pack of await readJson('tools/art-packs.json', [])) {
  await each(`pack:${pack.name}`, pack, async () => {
    const buf = await download(pack.url);
    const sum = createHash('sha256').update(buf).digest('hex');
    if (sum !== pack.sha256) throw new Error(`the file is not the one listed (${sum})`);
    const dir = await mkdtemp(join(tmpdir(), 'pack-'));
    await writeFile(join(dir, 'pack.zip'), buf);
    execFileSync('unzip', ['-q', join(dir, 'pack.zip'), '-d', join(dir, 'out')]);
    for (const folder of await readdir(join(dir, 'out'))) {
      const to = pack.folders?.[folder] ?? join('public/art', folder);
      await mkdir(to, { recursive: true });
      await cp(join(dir, 'out', folder), to, { recursive: true });
      for (const f of await readdir(to)) if (f.endsWith('.glb')) await rename(join(to, f), join('models', f));
    }
    await rm(dir, { recursive: true, force: true });
  });
}

let sharp;
for (const [path, e] of Object.entries(await readJson('tools/art.json', {}))) {
  await each(path, e, async () => {
    const buf = await download(e.url);
    const out = join('public/art', path);
    await mkdir(dirname(out), { recursive: true });
    if (/\.(mp3|ogg|wav)$/.test(path)) return writeFile(out, buf);
    sharp ??= (await import('sharp')).default;
    let img = sharp(buf, { animated: path.endsWith('.gif') });
    if (e.w || e.h) img = img.resize(e.w ?? null, e.h ?? null, { fit: e.fit ?? 'inside', withoutEnlargement: true });
    if (path.endsWith('.webp')) img = img.webp({ quality: e.q ?? 82, alphaQuality: 90 });
    else if (path.endsWith('.png')) img = img.png({ compressionLevel: 9, palette: !!e.palette });
    else if (path.endsWith('.jpg')) img = img.jpeg({ quality: e.q ?? 82, mozjpeg: true });
    await img.toFile(out);
  });
}
await writeFile(seenPath, JSON.stringify(seen, null, 1) + '\n');
console.log(`fetched ${fetched}, failed ${failed}`);

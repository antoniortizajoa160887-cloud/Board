/** Looks for a newer version of the Android app and downloads it when the player agrees. */
import { registerPlugin } from '@capacitor/core';
import { signal } from '@preact/signals';
import { isNative, openExternal } from '../platform';

const RELEASE = 'https://api.github.com/repos/antoniortizajoa160887-cloud/Board/releases/tags/apk-latest';

interface UpdaterPlugin { download(o: { url: string; title: string }): Promise<{ started: boolean }> }
const Updater = registerPlugin<UpdaterPlugin>('Updater');

/** The address of the newer app, or null when this one is the newest. */
export const updateInfo = signal<{ url: string } | null>(null);
export const downloading = signal(false);
let last = 0;

/** The notes of every release carry the id of its build: "build: 1a2b3c…". */
export const buildOf = (notes: string) => /build:\s*([0-9a-f]+)/.exec(notes)?.[1] ?? null;

export async function checkForUpdate(force = false): Promise<boolean> {
  if (!isNative) return false;
  if (!force && Date.now() - last < 30 * 60_000) return updateInfo.value !== null;
  last = Date.now();
  try {
    const r = await fetch(RELEASE, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) return updateInfo.value !== null;
    const rel = (await r.json()) as { body?: string; assets?: { name: string; browser_download_url: string }[] };
    const id = buildOf(rel.body ?? ''), apk = rel.assets?.find(a => a.name.endsWith('.apk'));
    updateInfo.value = id && apk && id !== __BUILD_ID__ ? { url: apk.browser_download_url } : null;
  } catch { /* no connection: try again later */ }
  return updateInfo.value !== null;
}

export async function getUpdate(title: string) {
  const u = updateInfo.value;
  if (!u || downloading.value) return;
  downloading.value = true;
  try { await Updater.download({ url: u.url, title }); } catch { openExternal(u.url); }
  setTimeout(() => { downloading.value = false; }, 20_000);
}

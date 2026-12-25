/** Newer versions of the Android app: finds one, downloads it and opens the installer. */
import { registerPlugin } from '@capacitor/core';
import { effect, signal } from '@preact/signals';
import { lang } from '../lang';
import { isNative, openExternal } from '../platform';

const RELEASE = 'https://api.github.com/repos/antoniortizajoa160887-cloud/Board/releases/tags/apk-latest';

type Stage = 'none' | 'loading' | 'ready' | 'failed';

/** The Java side: android/app/src/main/java/app/luckylagoon/games/UpdaterPlugin.java. */
interface UpdaterPlugin {
  start(o: { lang: string }): Promise<void>;
  download(o: { url: string; title: string; build: string }): Promise<void>;
  state(): Promise<{ stage: Stage; part: number; build: string }>;
  install(): Promise<void>;
  notes(): Promise<{ on: boolean }>;
  askNotes(): Promise<{ on: boolean }>;
  noteSettings(): Promise<void>;
  addListener(name: 'asked', tapped: () => void): Promise<unknown>;
}
const Updater = registerPlugin<UpdaterPlugin>('Updater');

/** The newer app, or null when this one is the newest. */
export const updateInfo = signal<{ url: string; build: string } | null>(null);
/** How far its download is. */
export const stage = signal<Stage>('none');
export const part = signal(0);
/** Whether the phone may show "a new version is ready" while the game is closed; null = not known (or not Android). */
export const notes = signal<boolean | null>(null);
let last = 0, following = false;

/** The notes of every release carry the id of its build: "build: 1a2b3c…". */
export const buildOf = (notes: string) => /build:\s*([0-9a-f]+)/.exec(notes)?.[1] ?? null;

/** Called once when the game has started. */
export function startUpdates() {
  if (!isNative) return;
  // The notification speaks the game's language, so Android has to know it.
  effect(() => { void Updater.start({ lang: lang.value }).catch(() => {}); });
  // The player tapped that notification: get the file at once.
  void Updater.addListener('asked', () => { void checkForUpdate(true).then(found => { if (found) void getUpdate(); }); });
  void Updater.notes().then(r => { notes.value = r.on; }).catch(() => {});
  setTimeout(() => void checkForUpdate(), 2500);
}

export async function checkForUpdate(force = false): Promise<boolean> {
  if (!isNative) return false;
  if (!force && Date.now() - last < 30 * 60_000) return updateInfo.value !== null;
  last = Date.now();
  try {
    const r = await fetch(RELEASE, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) return updateInfo.value !== null;
    const rel = (await r.json()) as { body?: string; assets?: { name: string; browser_download_url: string }[] };
    const build = buildOf(rel.body ?? ''), apk = rel.assets?.find(a => a.name.endsWith('.apk'));
    const newer = build && apk && build !== __BUILD_ID__ ? { url: apk.browser_download_url, build } : null;
    if (newer && newer.build !== updateInfo.value?.build) {
      // Perhaps it was downloaded before, or is on its way.
      const s = await Updater.state().catch(() => null), same = s?.build === newer.build;
      stage.value = same ? s!.stage : 'none';
      if (stage.value === 'loading') void follow();
    }
    updateInfo.value = newer;
  } catch { /* no connection: try again later */ }
  return updateInfo.value !== null;
}

/** The one button of the "new version" card: download, install, or try again. */
export async function getUpdate() {
  const u = updateInfo.value;
  if (!u || stage.value === 'loading') return;
  if (stage.value === 'ready') {
    try { await Updater.install(); return; } catch { /* the file is gone: get it again */ }
  }
  stage.value = 'loading';
  part.value = 0;
  try { await Updater.download({ url: u.url, title: 'Lucky Lagoon', build: u.build }); }
  catch { stage.value = 'none'; openExternal(u.url); return; }
  void follow();
}

/** Watches the download. When it is complete, Android opens the installer by itself. */
async function follow() {
  if (following) return;
  following = true;
  try {
    for (;;) {
      await new Promise(r => setTimeout(r, 600));
      const s = await Updater.state();
      part.value = s.part;
      if (s.stage !== 'loading') { stage.value = s.stage; return; }
    }
  } catch { stage.value = 'none'; } finally { following = false; }
}

/** Asks Android for permission to show the notification. If the question was answered "no" before, opens the phone's settings. */
export async function askNotes(insist = false) {
  if (!isNative) return;
  const asked = Date.now();
  try {
    notes.value = (await Updater.askNotes()).on;
    if (!notes.value && insist && Date.now() - asked < 400) await Updater.noteSettings();
  } catch { /* an older Android asks nothing */ }
}
/** Back from the phone's settings. */
export async function lookAtNotes() {
  if (isNative) try { notes.value = (await Updater.notes()).on; } catch { /* stays as it was */ }
}

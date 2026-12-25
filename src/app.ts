/** The parts of the app that exist once, and moving between the hall and the games. */
import { signal } from '@preact/signals';
import { Scope } from './engine/clock';
import { Fx } from './engine/fx';
import { fetchVoice, hush, music, sfx } from './engine/audio';
import { Input } from './engine/input';
import { Labels } from './engine/labels';
import { Stage } from './engine/stage';
import type { RoomId } from './engine/rooms';
import { gameById, type Ctx, type GameDef, type GameModule, type GameView } from './games/registry';
import { feat, played } from './state/progress';
import { profile, save } from './state/save';

export let stage: Stage;
export let input: Input;
export let fx: Fx;
export let labels: Labels;

export function start(parts: { canvas: HTMLCanvasElement; fx: HTMLCanvasElement; labels: HTMLElement }) {
  stage = new Stage(parts.canvas);
  input = new Input(stage, parts.canvas);
  fx = new Fx(parts.fx);
  labels = new Labels(stage, parts.labels);
}

// ---- small messages -----------------------------------------------------------------------------

export interface Toast { id: number; text: string; kind: 'info' | 'good' | 'bad' }
export const toasts = signal<Toast[]>([]);
let toastId = 0;
export function toast(text: string, kind: Toast['kind'] = 'info') {
  const id = ++toastId;
  toasts.value = [...toasts.value.filter(t => t.text !== text), { id, text, kind }].slice(-2);
  setTimeout(() => { toasts.value = toasts.value.filter(t => t.id !== id); }, 2600);
}

// ---- where we are -------------------------------------------------------------------------------

export interface OpenGame { def: GameDef; module: GameModule | null; view: GameView | null; progress: number; failed: boolean }

/** null = the hall. */
export const open = signal<OpenGame | null>(null);
/** Which painting stands behind everything. */
export const backdrop = signal<RoomId>('lagoon');
export type SheetName = 'how' | 'settings' | 'menu' | 'gift' | 'refill' | 'trophies' | 'looks' | null;
export const sheet = signal<SheetName>(null);

let scope: Scope | null = null;
let ticket = 0;
let hallOpen: (() => void) | null = null;
export function setHall(fn: () => void) { hallOpen = fn; }

export async function openGame(id: string) {
  const def = gameById(id);
  if (!def || open.value?.def.id === id) return;
  const mine = ++ticket;
  sfx('open');
  leaveScene();
  const mySope = new Scope();
  scope = mySope;
  const state: OpenGame = { def, module: null, view: null, progress: 0.05, failed: false };
  open.value = state;
  profile.last = id;
  save();
  try { history.pushState({ game: id }, ''); } catch { /* not allowed in this frame */ }
  const room = def.scene ?? def.room;
  backdrop.value = room;
  stage.room(room);
  music(def.music ?? (def.room === 'arcade' ? 'arcade' : def.room));
  fetchVoice('g', def.room === 'arcade' ? 'a' : 'o', ...(def.voice ?? []));
  const update = (part: Partial<OpenGame>) => { if (mine === ticket) open.value = { ...open.value!, ...part }; };
  try {
    const module = (await def.load()).default;
    if (mine !== ticket) return;
    update({ module, progress: 0.2 });
    const ctx: Ctx = {
      def, stage, root: stage.world, scope: mySope, input, fx, labels,
      exit: () => goHall(),
      how: () => { sheet.value = 'how'; },
      played: p => played(def.id, def.room, p),
      feat, toast,
      broke: () => { sheet.value = 'refill'; },
      loading: k => update({ progress: 0.2 + 0.8 * k }),
    };
    const view = await module.open(ctx);
    if (mine !== ticket) return;
    update({ view, progress: 1 });
    if (!profile.seen.includes(id)) { profile.seen.push(id); save(); sheet.value = 'how'; }
  } catch (e) {
    if (mine !== ticket) return;
    console.error(e);
    update({ failed: true });
  }
}

function leaveScene() {
  hush();
  scope?.end();
  scope = null;
  sheet.value = null;
  fx.clear();
  stage.clear();
}

export function goHall(fromHistory = false) {
  if (!open.value) return;
  ticket++;
  leaveScene();
  open.value = null;
  backdrop.value = 'lagoon';
  stage.room('lagoon');
  music('hall');
  if (!fromHistory) try { if (history.state?.game) history.back(); } catch { /* not allowed in this frame */ }
  hallOpen?.();
}

/** Try the same game again after it failed to load. */
export function retry() {
  const id = open.value?.def.id;
  if (!id) return;
  ticket++;
  leaveScene();
  open.value = null;
  void openGame(id);
}

/** The back button of the phone. Returns true when it was used. */
export function back(): boolean {
  if (sheet.value) { sheet.value = null; return true; }
  const o = open.value;
  if (!o) return false;
  if (o.view?.onBack?.()) return true;
  goHall();
  return true;
}

import { signal } from '@preact/signals';
import { DEFAULT_RULES, type Rules } from '../rules/colors';
import { JACKPOT_SEED } from '../rules/slots';
import { START_CHIPS, type Wallet } from '../rules/wallet';
import type { Game as TycoonGame } from '../rules/tycoon';

export type Lang = 'en' | 'es';

export interface Settings {
  sound: boolean; music: boolean; vibration: boolean; voice: boolean;
  sfxVolume: number; musicVolume: number; lang: Lang; fast: boolean; lite: boolean;
}

export interface Quest { id: string; goal: number; done: number; claimed: boolean }

/** A Poker Bingo board the player copied from their own set: 25 cards such as "14S", row by row. */
export interface MyBoard { name: string; cells: string[] }

export interface Profile {
  wallet: Wallet;
  settings: Settings;
  stats: { played: Record<string, number>; won: Record<string, number> };
  colors: { rules: Rules; opponents: number };
  zip: { stars: number[] };
  tycoon: TycoonGame | null;
  pokerBingo: { boards: number[]; opponents: number; ante: number };
  xp: number;
  last: string;
  best: Record<string, number>;
  trophies: string[];
  quests: { day: string; list: Quest[] };
  streak: { day: string; n: number };
  look: { back: string; felt: string; owned: string[] };
  myBoards: MyBoard[];
  seen: string[];
  /** Small per-game choices: bet size, number of rivals, level of play, the last results. */
  prefs: Record<string, Kept>;
}
export type Kept = number | string | number[] | string[];

// The key and the shape of version 1 are kept, so an updated app finds the old chips and progress.
export const SAVE_KEY = 'lucky-lagoon-v1';

export function fresh(): Profile {
  return {
    wallet: { chips: START_CHIPS, lastDaily: '', lastRefill: 0, jackpot: JACKPOT_SEED, biggestWin: 0 },
    settings: {
      sound: true, music: true, vibration: true, voice: true, sfxVolume: 0.5, musicVolume: 0.5,
      lang: typeof navigator !== 'undefined' && /^es/i.test(navigator.language) ? 'es' : 'en', fast: false, lite: false,
    },
    stats: { played: {}, won: {} },
    colors: { rules: { ...DEFAULT_RULES }, opponents: 3 },
    zip: { stars: [] },
    tycoon: null,
    pokerBingo: { boards: [1, 13], opponents: 3, ante: 5 },
    xp: 0,
    last: '',
    best: {},
    trophies: [],
    quests: { day: '', list: [] },
    streak: { day: '', n: 0 },
    look: { back: 'otter', felt: 'house', owned: ['otter', 'house'] },
    myBoards: [],
    seen: [],
    prefs: {},
  };
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
const numbers = (v: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  if (v && typeof v === 'object') for (const [k, n] of Object.entries(v)) if (Number.isFinite(n)) out[k] = n as number;
  return out;
};

function pickedBoards(v: unknown): number[] | null {
  if (!Array.isArray(v)) return null;
  const ok = [...new Set(v.filter(n => Number.isInteger(n) && ((n >= 1 && n <= 24) || (n >= 101 && n <= 199))))].slice(0, 4) as number[];
  return ok.length ? ok : null;
}

/** Reads a saved profile of any version. Anything missing or broken falls back to a new one's value. */
export function read(raw: string | null): Profile {
  const base = fresh();
  if (!raw) return base;
  let p: Partial<Profile>;
  try { p = JSON.parse(raw) as Partial<Profile>; } catch { return base; }
  if (!p || typeof p !== 'object') return base;
  const wallet = { ...base.wallet, ...p.wallet };
  if (!Number.isFinite(wallet.chips) || wallet.chips < 0) wallet.chips = base.wallet.chips;
  if (!Number.isFinite(wallet.jackpot)) wallet.jackpot = base.wallet.jackpot;
  // Chips that lay on a table when the app was closed before the round began go back to the player.
  const table = Number(p.prefs?.table);
  if (table > 0) wallet.chips += table;
  const played = numbers(p.stats?.played), won = numbers(p.stats?.won);
  const opp = p.pokerBingo?.opponents as number;
  return {
    wallet,
    settings: { ...base.settings, ...p.settings },
    stats: { played, won },
    colors: { rules: { ...base.colors.rules, ...p.colors?.rules }, opponents: p.colors?.opponents ?? base.colors.opponents },
    zip: { stars: Array.isArray(p.zip?.stars) ? p.zip.stars.map(n => (Number.isFinite(n) ? n : 0)) : [] },
    tycoon: p.tycoon && Array.isArray(p.tycoon.players) && Array.isArray(p.tycoon.deeds) ? { ...p.tycoon, events: [] } : null,
    pokerBingo: {
      boards: pickedBoards(p.pokerBingo?.boards) ?? base.pokerBingo.boards,
      opponents: [1, 2, 3].includes(opp) ? opp : 3,
      ante: Number(p.pokerBingo?.ante) > 0 ? Number(p.pokerBingo!.ante) : 5,
    },
    // Somebody coming from version 1 starts at the level their games so far are worth.
    xp: Number.isFinite(p.xp) ? p.xp! : Object.values(played).reduce((a, n) => a + n * 12, 0) + Object.values(won).reduce((a, n) => a + n * 12, 0),
    last: typeof p.last === 'string' ? p.last : '',
    best: numbers(p.best),
    trophies: strings(p.trophies),
    quests: p.quests && Array.isArray(p.quests.list) ? { day: String(p.quests.day ?? ''), list: p.quests.list } : base.quests,
    streak: { ...base.streak, ...p.streak },
    look: { ...base.look, ...p.look, owned: [...new Set([...base.look.owned, ...strings(p.look?.owned)])] },
    myBoards: Array.isArray(p.myBoards) ? p.myBoards.filter(b => b && Array.isArray(b.cells) && b.cells.length === 25) : [],
    seen: strings(p.seen),
    prefs: p.prefs && typeof p.prefs === 'object' ? { ...p.prefs, table: 0 } : {},
  };
}

function load(): Profile {
  try { return read(localStorage.getItem(SAVE_KEY)); } catch { return fresh(); }
}

export const profile: Profile = load();

/** Goes up on every saved change, so screens that show saved things draw again. */
export const saved = signal(0);
export const chips = signal(profile.wallet.chips);
export const jackpot = signal(profile.wallet.jackpot);

export function save() {
  chips.value = profile.wallet.chips;
  jackpot.value = profile.wallet.jackpot;
  saved.value++;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(profile)); } catch { /* storage full or blocked */ }
}

/** Changes the chip count (negative = spend). Says no when there are not enough chips. */
export function addChips(delta: number): boolean {
  if (delta < 0 && profile.wallet.chips + delta < 0) return false;
  profile.wallet.chips += delta;
  save();
  return true;
}

export function pref<T extends Kept>(key: string, fallback: T): T {
  const v = profile.prefs[key];
  return typeof v === typeof fallback && Array.isArray(v) === Array.isArray(fallback) ? (v as T) : fallback;
}
export function setPref(key: string, v: Kept) { profile.prefs[key] = v; save(); }

export function resetProfile() {
  const lang = profile.settings.lang;
  Object.assign(profile, fresh());
  profile.settings.lang = lang;
  save();
}

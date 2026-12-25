/** Levels, daily quests, trophies and the daily gift. */
import { computed, signal } from '@preact/signals';
import { sfx } from '../engine/audio';
import { num, tr, type Two } from '../lang';
import { canClaimDaily, needsRefill, REFILL_CHIPS, refillWaitMs, today } from '../rules/wallet';
import { profile, save, saved, type Quest } from './save';
import type { RoomKey } from '../games/registry';

// ---- news shown by the screen on top ------------------------------------------------------------

export interface News { id: number; icon: string; title: string; text: string }
export const news = signal<News[]>([]);
let newsId = 0;
export function tell(icon: string, title: string, text: string) { news.value = [...news.value, { id: ++newsId, icon, title, text }]; }

// ---- levels -------------------------------------------------------------------------------------

const need = (level: number) => 60 * level * (level - 1);
export function levelAt(xp: number) {
  let l = 1;
  while (xp >= need(l + 1)) l++;
  return { level: l, into: xp - need(l), size: need(l + 1) - need(l) };
}
export const level = computed(() => { void saved.value; return levelAt(profile.xp); });

const TITLES: Two[] = [
  ['Visitor', 'Visitante'], ['Regular', 'Habitual'], ['Lucky hand', 'Mano con suerte'], ['Card friend', 'Amigo de las cartas'], ['High roller', 'Gran apostador'],
  ['Board captain', 'Capitán del tablero'], ['Night star', 'Estrella nocturna'], ['Lagoon expert', 'Experto de la laguna'], ['House guest of honor', 'Invitado de honor'], ['Lagoon legend', 'Leyenda de la laguna'],
];
export const titleAt = (l: number): Two => TITLES[Math.min(TITLES.length - 1, Math.floor((l - 1) / 3))];

function gainXp(n: number) {
  const before = levelAt(profile.xp).level;
  profile.xp += n;
  const after = levelAt(profile.xp).level;
  if (after > before) {
    const gift = 250 * after;
    profile.wallet.chips += gift;
    tell('up', tr(`Level ${after}!`, `¡Nivel ${after}!`), tr(`${titleAt(after)[0]}. Here are ${num(gift)} chips.`, `${titleAt(after)[1]}. Toma ${num(gift)} fichas.`));
    sfx('level');
  }
}

// ---- quests -------------------------------------------------------------------------------------

interface QuestKind { id: string; goal: number; text: (n: number) => string }
const QUESTS: QuestKind[] = [
  { id: 'play', goal: 5, text: n => tr(`Play ${n} games`, `Juega ${n} partidas`) },
  { id: 'win', goal: 3, text: n => tr(`Win ${n} games`, `Gana ${n} partidas`) },
  { id: 'casino', goal: 4, text: n => tr(`Play ${n} times in the Casino`, `Juega ${n} veces en el Casino`) },
  { id: 'cards', goal: 2, text: n => tr(`Play ${n} games in the Card Lounge`, `Juega ${n} partidas en el Salón de Cartas`) },
  { id: 'boards', goal: 1, text: n => (n === 1 ? tr('Play a game in Board Harbor', 'Juega una partida en el Puerto de Tableros') : tr(`Play ${n} games in Board Harbor`, `Juega ${n} partidas en el Puerto de Tableros`)) },
  { id: 'arcade', goal: 2, text: n => tr(`Play ${n} arcade games`, `Juega ${n} partidas de arcade`) },
  { id: 'chips', goal: 2000, text: n => tr(`Win ${num(n)} chips at the tables`, `Gana ${num(n)} fichas en las mesas`) },
  { id: 'other', goal: 3, text: n => tr(`Play ${n} different games`, `Juega ${n} juegos distintos`) },
];
export const QUEST_CHIPS = 500;
export const questText = (q: Quest) => QUESTS.find(k => k.id === q.id)?.text(q.goal) ?? q.id;

/** Three quests a day, the same for the whole day. */
export function quests(): Quest[] {
  const day = today();
  if (profile.quests.day !== day) {
    let seed = [...day].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    const pool = [...QUESTS], list: Quest[] = [];
    while (list.length < 3) {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      const [k] = pool.splice((seed >>> 8) % pool.length, 1);
      list.push({ id: k.id, goal: k.goal, done: 0, claimed: false });
    }
    profile.quests = { day, list };
    todayGames = [];
  }
  return profile.quests.list;
}
let todayGames: string[] = [];

export function claimQuest(q: Quest) {
  if (q.claimed || q.done < q.goal) return 0;
  q.claimed = true;
  profile.wallet.chips += QUEST_CHIPS;
  gainXp(30);
  save();
  return QUEST_CHIPS;
}
export const questsReady = () => quests().filter(q => !q.claimed && q.done >= q.goal).length;

// ---- trophies -----------------------------------------------------------------------------------

export interface Trophy { id: string; icon: string; name: Two; text: Two }
const plays = () => Object.values(profile.stats.played).reduce((a, b) => a + b, 0);
const wins = () => Object.values(profile.stats.won).reduce((a, b) => a + b, 0);

/** Trophies that follow from the numbers kept for the player. Games hand out the others themselves. */
const COUNTED: (Trophy & { when: () => boolean })[] = [
  { id: 'first', icon: 'star', name: ['First steps', 'Primeros pasos'], text: ['Finish your first game.', 'Termina tu primera partida.'], when: () => plays() >= 1 },
  { id: 'plays50', icon: 'star', name: ['At home here', 'Como en casa'], text: ['Finish 50 games.', 'Termina 50 partidas.'], when: () => plays() >= 50 },
  { id: 'plays250', icon: 'star', name: ['Part of the furniture', 'Parte de la casa'], text: ['Finish 250 games.', 'Termina 250 partidas.'], when: () => plays() >= 250 },
  { id: 'wins10', icon: 'cup', name: ['On a roll', 'En racha'], text: ['Win 10 games.', 'Gana 10 partidas.'], when: () => wins() >= 10 },
  { id: 'wins100', icon: 'cup', name: ['Hard to beat', 'Difícil de vencer'], text: ['Win 100 games.', 'Gana 100 partidas.'], when: () => wins() >= 100 },
  { id: 'explorer', icon: 'map', name: ['Explorer', 'Explorador'], text: ['Play 12 different games.', 'Juega a 12 juegos distintos.'], when: () => Object.keys(profile.stats.played).length >= 12 },
  { id: 'explorer2', icon: 'map', name: ['Tried them all', 'Los probé todos'], text: ['Play 30 different games.', 'Juega a 30 juegos distintos.'], when: () => Object.keys(profile.stats.played).length >= 30 },
  { id: 'chips25', icon: 'chip', name: ['Nice pile', 'Buen montón'], text: ['Own 25,000 chips.', 'Ten 25,000 fichas.'], when: () => profile.wallet.chips >= 25_000 },
  { id: 'chips100', icon: 'chip', name: ['Treasure room', 'Cámara del tesoro'], text: ['Own 100,000 chips.', 'Ten 100,000 fichas.'], when: () => profile.wallet.chips >= 100_000 },
  { id: 'chips1m', icon: 'chip', name: ['A million!', '¡Un millón!'], text: ['Own 1,000,000 chips.', 'Ten 1,000,000 de fichas.'], when: () => profile.wallet.chips >= 1_000_000 },
  { id: 'bigwin', icon: 'chip', name: ['Big moment', 'Gran momento'], text: ['Win 10,000 chips at once.', 'Gana 10,000 fichas de una vez.'], when: () => profile.wallet.biggestWin >= 10_000 },
  { id: 'streak3', icon: 'gift', name: ['Three days running', 'Tres días seguidos'], text: ['Take the daily gift 3 days in a row.', 'Recoge el regalo diario 3 días seguidos.'], when: () => profile.streak.n >= 3 },
  { id: 'streak7', icon: 'gift', name: ['A whole week', 'Una semana entera'], text: ['Take the daily gift 7 days in a row.', 'Recoge el regalo diario 7 días seguidos.'], when: () => profile.streak.n >= 7 },
];

export const FEATS: Trophy[] = [
  { id: 'bj', icon: 'cards', name: ['Twenty-one', 'Veintiuno'], text: ['Get a blackjack.', 'Consigue un blackjack.'] },
  { id: 'bj5', icon: 'cards', name: ['Five and safe', 'Cinco y a salvo'], text: ['Win a blackjack hand with five cards or more.', 'Gana una mano de blackjack con cinco cartas o más.'] },
  { id: 'straightup', icon: 'wheel', name: ['Right on the number', 'Justo en el número'], text: ['Win a bet on a single roulette number.', 'Gana una apuesta a un solo número en la ruleta.'] },
  { id: 'jackpot', icon: 'slot', name: ['Jackpot!', '¡Premio mayor!'], text: ['Hit the jackpot on Neon Nights.', 'Gana el premio mayor en Noches de Neón.'] },
  { id: 'free', icon: 'slot', name: ['On the house', 'Cortesía de la casa'], text: ['Start free spins.', 'Consigue giros gratis.'] },
  { id: 'royal', icon: 'cards', name: ['Royal flush', 'Escalera real'], text: ['Get a royal flush in any poker game.', 'Consigue una escalera real en cualquier póker.'] },
  { id: 'quads', icon: 'cards', name: ['Four of a kind', 'Póker'], text: ['Get four of a kind in any poker game.', 'Consigue un póker en cualquier juego de póker.'] },
  { id: 'holdem', icon: 'chip', name: ['Last one sitting', 'El último en la mesa'], text: ["Win all the chips at a Hold'em table.", "Gana todas las fichas de una mesa de Hold'em."] },
  { id: 'blackout', icon: 'ball', name: ['Full card', 'Cartón lleno'], text: ['Fill a whole bingo card.', 'Llena un cartón de bingo completo.'] },
  { id: 'fourpots', icon: 'cards', name: ['All four pots', 'Los cuatro botes'], text: ['Win every pot in one game of Poker Bingo.', 'Gana todos los botes en una partida de Poker Bingo.'] },
  { id: 'keno8', icon: 'ball', name: ['Lucky eight', 'Ocho con suerte'], text: ['Match 8 numbers in Keno.', 'Acierta 8 números en Keno.'] },
  { id: 'craps5', icon: 'dice', name: ['Hot hand', 'Mano caliente'], text: ['Make your point three times in a row.', 'Repite tu punto tres veces seguidas.'] },
  { id: 'solitaire', icon: 'cards', name: ['All in order', 'Todo en orden'], text: ['Finish a game of Solitaire.', 'Termina un Solitario.'] },
  { id: 'memory', icon: 'cards', name: ['Elephant memory', 'Memoria de elefante'], text: ['Clear Memory with five misses or fewer.', 'Completa Memoria con cinco fallos o menos.'] },
  { id: 'fivedice', icon: 'dice', name: ['Five the same', 'Cinco iguales'], text: ['Roll five of a kind in Five Dice.', 'Saca cinco dados iguales en Cinco Dados.'] },
  { id: 'diver', icon: 'dice', name: ['Deep breath', 'Respira hondo'], text: ['Have 40 pearls in the net in Pearl Diver.', 'Ten 40 perlas en la red en Buscador de Perlas.'] },
  { id: 'tycoon', icon: 'house', name: ['Harbor tycoon', 'Magnate del puerto'], text: ['Win Harbor Tycoon.', 'Gana Magnate del Puerto.'] },
  { id: 'fleet', icon: 'ship', name: ['Calm seas', 'Mar en calma'], text: ['Win Sea Fleet without losing a ship.', 'Gana Flota Marina sin perder un barco.'] },
  { id: 'chess', icon: 'crown', name: ['Checkmate', 'Jaque mate'], text: ['Win a game of chess.', 'Gana una partida de ajedrez.'] },
  { id: 'chesshard', icon: 'crown', name: ['Grand tide', 'Gran marea'], text: ['Win at chess on the hardest level.', 'Gana al ajedrez en el nivel más difícil.'] },
  { id: 'zip1', icon: 'bolt', name: ['Off like Zip', 'Rápido como Zip'], text: ["Finish Zip's first world.", 'Termina el primer mundo de Zip.'] },
  { id: 'zip3', icon: 'bolt', name: ['Every pearl', 'Todas las perlas'], text: ['Get three stars in any Zip level.', 'Consigue tres estrellas en un nivel de Zip.'] },
  { id: 'storm', icon: 'bolt', name: ['Storm over', 'Pasó la tormenta'], text: ['Beat the captain of Storm Fort.', 'Vence al capitán del Fuerte Tormenta.'] },
  { id: 'blocks', icon: 'cube', name: ['Deep builder', 'Constructor de las profundidades'], text: ['Reach level 10 in Reef Blocks.', 'Llega al nivel 10 en Bloques del Arrecife.'] },
  { id: 'breaker', icon: 'cube', name: ['Five walls down', 'Cinco muros abajo'], text: ['Break five glass walls in one game.', 'Rompe cinco muros de cristal en una partida.'] },
  { id: 'bubbles', icon: 'heart', name: ['Turtle taxi', 'Taxi de tortugas'], text: ['Free 25 baby turtles in one game of Bubble Arch.', 'Libera a 25 tortuguitas en una partida de Arco de Burbujas.'] },
  { id: 'maze', icon: 'map', name: ['Way out', 'La salida'], text: ['Clear five mazes in one game.', 'Completa cinco laberintos en una partida.'] },
  { id: 'eel', icon: 'bolt', name: ['Very long eel', 'Anguila larguísima'], text: ['Grow the eel to 50.', 'Haz crecer la anguila hasta 50.'] },
];
export const TROPHIES: Trophy[] = [...COUNTED, ...FEATS];

export function feat(id: string) {
  if (profile.trophies.includes(id)) return;
  const t = TROPHIES.find(x => x.id === id);
  if (!t) return;
  profile.trophies.push(id);
  profile.wallet.chips += 500;
  tell('trophy', tr(`Trophy: ${t.name[0]}`, `Trofeo: ${t.name[1]}`), tr(`${t.text[0]} +500 chips.`, `${t.text[1]} +500 fichas.`));
  sfx('star');
  gainXp(40);
  save();
}

// ---- a finished game ----------------------------------------------------------------------------

export interface Played {
  /** null when the game has no winner, such as a puzzle left half way. */
  won: boolean | null;
  /** Chips won on top of what was bet. */
  gain?: number;
  /** For the best score of the game. */
  score?: number;
  xp?: number;
}

/** Call once when a round or game is over. Returns true for a new best score. */
export function played(game: string, room: RoomKey, p: Played): boolean {
  const s = profile.stats;
  s.played[game] = (s.played[game] ?? 0) + 1;
  if (p.won) s.won[game] = (s.won[game] ?? 0) + 1;
  if (!todayGames.includes(game)) todayGames.push(game);
  for (const q of quests()) {
    if (q.claimed || q.done >= q.goal) continue;
    if (q.id === 'play' || q.id === room) q.done++;
    else if (q.id === 'win' && p.won) q.done++;
    else if (q.id === 'chips' && (p.gain ?? 0) > 0) q.done = Math.min(q.goal, q.done + p.gain!);
    else if (q.id === 'other') q.done = Math.max(q.done, Math.min(q.goal, todayGames.length));
    if (q.done >= q.goal) tell('quest', tr('Quest done', 'Misión cumplida'), tr(`${questText(q)}. Pick up your chips in the hall.`, `${questText(q)}. Recoge tus fichas en la sala.`));
  }
  if ((p.gain ?? 0) > profile.wallet.biggestWin) profile.wallet.biggestWin = p.gain!;
  const best = p.score !== undefined && p.score > (profile.best[game] ?? 0);
  if (best) profile.best[game] = p.score!;
  gainXp(p.xp ?? (p.won ? 14 : 6));
  save();
  for (const t of COUNTED) if (!profile.trophies.includes(t.id) && t.when()) feat(t.id);
  return best;
}

// ---- gifts --------------------------------------------------------------------------------------

export const giftReady = () => { void saved.value; return canClaimDaily(profile.wallet); };

/** Slices of the daily wheel, in order. */
export const GIFTS = [500, 1000, 750, 2000, 500, 1500, 750, 5000, 500, 1000, 1500, 10000];
const CHANCE = [9, 9, 10, 5, 9, 7, 10, 2, 9, 9, 7, 1];

/** Spins the daily wheel: which slice, and how many chips with the day-streak bonus. */
export function takeGift(rand = Math.random()): { slice: number; chips: number; days: number } {
  const now = new Date(), day = today(now), yesterday = today(new Date(now.getTime() - 86_400_000));
  let r = rand * CHANCE.reduce((a, b) => a + b, 0), slice = 0;
  while (r >= CHANCE[slice]) r -= CHANCE[slice++];
  const days = profile.streak.day === yesterday ? profile.streak.n + 1 : 1;
  const total = Math.round((GIFTS[slice] * (1 + 0.1 * Math.min(10, days - 1))) / 10) * 10;
  profile.streak = { day, n: days };
  profile.wallet.lastDaily = day;
  profile.wallet.chips += total;
  save();
  for (const t of COUNTED) if (!profile.trophies.includes(t.id) && t.when()) feat(t.id);
  return { slice, chips: total, days };
}

/** Free chips when the player is almost out, once an hour. */
export const refillReady = () => { void saved.value; return needsRefill(profile.wallet) && refillWaitMs(profile.wallet) === 0; };
export const refillMinutes = () => Math.ceil(refillWaitMs(profile.wallet) / 60_000);
export function takeRefill(): number {
  if (!refillReady()) return 0;
  profile.wallet.lastRefill = Date.now();
  profile.wallet.chips += REFILL_CHIPS;
  save();
  return REFILL_CHIPS;
}

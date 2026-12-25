/**
 * Harbor Tycoon: an original game of docks, streets and small deals around a lagoon.
 * 28 places: six districts of three streets, three ferry docks, three messages in a bottle and four
 * corners. A lighthouse shines on one district each round and doubles its rents. What a player leaves
 * is sold to the highest bidder. No screen code here: every change is written to `log` for the screen.
 */
import { randInt, shuffle, type Rng } from './rng';

export type Kind = 'gate' | 'lot' | 'ferry' | 'bottle' | 'fog' | 'cove' | 'whirl';
type Name = readonly [string, string];
export interface Space { kind: Kind; name: Name; group: number; price: number; rent: number[]; build: number }

export const DISTRICTS: { name: Name; color: string; build: number }[] = [
  { name: ['Shell Row', 'Hilera de Conchas'], color: '#ff6fa8', build: 50 },
  { name: ['Kelp Lane', 'Calle del Alga'], color: '#1fc7b8', build: 50 },
  { name: ['Coral Street', 'Calle del Coral'], color: '#ffc42e', build: 100 },
  { name: ['Sunset Pier', 'Muelle del Ocaso'], color: '#ff6a35', build: 100 },
  { name: ['Mariner’s Quay', 'Malecón del Marinero'], color: '#9a68ff', build: 150 },
  { name: ['Pearl Heights', 'Alturas de Perlas'], color: '#3a86ff', build: 200 },
];
const plain = (kind: Kind, en: string, es: string, price = 0): Space => ({ kind, name: [en, es], group: -1, price, rent: [], build: 0 });
const lot = (group: number, en: string, es: string, price: number): Space => {
  const base = Math.round(price / 20) * 2;
  return { kind: 'lot', name: [en, es], group, price, rent: [base, base * 4, base * 10, base * 21, base * 32], build: DISTRICTS[group].build };
};
export const BOARD: Space[] = [
  plain('gate', 'Harbor Gate', 'Puerta del Puerto'),
  lot(0, 'Sandpiper Way', 'Paso del Playero', 60),
  lot(0, 'Driftwood Lane', 'Calle de la Madera', 60),
  plain('bottle', 'Message in a Bottle', 'Mensaje en una Botella'),
  lot(0, 'Clamshell Court', 'Patio de la Almeja', 80),
  plain('ferry', 'North Ferry', 'Ferri Norte', 150),
  lot(1, 'Seagrass Row', 'Hilera de Pastos', 100),
  lot(1, 'Kelp Garden', 'Jardín de Algas', 100),
  lot(1, 'Otter Bend', 'Recodo de la Nutria', 120),
  plain('fog', 'Fog Bank', 'Banco de Niebla'),
  lot(2, 'Reef Market', 'Mercado del Arrecife', 140),
  lot(2, 'Anemone Plaza', 'Plaza Anémona', 140),
  plain('bottle', 'Message in a Bottle', 'Mensaje en una Botella'),
  lot(2, 'Starfish Square', 'Plaza de la Estrella', 160),
  plain('cove', 'Treasure Cove', 'Cala del Tesoro'),
  lot(3, 'Gull Wharf', 'Embarcadero Gaviota', 180),
  lot(3, 'Lantern Walk', 'Paseo de Faroles', 180),
  plain('ferry', 'East Ferry', 'Ferri Este', 150),
  lot(3, 'Sunset Boardwalk', 'Paseo del Ocaso', 200),
  plain('bottle', 'Message in a Bottle', 'Mensaje en una Botella'),
  lot(4, 'Anchor Street', 'Calle del Ancla', 220),
  lot(4, 'Compass Row', 'Hilera de la Brújula', 220),
  lot(4, 'Captain’s Landing', 'Muelle del Capitán', 240),
  plain('whirl', 'Whirlpool', 'Remolino'),
  lot(5, 'Moonstone Drive', 'Avenida Piedra Luna', 280),
  lot(5, 'Coral Crown', 'Corona de Coral', 300),
  plain('ferry', 'South Ferry', 'Ferri Sur', 150),
  lot(5, 'Pearl Palace', 'Palacio de Perlas', 350),
];
export const SPACES = BOARD.length, FOG = 9, COVE_AT = 14, PALACE = 27, TOP = 4;
export const START_CASH = 1500, LAP = 200, GATE_BONUS = 100, FOG_FEE = 50, STEP = 10;
export const FERRY_RENT = [0, 30, 80, 160], FERRIES = BOARD.map((s, i) => (s.kind === 'ferry' ? i : -1)).filter(i => i >= 0);
export const LOTS = DISTRICTS.map((_, g) => BOARD.map((s, i) => (s.group === g ? i : -1)).filter(i => i >= 0));
export const ownable = (i: number) => BOARD[i].price > 0;

export type CardId = 'home' | 'wind' | 'current' | 'chest' | 'contest' | 'coins' | 'insurance' | 'storm' | 'ferry' | 'fog' | 'party' | 'birthday' | 'fine' | 'gulls' | 'horn' | 'palace' | 'light' | 'gift';
export const CARDS: Record<CardId, { text: Name; get?: number; fine?: number }> = {
  home: { text: ['The tide takes you home. Sail to the Harbor Gate and collect 300.', 'La marea te lleva a casa. Navega a la Puerta del Puerto y cobra 300.'] },
  wind: { text: ['Tailwind! Sail 3 places ahead.', '¡Viento a favor! Avanza 3 lugares.'] },
  current: { text: ['A current pulls you 3 places back.', 'Una corriente te lleva 3 lugares atrás.'] },
  chest: { text: ['You find a sunken chest. Collect 150.', 'Encuentras un cofre hundido. Cobra 150.'], get: 150 },
  contest: { text: ['You win the fishing contest. Collect 100.', 'Ganas el concurso de pesca. Cobra 100.'], get: 100 },
  coins: { text: ['The tide washes coins ashore. Collect 60.', 'La marea trae monedas a la orilla. Cobra 60.'], get: 60 },
  insurance: { text: ['Your boat insurance pays you 80.', 'El seguro de tu barco te paga 80.'], get: 80 },
  storm: { text: ['A storm passes over your streets. Repairs cost 20 for each floor you built.', 'Una tormenta pasa por tus calles. Reparar cuesta 20 por cada piso que construiste.'] },
  ferry: { text: ['Sail to the next ferry dock. If it belongs to a friend, you pay double.', 'Navega al siguiente ferri. Si es de otra persona, pagas el doble.'] },
  fog: { text: ['You lose your way and drift into the Fog Bank.', 'Pierdes el rumbo y entras al Banco de Niebla.'] },
  party: { text: ['You throw a party on the pier. Pay 25 to every friend.', 'Haces una fiesta en el muelle. Paga 25 a cada quien.'] },
  birthday: { text: ['It is your boat’s birthday. Every friend gives you 25.', 'Es el cumpleaños de tu barco. Cada quien te regala 25.'] },
  fine: { text: ['Fishing without a permit. Put 50 into the Treasure Cove.', 'Pescaste sin permiso. Pon 50 en la Cala del Tesoro.'], fine: 50 },
  gulls: { text: ['Seagulls steal the lunch you bought for all. Put 30 into the Treasure Cove.', 'Las gaviotas se roban la comida de todos. Pon 30 en la Cala del Tesoro.'], fine: 30 },
  horn: { text: ['A fog horn! Keep it: it takes you out of the fog for free.', '¡Una sirena! Guárdala: te saca de la niebla gratis.'] },
  palace: { text: ['You are invited to Pearl Palace. Sail there.', 'Te invitan al Palacio de Perlas. Navega hasta allá.'] },
  light: { text: ['The keeper turns the lighthouse to your best district. Rents there are doubled.', 'El farero gira la luz hacia tu mejor barrio. Allí la renta vale doble.'] },
  gift: { text: ['A builder owes you a favor: one free floor, or 75 if you cannot build.', 'Un constructor te debe un favor: un piso gratis, o 75 si no puedes construir.'] },
};

export const BANK = -1, COVE = -2;
export interface Sailor { who: string; /** 0 = a person, 1 … 3 = how well the friend plays. */ bot: number; cash: number; at: number; fog: number; horns: number; out: boolean }
export interface Deed { p: number; level: number; shut: boolean }
export interface Debt { from: number; to: number; sum: number; why: Why }
export interface Sale { space: number; bid: number; by: number; ask: number; in: boolean[] }
export type Why = 'lap' | 'rent' | 'card' | 'fog' | 'cove' | 'buy' | 'build' | 'sell' | 'shut' | 'open' | 'deal' | 'left';
export type Phase = 'roll' | 'buy' | 'bid' | 'debt' | 'end' | 'over';
export type Happening =
  | { t: 'dice'; p: number; d: [number, number] } | { t: 'sail'; p: number; path: number[] } | { t: 'hop'; p: number; to: number }
  | { t: 'cash'; from: number; to: number; sum: number; why: Why } | { t: 'card'; p: number; card: CardId }
  | { t: 'fog'; p: number; on: boolean } | { t: 'deed'; p: number; space: number; from: number } | { t: 'free'; space: number }
  | { t: 'level'; p: number; space: number; level: number; up: boolean } | { t: 'shut'; p: number; space: number; shut: boolean }
  | { t: 'beam'; group: number } | { t: 'sale'; space: number } | { t: 'bid'; p: number; sum: number } | { t: 'fold'; p: number }
  | { t: 'sold'; p: number; space: number; sum: number } | { t: 'horn'; p: number } | { t: 'out'; p: number; to: number } | { t: 'deal'; deal: Deal };
export interface Harbor {
  players: Sailor[]; deeds: (Deed | null)[]; turn: number; round: number; /** Last round, 0 = until one is left. */ last: number;
  phase: Phase; then: Phase; dice: [number, number]; again: number; cove: number; beam: number; deck: CardId[];
  debts: Debt[]; sale: Sale | null; winner: number | null; log: Happening[]; /** Round of each friend's last offer. */ asked: number[];
}

export function newHarbor(players: { who: string; bot: number }[], rng: Rng, last = 20): Harbor {
  return {
    players: players.map(p => ({ ...p, cash: START_CASH, at: 0, fog: 0, horns: 0, out: false })), deeds: BOARD.map(() => null),
    turn: 0, round: 1, last, phase: 'roll', then: 'end', dice: [1, 1], again: 0, cove: 100, beam: randInt(rng, 6),
    deck: shuffle(Object.keys(CARDS) as CardId[], rng), debts: [], sale: null, winner: null, log: [], asked: players.map(() => 0),
  };
}

/* ---------- Looking at the harbor ---------- */

export const ownerOf = (g: Harbor, i: number) => g.deeds[i]?.p ?? -1;
export const whole = (g: Harbor, p: number, group: number) => LOTS[group].every(i => ownerOf(g, i) === p);
const ferries = (g: Harbor, p: number) => FERRIES.filter(i => ownerOf(g, i) === p && !g.deeds[i]!.shut).length;
export const mine = (g: Harbor, p: number) => g.deeds.map((d, i) => (d?.p === p ? i : -1)).filter(i => i >= 0);
/** The one who has to do something now. */
export const mover = (g: Harbor) => (g.phase === 'debt' ? g.debts[0].from : g.phase === 'bid' ? g.sale!.ask : g.turn);

/** A long match has a high tide: from round 16 all rents double, from round 24 they triple, and so on. */
export const tide = (g: Harbor) => (g.last || g.round < TIDE[0] ? 1 : 2 + Math.floor((g.round - TIDE[0]) / TIDE[1]));
export const TIDE = [16, 8] as const;
export function rentOf(g: Harbor, i: number): number {
  const s = BOARD[i], d = g.deeds[i];
  if (!d || d.shut) return 0;
  if (s.kind === 'ferry') return FERRY_RENT[ferries(g, d.p)] * tide(g);
  return s.rent[d.level] * (d.level === 0 && whole(g, d.p, s.group) ? 2 : 1) * (g.beam === s.group ? 2 : 1) * tide(g);
}
export const shutPay = (i: number) => BOARD[i].price / 2;
export const openCost = (i: number) => Math.ceil(BOARD[i].price * 0.055) * 10;
export function wealth(g: Harbor, p: number): number {
  return mine(g, p).reduce((a, i) => a + (g.deeds[i]!.shut ? shutPay(i) : BOARD[i].price) + g.deeds[i]!.level * BOARD[i].build, g.players[p].cash);
}
/** The most a player can put together by selling floors and closing places. */
export function reach(g: Harbor, p: number): number {
  return mine(g, p).reduce((a, i) => a + (g.deeds[i]!.shut ? 0 : shutPay(i)) + g.deeds[i]!.level * BOARD[i].build / 2, g.players[p].cash);
}
const levels = (g: Harbor, i: number) => LOTS[BOARD[i].group].map(j => g.deeds[j]?.level ?? 0);
/** Floors are built evenly in a whole, open district. */
export function mayBuild(g: Harbor, p: number, i: number, free = false): boolean {
  const s = BOARD[i], d = g.deeds[i];
  return s.kind === 'lot' && d?.p === p && d.level < TOP && whole(g, p, s.group) && LOTS[s.group].every(j => !g.deeds[j]!.shut)
    && d.level === Math.min(...levels(g, i)) && (free || g.players[p].cash >= s.build);
}
export const maySell = (g: Harbor, p: number, i: number) => { const d = g.deeds[i]; return !!d && d.p === p && d.level > 0 && d.level === Math.max(...levels(g, i)); };
export const mayShut = (g: Harbor, p: number, i: number) => { const d = g.deeds[i]; return !!d && d.p === p && !d.shut && (BOARD[i].kind !== 'lot' || levels(g, i).every(l => l === 0)); };
export const mayOpen = (g: Harbor, p: number, i: number) => { const d = g.deeds[i]; return !!d && d.p === p && d.shut && g.players[p].cash >= openCost(i); };

/* ---------- Money ---------- */

function flow(g: Harbor, from: number, to: number, sum: number, why: Why) {
  if (from >= 0) g.players[from].cash -= sum; else if (from === COVE) g.cove -= sum;
  if (to >= 0) g.players[to].cash += sum; else if (to === COVE) g.cove += sum;
  if (sum) g.log.push({ t: 'cash', from, to, sum, why });
}
const owe = (g: Harbor, from: number, to: number, sum: number, why: Why) => { if (sum > 0) g.debts.push({ from, to, sum, why }); };

export function build(g: Harbor, p: number, i: number, free = false): boolean {
  if (!mayBuild(g, p, i, free)) return false;
  if (!free) flow(g, p, BANK, BOARD[i].build, 'build');
  g.log.push({ t: 'level', p, space: i, level: ++g.deeds[i]!.level, up: true }); return true;
}
export function sell(g: Harbor, p: number, i: number): boolean {
  if (!maySell(g, p, i)) return false;
  g.log.push({ t: 'level', p, space: i, level: --g.deeds[i]!.level, up: false }); flow(g, BANK, p, BOARD[i].build / 2, 'sell'); return true;
}
/** Closing a place brings half its price; closed places take no rent. */
export function shut(g: Harbor, p: number, i: number): boolean {
  if (!mayShut(g, p, i)) return false;
  g.deeds[i]!.shut = true; g.log.push({ t: 'shut', p, space: i, shut: true }); flow(g, BANK, p, shutPay(i), 'shut'); return true;
}
export function reopen(g: Harbor, p: number, i: number): boolean {
  if (!mayOpen(g, p, i)) return false;
  g.deeds[i]!.shut = false; flow(g, p, BANK, openCost(i), 'open'); g.log.push({ t: 'shut', p, space: i, shut: false }); return true;
}
/** Closes the least useful places first, then sells floors, until there is enough. */
export function raise(g: Harbor, p: number, need: number) {
  const value = (i: number) => rentOf(g, i) + (BOARD[i].kind === 'lot' && LOTS[BOARD[i].group].filter(j => ownerOf(g, j) === p).length > 1 ? 60 : 0);
  for (let n = 0; n < 200 && g.players[p].cash < need; n++) {
    const has = mine(g, p), a = has.filter(i => mayShut(g, p, i)).sort((x, y) => value(x) - value(y))[0];
    if (a !== undefined && shut(g, p, a)) continue;
    const b = has.filter(i => maySell(g, p, i)).sort((x, y) => BOARD[x].build - BOARD[y].build)[0];
    if (b === undefined || !sell(g, p, b)) return;
  }
}
/** Pays what is owed, one after another. A person who is short must first raise the money (phase "debt"). */
export function settle(g: Harbor) {
  while (g.debts.length) {
    const d = g.debts[0], p = g.players[d.from];
    if (p.out || (d.to >= 0 && g.players[d.to].out)) { g.debts.shift(); continue; }
    if (p.cash < d.sum) {
      if (reach(g, d.from) < d.sum) { g.debts.shift(); ruin(g, d.from, d.to); if ((g.phase as Phase) === 'over') return; continue; }
      if (!p.bot) { g.phase = 'debt'; return; }
      raise(g, d.from, d.sum);
    }
    g.debts.shift(); flow(g, d.from, d.to, d.sum, d.why);
  }
  g.phase = g.players[g.turn].out ? 'end' : g.then;
}
function ruin(g: Harbor, p: number, to: number) {
  const s = g.players[p], has = mine(g, p);
  flow(g, BANK, p, has.reduce((a, i) => a + g.deeds[i]!.level * BOARD[i].build / 2, 0), 'sell');
  for (const i of has) { const d = g.deeds[i]!; d.level = 0; if (to >= 0) d.p = to; else g.deeds[i] = null; }
  if (s.cash) flow(g, p, to, s.cash, 'left');
  if (to >= 0) g.players[to].horns += s.horns;
  s.cash = 0; s.horns = 0; s.out = true; s.fog = 0; g.log.push({ t: 'out', p, to });
  if (!s.bot || g.players.filter(x => !x.out).length < 2) finish(g);
}
export const ranking = (g: Harbor) => g.players.map((_, p) => p).sort((a, b) => Number(g.players[a].out) - Number(g.players[b].out) || wealth(g, b) - wealth(g, a));
function finish(g: Harbor) { g.phase = 'over'; g.debts = []; g.sale = null; g.winner = ranking(g)[0]; }

/* ---------- Sailing ---------- */

const turnBeam = (g: Harbor, group: number) => { g.beam = group; g.log.push({ t: 'beam', group }); };
function sail(g: Harbor, p: number, steps: number) {
  const s = g.players[p], path: number[] = [];
  for (let k = 0; k < Math.abs(steps); k++) { s.at = (s.at + Math.sign(steps) + SPACES) % SPACES; path.push(s.at); }
  g.log.push({ t: 'sail', p, path });
  if (steps > 0 && path.includes(0)) flow(g, BANK, p, LAP + (s.at === 0 ? GATE_BONUS : 0), 'lap');
}
const sailTo = (g: Harbor, p: number, to: number) => sail(g, p, (to - g.players[p].at + SPACES) % SPACES || SPACES);
function intoFog(g: Harbor, p: number) {
  const s = g.players[p]; if (s.at !== FOG) { s.at = FOG; g.log.push({ t: 'hop', p, to: FOG }); }
  s.fog = 1; g.again = 0; g.log.push({ t: 'fog', p, on: true });
}
function arrive(g: Harbor, p: number, rng: Rng, times = 1): void {
  const s = g.players[p], i = s.at, d = g.deeds[i];
  if (ownable(i)) { if (!d) g.then = 'buy'; else if (d.p !== p) owe(g, p, d.p, rentOf(g, i) * times, 'rent'); return; }
  switch (BOARD[i].kind) {
    case 'bottle': return draw(g, p, rng);
    case 'fog': return intoFog(g, p);
    case 'cove': if (g.cove > 0) flow(g, COVE, p, g.cove, 'cove'); return;
    case 'whirl': s.at = FERRIES[randInt(rng, FERRIES.length)]; g.log.push({ t: 'hop', p, to: s.at }); return arrive(g, p, rng);
    default:
  }
}
function draw(g: Harbor, p: number, rng: Rng): void {
  if (!g.deck.length) g.deck = shuffle((Object.keys(CARDS) as CardId[]).filter(c => c !== 'horn' || !g.players.some(s => s.horns)), rng);
  const card = g.deck.shift()!, c = CARDS[card], s = g.players[p], others = g.players.map((_, q) => q).filter(q => q !== p && !g.players[q].out);
  g.log.push({ t: 'card', p, card });
  if (c.get) return flow(g, BANK, p, c.get, 'card');
  if (c.fine) return owe(g, p, COVE, c.fine, 'card');
  switch (card) {
    case 'home': return sailTo(g, p, 0);
    case 'wind': sail(g, p, 3); return arrive(g, p, rng);
    case 'current': sail(g, p, -3); return arrive(g, p, rng);
    case 'storm': return owe(g, p, COVE, mine(g, p).reduce((a, i) => a + g.deeds[i]!.level * 20, 0), 'card');
    case 'ferry': sailTo(g, p, FERRIES.find(f => f > s.at) ?? FERRIES[0]); return arrive(g, p, rng, 2);
    case 'fog': return intoFog(g, p);
    case 'party': return others.forEach(q => owe(g, p, q, 25, 'card'));
    case 'birthday': return others.forEach(q => owe(g, q, p, 25, 'card'));
    case 'horn': s.horns++; return;
    case 'palace': sailTo(g, p, PALACE); return arrive(g, p, rng);
    case 'light': {
      const best = DISTRICTS.map((_, k) => LOTS[k].reduce((a, i) => a + (ownerOf(g, i) === p ? BOARD[i].rent[g.deeds[i]!.level] : 0), 0)), k = best.indexOf(Math.max(...best));
      return best[k] ? turnBeam(g, k) : flow(g, BANK, p, 50, 'card');
    }
    case 'gift': { const i = mine(g, p).filter(x => mayBuild(g, p, x, true)).pop(); return i === undefined ? flow(g, BANK, p, 75, 'card') : void build(g, p, i, true); }
    default:
  }
}
/** Throws the dice for the player whose turn it is, and plays everything that follows. */
export function roll(g: Harbor, rng: Rng, forced?: [number, number]): [number, number] {
  const p = g.turn, s = g.players[p], d = forced ?? [1 + randInt(rng, 6), 1 + randInt(rng, 6)] as [number, number], pair = d[0] === d[1];
  if (g.phase !== 'roll') return g.dice;
  g.dice = d; g.then = 'end'; g.log.push({ t: 'dice', p, d });
  if (s.fog) {
    g.again = 0;
    if (!pair && s.fog < 3) { s.fog++; g.phase = 'end'; return d; }
    if (!pair) owe(g, p, COVE, FOG_FEE, 'fog');
    s.fog = 0; g.log.push({ t: 'fog', p, on: false });
  } else {
    g.again = pair ? g.again + 1 : 0;
    if (g.again === 3) { intoFog(g, p); g.phase = 'end'; return d; }
  }
  sail(g, p, d[0] + d[1]); arrive(g, p, rng); settle(g);
  return d;
}
/** Out of the fog before the throw: with the horn, or for a fee. */
export function leaveFog(g: Harbor, horn: boolean): boolean {
  const p = g.turn, s = g.players[p];
  if (g.phase !== 'roll' || !s.fog || (horn ? !s.horns : s.cash < FOG_FEE)) return false;
  if (horn) { s.horns--; g.log.push({ t: 'horn', p }); } else flow(g, p, COVE, FOG_FEE, 'fog');
  s.fog = 0; g.log.push({ t: 'fog', p, on: false }); return true;
}

/* ---------- Buying and bidding ---------- */

const take = (g: Harbor, p: number, i: number) => { const from = ownerOf(g, i); if (g.deeds[i]) g.deeds[i]!.p = p; else g.deeds[i] = { p, level: 0, shut: false }; g.log.push({ t: 'deed', p, space: i, from }); };
export function buy(g: Harbor): boolean {
  const p = g.turn, i = g.players[p].at;
  if (g.phase !== 'buy' || g.players[p].cash < BOARD[i].price) return false;
  flow(g, p, BANK, BOARD[i].price, 'buy'); take(g, p, i); g.phase = 'end'; return true;
}
/** Not bought: everybody may bid, starting with the next player. */
export function auction(g: Harbor) {
  if (g.phase !== 'buy') return;
  g.sale = { space: g.players[g.turn].at, bid: 0, by: -1, ask: g.turn, in: g.players.map(s => !s.out && s.cash >= STEP) };
  g.phase = 'bid'; g.log.push({ t: 'sale', space: g.sale.space }); onward(g);
}
function onward(g: Harbor) {
  const s = g.sale!, n = g.players.length, from = s.ask;
  for (let k = 1; k <= n; k++) { const q = (from + k) % n; if (s.in[q] && q !== s.by) { s.ask = q; if (g.players[q].cash >= s.bid + STEP) return; s.in[q] = false; g.log.push({ t: 'fold', p: q }); } }
  if (s.by >= 0) { flow(g, s.by, BANK, s.bid, 'buy'); take(g, s.by, s.space); }
  g.log.push({ t: 'sold', p: s.by, space: s.space, sum: s.bid }); g.sale = null; g.phase = 'end';
}
export function bid(g: Harbor, sum: number): boolean {
  const s = g.sale; if (g.phase !== 'bid' || !s || sum < s.bid + STEP || sum > g.players[s.ask].cash) return false;
  s.bid = sum; s.by = s.ask; g.log.push({ t: 'bid', p: s.ask, sum }); onward(g); return true;
}
export function fold(g: Harbor) { const s = g.sale; if (g.phase !== 'bid' || !s) return; s.in[s.ask] = false; g.log.push({ t: 'fold', p: s.ask }); onward(g); }

/** After a turn: a pair throws again, else the next player; a new round turns the light. */
export function next(g: Harbor, rng: Rng) {
  if (g.phase !== 'end') return;
  const s = g.players[g.turn];
  if (!s.out && g.again && !s.fog) { g.phase = 'roll'; return; }
  g.again = 0;
  do {
    g.turn = (g.turn + 1) % g.players.length;
    if (g.turn === 0) {
      if (g.last && g.round >= g.last) return finish(g);
      g.round++; g.cove += 20; turnBeam(g, (g.beam + 1 + randInt(rng, 5)) % 6);
    }
  } while (g.players[g.turn].out);
  g.phase = 'roll';
}

/* ---------- Deals ---------- */

export interface Deal { from: number; to: number; give: number[]; take: number[]; /** Money from → to; below zero the other way. */ cash: number }
export function mayDeal(g: Harbor, o: Deal): boolean {
  const free = (p: number, list: number[]) => list.every(i => ownerOf(g, i) === p && (BOARD[i].kind !== 'lot' || levels(g, i).every(l => l === 0)));
  return o.from !== o.to && !g.players[o.from].out && !g.players[o.to].out && (o.give.length + o.take.length > 0) && (o.give.length > 0 || o.cash > 0) && (o.take.length > 0 || o.cash < 0)
    && free(o.from, o.give) && free(o.to, o.take) && g.players[o.from].cash >= o.cash && g.players[o.to].cash >= -o.cash;
}
export function deal(g: Harbor, o: Deal): boolean {
  if (!mayDeal(g, o)) return false;
  g.log.push({ t: 'deal', deal: o });
  for (const i of o.give) take(g, o.to, i);
  for (const i of o.take) take(g, o.from, i);
  if (o.cash) flow(g, o.cash > 0 ? o.from : o.to, o.cash > 0 ? o.to : o.from, Math.abs(o.cash), 'deal');
  return true;
}
/** How the friends think, by level: what they ask for in a deal, how much they mind what it does for the other side,
 * the money they keep when buying, bidding and building (plus a share of the rent waiting ahead), and how high they bid. */
export const MINDS = [
  { ask: 0, mind: 0, buy: 0, bid: 0, high: 0, deal: 0, keep: 0, fear: 0, floors: 0, set: 2.4, wait: 2 },
  { ask: 5, mind: 0.08, buy: 180, bid: 120, high: 0.75, deal: 260, keep: 260, fear: 0, floors: 2, set: 2, wait: 3 },
  { ask: 25, mind: 0.2, buy: 90, bid: 60, high: 0.95, deal: 180, keep: 130, fear: 1, floors: 12, set: 2.4, wait: 2 },
  { ask: 25, mind: 0.15, buy: 20, bid: 20, high: 1.3, deal: 60, keep: 50, fear: 1.2, floors: 12, set: 3.2, wait: 1 },
];
/** What everything a player owns is worth in play: a whole district is worth much more than its parts. */
function estate(own: (p: number, i: number) => boolean, g: Harbor, p: number, set: number): number {
  let v = 0;
  for (const lots of LOTS) {
    const has = lots.filter(i => own(p, i)); v += has.reduce((a, i) => a + BOARD[i].price * (g.deeds[i]?.shut ? 0.55 : 1), 0) * [0, 1, 1.3, set][has.length];
  }
  const f = FERRIES.filter(i => own(p, i)).length;
  return v + f * 150 * [0, 1, 1.15, 1.4][f];
}
const own = (g: Harbor) => (p: number, i: number) => ownerOf(g, i) === p;
/** How much player `p` gains by a deal, money included; what it does for the other side counts a little against it. */
export function gain(g: Harbor, o: Deal, p: number): number {
  const after = (q: number, i: number) => (o.give.includes(i) ? q === o.to : o.take.includes(i) ? q === o.from : ownerOf(g, i) === q), now = own(g), other = p === o.from ? o.to : o.from, mind = MINDS[g.players[p].bot || 3];
  const change = (q: number) => estate(after, g, q, mind.set) - estate(now, g, q, mind.set);
  return change(p) + (p === o.from ? -o.cash : o.cash) - Math.max(0, change(other)) * mind.mind;
}
const asks = (level: number) => MINDS[level].ask;
/** Would the friend shake hands on it? */
export const agrees = (g: Harbor, o: Deal) => mayDeal(g, o) && gain(g, o, o.to) >= asks(g.players[o.to].bot || 1);
/** The deal a player likes best among simple ones that the other side should accept, or null. */
export function suggest(g: Harbor, p: number, level: number): Deal | null {
  const me = g.players[p]; let best: Deal | null = null, top = asks(level) + 15;
  const want = g.deeds.map((d, i) => (d && d.p !== p && !g.players[d.p].out ? i : -1)).filter(i => i >= 0 && (BOARD[i].kind === 'ferry' ? ferries(g, p) > 0 : LOTS[BOARD[i].group].some(j => ownerOf(g, j) === p)));
  for (const i of want) {
    const q = ownerOf(g, i), swaps: number[][] = [[], ...mine(g, p).filter(j => BOARD[j].group !== BOARD[i].group || BOARD[j].kind === 'ferry').map(j => [j])];
    for (const give of swaps) {
      const o: Deal = { from: p, to: q, give, take: [i], cash: 0 };
      // The other side gets just enough to say yes.
      const short = asks(g.players[q].bot || 2) + 10 - gain(g, o, q); o.cash = Math.ceil(short / 10) * 10;
      if (o.cash > me.cash - MINDS[level].deal || !mayDeal(g, o)) continue;
      const v = gain(g, o, p); if (v > top) { top = v; best = o; }
    }
  }
  return best;
}

/* ---------- Friends that think ---------- */

const CHANCE = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1];
/** The rent waiting on the next throw, on average. */
export function danger(g: Harbor, p: number): number {
  let v = 0; for (let n = 2; n <= 12; n++) { const i = (g.players[p].at + n) % SPACES; if (ownerOf(g, i) >= 0 && ownerOf(g, i) !== p) v += rentOf(g, i) * CHANCE[n] / 36; }
  return v;
}
const reserve = (g: Harbor, p: number, level: number) => MINDS[level].keep + MINDS[level].fear * danger(g, p);
/** What a free place is worth to a player when it is for sale. */
export function worth(g: Harbor, p: number, i: number): number {
  const s = BOARD[i];
  if (s.kind === 'ferry') return s.price * (1 + 0.3 * ferries(g, p));
  const has = LOTS[s.group].filter(j => ownerOf(g, j) === p).length, rival = g.players.some((x, q) => q !== p && !x.out && LOTS[s.group].filter(j => ownerOf(g, j) === q).length === 2);
  return s.price * (has === 2 ? 2.3 : has === 1 ? 1.35 : rival ? 1.5 : 1.05);
}
export function wantsToBuy(g: Harbor, p: number, level: number): boolean {
  const i = g.players[p].at, left = g.players[p].cash - BOARD[i].price;
  return left >= 0 && (left >= MINDS[level].buy + MINDS[level].fear * danger(g, p) / 2 || worth(g, p, i) > BOARD[i].price * 1.2);
}
/** The next bid, or 0 to leave the auction. */
export function wantsToBid(g: Harbor, p: number, level: number, rng: Rng): number {
  const s = g.sale!, cash = g.players[p].cash, most = Math.min(cash - MINDS[level].bid, worth(g, p, s.space) * MINDS[level].high);
  if (s.bid + STEP > most) return 0;
  const room = most - s.bid, up = room > 90 ? STEP * (2 + randInt(rng, 4)) : room > 40 ? STEP * (1 + randInt(rng, 2)) : STEP;
  return Math.floor(Math.min(most, s.bid + up) / STEP) * STEP;
}
/** Where the next floor does most good, or -1. */
export function bestBuild(g: Harbor, p: number, keep: number): number {
  let best = -1, top = 0;
  for (const i of mine(g, p)) {
    if (!mayBuild(g, p, i) || g.players[p].cash - BOARD[i].build < keep) continue;
    const s = BOARD[i], l = g.deeds[i]!.level, v = (s.rent[l + 1] - (l ? s.rent[l] : s.rent[0] * 2)) / s.build * (l < 3 ? 1.25 : 1);
    if (v > top) { top = v; best = i; }
  }
  return best;
}
/** Before the throw: open closed places again and build. */
export function manage(g: Harbor, p: number, level: number) {
  for (let k = 0; k < 20; k++) { const i = mine(g, p).filter(x => mayOpen(g, p, x) && g.players[p].cash - openCost(x) > reserve(g, p, level) + 80).pop(); if (i === undefined || !reopen(g, p, i)) break; }
  for (let k = 0; k < MINDS[level].floors; k++) { const i = bestBuild(g, p, reserve(g, p, level)); if (i < 0 || !build(g, p, i)) break; }
}
/** Pay to leave the fog while there is still something to buy; later it is a quiet place to wait. */
export function wantsOut(g: Harbor, p: number, level: number): boolean {
  const s = g.players[p]; if (!s.fog) return false;
  const free = g.deeds.filter((d, i) => ownable(i) && !d).length;
  return s.horns > 0 || (s.cash > FOG_FEE + 100 && (level === 1 || free > 4 || danger(g, p) < 40));
}
/** One friend makes one decision. Offers to a person are returned, everything else is played. */
export function act(g: Harbor, rng: Rng, ask?: (o: Deal) => void) {
  const p = mover(g), s = g.players[p], level = s.bot || 3;
  if (g.phase === 'bid') { const n = wantsToBid(g, p, level, rng); if (!n || !bid(g, n)) fold(g); return; }
  if (g.phase === 'debt') { raise(g, p, g.debts[0].sum); settle(g); return; }
  if (g.phase === 'buy') { if (!wantsToBuy(g, p, level) || !buy(g)) auction(g); return; }
  if (g.phase === 'end') { next(g, rng); return; }
  if (g.phase !== 'roll') return;
  if (g.round - g.asked[p] >= MINDS[level].wait && !g.again) {
    const o = suggest(g, p, level);
    if (o) { g.asked[p] = g.round + (g.players[o.to].bot ? 0 : 2); if (!g.players[o.to].bot) { if (ask) { ask(o); return; } } else if (agrees(g, o)) deal(g, o); }
  }
  manage(g, p, level);
  if (wantsOut(g, p, level)) leaveFog(g, s.horns > 0);
  roll(g, rng);
}

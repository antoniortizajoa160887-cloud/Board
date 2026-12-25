import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/rules/rng';
import { act, agrees, auction, bid, BOARD, build, buy, COVE_AT, deal, DISTRICTS, FERRIES, fold, FOG, LAP, leaveFog, LOTS, mayBuild, mover, newHarbor, next, openCost, raise, reach, rentOf, roll, settle, shut, START_CASH, wealth, whole, type Harbor } from '../src/rules/tycoon';

const start = (bots = [0, 2, 2, 2], last = 20, seed = 1) => newHarbor(bots.map((bot, k) => ({ who: 'abcd'[k], bot })), makeRng(seed), last);
const own = (g: Harbor, p: number, ...list: number[]) => { for (const i of list) g.deeds[i] = { p, level: 0, shut: false }; };
const money = (g: Harbor) => g.players.reduce((a, s) => a + s.cash, 0) + g.cove;

describe('Harbor Tycoon', () => {
  it('has 28 places: six districts of three streets, three ferries, three bottles, four corners', () => {
    expect(BOARD.length).toBe(28); expect(FERRIES.length).toBe(3); expect(DISTRICTS.length).toBe(6);
    for (const l of LOTS) expect(l.length).toBe(3);
    expect(BOARD.filter(s => s.kind === 'bottle').length).toBe(3); expect(BOARD[FOG].kind).toBe('fog'); expect(BOARD[COVE_AT].kind).toBe('cove');
  });
  it('buys, takes rent, doubles it for a whole district and again under the light', () => {
    const g = start(), rng = makeRng(3); g.beam = 5;
    roll(g, rng, [1, 1]); expect(g.phase).toBe('buy'); expect(buy(g)).toBe(true); expect(g.players[0].cash).toBe(START_CASH - 60);
    next(g, rng); expect(g.turn).toBe(0); expect(g.phase).toBe('roll'); // a pair throws again
    expect(rentOf(g, 2)).toBe(6); own(g, 0, 1, 4); expect(whole(g, 0, 0)).toBe(true); expect(rentOf(g, 2)).toBe(12); g.beam = 0; expect(rentOf(g, 2)).toBe(24);
    g.again = 0; g.phase = 'end'; next(g, rng); roll(g, rng, [1, 1]); expect(g.players[1].cash).toBe(START_CASH - 24); expect(g.players[0].cash).toBe(START_CASH - 60 + 24);
  });
  it('pays for passing the gate and more for landing on it', () => {
    const g = start(), rng = makeRng(3); g.players[0].at = 25; own(g, 0, 1); roll(g, rng, [3, 1]); expect(g.players[0].cash).toBe(START_CASH + LAP);
    const h = start(); h.players[0].at = 25; roll(h, rng, [2, 1]); expect(h.players[0].cash).toBe(START_CASH + LAP + 100);
  });
  it('builds evenly and only in a whole, open district', () => {
    const g = start(); own(g, 0, 1, 2); expect(mayBuild(g, 0, 1)).toBe(false); own(g, 0, 4); expect(build(g, 0, 1)).toBe(true); expect(mayBuild(g, 0, 1)).toBe(false);
    expect(build(g, 0, 2)).toBe(true); expect(build(g, 0, 4)).toBe(true); expect(build(g, 0, 1)).toBe(true); expect(g.deeds[1]!.level).toBe(2);
    expect(shut(g, 0, 2)).toBe(false); // floors stand in the district
  });
  it('holds an auction for what is not bought', () => {
    const g = start([0, 0, 0]), rng = makeRng(1); roll(g, rng, [4, 2]); auction(g);
    expect(mover(g)).toBe(1); expect(bid(g, 5)).toBe(false); expect(bid(g, 10)).toBe(true); expect(mover(g)).toBe(2); fold(g); expect(mover(g)).toBe(0); expect(bid(g, 40)).toBe(true);
    expect(mover(g)).toBe(1); fold(g); expect(g.phase).toBe('end'); expect(g.deeds[6]!.p).toBe(0); expect(g.players[0].cash).toBe(START_CASH - 40);
    const h = start([0, 0, 0]); roll(h, rng, [4, 2]); auction(h); fold(h); fold(h); fold(h); expect(h.deeds[6]).toBe(null); expect(h.phase).toBe('end');
  });
  it('keeps you in the fog until a pair, a fee or a horn', () => {
    const g = start(), rng = makeRng(1); g.players[0].at = 2; roll(g, rng, [3, 4]); expect(g.players[0].fog).toBe(1); expect(g.phase).toBe('end');
    for (let k = 0; k < 4; k++) { if (g.phase === 'buy') g.phase = 'end'; next(g, rng); if (g.turn) { g.players[g.turn].at = 13; g.cove = 0; roll(g, rng, [1, 0]); } }
    expect(g.turn).toBe(0); roll(g, rng, [1, 2]); expect(g.players[0].at).toBe(FOG); expect(g.players[0].fog).toBe(2);
    g.phase = 'roll'; const c = g.players[0].cash; expect(leaveFog(g, true)).toBe(false); expect(leaveFog(g, false)).toBe(true); expect(g.players[0].cash).toBe(c - 50); expect(g.cove).toBe(70); // 20 came with the new round
    g.phase = 'roll'; g.players[0].fog = 1; roll(g, rng, [2, 2]); expect(g.players[0].fog).toBe(0); expect(g.players[0].at).toBe(13); expect(g.again).toBe(0);
  });
  it('sends you into the fog after three pairs', () => {
    const g = start(), rng = makeRng(1); for (const d of [2, 1, 3]) { g.phase = 'roll'; roll(g, rng, [d, d]); } expect(g.players[0].at).toBe(FOG); expect(g.players[0].fog).toBe(1);
  });
  it('lets a person raise the money, and ends the game when it cannot be done', () => {
    const g = start(), rng = makeRng(1); own(g, 1, 24, 25, 27); g.deeds[27]!.level = 4; g.beam = 0; own(g, 0, 20, 21, 22, 17); g.players[0].at = 22; g.players[0].cash = 900;
    expect(rentOf(g, 27)).toBe(BOARD[27].rent[4]); roll(g, rng, [3, 2]); expect(g.phase).toBe('debt'); expect(mover(g)).toBe(0);
    const need = g.debts[0].sum; expect(reach(g, 0)).toBeGreaterThanOrEqual(need); raise(g, 0, need); settle(g); expect(g.phase).toBe('end'); expect(g.players[1].cash).toBe(START_CASH + need);
    const h = start(); own(h, 1, 24, 25, 27); h.deeds[27]!.level = 4; h.players[0].at = 22; h.players[0].cash = 200; roll(h, rng, [3, 2]); expect(h.phase).toBe('over'); expect(h.players[0].out).toBe(true); expect(h.winner).toBe(1);
  });
  it('trades places and money, never streets with floors', () => {
    const g = start(); own(g, 0, 1, 2, 6); own(g, 1, 4, 7, 8); const o = { from: 0, to: 1, give: [6], take: [4], cash: 40 };
    expect(agrees(g, o)).toBe(true); expect(deal(g, o)).toBe(true); expect(whole(g, 0, 0)).toBe(true); expect(whole(g, 1, 1)).toBe(true);
    expect(agrees(g, { from: 0, to: 1, give: [], take: [7], cash: 60 })).toBe(false); build(g, 1, 7); expect(deal(g, { from: 0, to: 1, give: [], take: [8], cash: 900 })).toBe(false);
  });
  it('plays whole games to the end without losing track of the money', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const rng = makeRng(seed), g = start([1, 2, 3, 2].slice(0, 2 + (seed % 3)), seed % 2 ? 20 : 0, seed); let before = money(g);
      for (let k = 0; g.phase !== 'over'; k++) {
        expect(k).toBeLessThan(6000); g.log = []; act(g, rng);
        const bank = g.log.reduce((a, e) => a + (e.t === 'cash' ? (e.from === -1 ? e.sum : 0) - (e.to === -1 ? e.sum : 0) : 0), 0);
        const now = money(g), wave = g.log.some(e => e.t === 'beam') && now - before - bank === 20 ? 20 : 0; expect(now - before - bank).toBe(wave); before = now;
        for (const s of g.players) expect(s.cash).toBeGreaterThanOrEqual(0);
        for (const l of LOTS) { const v = l.map(i => g.deeds[i]?.level ?? 0); expect(Math.max(...v) - Math.min(...v)).toBeLessThan(2); }
      }
      expect(g.winner).not.toBe(null); expect(openCost(1)).toBe(40); expect(wealth(g, g.winner!)).toBeGreaterThan(0);
    }
  });
});

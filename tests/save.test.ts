import { describe, expect, it } from 'vitest';
import { fresh, read } from '../src/state/save';

/** What version 1.4.1 left on a phone, as its save() wrote it. */
const old = {
  wallet: { chips: 12345, lastDaily: '2026-12-20', lastRefill: 1766200000000, jackpot: 31250, biggestWin: 4000 },
  settings: { sound: false, music: true, vibration: false, voice: true, sfxVolume: 0.3, lang: 'es' },
  stats: { played: { blackjack: 12, zip: 4 }, won: { blackjack: 5, zip: 2 } },
  colors: { rules: { stacking: true }, opponents: 2 },
  zip: { stars: [3, 2, 1] },
  tycoon: { players: [], deeds: [] },
  pokerBingo: { boards: [2, 14, 23], opponents: 2, ante: 25 },
};

describe('the saved profile', () => {
  it('keeps chips, settings and progress of version 1.4.1', () => {
    const p = read(JSON.stringify(old));
    expect(p.wallet).toEqual(old.wallet);
    expect(p.settings).toMatchObject(old.settings);
    expect(p.stats).toEqual(old.stats);
    expect(p.zip.stars).toEqual([3, 2, 1]);
    expect(p.pokerBingo).toEqual(old.pokerBingo);
    expect(p.colors.opponents).toBe(2);
    expect(p.colors.rules).toMatchObject({ stacking: true });
  });

  it('fills in what is new since then', () => {
    const p = read(JSON.stringify(old)), n = fresh();
    expect(p.settings).toMatchObject({ musicVolume: n.settings.musicVolume, turn: true, lite: false });
    expect(p.look).toEqual(n.look);
    expect(p.trophies).toEqual([]);
    // Sixteen games and seven wins so far are worth some levels already.
    expect(p.xp).toBe((16 + 7) * 12);
  });

  it('gives chips back that lay on a table when the app was closed', () => {
    const p = read(JSON.stringify({ ...old, prefs: { table: 250, 'keno.bet': 2 } }));
    expect(p.wallet.chips).toBe(12595);
    expect(Number(p.prefs.table ?? 0)).toBe(0);
    expect(p.prefs['keno.bet']).toBe(2);
  });

  it('starts anew when nothing usable is saved', () => {
    for (const raw of [null, '', 'no json', 'null', '7', '{"wallet":{"chips":"many"}}']) expect(read(raw).wallet.chips).toBe(fresh().wallet.chips);
  });
});

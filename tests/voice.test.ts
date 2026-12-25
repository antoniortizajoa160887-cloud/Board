import { describe, expect, it } from 'vitest';
import phrases from '../src/kit/phrases.json';
import { PIC_IDS } from '../src/rules/pictures';
import { GAMES } from '../src/games/registry';
import recorded from '../src/engine/recorded.json';
import packs from 'virtual:sounds';

const files = Object.keys(import.meta.glob('/sound/voice/**/*.mp3', { query: '?url' }));
const missing = (ids: string[]) => ['en', 'es'].flatMap(l => ids.map(id => `/sound/voice/${l}/${id}.mp3`)).filter(f => !files.includes(f));

describe('recorded lines', () => {
  it('has every phrase in both languages', () => {
    expect(missing(Object.keys(phrases))).toEqual([]);
    for (const [en, es] of Object.values(phrases)) { expect(en.length).toBeGreaterThan(1); expect(es.length).toBeGreaterThan(1); }
  });
  it('has every number, card and picture a caller can call', () => {
    const numbers = Array.from({ length: 75 }, (_, i) => `n/${i + 1}`);
    const cards = ['C', 'D', 'H', 'S'].flatMap(s => Array.from({ length: 13 }, (_, i) => `c/${i + 2}${s}`));
    expect(missing([...numbers, ...cards, ...['center', 'corners', 'five', 'poker'].map(p => `pot/${p}`)])).toEqual([]);
    expect(missing(PIC_IDS.map(id => `pic/${id}`))).toEqual([]);
  });
  it('keeps no file that nothing says', () => {
    const known = (f: string) => { const id = f.replace(/^\/sound\/voice\/(en|es)\//, '').replace('.mp3', ''); return id in phrases || /^(n|c|pot|pic)\//.test(id); };
    expect(files.filter(f => !known(f))).toEqual([]);
  });
});

describe('sounds in packs', () => {
  it('knows where every line and effect lies, one after the other', () => {
    const all = [...files, ...recorded.sfx.map(id => `/sound/sfx/${id}.mp3`)].map(f => f.slice('/sound/'.length, -'.mp3'.length));
    expect(all.filter(f => { const cut = f.lastIndexOf('/'); return !packs[f.slice(0, cut)]?.[f.slice(cut + 1)]; })).toEqual([]);
    for (const pack of Object.values(packs)) {
      let at = 0;
      for (const [from, length] of (Object.values(pack!) as [number, number][]).sort((a, b) => a[0] - b[0])) { expect(from).toBe(at); expect(length).toBeGreaterThan(500); at += length; }
    }
  });
  it('fetches only sets of lines that exist', () => {
    for (const l of ['en', 'es']) for (const set of ['g', 'o', 'a', ...GAMES.flatMap(g => g.voice ?? [])]) expect(packs[`voice/${l}/${set}`], `${l}/${set}`).toBeTruthy();
  });
});

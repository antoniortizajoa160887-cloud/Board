import { describe, expect, it } from 'vitest';
import phrases from '../src/kit/phrases.json';
import { PIC_IDS } from '../src/rules/pictures';

const files = Object.keys(import.meta.glob('/public/art/voice/**/*.mp3', { query: '?url' }));
const missing = (ids: string[]) => ['en', 'es'].flatMap(l => ids.map(id => `/public/art/voice/${l}/${id}.mp3`)).filter(f => !files.includes(f));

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
    const known = (f: string) => { const id = f.replace(/^\/public\/art\/voice\/(en|es)\//, '').replace('.mp3', ''); return id in phrases || /^(n|c|pot|pic)\//.test(id); };
    expect(files.filter(f => !known(f))).toEqual([]);
  });
});

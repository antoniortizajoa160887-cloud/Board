/** English and Spanish. Write each text in place as tr('English', 'Español'). */
import { signal } from '@preact/signals';
import { profile, save, type Lang } from './state/save';

export const lang = signal<Lang>(profile.settings.lang);

/** Reading it inside a component makes that component draw again when the language changes. */
export const tr = (en: string, es: string) => (lang.value === 'es' ? es : en);

/** A text kept as data: [English, Español]. */
export type Two = readonly [string, string];
export const two = (t: Two) => tr(t[0], t[1]);

export function setLang(l: Lang) {
  profile.settings.lang = l;
  lang.value = l;
  document.documentElement.lang = l;
  save();
}

export const locale = () => (lang.value === 'es' ? 'es-US' : 'en-US');
export const num = (n: number) => Math.round(n).toLocaleString('en-US');

/** 12,345 as it is; 1.2 M when it would not fit. */
export const short = (n: number) =>
  n >= 10_000_000 ? `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')} M` : n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, '')} M` : num(n);

/** Names of ranks and poker hands in both languages. */
import { lang, tr } from '../lang';
import { categoryOf } from '../rules/holdem';
import type { Phrase } from './voice';

const ONE_EN = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
const ONE_ES = ['dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'jota', 'reina', 'rey', 'as'];
const ALL_EN = ['twos', 'threes', 'fours', 'fives', 'sixes', 'sevens', 'eights', 'nines', 'tens', 'jacks', 'queens', 'kings', 'aces'];
const ALL_ES = ['doses', 'treses', 'cuatros', 'cincos', 'seises', 'sietes', 'ochos', 'nueves', 'dieces', 'jotas', 'reinas', 'reyes', 'ases'];

/** "king", "rey" */
export const rankWord = (rank: number) => (lang.value === 'es' ? ONE_ES : ONE_EN)[rank - 2];
/** "kings", "reyes" */
export const rankWords = (rank: number) => (lang.value === 'es' ? ALL_ES : ALL_EN)[rank - 2];

/** What a poker score is called: "Pair of kings", "Full house: tens and fours"; `brief` leaves out what makes a name long. */
export function handWords(score: number, brief = false): string {
  const cat = categoryOf(score), r: number[] = [];
  for (let k = 4; k >= 0; k--) r.push(Math.floor(score / 15 ** k) % 15);
  const [a, b] = r;
  // "Color a la reina", but "al rey".
  const to = (rank: number) => `${rank === 11 || rank === 12 ? 'a la' : 'al'} ${ONE_ES[rank - 2]}`;
  if (brief && cat >= 4) return [tr('Straight', 'Escalera'), tr('Flush', 'Color'), tr('Full house', 'Full'), tr(`Four ${ALL_EN[a - 2]}`, `Póker de ${ALL_ES[a - 2]}`), a === 14 ? tr('Royal flush', 'Escalera real') : tr('Straight flush', 'Escalera de color')][cat - 4];
  switch (cat) {
    case 8: return a === 14 ? tr('Royal flush', 'Escalera real') : tr(`Straight flush, ${ONE_EN[a - 2]} high`, `Escalera de color ${to(a)}`);
    case 7: return tr(`Four ${ALL_EN[a - 2]}`, `Póker de ${ALL_ES[a - 2]}`);
    case 6: return tr(`Full house: ${ALL_EN[a - 2]} and ${ALL_EN[b - 2]}`, `Full de ${ALL_ES[a - 2]} y ${ALL_ES[b - 2]}`);
    case 5: return tr(`Flush, ${ONE_EN[a - 2]} high`, `Color ${to(a)}`);
    case 4: return tr(`Straight to the ${ONE_EN[a - 2]}`, `Escalera ${to(a)}`);
    case 3: return tr(`Three ${ALL_EN[a - 2]}`, `Trío de ${ALL_ES[a - 2]}`);
    case 2: return tr(`${cap(ALL_EN[a - 2])} and ${ALL_EN[b - 2]}`, `${cap(ALL_ES[a - 2])} y ${ALL_ES[b - 2]}`);
    case 1: return tr(`Pair of ${ALL_EN[a - 2]}`, `Pareja de ${ALL_ES[a - 2]}`);
    default: return tr(`${cap(ONE_EN[a - 2])} high`, `Carta alta: ${ONE_ES[a - 2]}`);
  }
}
/** The recorded name of a hand. */
export const handLine = (score: number): Phrase => (categoryOf(score) === 8 && Math.floor(score / 15 ** 4) % 15 === 14 ? 'h/royal' : LINES[categoryOf(score)]);
const LINES: Phrase[] = ['h/high', 'h/pair', 'h/twoPair', 'h/three', 'h/straight', 'h/flush', 'h/fullHouse', 'h/four', 'h/straightFlush'];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Small playing cards for the parts of a game that are written in HTML: boards, hands, lists. */
import { SUIT_SHAPE } from '../kit/paint';
import { cardUrl, rankText } from '../kit/cards';
import { isRed, type Card, type Suit } from '../rules/cards';

/** A suit as a drawing: as a letter some phones would turn it into a coloured emoji. */
export const Pip = ({ suit }: { suit: Suit }) => <svg class="pip" viewBox="0 0 100 100" aria-hidden="true"><path fill="currentColor" d={SUIT_SHAPE[suit]} /></svg>;

/** Rank and suit, black or red. */
export const Face = ({ card }: { card: Card }) => <span class={`mini-face ${isRed(card) ? 'red' : ''}`}><b>{rankText(card.rank)}</b><Pip suit={card.suit} /></span>;

/** A small card that can turn over. */
export function MiniCard({ card, up = true, delay = 0 }: { card: Card; up?: boolean; delay?: number }) {
  return (
    <span class={`mini-card ${up ? 'up' : ''}`} style={{ '--d': `${delay}ms` }}>
      <i style={{ backgroundImage: `url(${cardUrl('back')})` }} />
      <Face card={card} />
    </span>
  );
}

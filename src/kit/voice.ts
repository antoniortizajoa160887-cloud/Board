/** The recorded lines: their words live in phrases.json, their sound in public/art/voice. */
import { say } from '../engine/audio';
import { two, type Two } from '../lang';
import phrases from './phrases.json';

/** The name of a recorded line, such as "g/win". */
export type Phrase = keyof typeof phrases;
export const words = (id: Phrase) => two(phrases[id] as unknown as Two);

/** The voice of the hall. It keeps quiet while somebody else is talking. */
export const announce = (id: Phrase) => void say(id, { gentle: true });

/** Goes through several ways to react, one after the other; null keeps quiet for once. */
const round = (...ids: (Phrase | null)[]) => { let at = 0; return () => ids[at++ % ids.length]; };
export const praise = round('o/well', 'o/nice');
export const comfort = round('g/later', null, 'o/next', null);

/** After a game: true for won, null for a draw. */
export const announceEnd = (won: boolean | null) => announce(won ? 'g/win' : won === null ? 'g/draw' : 'g/later');

/**
 * Picture Bingo (Lotería de la Laguna): 36 original picture cards. Ollie turns them from a shuffled
 * deck and calls each one; everyone covers that picture on their 4 × 4 boards.
 *   Line  first to cover a whole row, column or diagonal
 *   Full  first to cover a whole board; this ends the game
 * Players who finish on the same card split the pot.
 */
import { lines, whole, type Board, type Pot } from './hall';
import { shuffle, type Rng } from './rng';

export const PICS: [id: string, en: string, es: string][] = [
  ['crab', 'The crab', 'El cangrejo'], ['octopus', 'The octopus', 'El pulpo'], ['turtle', 'The sea turtle', 'La tortuga'],
  ['seahorse', 'The seahorse', 'El caballito de mar'], ['starfish', 'The starfish', 'La estrella de mar'], ['dolphin', 'The dolphin', 'El delfín'],
  ['whale', 'The whale', 'La ballena'], ['pelican', 'The pelican', 'El pelícano'], ['flamingo', 'The flamingo', 'El flamenco'],
  ['jellyfish', 'The jellyfish', 'La medusa'], ['puffer', 'The pufferfish', 'El pez globo'], ['shark', 'The shark', 'El tiburón'],
  ['lighthouse', 'The lighthouse', 'El faro'], ['anchor', 'The anchor', 'El ancla'], ['sailboat', 'The sailboat', 'El velero'],
  ['palm', 'The palm tree', 'La palmera'], ['coconut', 'The coconut', 'El coco'], ['pineapple', 'The pineapple', 'La piña'],
  ['shell', 'The seashell', 'La concha'], ['pearl', 'The pearl', 'La perla'], ['chest', 'The treasure chest', 'El cofre'],
  ['parrot', 'The parrot', 'El loro'], ['frog', 'The frog', 'La rana'], ['heron', 'The heron', 'La garza'],
  ['otter', 'The otter', 'La nutria'], ['moon', 'The moon', 'La luna'], ['sun', 'The sun', 'El sol'],
  ['umbrella', 'The beach umbrella', 'La sombrilla'], ['rod', 'The fishing rod', 'La caña de pescar'], ['kite', 'The kite', 'La cometa'],
  ['bucket', 'The bucket', 'La cubeta'], ['sandcastle', 'The sandcastle', 'El castillo de arena'], ['hammock', 'The hammock', 'La hamaca'],
  ['guitar', 'The guitar', 'La guitarra'], ['wave', 'The wave', 'La ola'], ['rainbow', 'The rainbow', 'El arcoíris'],
];
export const PIC_IDS = PICS.map(p => p[0]);
export const picName = (id: string): [en: string, es: string] => {
  const p = PICS.find(q => q[0] === id)!;
  return [p[1], p[2]];
};

export const PIC_POTS: Pot[] = [
  { id: 'five', wins: lines(4) },
  { id: 'full', wins: [whole(4)] },
];

/** A new board: 16 different pictures. */
export const newBoard = (rng: Rng): Board => shuffle([...PIC_IDS], rng).slice(0, 16);

/** Every game: where it lives, what it is called and how to open it. The code of a game loads when it is opened. */
import type { ComponentChildren, FunctionComponent } from 'preact';
import type * as THREE from 'three';
import type { Fx } from '../engine/fx';
import type { Input } from '../engine/input';
import type { Labels } from '../engine/labels';
import type { RoomId } from '../engine/rooms';
import type { Scope } from '../engine/clock';
import type { Stage } from '../engine/stage';
import type { Track } from '../engine/audio';
import type { Two } from '../lang';
import type { Played } from '../state/progress';

export type RoomKey = 'casino' | 'cards' | 'boards' | 'arcade';

export interface GameDef {
  /** Also the name of its poster in public/art/posters. */
  id: string;
  room: RoomKey;
  name: Two;
  tag: Two;
  /** Backdrop and light, when not those of the room. */
  scene?: RoomId;
  music?: Track;
  /** The host's lines for this game only: folders of sound/voice/<language>. */
  voice?: string[];
  load: () => Promise<{ default: GameModule }>;
}

export interface How {
  goal: string;
  steps: [title: string, text: string][];
  tips?: string[];
  /** A small table, such as what pays how much. */
  table?: { title: string; rows: [name: string, pay: string, picture?: string][] };
  /** Things worth a picture of their own: special cards, pieces, enemies. */
  things?: { title: string; tall?: boolean; rows?: boolean; list: [picture: ComponentChildren, name: string, text: string][] };
}

export interface Ctx {
  def: GameDef;
  stage: Stage;
  /** Everything the game puts in the scene goes in here. */
  root: THREE.Group;
  scope: Scope;
  input: Input;
  fx: Fx;
  labels: Labels;
  /** Leaves for the hall. */
  exit(): void;
  /** Opens the instructions. */
  how(): void;
  /** Counts a finished round for level, quests, trophies and best scores. */
  played(p: Played): boolean;
  /** Hands out a trophy. */
  feat(id: string): void;
  toast(text: string, kind?: 'info' | 'good' | 'bad'): void;
  /** The chips do not reach for anything: the house offers some. */
  broke(): void;
  /** Loading progress while the game opens, 0 to 1. */
  loading(k: number): void;
}

export interface GameView {
  /** The buttons and numbers around the table. */
  Hud: FunctionComponent;
  /** Something between the title bar and the buttons: extra tabs, a menu entry. */
  menu?: () => ComponentChildren;
  /** The back button; return true to stay in the game. */
  onBack?: () => boolean;
  /** The game itself, for the screen checks in `?test=1`. */
  test?: unknown;
}

export interface GameModule {
  how: () => How;
  open(ctx: Ctx): GameView | Promise<GameView>;
}

export const ROOMS: { id: RoomKey; name: Two; text: Two }[] = [
  { id: 'casino', name: ['Casino', 'Casino'], text: ['Tables, slots and bingo, all with play chips', 'Mesas, tragamonedas y bingo, todo con fichas de juego'] },
  { id: 'cards', name: ['Card Lounge', 'Salón de Cartas'], text: ['Card and dice games against the lagoon crew', 'Juegos de cartas y dados contra la gente de la laguna'] },
  { id: 'boards', name: ['Board Harbor', 'Puerto de Tableros'], text: ['Classic boards and a harbor to buy up', 'Tableros clásicos y un puerto entero por comprar'] },
  { id: 'arcade', name: ['Arcade', 'Arcade'], text: ['Quick hands and high scores', 'Manos rápidas y récords'] },
];

export const GAMES: GameDef[] = [
  { id: 'blackjack', room: 'casino', name: ['Blackjack', 'Blackjack'], tag: ['Get close to 21 and beat Ollie', 'Acércate a 21 y gánale a Ollie'], voice: ['bj'], load: () => import('./blackjack') },
  { id: 'roulette', room: 'casino', name: ['Roulette', 'Ruleta'], tag: ['Bet on where the ball will land', 'Apuesta dónde caerá la bola'], voice: ['r'], load: () => import('./roulette') },
  { id: 'baccarat', room: 'casino', name: ['Baccarat', 'Baccarat'], tag: ['Player or Banker: who gets closer to 9?', 'Jugador o banca: ¿quién se acerca más a 9?'], voice: ['ba'], load: () => import('./baccarat') },
  { id: 'craps', room: 'casino', name: ['Craps', 'Craps'], tag: ['Throw the dice yourself', 'Tira tú los dados'], voice: ['cr'], load: () => import('./craps') },
  { id: 'slots-nights', room: 'casino', name: ['Lagoon Nights', 'Noches de la Laguna'], tag: ['Moons, free spins and the jackpot', 'Lunas, giros gratis y el jackpot'], load: () => import('./slots-nights') },
  { id: 'slots-classic', room: 'casino', name: ['Anchor Sevens', 'Sietes y Anclas'], tag: ['Three reels, and you may hold them', 'Tres rodillos que puedes retener'], load: () => import('./slots-classic') },
  { id: 'slots-reef', room: 'casino', name: ['Coral Cascade', 'Cascada de Coral'], tag: ['Eight alike burst and more fall in', 'Ocho iguales estallan y caen más'], load: () => import('./slots-reef') },
  { id: 'video-poker', room: 'casino', name: ['Video Poker', 'Video Póquer'], tag: ['Hold the good cards and draw new ones', 'Guarda las buenas y cambia las demás'], voice: ['h'], load: () => import('./video-poker') },
  { id: 'holdem', room: 'casino', name: ["Texas Hold'em", "Texas Hold'em"], tag: ['Real poker against four friends', 'Póker de verdad contra cuatro amigos'], voice: ['po', 'h'], load: () => import('./holdem') },
  { id: 'bingo', room: 'casino', name: ['Bingo', 'Bingo'], tag: ['75 balls, three pots, four friends', '75 bolas, tres pozos, cuatro amigos'], voice: ['n', 'pot'], load: () => import('./bingo') },
  { id: 'poker-bingo', room: 'casino', name: ['Poker Bingo', 'Bingo Póquer'], tag: ['24 boards and four pots', '24 tablas y cuatro pozos'], voice: ['c', 'pot'], load: () => import('./poker-bingo') },
  { id: 'picture-bingo', room: 'casino', name: ['Picture Bingo', 'Lotería de la Laguna'], tag: ['36 painted cards to cover', '36 cartas pintadas para marcar'], voice: ['pic'], load: () => import('./picture-bingo') },
  { id: 'keno', room: 'casino', name: ['Keno', 'Keno'], tag: ['Pick up to ten numbers', 'Elige hasta diez números'], load: () => import('./keno') },
  { id: 'colors', room: 'cards', name: ['Crazy Colors', 'Colores Locos'], tag: ['Match, stack and swap', 'Combina, acumula y cambia'], voice: ['a'], load: () => import('./colors') },
  { id: 'rummy', room: 'cards', name: ['Rummy', 'Rummy'], tag: ['Sets and runs with friends', 'Grupos y escaleras con amigos'], load: () => import('./rummy') },
  { id: 'go-fish', room: 'cards', name: ['Go Fish', 'A Pescar'], tag: ['Catch cards in a real pond', 'Pesca cartas en un estanque'], load: () => import('./go-fish') },
  { id: 'solitaire', room: 'cards', name: ['Solitaire', 'Solitario'], tag: ['Deals that can always be won', 'Repartos que siempre se ganan'], load: () => import('./solitaire') },
  { id: 'five-dice', room: 'cards', name: ['Five Dice', 'Cinco Dados'], tag: ['Three throws, thirteen boxes', 'Tres tiradas, trece casillas'], load: () => import('./five-dice') },
  { id: 'memory', room: 'cards', name: ['Memory', 'Memoria'], tag: ['Pairs on the beach, and a tricky tide', 'Parejas en la playa y una marea traviesa'], voice: ['pic'], load: () => import('./memory') },
  { id: 'pearl-diver', room: 'cards', scene: 'sea', name: ['Pearl Diver', 'Buscador de Perlas'], tag: ['One dive deeper, or up with the pearls?', '¿Más hondo, o arriba con las perlas?'], load: () => import('./pearl-diver') },
  { id: 'checkers', room: 'boards', name: ['Checkers', 'Damas'], tag: ['Jump over their pieces and get a crown', 'Salta sobre sus piezas y gana la corona'], voice: ['a'], load: () => import('./checkers') },
  { id: 'flip', room: 'boards', name: ['Flip', 'Voltea'], tag: ['Trap a line and turn it white', 'Atrapa una línea y vuélvela blanca'], load: () => import('./flip') },
  { id: 'chess', room: 'boards', name: ['Chess', 'Ajedrez'], tag: ['Corner the king', 'Acorrala al rey'], voice: ['a'], load: () => import('./chess') },
  { id: 'four', room: 'boards', name: ['Four in a Row', 'Cuatro en Línea'], tag: ['Drop discs, line up four', 'Suelta discos y alinea cuatro'], load: () => import('./four') },
  { id: 'stars', room: 'boards', name: ['Star Checkers', 'Damas Estrella'], tag: ['Jump across the star', 'Cruza la estrella a saltos'], load: () => import('./stars') },
  { id: 'dominoes', room: 'boards', name: ['Dominoes', 'Dominó'], tag: ['Match the ends and empty your hand', 'Junta los números y vacía tu mano'], load: () => import('./dominoes') },
  { id: 'fleet', room: 'boards', name: ['Sea Fleet', 'Flota Marina'], tag: ['Hide your ships, find the others', 'Esconde tus barcos y busca los otros'], voice: ['a'], load: () => import('./fleet') },
  { id: 'race', room: 'boards', name: ['Turtle Race', 'Carrera de Tortugas'], tag: ['Around the lagoon to the pearl', 'Una vuelta a la laguna hasta la perla'], load: () => import('./race') },
  { id: 'tycoon', room: 'boards', name: ['Harbor Tycoon', 'Magnate del Puerto'], tag: ['Buy, build and trade around the harbor', 'Compra, edifica y negocia en el puerto'], load: () => import('./tycoon') },
  { id: 'blocks', room: 'arcade', scene: 'reef', name: ['Reef Blocks', 'Bloques del Arrecife'], tag: ['Fill the rows before the tank is full', 'Llena filas antes de que se llene el tanque'], load: () => import('./blocks') },
  { id: 'maze', room: 'arcade', name: ['Pearl Garden', 'Jardín de Perlas'], tag: ['Swim the hedges, puff up against jellyfish', 'Nada entre setos e ínflate ante las medusas'], load: () => import('./maze') },
  { id: 'breaker', room: 'arcade', name: ['Glass Breaker', 'Rompecristales'], tag: ['Smash the glass wall with a ball of fire', 'Rompe el muro de cristal con una bola de fuego'], load: () => import('./breaker') },
  { id: 'bubbles', room: 'arcade', name: ['Bubble Arch', 'Arco de Burbujas'], tag: ['Burst the glass and free the baby turtles', 'Revienta el cristal y libera a las tortuguitas'], load: () => import('./bubbles') },
  { id: 'eel', room: 'arcade', scene: 'sea', name: ['Electric Eel', 'Anguila Eléctrica'], tag: ['Swim rings of lightning, light the dark reef', 'Forma anillos de rayos e ilumina el arrecife'], load: () => import('./eel') },
  { id: 'zip', room: 'arcade', scene: 'lagoon', name: ['Zip', 'Zip'], tag: ['Sixteen levels in jet shoes', 'Dieciséis niveles con tenis turbo'], load: () => import('./zip') },
  { id: 'storm', room: 'arcade', scene: 'lagoon', name: ['Storm Fort', 'Fuerte Tormenta'], tag: ['Four missions, four giant captains', 'Cuatro misiones, cuatro capitanes gigantes'], load: () => import('./storm') },
  { id: 'wheel', room: 'casino', name: ['Lagoon Wheel', 'Rueda de la Laguna'], tag: ['Push the big wheel and see where it stops', 'Empuja la rueda grande y mira dónde se para'], voice: ['w'], load: () => import('./wheel') },
];
export const gameById = (id: string) => GAMES.find(g => g.id === id);

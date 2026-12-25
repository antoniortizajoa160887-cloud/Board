/** Choosing boards, and copying a printed one. */
import { signal } from '@preact/signals';
import { useState } from 'preact/hooks';
import { sfx } from '../../engine/audio';
import { tr, two, type Two } from '../../lang';
import type { Card, Suit } from '../../rules/cards';
import { ALL_CARDS, cardKey, cardOf, NUMBERED, SET_SIZE } from '../../rules/pokerBingo';
import { makeRng, shuffle } from '../../rules/rng';
import { profile } from '../../state/save';
import { Btn, Segment, Sheet } from '../../ui/parts';
import { Icon } from '../../ui/icons';
import { Face, Pip } from '../../ui/pips';
import { rankText } from '../../kit/cards';
import { boardTitle, type PokerBingo } from './play';

type Tab = 'one' | 'two' | 'mine';
const tab = signal<Tab>('one');
/** The board of the player's own that is being changed; undefined makes a new one. */
const editing = signal<number | undefined>(undefined);

export function Picker({ t }: { t: PokerBingo }) {
  const have = t.picked.value, many = t.many.value;
  const list = tab.value === 'mine' ? profile.myBoards.map((_, i) => `m${i}`) : Array.from({ length: SET_SIZE }, (_, i) => String(i + 1 + (tab.value === 'two' ? SET_SIZE : 0)));
  const make = (i?: number) => { editing.value = i; t.sheet.value = 'make'; };
  return (
    <Sheet class="picker" title={<>{tr('Your boards', 'Tus tablas')}<small>{tr(`${have.length} of ${many} chosen`, `${have.length} de ${many} elegidas`)}</small></>} onClose={() => t.donePicking()}
      foot={<div class="row"><Btn kind="glass" size="big" icon="again" sound={null} onClick={() => t.mix()}>{tr('Mix', 'Otras')}</Btn><Btn kind="gold" size="big" onClick={() => t.donePicking()}>{tr('Done', 'Listo')}</Btn></div>}>
      <div class="pick-top">
        <Segment<Tab> value={tab.value} onChange={v => { tab.value = v; }} label={tr('Which boards', 'Qué tablas')} options={[['one', '1–12'], ['two', '13–24'], ['mine', tr('My boards', 'Mis tablas')]]} />
        <Segment value={many} options={[1, 2, 3, 4].map(n => [n, String(n)] as [number, string])} onChange={n => t.setMany(n)} label={tr('How many boards', 'Cuántas tablas')} />
      </div>
      {tab.value === 'mine' && <p class="note">{tr('Copy a board you have at home, card by card, and play with it here.', 'Copia una tabla que tengas en casa, carta por carta, y juega con ella aquí.')}</p>}
      <div class="gallery">
        {list.map(id => {
          const cells = id[0] === 'm' ? profile.myBoards[Number(id.slice(1))].cells : NUMBERED[Number(id) - 1], on = have.includes(id);
          return (
            <div key={id} class={`tile ${on ? 'on' : ''}`}>
              <button type="button" class="pick-board" aria-pressed={on} onClick={() => t.toggle(id)}>
                <span class="board-name">{boardTitle(id)}{on && <Icon name="check" size={18} />}</span>
                <span class="small-cells">{cells.map((c, i) => <span key={i}><Face card={cardOf(c)} /></span>)}</span>
              </button>
              {id[0] === 'm' && <Btn size="small" kind="plain" icon="brush" onClick={() => make(Number(id.slice(1)))}>{tr('Change', 'Cambiar')}</Btn>}
            </div>
          );
        })}
        {tab.value === 'mine' && <button type="button" class="tile new" onClick={() => { sfx('tap'); make(); }}><Icon name="plus" size={34} />{tr('Make a board', 'Crear una tabla')}</button>}
      </div>
    </Sheet>
  );
}

const SUITS: [Suit, Two][] = [['S', ['Spades', 'Picas']], ['H', ['Hearts', 'Corazones']], ['D', ['Diamonds', 'Diamantes']], ['C', ['Clubs', 'Tréboles']]];
const RANKS = [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];

export function Maker({ t }: { t: PokerBingo }) {
  const index = editing.value, old = index === undefined ? undefined : profile.myBoards[index];
  const [name, setName] = useState(old?.name ?? `${tr('My board', 'Mi tabla')} ${profile.myBoards.length + 1}`);
  const [cells, setCells] = useState<string[]>(old ? [...old.cells] : Array(25).fill(''));
  const [at, setAt] = useState(0);
  const [suit, setSuit] = useState<Suit>('S');
  const [sure, setSure] = useState(false);
  const left = cells.filter(c => !c).length;
  const put = (card: Card) => {
    const key = cardKey(card), next = [...cells];
    next[at] = key;
    setCells(next);
    sfx('pick');
    // On to the next empty place, the way one reads a board.
    for (let i = 1; i <= 25; i++) if (!next[(at + i) % 25]) { setAt((at + i) % 25); break; }
  };
  const fill = () => {
    const rest = shuffle(ALL_CARDS.filter(c => !cells.includes(c)), makeRng((Math.random() * 2 ** 32) >>> 0));
    setCells(cells.map(c => c || rest.pop()!));
    sfx('shuffle', { vol: 0.5 });
  };
  const back = () => { t.sheet.value = 'pick'; };
  const store = () => { tab.value = 'mine'; t.keep({ name: name.trim() || tr('My board', 'Mi tabla'), cells }, index); sfx('build', { vol: 0.5 }); back(); };
  return (
    <Sheet class="maker" title={old ? tr('Change board', 'Cambiar tabla') : tr('Make a board', 'Crear una tabla')} onClose={back}
      foot={
        <div class="row">
          {left ? <Btn kind="glass" size="big" onClick={fill} sound={null}>{tr('Fill the rest', 'Completar')}</Btn>
            : old ? <Btn kind="coral" size="big" onClick={() => { if (sure) { t.drop(index!); back(); } else setSure(true); }}>{sure ? tr('Really delete?', '¿Borrarla?') : tr('Delete', 'Borrar')}</Btn>
              : <Btn kind="glass" size="big" onClick={() => { setCells(Array(25).fill('')); setAt(0); }}>{tr('Clear', 'Vaciar')}</Btn>}
          <Btn kind="gold" size="big" disabled={left > 0} onClick={store} sound={null}>{left ? tr(`${left} to go`, `Faltan ${left}`) : tr('Save', 'Guardar')}</Btn>
        </div>
      }>
      <label class="name-line"><span>{tr('Name', 'Nombre')}</span><input type="text" maxLength={18} value={name} onInput={e => setName(e.currentTarget.value)} /></label>
      <div class="make-cells">
        {cells.map((c, i) => <button type="button" key={i} class={i === at ? 'at' : ''} aria-label={`${Math.floor(i / 5) + 1}, ${i % 5 + 1}`} onClick={() => { sfx('tap'); setAt(i); if (c) setSuit(cardOf(c).suit); }}>{c && <Face card={cardOf(c)} />}</button>)}
      </div>
      <div class="make-suits">
        {SUITS.map(([s, n]) => <button type="button" key={s} class={`${s === 'H' || s === 'D' ? 'red' : ''} ${s === suit ? 'on' : ''}`} aria-pressed={s === suit} aria-label={two(n)} onClick={() => { sfx('tap'); setSuit(s); }}><Pip suit={s} /></button>)}
      </div>
      <div class="make-ranks">
        {RANKS.map(rank => { const used = cells.includes(cardKey({ rank, suit } as Card)); return <button type="button" key={rank} disabled={used} class={suit === 'H' || suit === 'D' ? 'red' : ''} onClick={() => put({ rank, suit } as Card)}>{rankText(rank)}</button>; })}
        <button type="button" disabled={!cells[at]} aria-label={tr('Empty this place', 'Vaciar este lugar')} onClick={() => { sfx('back'); setCells(cells.map((c, i) => (i === at ? '' : c))); }}><Icon name="close" size={20} /></button>
      </div>
    </Sheet>
  );
}

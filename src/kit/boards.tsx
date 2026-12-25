/** The lower half of the calling games: friends, the player's boards, and the buttons. */
import type { ComponentChildren } from 'preact';
import { art } from '../engine/assets';
import { num, tr } from '../lang';
import type { Board } from '../rules/hall';
import { chips } from '../state/save';
import { BetStepper, Btn, IconBtn, Segment, Toggle } from '../ui/parts';
import { MAX_BOARDS, type Calling } from './calling';

/** Friends at the table: who plays, how close they are, what they won. Before a game a tap invites or sends home. */
export function Crew({ t }: { t: Calling }) {
  const phase = t.phase.value, setup = phase === 'setup';
  return (
    <div class="crew">
      {t.crew.value.map(f => {
        const near = f.on && phase === 'play' && f.near > 0 ? f.near : 0;
        const mood = !f.on ? 'bust' : f.won.length ? 'cheer' : near === 1 ? 'glad' : phase === 'over' ? 'hmm' : 'bust';
        const note = !f.on ? (setup ? tr('Invite', 'Invitar') : tr('Away', 'Fuera'))
          : f.won.length > 1 ? tr(`${f.won.length} pots`, `${f.won.length} pozos`) : f.won.length ? t.potName(f.won[0], true)
          : near ? tr(`${near} to go`, near === 1 ? 'Falta 1' : `Faltan ${near}`)
          : f.boards.length ? tr(`${f.boards.length} ${f.boards.length === 1 ? 'card' : 'cards'}`, `${f.boards.length} ${f.boards.length === 1 ? 'cartón' : 'cartones'}`) : tr('Playing', 'Juega');
        return (
          <button type="button" key={f.who} class={`friend${f.on ? '' : ' away'}${near === 1 ? ' hot' : ''}${f.won.length ? ' won' : ''}`} disabled={!setup} aria-pressed={f.on} onClick={() => t.invite(f.who)}>
            <span class="face"><img src={art(`who/${f.who}-${mood}.webp`)} alt="" /></span>
            <span class="tell"><b>{f.name}</b><small>{note}</small></span>
          </button>
        );
      })}
    </div>
  );
}

/** What the menu of these games offers besides the usual things. */
export function HallMenu({ t }: { t: Calling }) {
  return (
    <>
      <Toggle value={t.quick.value} onChange={v => t.setQuick(v)} label={tr('Fast calling', 'Cantar rápido')} note={tr('Ollie takes less time between two calls.', 'Ollie espera menos entre una y otra.')} />
      <Toggle value={t.byHand.value} onChange={v => t.setByHand(v)} label={tr('I cover them myself', 'Los marco yo')} note={tr('Tap what was called. You never lose a pot by missing one.', 'Toca lo que se canta. Si se te pasa uno, no pierdes ningún pozo.')} />
    </>
  );
}

interface GridProps {
  t: Calling;
  board: Board;
  index: number;
  side: number;
  class?: string;
  head?: ComponentChildren;
  /** What a cell shows, and how it is read out. */
  face: (id: string, cell: number) => ComponentChildren;
  read: (id: string) => string;
}

/** One board. A called cell glows until it is covered: by a tap, or by itself a moment later. */
export function BoardGrid({ t, board, index, side, class: cls = '', head, face, read }: GridProps) {
  const called = t.called.value, covered = t.covered.value, lit = t.lit.value[index];
  return (
    <div class={`board ${cls}`} style={{ '--side': side }}>
      {head}
      <div class="cells">
        {board.map((id, i) => {
          const on = !id || covered.has(id), hot = !on && called.has(id);
          return (
            <button type="button" key={i} tabIndex={hot ? 0 : -1} aria-label={id ? `${read(id)}${on ? tr(', covered', ', marcado') : ''}` : tr('Free', 'Libre')}
              class={`cell${on ? ' on' : ''}${hot ? ' hot' : ''}${id ? '' : ' free'}${lit?.has(i) ? ' lit' : ''}`} onClick={() => t.cover(id)}>
              {face(id, i)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface DockProps {
  t: Calling;
  board: (b: Board, i: number) => ComponentChildren;
  /** Takes the place of the boards, for example while poker hands are compared. */
  instead?: ComponentChildren;
  /** The button that changes the boards, and what one call is named. */
  pick: ComponentChildren;
  unit: string;
  /** What one card costs is called "each card", or "each board". */
  each?: string;
}

export function HallDock({ t, board, instead, pick, unit, each }: DockProps) {
  const phase = t.phase.value, mine = t.mine.value;
  return (
    <div class={`dock hall-dock ${phase === 'play' ? 'live' : ''}`} data-edge="bottom">
      <div class="dock-in">
        <Crew t={t} />
        {instead ?? <div class={`boards scroll n${mine.length}`}>{mine.map(board)}</div>}
        {phase === 'setup' ? <Setup t={t} pick={pick} each={each} /> : phase === 'over' ? <Over t={t} pick={pick} /> : <Playing t={t} unit={unit} />}
      </div>
    </div>
  );
}

function Setup({ t, pick, each }: { t: Calling; pick: ComponentChildren; each?: string }) {
  const many = Array.from({ length: MAX_BOARDS }, (_, i) => [i + 1, String(i + 1)] as [number, string]);
  return (
    <>
      <div class="row set-row">
        <Segment value={t.many.value} options={many} onChange={n => t.setMany(n)} label={tr('How many cards', 'Cuántos cartones')} />
        <BetStepper value={t.price} steps={t.prices} onChange={v => t.setPrice(t.prices.indexOf(v))} title={each ?? tr('Each card', 'Cada cartón')} />
      </div>
      <div class="row">
        {pick}
        <Btn kind="gold" size="big" onClick={() => t.start()} sound={null}>{tr('Play', 'Jugar')} · {num(t.cost)}</Btn>
      </div>
    </>
  );
}

function Over({ t, pick }: { t: Calling; pick: ComponentChildren }) {
  const r = t.result.value, poor = chips.value < t.cost;
  const net = r ? r.got - r.paid : 0;
  return (
    <>
      <div class={`hint-line ${net > 0 ? 'good' : ''}`} role="status">
        {!r ? '' : r.got ? <>{tr('You won', 'Ganaste')} <b>{num(r.got)}</b>{net > 0 ? '' : tr(` of ${num(r.paid)} paid`, ` de ${num(r.paid)} pagadas`)}</> : tr('No pot for you this time.', 'Esta vez no ganaste ningún pozo.')}
      </div>
      <div class="row">
        {pick}
        <Btn kind="gold" size="big" onClick={() => t.start()} sound={null} disabled={poor}>{tr('Again', 'Otra vez')} · {num(t.cost)}</Btn>
      </div>
    </>
  );
}

function Playing({ t, unit }: { t: Calling; unit: string }) {
  const near = t.myNear(), n = t.calls.value;
  return (
    <div class="row now-row">
      <div class="now" role="status">
        <b>{n ? `${unit} ${n}` : tr('Here we go!', '¡Empezamos!')}</b>
        {n && near && near.left < 5 ? <small>{near.left === 1 ? tr(`You need just 1 for ${t.potName(near.pot)}`, `Te falta solo 1 para ${t.potName(near.pot)}`) : tr(`You need ${near.left} for ${t.potName(near.pot)}`, `Te faltan ${near.left} para ${t.potName(near.pot)}`)}</small> : null}
      </div>
      <IconBtn icon="bolt" label={tr('Fast calling', 'Cantar rápido')} class={t.quick.value ? 'on' : ''} onClick={() => t.setQuick(!t.quick.value)} />
    </div>
  );
}

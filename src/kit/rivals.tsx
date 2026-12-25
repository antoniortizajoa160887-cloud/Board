/** Choosing who plays with you: a row of faces, and one line about the chosen friend. */
import type { CharacterId } from '../engine/assets';
import { two, type Two } from '../lang';
import { Face } from '../ui/parts';

export interface Rival { who: CharacterId; name: Two; note: Two }
export const pal = (who: CharacterId, name: string, note: Two): Rival => ({ who, name: [name, name], note });

export function RivalPick<T extends string>({ list, value, onChange, label }: { list: Record<T, Rival>; value: T; onChange: (v: T) => void; label: string }) {
  const ids = Object.keys(list) as T[];
  return (
    <div class="opts">
      <p class="opt-name">{label}</p>
      <div class="rivals" role="radiogroup" aria-label={label} style={{ '--n': ids.length }}>
        {ids.map(id => (
          <button key={id} role="radio" aria-checked={value === id} class={value === id ? 'on' : ''} onClick={() => onChange(id)}>
            <Face who={list[id].who} mood={value === id ? 'glad' : 'bust'} size={64} /><span>{two(list[id].name)}</span>
          </button>
        ))}
      </div>
      <p class="note">{two(list[value].note)}</p>
    </div>
  );
}

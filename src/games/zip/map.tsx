/** Zip's screens: the worlds with their levels, the bar while he runs, and the card at the goal. */
import { sheet } from '../../app';
import { Btn, Face, IconBtn } from '../../ui/parts';
import { Icon } from '../../ui/icons';
import { Hearts } from '../../kit/arcade';
import { art } from '../../engine/assets';
import { num, tr, two } from '../../lang';
import { LEVELS, WORLDS } from '../../rules/zipLevels';
import { Zip } from './play';

const SUN = 'M12 21.2 4.1 16.4C2 13 2.3 8.6 5 5.6c.7 1 1.2 1.6 1.7 2C6.9 5.6 7.7 3.9 9 2.7c.6 1.3 1 2.2 1.2 3.2C10.7 4.3 11.3 3.1 12 2c.7 1.1 1.3 2.3 1.8 3.9.2-1 .6-1.9 1.2-3.2 1.3 1.2 2.1 2.9 2.3 4.9.5-.4 1-1 1.7-2 2.7 3 3 7.4.9 10.8Z';
export const SunShell = ({ on, size = 24 }: { on: boolean; size?: number }) => <svg class={`zip-sun ${on ? 'on' : ''}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={SUN} /><path class="ribs" d="M12 20.5V5M12 20.5 8 7.5M12 20.5l4-13M12 20.5 5 9.5M12 20.5l7-11" /></svg>;
export const Stars = ({ n, size = 16 }: { n: number; size?: number }) => <span class="zip-stars" role="img" aria-label={tr(`${n} of 3 stars`, `${n} de 3 estrellas`)}>{[0, 1, 2].map(i => <i key={i} class={i < n ? 'on' : ''}><Icon name="star" size={size} /></i>)}</span>;
export const Pearl = () => <i class="zip-pearl" aria-hidden="true" />;

/** The first screen: one world at a time, its beginning lies behind the card. */
export function ZipMap({ g }: { g: Zip }) {
  const i = g.pick.value, stars = g.stars.value, w = Math.floor(i / 4), info = LEVELS[i], open = g.isOpen(i), best = g.times.value[i];
  return (
    <div class="zip-map" data-edge="bottom" role="dialog" aria-label={tr('Choose a level', 'Elige un nivel')}>
      <header>
        <IconBtn icon="back" label={tr('World before', 'Mundo anterior')} onClick={() => g.world(-1)} />
        <div><h2>{two(WORLDS[w].name)}</h2><span class="zip-dots" aria-hidden="true">{WORLDS.map((_, n) => <i key={n} class={n === w ? 'on' : ''} />)}</span></div>
        <IconBtn icon="next" label={tr('Next world', 'Mundo siguiente')} onClick={() => g.world(1)} />
      </header>
      <ol>
        {WORLDS[w].levels.map((l, n) => {
          const k = w * 4 + n, free = g.isOpen(k), s = stars[k];
          return (
            <li key={k} class={`${free ? '' : 'shut'} ${s ? 'done' : ''} ${k === i ? 'here' : ''}`}>
              <button type="button" aria-label={`${two(l.name)}${free ? '' : `, ${tr('locked', 'cerrado')}`}`} aria-pressed={k === i} onClick={() => g.choose(k)}>
                {!free ? <Icon name="lock" size={24} /> : l.chase ? <img src={art('how/puffer.webp')} alt="" width="50" height="50" /> : <b>{n + 1}</b>}
              </button>
              <Stars n={s} />
            </li>
          );
        })}
      </ol>
      <p><b>{two(info.name)}</b><span>{!open ? tr(`Finish “${two(LEVELS[i - 1].name)}” first`, `Primero termina “${two(LEVELS[i - 1].name)}”`) : best ? `${tr('Best time', 'Mejor tiempo')} ${Zip.clock(best)}` : info.chase ? tr('A giant pufferfish is after you!', '¡Un pez globo gigante te persigue!') : tr('Not finished yet', 'Aún sin terminar')}</span></p>
      <Btn kind="gold" size="big" wide icon={open ? 'play' : 'lock'} disabled={!open} onClick={() => g.go()}>{open ? tr('Run!', '¡A correr!') : tr('Locked', 'Cerrado')}</Btn>
    </div>
  );
}

/** While running: pearls, the three sun shells and the hearts, and how far it still is. */
export function ZipBar({ g }: { g: Zip }) {
  if (g.phase.value === 'ready') { const all = g.stars.value.reduce((a, b) => a + b, 0); return <div class="arc-bar zip-bar"><div class="arc-side" /><div class="zip-total"><Icon name="star" size={22} /><b>{num(all)}</b><small>/ {num(LEVELS.length * 3)}</small></div><div class="arc-side far" /></div>; }
  return (
    <div class="arc-bar zip-bar" data-edge="top">
      <div class="arc-side"><Hearts n={g.lives.value} of={g.full} /></div>
      <div class="zip-shells" role="img" aria-label={tr(`${g.shells.value.filter(Boolean).length} of 3 sun shells`, `${g.shells.value.filter(Boolean).length} de 3 conchas de sol`)}>{g.shells.value.map((on, i) => <SunShell key={i} on={on} size={30} />)}</div>
      <div class="arc-side far"><span class="zip-count"><Pearl /><b>{num(g.pearls.value)}</b></span></div>
      <div class="zip-way" aria-hidden="true"><i style={{ left: `${g.way.value}%` }} /></div>
    </div>
  );
}

export function ZipDone({ g }: { g: Zip }) {
  const d = g.done.value; if (!d) return null; const i = g.pick.value, last = i === LEVELS.length - 1, row = (on: boolean, text: string) => <li class={on ? 'on' : ''}><Icon name={on ? 'check' : 'close'} size={18} />{text}</li>;
  return (
    <div class="scrim end">
      <div class="end-card good zip-done" role="dialog" aria-modal="true">
        <div class="end-face"><Face who="zip" mood="cheer" size={168} /></div>
        <h2>{two(LEVELS[i].name)}</h2>
        <div class="zip-three" role="img" aria-label={tr(`${d.stars} of 3 stars`, `${d.stars} de 3 estrellas`)}>{[0, 1, 2].map(k => <i key={k} class={k < d.stars ? 'on' : ''}><Icon name="star" size={54} /></i>)}</div>
        <ul>{row(true, tr('Reached the golden shell', 'Llegaste a la concha dorada'))}{row(d.shells, tr('All three sun shells', 'Las tres conchas de sol'))}{row(d.clean, tr('No heart lost', 'Sin perder un corazón'))}</ul>
        <dl>
          <div><dt>{tr('Time', 'Tiempo')}</dt><dd>{Zip.clock(d.time)}{d.best && <em>{tr('New best', 'Nuevo récord')}</em>}</dd></div>
          <div><dt>{tr('Pearls', 'Perlas')}</dt><dd>{num(d.pearls)}</dd></div>
          <div><dt>{tr('Chips', 'Fichas')}</dt><dd>+{num(d.gain)}</dd></div>
        </dl>
        <div class="end-btns">
          {!last && <Btn kind="gold" size="big" wide icon="play" onClick={() => g.next()}>{tr('Next level', 'Siguiente nivel')}</Btn>}
          <div class="zip-two"><Btn kind={last ? 'gold' : 'glass'} icon="again" onClick={() => g.again()}>{tr('Again', 'Otra vez')}</Btn><Btn kind="glass" icon="map" onClick={() => g.map()}>{tr('Map', 'Mapa')}</Btn></div>
        </div>
      </div>
    </div>
  );
}
export const ZipRest = ({ g }: { g: Zip }) => <><Btn kind="glass" wide icon="again" onClick={() => g.again()}>{tr('Start the level again', 'Reiniciar el nivel')}</Btn><Btn kind="glass" wide icon="map" onClick={() => { sheet.value = null; g.map(); }}>{tr('Map', 'Mapa')}</Btn></>;

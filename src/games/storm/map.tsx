/** Storm Fort's screens: the four missions, the bar while playing, and the card after a captain is beaten. */
import { sheet } from '../../app';
import { art } from '../../engine/assets';
import { Hearts } from '../../kit/arcade';
import { num, tr, two } from '../../lang';
import { FULL } from '../../rules/storm';
import { MISSIONS } from '../../rules/stormLevels';
import { Btn, Face, Toggle } from '../../ui/parts';
import { Icon } from '../../ui/icons';
import { Stars } from '../zip/map';
import { Zip } from '../zip/play';
import { CAPTAINS, type Storm } from './play';
import { Medal } from './signs';

/** The first screen: the captains wait in a row; behind the card lies the beginning of the chosen mission. */
export function StormMap({ g }: { g: Storm }) {
  const i = g.pick.value, info = MISSIONS[i], open = g.isOpen(i), top = g.tops.value[i];
  return (
    <div class="zip-map storm-map" data-edge="bottom" role="dialog" aria-label={tr('Choose a mission', 'Elige una misión')}>
      <ol>
        {MISSIONS.map((m, k) => {
          const free = g.isOpen(k);
          return (
            <li key={k} class={`${free ? '' : 'shut'} ${g.stars.value[k] ? 'done' : ''} ${k === i ? 'here' : ''}`}>
              <button type="button" aria-label={`${two(m.name)}${free ? '' : `, ${tr('locked', 'cerrado')}`}`} aria-pressed={k === i} onClick={() => g.choose(k)}>
                <img src={art(`how/cap-${m.boss}.webp`)} alt="" width="64" height="64" />{!free && <Icon name="lock" size={24} />}
              </button>
              <Stars n={g.stars.value[k]} />
            </li>
          );
        })}
      </ol>
      <h2>{two(info.name)}</h2>
      <p>{open ? two(info.about) : tr(`Finish “${two(MISSIONS[i - 1].name)}” first.`, `Primero termina “${two(MISSIONS[i - 1].name)}”.`)}{open && top > 0 && <em>{tr('Best', 'Récord')} {num(top)}</em>}</p>
      <Toggle value={!!g.help.value} onChange={v => g.setHelp(v ? 1 : 0)} label={tr('Zip aims and shoots by himself', 'Zip apunta y dispara solo')} />
      <Btn kind="gold" size="big" wide icon={open ? 'play' : 'lock'} disabled={!open} onClick={() => g.go()}>{open ? tr('Start mission', 'Empezar misión') : tr('Locked', 'Cerrado')}</Btn>
    </div>
  );
}

/** While playing: hearts, points and the weapon; below them how far it is, or how the captain is doing. */
export function StormBar({ g }: { g: Storm }) {
  if (g.phase.value === 'ready') { const all = g.stars.value.reduce((a, b) => a + b, 0); return <div class="arc-bar zip-bar"><div class="arc-side" /><div class="zip-total"><Icon name="star" size={22} /><b>{num(all)}</b><small>/ {num(MISSIONS.length * 3)}</small></div><div class="arc-side far" /></div>; }
  const [w, power] = g.weapon.value, boss = g.boss.value, free = g.freed.value.filter(Boolean).length;
  return (
    <div class="arc-bar storm-bar" data-edge="top">
      <div class="arc-side"><Hearts n={g.lives.value} of={FULL} /></div>
      <div class="arc-score"><b class={g.score.value >= 100000 ? 'long' : ''}>{num(g.score.value)}</b>{g.times.value > 1 && <small class="storm-times">×{g.times.value}</small>}</div>
      <div class="arc-side far"><span class="storm-gun" key={`${w}${power}`}><Medal gift={w} size={38} /><span role="img" aria-label={tr(`Power ${power} of 3`, `Fuerza ${power} de 3`)}>{[1, 2, 3].map(k => <i key={k} class={k <= power ? 'on' : ''} />)}</span></span></div>
      {boss ? (
        <div class={`storm-boss ${boss.dizzy ? 'dizzy' : ''}`}><img src={art(`how/cap-${boss.kind}.webp`)} alt="" width="40" height="40" /><div><b>{two(CAPTAINS[boss.kind])}</b><span role="img" aria-label={`${Math.round(boss.part * 100)}%`}><i style={{ width: `${boss.part * 100}%` }} /></span></div></div>
      ) : (
        <div class="storm-line"><span class="storm-turtles" role="img" aria-label={tr(`${free} of 3 turtles free`, `${free} de 3 tortugas libres`)}>{g.freed.value.map((on, i) => <img key={i} class={on ? 'on' : ''} src={art('how/turtle.webp')} alt="" width="28" height="28" />)}</span><div class="zip-way" aria-hidden="true"><i style={{ left: `${g.way.value}%` }} /></div></div>
      )}
    </div>
  );
}

export function StormDone({ g }: { g: Storm }) {
  const d = g.done.value; if (!d) return null; const i = g.pick.value, last = i === MISSIONS.length - 1, row = (on: boolean, text: string) => <li class={on ? 'on' : ''}><Icon name={on ? 'check' : 'close'} size={18} />{text}</li>;
  return (
    <div class="scrim end">
      <div class="end-card good zip-done" role="dialog" aria-modal="true">
        <div class="end-face"><Face who="zip" mood="cheer" size={168} /></div>
        <h2>{two(MISSIONS[i].name)}</h2>
        <div class="zip-three" role="img" aria-label={tr(`${d.stars} of 3 stars`, `${d.stars} de 3 estrellas`)}>{[0, 1, 2].map(k => <i key={k} class={k < d.stars ? 'on' : ''}><Icon name="star" size={54} /></i>)}</div>
        <ul>{row(true, `${two(CAPTAINS[MISSIONS[i].boss])}: ${tr('beaten', 'vencido')}`)}{row(d.freed === 3, tr(`${d.freed} of 3 turtles free`, `${d.freed} de 3 tortugas libres`))}{row(d.clean, tr('Never out of hearts', 'Nunca sin corazones'))}</ul>
        <dl>
          <div><dt>{tr('Points', 'Puntos')}</dt><dd>{num(d.points)}{d.best && <em>{tr('New best', 'Nuevo récord')}</em>}</dd></div>
          <div><dt>{tr('Time', 'Tiempo')}</dt><dd>{Zip.clock(d.time)}</dd></div>
          <div><dt>{tr('Chips', 'Fichas')}</dt><dd>+{num(d.gain)}</dd></div>
        </dl>
        <div class="end-btns">
          {!last && <Btn kind="gold" size="big" wide icon="play" onClick={() => g.next()}>{tr('Next mission', 'Siguiente misión')}</Btn>}
          <div class="zip-two"><Btn kind={last ? 'gold' : 'glass'} icon="again" onClick={() => g.again()}>{tr('Again', 'Otra vez')}</Btn><Btn kind="glass" icon="map" onClick={() => g.map()}>{tr('Missions', 'Misiones')}</Btn></div>
        </div>
      </div>
    </div>
  );
}
export const StormRest = ({ g }: { g: Storm }) => <><Btn kind="glass" wide icon="again" onClick={() => g.again()}>{tr('Start the mission again', 'Reiniciar la misión')}</Btn><Btn kind="glass" wide icon="map" onClick={() => { sheet.value = null; g.map(); }}>{tr('Missions', 'Misiones')}</Btn></>;

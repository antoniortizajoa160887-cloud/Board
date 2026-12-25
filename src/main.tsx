import './styles/base.css';
import './styles/ui.css';
import './styles/hall.css';
import './styles/game.css';
import './styles/calling.css';
import './styles/lounge.css';
import './styles/arcade.css';
import './styles/zip.css';
import './styles/storm.css';
import './styles/sideways.css';
import { render } from 'preact';
import { back, goHall, open, openGame, sheet, stage, start, fx } from './app';
import { fetchEffects, wakeAudio } from './engine/audio';
import { Aborted, clock } from './engine/clock';
import { picture, warm } from './engine/assets';
import { forgetEnvironments } from './engine/rooms';
import { onBack, turnFreely } from './platform';
import { lang, setLang } from './lang';
import { pref, profile, save, setPref } from './state/save';
import * as updates from './state/update';
import { tell } from './state/progress';
import { App, Backdrop } from './ui/App';
import { measure, watchLayout } from './ui/layout';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const testing = new URLSearchParams(location.search).has('test');

function size() {
  const { clientWidth: w, clientHeight: h } = $('app');
  stage.resize(w, h);
  fx.resize(w, h);
  measure(true);
}

function loop() {
  let last = performance.now();
  const turn = (t: number) => {
    requestAnimationFrame(turn);
    const dt = Math.min(100, t - last);
    last = t;
    if (!document.hidden) stage.tick(dt);
  };
  requestAnimationFrame(turn);
}

async function boot() {
  document.documentElement.lang = lang.value;
  const bar = $('boot').querySelector<HTMLElement>('.bar i')!;
  let done = 0;
  const jobs = [
    document.fonts.load('400 40px Limelight', 'Lucky Lagoon'), document.fonts.load('650 20px Jost', 'Aa0'),
    picture('rooms/lagoon.webp'),
  ];
  warm('casino', 'ollie');
  await Promise.all(jobs.map(j => Promise.resolve(j as Promise<unknown>).catch(() => {}).then(() => { bar.style.width = `${(100 * ++done) / jobs.length}%`; })));

  start({ canvas: $<HTMLCanvasElement>('gl'), fx: $<HTMLCanvasElement>('fx'), labels: $('labels') });
  // Every start tries one step sharper than the last visit ended with.
  stage.pace.step = Math.max(0, pref('sharp', 0) - 1);
  stage.onPace = step => setPref('sharp', step);
  stage.setLite(profile.settings.lite);
  clock.setSpeed(profile.settings.fast ? 1.8 : 1);
  if (!profile.settings.turn) turnFreely(false);
  size();
  render(<Backdrop />, $('backdrop'));
  render(<App />, $('ui'));
  watchLayout($('ui'));
  new ResizeObserver(size).observe($('app'));

  // Browsers allow sound only after the first touch.
  const wake = () => wakeAudio();
  for (const e of ['pointerdown', 'keydown', 'touchend'] as const) window.addEventListener(e, wake, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); else { wake(); void updates.checkForUpdate(); void updates.lookAtNotes(); } });
  window.addEventListener('pagehide', () => save());
  // Leaving a game ends everything that was still waiting in it; that is no error.
  window.addEventListener('unhandledrejection', e => { if (e.reason instanceof Aborted) e.preventDefault(); });
  window.addEventListener('popstate', () => { if (sheet.value && open.value) { sheet.value = null; try { history.pushState({ game: open.value.def.id }, ''); } catch { /* not allowed here */ } } else goHall(true); });
  onBack(back);

  const gl = $<HTMLCanvasElement>('gl');
  gl.addEventListener('webglcontextlost', e => e.preventDefault());
  gl.addEventListener('webglcontextrestored', () => { forgetEnvironments(); stage.room(stage.look.id); });

  if (testing) Object.assign(window, { __ll: { stage, clock, profile, updates, tell, openGame, goHall, sheet, open, setLang, step: (ms: number, by = 16) => { for (let t = 0; t < ms; t += by) clock.advance(by); }, render: () => stage.draw() } });
  else loop();
  $('boot').classList.add('gone');
  setTimeout(() => $('boot').remove(), 500);
  setTimeout(fetchEffects, 800);
  updates.startUpdates();
}

boot().catch(e => {
  console.error(e);
  // Mostly a phone or browser without 3D graphics.
  $('boot').classList.add('failed');
});

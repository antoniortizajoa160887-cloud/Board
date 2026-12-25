/**
 * Sound. Effects are soft on purpose: every one goes through a low-pass filter and a gentle
 * compressor, so a card or a chip never clicks. A sound that has no file is made on the spot.
 */
import { profile } from '../state/save';
import { lang } from '../lang';
import { art } from './assets';
/** Which effects have a file in sound/sfx, and where the loops begin. Written by tools/audio/make.py. */
import files from './recorded.json';
import packs from 'virtual:sounds';

export type Track = 'hall' | 'casino' | 'cards' | 'boards' | 'arcade' | 'action';

type Recipe = (c: AudioContext, out: AudioNode, at: number, rate: number) => void;

let ctx: AudioContext | null = null;
let sfxBus: GainNode, musicBus: GainNode, musicDuck: GainNode, voiceBus: GainNode;
const buffers = new Map<string, Promise<AudioBuffer | null>>();
/** Where the sound begins in a file: some decoders keep the silence an MP3 starts with. */
const starts = new WeakMap<AudioBuffer, number>();
const loops = files.loops as Record<string, { at: number; len: number } | undefined>;
let wanted: Track | null = null;
let playing: { track: Track; src: AudioBufferSourceNode; gain: GainNode } | null = null;
let hidden = false;

/** Browsers only allow sound after a touch, so this runs on the first one (and is cheap after that). */
export function wakeAudio() {
  if (hidden) return;
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return;
    try { ctx = new C({ latencyHint: 'interactive' }); } catch { return; }
    const soft = ctx.createBiquadFilter();
    soft.type = 'lowpass'; soft.frequency.value = 5200; soft.Q.value = 0.3;
    const press = ctx.createDynamicsCompressor();
    press.threshold.value = -22; press.ratio.value = 4; press.attack.value = 0.004; press.release.value = 0.16; press.knee.value = 18;
    sfxBus = ctx.createGain(); musicBus = ctx.createGain(); musicDuck = ctx.createGain(); voiceBus = ctx.createGain();
    sfxBus.connect(soft).connect(press).connect(ctx.destination);
    musicBus.connect(musicDuck).connect(ctx.destination);
    voiceBus.connect(ctx.destination);
    applyVolumes();
    fetchEffects();
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  if (wanted && !playing) void startMusic(wanted);
}

export function applyVolumes() {
  if (!ctx) return;
  const s = profile.settings, t = ctx.currentTime;
  sfxBus.gain.setTargetAtTime(s.sound ? 0.95 * s.sfxVolume : 0, t, 0.02);
  musicBus.gain.setTargetAtTime(s.music ? 0.62 * s.musicVolume : 0, t, 0.08);
  voiceBus.gain.setTargetAtTime(s.voice && s.sound ? 1.15 * Math.sqrt(s.sfxVolume) : 0, t, 0.02);
  if (s.music && wanted && !playing) void startMusic(wanted);
}

document.addEventListener('visibilitychange', () => {
  hidden = document.hidden;
  if (!ctx) return;
  if (hidden) void ctx.suspend().catch(() => {}); else void ctx.resume().catch(() => {});
});

const bytes = (file: string) => fetch(art(`${file}.mp3`)).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(file))));

/** Files that hold many small sounds, such as "sfx" or "voice/en/n". */
const joined = new Map<string, Promise<ArrayBuffer>>();
function pack(name: string) {
  let p = joined.get(name);
  if (!p) {
    joined.set(name, (p = bytes(name)));
    p.catch(() => joined.delete(name));
  }
  return p;
}

/** Brings all effects at once, so that the first ones are not late. */
export const fetchEffects = () => void pack('sfx').catch(() => {});

/** A sound such as "sfx/card" or "music/hall". One that did not arrive is asked for again the next time. */
function buffer(path: string): Promise<AudioBuffer | null> {
  let b = buffers.get(path);
  if (!b) {
    const cut = path.lastIndexOf('/'), home = path.slice(0, cut), at = packs[home]?.[path.slice(cut + 1)];
    b = (at ? pack(home).then(all => all.slice(at[0], at[0] + at[1])) : bytes(path)).then(a => ctx!.decodeAudioData(a)).catch(() => { buffers.delete(path); return null; });
    buffers.set(path, b);
  }
  return b;
}

function begins(b: AudioBuffer) {
  let at = starts.get(b);
  if (at === undefined) {
    const d = b.getChannelData(0), n = Math.min(d.length, b.sampleRate * 0.1 | 0);
    let top = 0, i = 0;
    for (let k = 0; k < d.length; k++) top = Math.max(top, Math.abs(d[k]));
    while (i < n && Math.abs(d[i]) < top * 0.02) i++;
    starts.set(b, (at = Math.max(0, i / b.sampleRate - 0.002)));
  }
  return at;
}

/** Makes a source go round between the loop points of its file. */
function goRound(s: AudioBufferSourceNode, path: string) {
  const l = loops[path];
  s.loop = true;
  if (l) { s.loopStart = l.at; s.loopEnd = l.at + l.len; }
}

// ---- effects ------------------------------------------------------------------------------------

const noiseCache: { b: AudioBuffer | null } = { b: null };
function noise(c: AudioContext) {
  if (!noiseCache.b) {
    const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseCache.b = b;
  }
  const s = c.createBufferSource();
  s.buffer = noiseCache.b;
  s.loop = true;
  return s;
}

function tone(c: AudioContext, out: AudioNode, at: number, f: number, len: number, vol: number, type: OscillatorType = 'sine', to = f) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, at);
  if (to !== f) o.frequency.exponentialRampToValueAtTime(to, at + len);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(out);
  o.start(at); o.stop(at + len + 0.02);
}

/** A breath of air: filtered noise that opens and closes. */
function air(c: AudioContext, out: AudioNode, at: number, f0: number, f1: number, len: number, vol: number, q = 0.8) {
  const s = noise(c), b = c.createBiquadFilter(), g = c.createGain();
  b.type = 'bandpass'; b.Q.value = q;
  b.frequency.setValueAtTime(f0, at); b.frequency.exponentialRampToValueAtTime(f1, at + len);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + len * 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  s.connect(b).connect(g).connect(out);
  s.start(at, Math.random() * 0.5); s.stop(at + len + 0.02);
}

const chord = (c: AudioContext, o: AudioNode, at: number, notes: number[], gap: number, len: number, vol: number, type: OscillatorType = 'triangle') =>
  notes.forEach((f, i) => tone(c, o, at + i * gap, f, len, vol, type));

const RECIPES: Record<string, Recipe> = {
  tap: (c, o, t) => tone(c, o, t, 520, 0.07, 0.1, 'sine', 420),
  back: (c, o, t) => tone(c, o, t, 420, 0.09, 0.1, 'sine', 300),
  open: (c, o, t) => { air(c, o, t, 500, 1500, 0.16, 0.1); tone(c, o, t + 0.03, 660, 0.12, 0.06); },
  card: (c, o, t, r) => air(c, o, t, 1500 * r, 2600 * r, 0.12, 0.22, 0.6),
  flip: (c, o, t, r) => { air(c, o, t, 2200 * r, 1100 * r, 0.09, 0.18, 0.7); tone(c, o, t + 0.05, 190, 0.05, 0.05); },
  shuffle: (c, o, t) => { for (let i = 0; i < 12; i++) air(c, o, t + i * 0.045, 1700 + i * 40, 2100, 0.05, 0.12, 0.7); air(c, o, t + 0.62, 1400, 700, 0.16, 0.16); },
  chip: (c, o, t, r) => { tone(c, o, t, 1500 * r, 0.07, 0.06, 'triangle', 1250 * r); tone(c, o, t + 0.012, 2250 * r, 0.05, 0.03); air(c, o, t, 1500, 900, 0.05, 0.08); },
  chips: (c, o, t) => { for (let i = 0; i < 7; i++) RECIPES.chip(c, o, t + i * 0.05 + Math.random() * 0.02, 0.9 + Math.random() * 0.3); },
  coin: (c, o, t, r) => { tone(c, o, t, 990 * r, 0.12, 0.07, 'triangle'); tone(c, o, t + 0.06, 1320 * r, 0.2, 0.07, 'triangle'); },
  win: (c, o, t) => chord(c, o, t, [523, 659, 784, 1047], 0.085, 0.42, 0.13),
  bigwin: (c, o, t) => { chord(c, o, t, [523, 659, 784, 1047, 1319, 1568], 0.1, 0.7, 0.13); chord(c, o, t + 0.75, [1047, 1319, 1568], 0.02, 1.3, 0.09); },
  jackpot: (c, o, t) => { for (let k = 0; k < 3; k++) chord(c, o, t + k * 0.62, [523, 659, 784, 1047, 1319].map(f => f * 1.0595 ** (k * 2)), 0.09, 0.6, 0.12); chord(c, o, t + 1.95, [784, 1047, 1319, 1568, 2093], 0.02, 1.9, 0.08); },
  lose: (c, o, t) => chord(c, o, t, [392, 330, 262], 0.14, 0.4, 0.09, 'sine'),
  push: (c, o, t) => chord(c, o, t, [440, 440], 0.13, 0.2, 0.07, 'sine'),
  dice: (c, o, t) => { for (let i = 0; i < 9; i++) { const q = t + i * i * 0.011; tone(c, o, q, 300 + Math.random() * 260, 0.05, 0.09, 'triangle', 180); air(c, o, q, 1600, 900, 0.03, 0.07); } },
  knock: (c, o, t, r) => { tone(c, o, t, 260 * r, 0.09, 0.16, 'triangle', 150 * r); air(c, o, t, 1300, 700, 0.04, 0.09); },
  wood: (c, o, t, r) => { tone(c, o, t, 330 * r, 0.08, 0.16, 'triangle', 210 * r); tone(c, o, t, 720 * r, 0.04, 0.05); },
  take: (c, o, t) => { tone(c, o, t, 420, 0.1, 0.13, 'triangle', 210); air(c, o, t + 0.05, 900, 2400, 0.14, 0.1); },
  reel: (c, o, t) => { tone(c, o, t, 170, 0.1, 0.18, 'triangle', 105); air(c, o, t, 700, 400, 0.06, 0.12); },
  tick: (c, o, t, r) => tone(c, o, t, 900 * r, 0.03, 0.05, 'triangle'),
  spin: (c, o, t) => air(c, o, t, 260, 900, 0.5, 0.16, 0.5),
  ball: (c, o, t, r) => { tone(c, o, t, 1900 * r, 0.045, 0.05, 'triangle'); tone(c, o, t, 900 * r, 0.05, 0.06); },
  whoosh: (c, o, t) => air(c, o, t, 350, 1700, 0.3, 0.18, 0.7),
  pop: (c, o, t, r) => tone(c, o, t, 420 * r, 0.09, 0.16, 'sine', 900 * r),
  splash: (c, o, t) => { air(c, o, t, 700, 2300, 0.35, 0.24, 0.5); air(c, o, t + 0.12, 1600, 500, 0.5, 0.12, 0.6); tone(c, o, t, 210, 0.2, 0.12, 'sine', 90); },
  boom: (c, o, t) => { tone(c, o, t, 130, 0.45, 0.32, 'sine', 42); air(c, o, t, 500, 120, 0.4, 0.28, 0.5); },
  jump: (c, o, t) => tone(c, o, t, 330, 0.16, 0.11, 'triangle', 700),
  land: (c, o, t) => tone(c, o, t, 170, 0.07, 0.12, 'sine', 90),
  spring: (c, o, t) => tone(c, o, t, 260, 0.26, 0.13, 'triangle', 1050),
  gem: (c, o, t, r) => { tone(c, o, t, 1047 * r, 0.1, 0.07, 'triangle'); tone(c, o, t + 0.055, 1568 * r, 0.16, 0.06, 'triangle'); },
  hurt: (c, o, t) => tone(c, o, t, 420, 0.26, 0.13, 'triangle', 140),
  shoot: (c, o, t, r) => { tone(c, o, t, 760 * r, 0.09, 0.07, 'triangle', 330 * r); air(c, o, t, 1500, 700, 0.06, 0.05); },
  level: (c, o, t) => chord(c, o, t, [392, 523, 659, 784, 1047], 0.09, 0.45, 0.12),
  star: (c, o, t, r) => { tone(c, o, t, 784 * r, 0.12, 0.08, 'triangle'); tone(c, o, t + 0.07, 1175 * r, 0.3, 0.08, 'triangle'); },
  turn: (c, o, t) => chord(c, o, t, [659, 880], 0.08, 0.2, 0.07, 'sine'),
  no: (c, o, t) => chord(c, o, t, [240, 200], 0.09, 0.14, 0.1, 'triangle'),
  bell: (c, o, t) => { tone(c, o, t, 1175, 0.9, 0.09); tone(c, o, t, 2350, 0.5, 0.03); tone(c, o, t, 3525, 0.25, 0.012); },
};

export type Sfx = keyof typeof RECIPES & string;
const recorded = new Set<string>(files.sfx);
/** An effect or a line that took longer than this to arrive (in seconds) no longer fits what is seen. */
const LATE = 0.4, LATE_LINE = 2.5;
const lastAt = new Map<string, number>();

export interface SfxOptions { vol?: number; rate?: number; delay?: number }

/** Plays an effect. The same one is never stacked on itself within a few milliseconds. */
export function sfx(name: string, o: SfxOptions = {}) {
  if (!ctx || ctx.state !== 'running' || !profile.settings.sound || profile.settings.sfxVolume <= 0) return;
  const now = ctx.currentTime, at = now + (o.delay ?? 0) / 1000;
  if (at - (lastAt.get(name) ?? -1) < 0.03) return;
  lastAt.set(name, at);
  const rate = (o.rate ?? 1) * (0.97 + Math.random() * 0.06);
  const g = ctx.createGain();
  g.gain.value = o.vol ?? 1;
  g.connect(sfxBus);
  if (!recorded.has(name)) { RECIPES[name]?.(ctx, g, at, rate); return; }
  void buffer(`sfx/${name}`).then(b => {
    if (!ctx) return;
    if (ctx.currentTime - at > LATE) return;
    if (!b) { RECIPES[name]?.(ctx, g, Math.max(at, ctx.currentTime), rate); return; }
    const s = ctx.createBufferSource();
    s.buffer = b; s.playbackRate.value = rate;
    s.connect(g); s.start(Math.max(at, ctx.currentTime), begins(b));
  });
}

/** A sound that goes on until the returned function is called (a rolling ball, spinning reels). */
export function loop(name: string, vol = 1): (fade?: number) => void {
  if (!ctx || ctx.state !== 'running' || !profile.settings.sound) return () => {};
  const g = ctx.createGain(), c = ctx;
  g.gain.setValueAtTime(0.0001, c.currentTime);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), c.currentTime + 0.12);
  g.connect(sfxBus);
  let stopped = false, stop = () => {};
  if (recorded.has(name)) {
    void buffer(`sfx/${name}`).then(b => {
      if (!b || stopped) return;
      const s = c.createBufferSource();
      s.buffer = b; goRound(s, `sfx/${name}`); s.connect(g); s.start();
      stop = () => s.stop(c.currentTime + 0.4);
    });
  } else {
    const s = noise(c), b = c.createBiquadFilter(), q = c.createGain();
    b.type = 'bandpass'; b.frequency.value = 520; b.Q.value = 0.6; q.gain.value = 0.12;
    s.connect(b).connect(q).connect(g); s.start();
    stop = () => s.stop(c.currentTime + 0.4);
  }
  return (fade = 0.3) => {
    if (stopped) return;
    stopped = true;
    g.gain.cancelScheduledValues(c.currentTime);
    g.gain.setTargetAtTime(0.0001, c.currentTime, fade / 3);
    setTimeout(() => { try { stop(); } catch { /* never started */ } }, fade * 1000);
  };
}

// ---- voice --------------------------------------------------------------------------------------

let saying: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
let line: Promise<void> = Promise.resolve();
let turnOf = 0;

/**
 * Says a recorded line, such as "g/win" or "n/42", in the player's language. Resolves when it is over.
 * Lines wait for each other; `cut` stops whatever is being said, `gentle` keeps quiet when somebody is talking.
 */
export function say(id: string, o: { cut?: boolean; gentle?: boolean } = {}): Promise<void> {
  if (!ctx || ctx.state !== 'running' || !profile.settings.voice || !profile.settings.sound) return Promise.resolve();
  if (o.gentle && (saying || waiting)) return Promise.resolve();
  if (o.cut) hush();
  const mine = turnOf;
  waiting++;
  const job = line.then(async () => {
    if (mine !== turnOf || !ctx) return;
    const from = ctx.currentTime, b = await buffer(`voice/${lang.peek()}/${id}`);
    if (!b || mine !== turnOf || !ctx || ctx.currentTime - from > LATE_LINE) return;
    await new Promise<void>(done => {
      const src = ctx!.createBufferSource(), gain = ctx!.createGain(), me = { src, gain };
      src.buffer = b; src.connect(gain).connect(voiceBus);
      saying = me;
      duck(true);
      src.onended = () => { gain.disconnect(); if (saying === me) { saying = null; duck(false); } done(); };
      src.start();
    });
  }).finally(() => { waiting--; });
  line = job.catch(() => {});
  return line;
}
let waiting = 0;

/** Stops whatever is being said, softly, and forgets what was waiting. */
export function hush() {
  turnOf++;
  line = Promise.resolve();
  if (!saying || !ctx) return;
  const { src, gain } = saying, t = ctx.currentTime;
  gain.gain.setTargetAtTime(0, t, 0.018);
  try { src.stop(t + 0.09); } catch { /* not started */ }
  saying = null;
}

export const speaking = () => saying !== null;

/** Brings sets of lines, such as "n" for the numbers of the bingo, before somebody says them. */
export function fetchVoice(...sets: string[]) {
  if (!profile.settings.voice || !profile.settings.sound) return;
  for (const s of sets) void pack(`voice/${lang.peek()}/${s}`).catch(() => {});
}

function duck(on: boolean) { if (ctx) musicDuck.gain.setTargetAtTime(on ? 0.35 : 1, ctx.currentTime, on ? 0.08 : 0.45); }

// ---- music --------------------------------------------------------------------------------------

export function music(track: Track | null) {
  wanted = track;
  if (!ctx) return;
  if (playing && playing.track !== track) {
    const old = playing;
    playing = null;
    old.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.35);
    setTimeout(() => { try { old.src.stop(); } catch { /* already over */ } }, 1800);
  }
  if (track && !playing) void startMusic(track);
}

let starting: Track | null = null;
async function startMusic(track: Track) {
  if (!ctx || ctx.state === 'closed' || !profile.settings.music || starting === track || playing?.track === track) return;
  starting = track;
  const b = await buffer(`music/${track}`);
  // A decoded piece is large, so only the one that plays stays in memory.
  for (const k of [...buffers.keys()]) if (k.startsWith('music/') && k !== `music/${track}`) buffers.delete(k);
  starting = null;
  if (!b || !ctx || wanted !== track || playing) return;
  const src = ctx.createBufferSource(), gain = ctx.createGain();
  src.buffer = b;
  goRound(src, `music/${track}`);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 1.6);
  src.connect(gain).connect(musicBus);
  src.start();
  playing = { track, src, gain };
}

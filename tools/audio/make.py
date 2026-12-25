"""Turns raw takes into the game's sounds. Needs ffmpeg, numpy and scipy.

usage: make.py effects <takes folder> <picks.json> <public/art/sfx>
       make.py music   <takes folder> <picks.json> <public/art/music>

Effects are trimmed to the first hit, softened (low-pass, rounded attack), brought to one loudness and
saved as small mono files. Loops get a little of their own end in front and of their start behind, so the
joint is seamless whatever padding a decoder adds. The loop points go into src/engine/recorded.json."""
import json, os, subprocess, sys
import numpy as np
from scipy.signal import butter, bilinear_zpk, sosfilt, zpk2sos, resample_poly
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from loops import cut, load, lufs, SR

HERE = os.path.dirname(os.path.abspath(__file__))
LIST = os.path.join(HERE, '..', '..', 'src', 'engine', 'recorded.json')
PAD = 0.2

def a_weight():
    z = [0, 0, 0, 0]; p = [-2 * np.pi * 20.6] * 2 + [-2 * np.pi * 107.7, -2 * np.pi * 737.9] + [-2 * np.pi * 12194] * 2
    z, p, k = bilinear_zpk(z, p, (2 * np.pi * 12194) ** 2 * 10 ** (2 / 20), SR)
    return zpk2sos(z, p, k)
AW = a_weight()
def loud(y):
    """The loudest 60 ms, as an ear (and a phone) hears it."""
    n = int(0.06 * SR); y = np.concatenate([y, np.zeros(n)]); e = np.convolve(sosfilt(AW, y) ** 2, np.ones(n) / n, 'valid')
    return float(np.sqrt(e.max())) + 1e-9
def env(y, w=220): return np.sqrt(np.convolve(y ** 2, np.ones(w) / w, 'same'))
def save(y, path, ch=1, rate='64k'):
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-c:a', 'libmp3lame', '-b:a', rate, path], input=y.astype(np.float32).tobytes(), check=True)
def store(kind, value):
    d = json.load(open(LIST)) if os.path.exists(LIST) else {'sfx': [], 'loops': {}}
    if kind == 'sfx': d['sfx'] = sorted(set(d['sfx']) | set(value))
    else: d['loops'].update(value)
    d['loops'] = dict(sorted(d['loops'].items()))
    open(LIST, 'w').write(json.dumps(d, indent=1) + '\n')

def take(takes, o):
    y = load(os.path.join(takes, o['id'] + '.mp3'), 1).astype(np.float64)
    r = o.get('rate', 1)                      # below 1 = lower and slower
    return resample_poly(y, 200, int(round(200 * r))) if r != 1 else y

def effect(takes, o):
    if 'layers' in o:                         # several takes on top of each other: a handful of chips out of one
        parts = []
        for l in o['layers']:
            y = take(takes, l); e = env(y); y = y[max(0, int(np.argmax(e > e.max() * 0.08)) - 180):]
            parts.append((int(l['at'] * SR), y / np.abs(y).max() * 10 ** (l.get('db', 0) / 20)))
        y = np.zeros(max(a + len(p) for a, p in parts))
        for a, p in parts: y[a:a + len(p)] += p
    else: y = take(takes, o)
    y = sosfilt(butter(2, 70, 'hp', fs=SR, output='sos'), y)
    y = sosfilt(butter(2, o.get('soft', 5200), fs=SR, output='sos'), y)
    if o.get('warm'):                         # overtones, so that a small speaker carries a deep sound
        y = y / np.abs(y).max(); y = np.tanh(o['warm'] * y) / o['warm']
    e = env(y); pk = e.max()
    if not o.get('loop'):
        a = max(0, int(np.argmax(e > pk * o.get('from', 0.08))) - int(0.004 * SR))
        a += int(o.get('skip', 0) * SR)
        y = y[a:]; e = e[a:]
        last = np.where(e > pk * 0.03)[0]; b = min(len(y), last[-1] + int(0.05 * SR)) if len(last) else len(y)
        if o.get('len'): b = min(b, int(o['len'] * SR))
        y = y[:b]
        f = min(len(y) // 3, int(o.get('fade', 0.06) * SR)); y[-f:] *= np.cos(np.linspace(0, np.pi / 2, f)) ** 1.5
        g = int(o.get('attack', 0.0025) * SR); y[:g] *= np.sin(np.linspace(0, np.pi / 2, g))
    y *= 10 ** (o.get('db', 0) / 20) * 0.1 / loud(y)
    top = np.abs(y).max()
    if top > 0.7: y = np.tanh(y / 0.7) * 0.7
    return y

mode, takes, picks, out = sys.argv[1:5]
P = json.load(open(picks)); os.makedirs(out, exist_ok=True)
only = sys.argv[5:]
if mode == 'effects':
    done, loops = [], {}
    for name, o in P.items():
        if only and name not in only: continue
        y = effect(takes, o)
        if o.get('loop'):
            n = int(0.35 * SR); body = y[n // 2:].copy(); t = np.linspace(0, np.pi / 2, n // 2)
            m = len(body) - n // 2                 # the tail melts into what came before the start
            body = body[:m + n // 2]; tail = body[-(n // 2):] * np.cos(t) + y[:n // 2] * np.sin(t); body[-(n // 2):] = tail
            p = int(PAD * SR); y = np.concatenate([body[-p:], body, body[:p]])
            loops['sfx/' + name] = {'at': PAD, 'len': round(len(body) / SR, 5)}
        save(y, os.path.join(out, name + '.mp3'))
        done.append(name)
        print(f"{name:9s} {len(y)/SR:5.2f}s peak {np.abs(y).max():.2f} loud {20*np.log10(loud(y)):.1f} dB")
    store('sfx', done); store('loops', loops)
else:
    loops = {}
    for name, o in P.items():
        if only and name not in only: continue
        src = os.path.join(takes, o['id'] + '.mp3'); x = load(src)
        body, a, b, match = cut(x, o['from'], o['to'])
        g = 10 ** ((o.get('lufs', -20) - lufs(src)[0]) / 20); p = int(PAD * SR)
        head = x[:int(a * SR)] if o.get('intro') else body[-p:]
        y = np.concatenate([head, body, body[:p]]) * g
        path = os.path.join(out, name + '.mp3')
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'highshelf=f=7000:g=-2.5', '-c:a', 'libmp3lame', '-b:a', '96k', '-joint_stereo', '1', path], input=y.astype(np.float32).tobytes(), check=True)
        loops['music/' + name] = {'at': round(len(head) / SR, 5), 'len': round(len(body) / SR, 5)}
        print(name, loops['music/' + name], 'match', round(match, 3), 'lufs', lufs(path), os.path.getsize(path))
    store('loops', loops)

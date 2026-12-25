"""Cuts recordings of several lines into one file per line. The generator tells the time of every word, so each
line is found by its words; the cut itself lands in the quiet between two lines.

usage: cut_lines.py <status.json> <folder with <generation id>.mp3> [en|es]

<status.json> is the answer of the generator with `media[].words` ({text, start, end}) and `media[].prompt`.
Lines and their file names come from lines.py. Writes public/art/voice/<language>/<name>.mp3 as mono 44.1 kHz.
"""
import json, os, re, subprocess, sys
import numpy as np
from lines import LINES
from loops import load

SR = 44100
HOME = os.path.join(os.path.dirname(__file__), '../../public/art/voice')
#: every line comes out equally loud: mean of its loud parts, and never closer to the limit than this peak
LOUD, PEAK = 10 ** (-17.5 / 20), 10 ** (-1.2 / 20)

plain = lambda s: re.sub(r'[^\w]', '', s.lower())


def level(y, win=0.02):
    """Loudness every 10 ms."""
    n, hop = int(win * SR), SR // 100
    pad = np.concatenate([np.zeros(n // 2), y, np.zeros(n)])
    sums = np.cumsum(np.concatenate([[0], pad ** 2]))
    at = np.arange(0, len(y), hop)
    return np.sqrt(np.maximum(0, sums[at + n] - sums[at]) / n)


def lines_of(words):
    """[(text, start, end)] of the spoken lines: whatever stands between two directions in [brackets]."""
    out, said, inside = [], [], False
    for w in words:
        if w.get('type') != 'word': continue
        t = w['text']
        if t.startswith('['): inside = True
        if not inside: said.append(w)
        elif said: out.append(said); said = []
        if t.endswith(']'): inside = False
    if said: out.append(said)
    return [(' '.join(w['text'] for w in l), l[0]['start'], l[-1]['end']) for l in out]


def cut(y, start, end, before, after):
    """The line between `start` and `end` seconds; `before` and `after` are the neighbours' ends."""
    lv = level(y)
    a, b = int(max(before, start - .25) * 100), int(min(after, end + .35) * 100)
    part = lv[a:b]
    loud = np.percentile(part, 92)
    heard = np.nonzero(part > loud * .035)[0]
    # the breath of a neighbour can reach into the span: keep only what hangs together with the words
    s, e = int(start * 100) - a, int(end * 100) - a
    first, last = heard[0], heard[-1]
    for i, j in zip(heard, heard[1:]):
        if j - i > 9 and j <= s + 4: first = j
        if j - i > 9 and (i >= e - 6 or j > e - 3): last = i; break  # word times can end late
    a, b = max(0, a + first - 3), min(len(lv), a + last + 7)
    x = y[a * SR // 100:b * SR // 100].astype(np.float64).copy()
    f, g = int(.012 * SR), int(.06 * SR)
    x[:f] *= np.linspace(0, 1, f); x[-g:] *= np.cos(np.linspace(0, np.pi / 2, g)) ** 2
    l = level(x); strong = l[l > l.max() * .25]
    k = LOUD / np.sqrt(np.mean(strong ** 2))
    return x * min(k, PEAK / np.abs(x).max())


def save(x, path, rate='80k'):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-',
                    '-codec:a', 'libmp3lame', '-b:a', rate, path], input=pcm, check=True)


def main(status, folder, only=None):
    named = {}
    for name, both in LINES.items():
        for lang, text in zip(('en', 'es'), both): named.setdefault((lang, plain(text)), []).append(name)
    done = set()
    for m in json.load(open(status)).get('media', []):
        lang = 'es' if 'Mateo' in m['voice']['name'] else 'en'
        if only and lang != only: continue
        y = load(os.path.join(folder, m['generation_id'] + '.mp3'), 1)
        found = lines_of(m['words'])
        for i, (text, start, end) in enumerate(found):
            names = named.get((lang, plain(text)))
            if not names: print('?', lang, text); continue
            x = cut(y, start, end, found[i - 1][2] if i else 0, found[i + 1][1] if i + 1 < len(found) else len(y) / SR)
            for name in names:
                save(x, os.path.join(HOME, lang, name + '.mp3')); done.add((lang, name))
            print(f'{lang} {names[0]:12} {len(x) / SR:5.2f} s  words {end - start:5.2f} s')
    for lang in ([only] if only else ['en', 'es']):
        left = [n for n in LINES if (lang, n) not in done]
        print(lang, 'saved', len(LINES) - len(left), 'missing', len(left))


if __name__ == '__main__': main(*sys.argv[1:4])

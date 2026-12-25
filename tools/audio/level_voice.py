"""Brings the older voice files (numbers, cards, pictures, pots) to the loudness the newer lines have.

usage: level_voice.py [folder ...]     folders under public/art/voice/<language>/, default: n c pic pot
Files that are already right (within one decibel) are left alone, so it can run again without harm.
"""
import glob, os, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from cut_lines import HOME, LOUD, PEAK, level, save
from loops import load


def one(path):
    x = load(path, 1).astype(np.float64)
    l = level(x)
    strong = l[l > l.max() * .25]
    k = min(LOUD / np.sqrt(np.mean(strong ** 2)), PEAK / np.abs(x).max())
    if abs(20 * np.log10(k)) < 1: return 0
    save(x * k, path, '96k')
    return 1


if __name__ == '__main__':
    files = [f for d in (sys.argv[1:] or ['n', 'c', 'pic', 'pot']) for f in glob.glob(os.path.join(HOME, '*', d, '*.mp3'))]
    with ThreadPoolExecutor(3) as pool: done = sum(pool.map(one, files))
    print(len(files), 'files,', done, 'changed')

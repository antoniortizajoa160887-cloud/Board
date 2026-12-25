"""Finds where a piece of music can loop, and cuts it. usage: loops.py <mp3> [<out.wav>]"""
import sys, subprocess, numpy as np, json
from scipy.signal import stft, butter, sosfiltfilt, fftconvolve
SR = 44100
def load(p, ch=2, sr=SR):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-f', 'f32le', '-ac', str(ch), '-ar', str(sr), '-'], capture_output=True).stdout
    a = np.frombuffer(raw, np.float32)
    return a.reshape(-1, ch) if ch > 1 else a
def feats(y, sr, hop=512, n=2048):
    f, t, Z = stft(y, sr, nperseg=n, noverlap=n - hop, boundary=None)
    P = np.abs(Z) ** 2
    mel = lambda h: 2595 * np.log10(1 + h / 700)
    edges = np.interp(np.linspace(mel(60), mel(7000), 42), mel(f), f)
    M = np.stack([P[(f >= edges[i]) & (f < edges[i + 2])].sum(0) for i in range(40)])
    L = np.log10(M + 1e-7)
    L = (L - L.mean(1, keepdims=True))
    ch = np.zeros((12, P.shape[1]))
    for i, fr in enumerate(f):
        if 80 < fr < 2500: ch[int(round(12 * np.log2(fr / 440))) % 12] += P[i]
    ch = ch / (np.linalg.norm(ch, axis=0) + 1e-9)
    fl = np.maximum(0, np.diff(np.log10(M + 1e-7), axis=1, prepend=0)).mean(0)
    return L, ch, fl, hop / sr
def tempo(fl, dt):
    x = fl - fl.mean(); ac = fftconvolve(x, x[::-1])[len(x) - 1:]
    lags = np.arange(len(ac)) * dt
    ok = (lags > 60 / 180) & (lags < 60 / 60)
    w = np.exp(-0.5 * (np.log2((60 / np.maximum(lags, 1e-6)) / 110) / 0.7) ** 2)
    i = np.argmax(np.where(ok, ac * w, -1e9)); return 60 / lags[i]
def find(y, sr, W=4.0, head=(1.0, 16.0), tail=18.0):
    L, C, fl, dt = feats(y, sr)
    n = L.shape[1]; dur = n * dt; w = int(W / dt)
    A = L / (np.linalg.norm(L, axis=0) + 1e-9)
    s0, s1 = int(head[0] / dt), int(head[1] / dt)
    e0, e1 = int((dur - tail) / dt), n - w - 4
    Sm = A[:, s0:s1 + w].T @ A[:, e0:e1 + w] * 0.6 + C[:, s0:s1 + w].T @ C[:, e0:e1 + w] * 0.4
    ns, ne = s1 - s0, e1 - e0
    acc = np.zeros((ns, ne))
    for d in range(-(ns - 1), ne):
        diag = np.diagonal(Sm, d); c = np.concatenate([[0], np.cumsum(diag)])
        m = len(diag) - w
        if m <= 0: continue
        v = (c[w:w + m] - c[:m]) / w
        i0 = max(0, -d); j0 = max(0, d); k = min(m, ns - i0, ne - j0)
        if k > 0: acc[i0 + np.arange(k), j0 + np.arange(k)] = v[:k]
    best = []
    a = acc.copy()
    for _ in range(6):
        i, j = np.unravel_index(np.argmax(a), a.shape); best.append((float(a[i, j]), (s0 + i) * dt, (e0 + j) * dt))
        a[max(0, i - 12):i + 13, max(0, j - 12):j + 13] = -1
    return best, tempo(fl, dt), float(np.median(acc[acc > 0]))
def cut(x, s, e, fade=0.18):
    """x stereo at SR. Aligns e to s to the sample, blends the end of the loop into what comes before s."""
    m = x.mean(1); sos = butter(4, 3000, fs=SR, output='sos'); m = sosfiltfilt(sos, m)
    a = int(s * SR); b = int(e * SR); n = int(1.6 * SR); r = int(0.05 * SR)
    ref = m[a:a + n]; seg = m[b - r:b + n + r]
    c = fftconvolve(seg, ref[::-1], mode='valid')
    nrm = np.sqrt(np.convolve(seg ** 2, np.ones(n), 'valid')) * np.linalg.norm(ref) + 1e-9
    k = int(np.argmax(c / nrm)); b = b - r + k; corr = float((c / nrm)[k])
    f = int(fade * SR); body = x[a:b].copy(); t = np.linspace(0, np.pi / 2, f)[:, None]
    body[-f:] = body[-f:] * np.cos(t) + x[a - f:a] * np.sin(t)
    return body, a / SR, b / SR, corr
def lufs(p):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', p, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    t = r[r.rfind('Integrated loudness'):]
    g = lambda k: float(t.split(k)[1].split()[0])
    return g('I:'), g('LRA:'), g('Peak:')
if __name__ == '__main__':
    for p in sys.argv[1:]:
        y = load(p, 1, 22050); best, bpm, med = find(y, 22050)
        sec = np.array([np.sqrt(np.mean(y[i:i + 22050] ** 2)) for i in range(0, len(y) - 22050, 22050)]); db = 20 * np.log10(sec + 1e-6)
        F = np.abs(np.fft.rfft(y[:22050 * 60])) ** 2; fr = np.fft.rfftfreq(len(y[:22050 * 60]), 1 / 22050); cen = (F * fr).sum() / F.sum()
        I, LRA, pk = lufs(p)
        print(p.split('/')[-1][:-4], f'bpm {bpm:.1f} I {I} LRA {LRA} pk {pk} centroid {cen:.0f} level sd {db[2:-3].std():.1f} min {db[2:-3].min() - np.median(db):.1f} last {db[-1] - np.median(db):.1f}', 'loops', [(round(a, 3), round(b, 2), round(c, 2)) for a, b, c in best[:3]], 'typ', round(med, 3))

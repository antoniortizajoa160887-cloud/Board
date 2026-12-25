# Cuts the 3 x 3 sheets into single transparent pictures and makes the ground textures repeat without a seam.
import os
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

os.makedirs('out/props', exist_ok=True); os.makedirs('out/harbor', exist_ok=True); os.makedirs('out/ground', exist_ok=True); os.makedirs('out/worlds', exist_ok=True)
SHEETS = {
  'props3': ('props', ['neon-palm', 'neon-shell', 'water-tank', 'spire', 'vent', 'pot-palm', 'lounger', 'neon-arrow', 'skylight']),
  'props4': ('props', ['sandbags', 'tower', 'fern', 'banana', 'torch', 'barricade', 'ruin', 'bubble-crate', 'arch']),
  'props5': ('props', ['grass', 'hibiscus', 'umbrella', 'boat', 'shells', 'blue-shrooms', 'stalagmite', 'urn', 'seahorse']),
}
# These have gaps one can look through; in all the others every hole is only a light spot of the object itself.
OPEN = {'water-tank', 'pot-palm', 'lounger', 'tower', 'fern', 'banana', 'torch', 'barricade', 'arch', 'grass', 'hibiscus', 'umbrella', 'urn', 'neon-palm', 'neon-shell', 'neon-arrow'}
TALL = {'tower', 'arch', 'water-tank', 'spire', 'banana', 'ruin'}
for sheet, (folder, names) in SHEETS.items():
    im = Image.open(f'{sheet}.png').convert('RGB')
    a = np.asarray(im).astype(np.float32)
    h, w, _ = a.shape
    edge = np.concatenate([a[:12].reshape(-1, 3), a[-12:].reshape(-1, 3), a[:, :12].reshape(-1, 3), a[:, -12:].reshape(-1, 3)])
    bg = np.median(edge, 0)
    # the background changes a little over the sheet: a smooth picture of it, from the pixels that look like it
    near = np.abs(a - bg).max(2) < 14
    wgt = nd.gaussian_filter(near.astype(np.float32), 60) + 1e-4
    field = np.dstack([nd.gaussian_filter(np.where(near, a[..., c], 0), 60) / wgt for c in range(3)])
    d = np.abs(a - field).max(2)
    al = np.clip((d - 9) / 26, 0, 1)
    # a hole in the middle of a light part of an object must stay closed: fill what is not joined to the background
    lab, n = nd.label(al < 0.5)
    out_ids = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    sizes = nd.sum(al < 0.5, lab, range(1, n + 1))
    inner = np.isin(lab, [i + 1 for i in range(n) if (i + 1) not in out_ids and sizes[i] < 2600])
    al = np.where(inner, 1, al)
    al = np.where(nd.binary_erosion(al > 0.5, iterations=3), 1, al)
    rgb = np.clip((a - (1 - al[..., None]) * field) / np.maximum(al[..., None], 0.08), 0, 255)
    pic = np.dstack([rgb, al * 255]).astype(np.uint8)
    lab, n = nd.label(nd.binary_dilation(al > 0.25, iterations=10))
    objs = nd.find_objects(lab)
    for i, name in enumerate(names):
        cx, cy = (i % 3 + 0.5) * w / 3, (i // 3 + 0.5) * h / 3
        mine = [k for k, o in enumerate(objs) if abs((o[1].start + o[1].stop) / 2 - cx) < w / 6 and abs((o[0].start + o[0].stop) / 2 - cy) < h / 6 and (lab[o] == k + 1).sum() > 500]
        keep = np.isin(lab, [k + 1 for k in mine])
        p = pic.copy(); p[..., 3] = np.where(keep, p[..., 3], 0)
        if name not in OPEN:
            shut = nd.binary_fill_holes(nd.binary_closing(p[..., 3] > 110, iterations=26 if name == 'fog' else 1)) & keep
            inside = nd.binary_erosion(shut, iterations=2) & (p[..., 3] < 250)
            p[inside, :3] = a[inside]; p[inside, 3] = 255
        ys, xs = np.where(p[..., 3] > 8)
        cut = Image.fromarray(p[ys.min():ys.max() + 1, xs.min():xs.max() + 1], 'RGBA')
        s = (512 if name in TALL else 352) / max(cut.size)
        cut = cut.resize((max(1, round(cut.width * s)), max(1, round(cut.height * s))), Image.LANCZOS)
        cut.save(f'out/{folder}/{name}.webp', quality=88, alpha_quality=92, method=5)
        print(folder, name, cut.size)

def seamless(path, out, size=768, band=0.16):
    im = Image.open(path).convert('RGB')
    a = np.asarray(im).astype(np.float32)
    h, w, _ = a.shape
    b = int(w * band)
    # fold the right/bottom edge over the left/top one with a soft ramp
    r = np.linspace(0, 1, b); r = r * r * (3 - 2 * r)
    x = a[:, :w - b].copy(); x[:, :b] = a[:, :b] * r[None, :, None] + a[:, w - b:] * (1 - r)[None, :, None]
    y = x[:h - b].copy(); y[:b] = x[:b] * r[:, None, None] + x[h - b:] * (1 - r)[:, None, None]
    # even out big light and dark areas
    low = np.dstack([nd.gaussian_filter(y[..., c], 90, mode='wrap') for c in range(3)])
    y = np.clip(y - (low - low.mean((0, 1))) * 0.8, 0, 255)
    Image.fromarray(y.astype(np.uint8)).resize((size, size), Image.LANCZOS).save(out, quality=80, method=5)
seamless('t-fort.png', 'out/ground/fort.webp')
Image.open('t-neon.png').convert('RGB').resize((768, 768), Image.LANCZOS).save('out/ground/neon.webp', quality=82, method=5)
for n in ['neon', 'fort']: Image.open(f'{n}.png').convert('RGB').resize((1820, 1024), Image.LANCZOS).save(f'out/worlds/{n}.webp', quality=80, method=5)

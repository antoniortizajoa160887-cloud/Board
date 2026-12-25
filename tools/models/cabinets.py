# Cuts the plain background and the empty black windows out of the cabinet pictures,
# and writes down where the windows and the light bulbs are (in pixels of the finished picture).
import json, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

W = 1200                      # width of the finished pictures
PICK = {'nights': 2, 'classic': 2, 'reef': 1, 'poker': 2, 'wheel': 1}
KEEP = {('poker', 1)}         # this window stays black: the screen is drawn on top of it

info = {}
for name in sys.argv[1:]:
    im = Image.open(f'{name}.png').convert('RGB')
    a = np.asarray(im).astype(np.int32)
    h, w, _ = a.shape
    mx, mn = a.max(2), a.min(2)
    lab, n = nd.label((mn > 170) & (mx - mn < 24))
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(edge))
    bg = nd.binary_dilation(bg, iterations=2)
    dark = mx < 46
    lab, n = nd.label(dark)
    sizes = nd.sum(dark, lab, range(1, n + 1))
    order = [i for i in np.argsort(-np.asarray(sizes)) if sizes[i] > 0.012 * h * w][:PICK[name]]
    found = []
    for i in order:
        m = nd.binary_fill_holes(nd.binary_closing(lab == i + 1, iterations=6))
        ys, xs = np.where(m)
        rows = np.where(m.sum(1) > 0.6 * (xs.max() - xs.min()))[0]
        cols = np.where(m.sum(0) > 0.6 * (ys.max() - ys.min()))[0]
        found.append(([int(cols.min()), int(rows.min()), int(cols.max()) + 1, int(rows.max()) + 1], m))
    hole = np.zeros((h, w), bool)
    if name == 'wheel':
        m = found[0][1]
        ys, xs = np.where(m)
        # the circle through the black disc
        cx, cy = xs.mean(), ys.mean()
        r = np.sqrt(m.sum() / np.pi)
        yy, xx = np.mgrid[0:h, 0:w]
        hole = (xx - cx) ** 2 + (yy - cy) ** 2 < (r + 3) ** 2
        found = [([cx - r, cy - r, cx + r, cy + r], m)]
    else:
        for k, (_, m) in enumerate(found):
            if (name, k) not in {('poker', 0)}: hole |= nd.binary_dilation(m, iterations=2)
    solid = ~(bg | hole)
    # only the biggest piece: no crumbs
    lab, n = nd.label(solid)
    s = nd.sum(solid, lab, range(1, n + 1))
    solid = lab == int(np.argmax(s)) + 1
    ys, xs = np.where(solid)
    box = [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]
    al = np.asarray(Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1))).astype(np.int32)
    al = np.clip((al - 96) * 255 // 150, 0, 255).astype(np.uint8)
    out = Image.fromarray(np.dstack([np.asarray(im), al]), 'RGBA').crop(box)
    k = W / out.width
    out = out.resize((W, round(out.height * k)), Image.LANCZOS)
    out.save(f'out/{name}.webp', quality=88, alpha_quality=92, method=5)
    # bulbs: small round spots that are nearly white and warm
    hot = (a[..., 0] > 247) & (a[..., 1] > 225) & (a[..., 2] > 150) & solid
    lab, n = nd.label(nd.binary_closing(hot, iterations=2))
    bulbs = []
    for i, sl in enumerate(nd.find_objects(lab)):
        hh, ww = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        area = int((lab[sl] == i + 1).sum())
        if not (8 <= hh <= 60 and 8 <= ww <= 60 and 0.55 < hh / ww < 1.8 and area > 0.45 * hh * ww): continue
        cy, cx = sl[0].start + hh / 2, sl[1].start + ww / 2
        bulbs.append([round((cx - box[0]) * k, 1), round((cy - box[1]) * k, 1)])
    t = lambda b: [round((b[0] - box[0]) * k, 1), round((b[1] - box[1]) * k, 1), round((b[2] - box[0]) * k, 1), round((b[3] - box[1]) * k, 1)]
    info[name] = {'size': [out.width, out.height], 'windows': [t(f[0]) for f in found], 'bulbs': bulbs}
    print(name, info[name]['size'], info[name]['windows'], len(bulbs))
json.dump(info, open('out/info.json', 'w'))

#!/usr/bin/env python3
"""Cuts every icon of the game from one painting, tools/raw/icon.png (1024 x 1024: Ollie in a neon ring).
Android shows the middle two thirds of an icon through a mask of the phone's choice and moves the rest
a little when it is touched, so the painting is continued outwards as a mirror image.
Usage: python3 tools/make-icons.py"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps

ART = Image.open('tools/raw/icon.png').convert('RGB')
RES = Path('android/app/src/main/res')
SIZES = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
MIDDLE, SEEN = (512, 516), 968   # the middle of the neon ring, and how much of the painting the mask shows


def wide(side):
    """The painting with mirrored margins: a square of `side` pixels of the painting around the ring."""
    pad = side // 2
    n = ART.width
    big = Image.new('RGB', (3 * n, 3 * n))
    for x in range(3):
        for y in range(3):
            part = ART
            if x != 1: part = ImageOps.mirror(part)
            if y != 1: part = ImageOps.flip(part)
            big.paste(part, (x * n, y * n))
    cx, cy = MIDDLE[0] + n, MIDDLE[1] + n
    return big.crop((cx - pad, cy - pad, cx + pad, cy + pad))


def masked(picture, px, round_):
    """The picture in a circle or a square with round corners, for phones without masks."""
    big = picture.resize((px * 4, px * 4), Image.LANCZOS)
    mask = Image.new('L', big.size, 0)
    d = ImageDraw.Draw(mask)
    edge = (0, 0, big.width - 1, big.height - 1)
    if round_: d.ellipse(edge, fill=255)
    else: d.rounded_rectangle(edge, radius=big.width // 5, fill=255)
    out = big.convert('RGBA')
    out.putalpha(mask)
    return out.resize((px, px), Image.LANCZOS)


front, middle = wide(SEEN * 3 // 2), wide(SEEN)
for name, k in SIZES.items():
    d = RES / f'mipmap-{name}'
    front.resize((round(108 * k),) * 2, Image.LANCZOS).save(d / 'ic_launcher_foreground.webp', quality=90, method=6)
    masked(middle, round(48 * k), False).save(d / 'ic_launcher.webp', quality=92, method=6)
    masked(middle, round(48 * k), True).save(d / 'ic_launcher_round.webp', quality=92, method=6)

# The start screen: the same picture as a circle in the middle two thirds of an empty square.
(RES / 'drawable-nodpi').mkdir(exist_ok=True)
start = Image.new('RGBA', (864, 864), (0, 0, 0, 0))
start.alpha_composite(masked(middle, 560, True), (152, 152))
start.save(RES / 'drawable-nodpi' / 'splash_icon.webp', quality=90, method=6)

for px in (192, 512):
    ART.resize((px, px), Image.LANCZOS).save(f'public/icons/icon-{px}.png')
print('icons written')

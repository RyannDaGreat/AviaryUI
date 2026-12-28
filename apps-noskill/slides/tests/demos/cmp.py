"""Side-by-side zoomed crop of orig vs new screenshots. usage: python3 cmp.py name x y w h [zoom] [suffix]
(screenshots from artshots.mjs: out/art-orig-<name>.png and out/art-new-<name>.png)"""
import sys
from PIL import Image
import numpy as np
name, x, y, w, h = sys.argv[1], *map(int, sys.argv[2:6])
zoom = int(sys.argv[6]) if len(sys.argv) > 6 else 3
suf = sys.argv[7] if len(sys.argv) > 7 else ''
d = __file__.rsplit('/', 1)[0] + '/out/'
ims = []
for tag in ('orig', 'new'):
    im = Image.open(f'{d}art-{tag}-{name}{suf}.png').convert('RGB').crop((x, y, x + w, y + h))
    a = np.asarray(im).astype(float)
    hp = a - (np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1)) / 4
    print(tag, 'highpass std', round(float(hp.std()), 2))
    ims.append(im.resize((w * zoom, h * zoom), Image.NEAREST))
out = Image.new('RGB', (w * zoom * 2 + 6, h * zoom), (255, 0, 255))
out.paste(ims[0], (0, 0)); out.paste(ims[1], (w * zoom + 6, 0))
out.save(d + f'cmp-{name}.png')

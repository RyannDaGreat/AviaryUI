"""Contact sheet orig (top row) vs new (bottom row) for all scenes. usage: python3 sheet_cmp.py [-p] [cell width]"""
import sys
from PIL import Image
names = ['dawnRidge', 'lighthouse', 'pineFog', 'aurora', 'harbor', 'dunes', 'seaStacks']
p = '-p' in sys.argv
args = [a for a in sys.argv[1:] if a != '-p']
cw = int(args[0]) if args else 400
d = __file__.rsplit('/', 1)[0] + '/out/'
suf = '-p' if p else ''
rows = []
for tag in ('orig', 'new'):
    ims = []
    for n in names:
        im = Image.open(f'{d}art-{tag}-{n}{suf}.png').convert('RGB')
        ims.append(im.resize((cw, round(im.height * cw / im.width)), Image.LANCZOS))
    rows.append(ims)
h = rows[0][0].height
sheet = Image.new('RGB', (cw * 4 + 15, (h + 5) * 4), (255, 0, 255))
for r, ims in enumerate(rows):
    for i, im in enumerate(ims):
        x, y = (i % 4) * (cw + 5), ((i // 4) * 2 + r) * (h + 5)
        sheet.paste(im, (x, y))
sheet.save(d + f'sheet{suf}.png')

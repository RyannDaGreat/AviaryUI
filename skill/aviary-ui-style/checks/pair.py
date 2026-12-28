"""
Command. Save one changed region of a state as a before/after pair: the before crop above the after crop, enlarged.

Usage: python3 pair.py <before dir> <after dir> <state> <x0> <y0> <x1> <y1> <out.png> [--pad 12]
"""
import fire
from PIL import Image

SCALE = 4  # nearest-neighbour enlargement, so one-pixel lines are visible
SEPARATOR = (255, 0, 255)  # magenta band between the two crops; no UI uses it


def pair(before, after, state, x0, y0, x1, y1, out, pad=12):
    """
    Command. Writes out: <before>/<state>.png and <after>/<state>.png cropped to the region (plus pad), stacked, SCALE times larger.

    Args:
        before, after (str): screenshot directories from shots.cjs
        state (str): state id (file name without .png)
        x0, y0, x1, y1 (int): region from pixdiff.py
        out (str): output PNG path
        pad (int): pixels of context around the region
    """
    box = (max(0, x0 - pad), max(0, y0 - pad), x1 + pad, y1 + pad)
    crops = [Image.open(f"{d}/{state}.png").convert("RGB").crop(box) for d in (before, after)]
    w, h = crops[0].size
    sheet = Image.new("RGB", (w * SCALE, (2 * h + 2) * SCALE), SEPARATOR)
    for i, crop in enumerate(crops):
        sheet.paste(crop.resize((w * SCALE, h * SCALE), Image.NEAREST), (0, i * (h + 2) * SCALE))
    sheet.save(out)


if __name__ == "__main__":
    fire.Fire(pair)

"""
Query + command. Pixel-diff matching screenshots of two runs; write a red-marked diff image per state and print the
changed regions (bounding boxes of connected changed areas, merged when close).

Usage: python3 pixdiff.py <before dir> <after dir> <out dir>
"""
import pathlib

import fire
import numpy as np
from PIL import Image
from scipy import ndimage

MERGE_PX = 6  # changed pixels closer than this belong to one region (a shifted label changes a few nearby columns)


def changed_regions(a, b):
    """
    Pure function. Bounding boxes (x0, y0, x1, y1) of the regions where two same-size RGB images differ.

    Args:
        a, b (np.ndarray): (H, W, 3) uint8

    Returns:
        list[tuple]

    Examples:
        >>> a = np.zeros((10, 10, 3), np.uint8); b = a.copy(); b[2:4, 5:7] = 255
        >>> changed_regions(a, b)
        [(5, 2, 7, 4)]
    """
    mask = np.any(a != b, axis=2)
    grown = ndimage.binary_dilation(mask, iterations=MERGE_PX) if mask.any() else mask
    labels, count = ndimage.label(grown)
    boxes = []
    for sl in ndimage.find_objects(labels):
        ys, xs = np.nonzero(mask[sl])
        if len(xs):
            boxes.append(tuple(int(v) for v in (sl[1].start + xs.min(), sl[0].start + ys.min(), sl[1].start + xs.max() + 1, sl[0].start + ys.max() + 1)))
    return boxes


def diff(before, after, out):
    """
    Command. Writes <out>/<state>.png (after image, changed pixels red) and prints changed regions per state.

    Args:
        before (str): directory of before screenshots
        after (str): directory of after screenshots
        out (str): output directory
    """
    pathlib.Path(out).mkdir(parents=True, exist_ok=True)
    for path in sorted(pathlib.Path(before).glob("*.png")):
        a = np.asarray(Image.open(path).convert("RGB"))
        b = np.asarray(Image.open(pathlib.Path(after) / path.name).convert("RGB"))
        boxes = changed_regions(a, b)
        marked = b.copy()
        marked[np.any(a != b, axis=2)] = (255, 0, 0)
        Image.fromarray(marked).save(pathlib.Path(out) / path.name)
        print(f"{path.stem}: {len(boxes)} changed regions {boxes[:12]}")


if __name__ == "__main__":
    fire.Fire(diff)

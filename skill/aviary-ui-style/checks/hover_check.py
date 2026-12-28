"""
Query. Test the clips from hover_capture.cjs: a hovered bar control must show its border colour on all four edges, and be
whole squares wide. Prints one line per defect and a summary.

Usage: python3 hover_check.py <capture dir>
"""
import json
import pathlib
import re

import fire
from PIL import Image

EDGE_MATCH = 0.9  # share of an edge's pixels that must be the border colour; corners and an icon touching the edge may differ
COLOR_TOLERANCE = 24  # summed RGB distance still counted as the same colour (antialiased text never sits on the edge itself)


def parse_rgb(css):
    """
    Pure function. Parse a CSS rgb()/rgba() colour into an (r, g, b) tuple.

    Examples:
        >>> parse_rgb("rgb(85, 101, 130)")
        (85, 101, 130)
        >>> parse_rgb("rgba(10, 20, 30, 0.5)")
        (10, 20, 30)
    """
    return tuple(int(float(v)) for v in re.findall(r"[\d.]+", css)[:3])


def hex_rgb(css):
    """
    Pure function. Parse a CSS colour given as #rrggbb or rgb() into an (r, g, b) tuple.

    Examples:
        >>> hex_rgb(" #3b6fd4")
        (59, 111, 212)
        >>> hex_rgb("rgb(1, 2, 3)")
        (1, 2, 3)
    """
    css = css.strip()
    return tuple(int(css[i:i + 2], 16) for i in (1, 3, 5)) if css.startswith("#") else parse_rgb(css)


def edge_share(pixels, color):
    """
    Pure function. Share of pixels within COLOR_TOLERANCE of color.

    Args:
        pixels (list[tuple]): RGB(A) pixels along one edge
        color (tuple): (r, g, b)

    Examples:
        >>> edge_share([(85, 101, 130), (85, 100, 131), (255, 255, 255)], (85, 101, 130))
        0.6666666666666666
    """
    return sum(sum(abs(a - b) for a, b in zip(p[:3], color)) <= COLOR_TOLERANCE for p in pixels) / max(1, len(pixels))


def edges(image, record, shift=0):
    """
    Pure function. The four edges of the control inside its clip, corners excluded: {name: [pixels]}. shift moves every
    edge outward (positive) or inward (negative) by that many pixels: a box at a half pixel is drawn snapped to a whole one.

    Args:
        image (PIL.Image): clip saved around the control (2 px margin)
        record (dict): capture record with x, y, w, h, clipX, clipY
        shift (int): pixels to move each edge outward
    """
    left, top = round(record["x"]) - record["clipX"] - shift, round(record["y"]) - record["clipY"] - shift
    right, bottom = left + round(record["w"]) - 1 + 2 * shift, top + round(record["h"]) - 1 + 2 * shift
    px = image.convert("RGB").load()
    return {"top": [px[x, top] for x in range(left + 2, right - 1)], "bottom": [px[x, bottom] for x in range(left + 2, right - 1)],
            "left": [px[left, y] for y in range(top + 2, bottom - 1)], "right": [px[right, y] for y in range(top + 2, bottom - 1)]}


def line_run(row, x, color):
    """
    Pure function. Length of the run of line-coloured pixels covering column x of a pixel row (0 if x is not line-coloured).

    Args:
        row (list[tuple]): pixels of one row
        x (int): column to test
        color (tuple): (r, g, b) line colour

    Examples:
        >>> line = (85, 101, 130); bg = (240, 240, 240)
        >>> line_run([bg, line, bg], 1, line), line_run([bg, line, line, bg], 1, line), line_run([bg, bg], 0, line)
        (1, 2, 0)
    """
    near = lambda p: sum(abs(a - b) for a, b in zip(p[:3], color)) <= COLOR_TOLERANCE
    if not near(row[x]):
        return 0
    left = right = x
    while left > 0 and near(row[left - 1]):
        left -= 1
    while right < len(row) - 1 and near(row[right + 1]):
        right += 1
    return right - left + 1


def seam_defects(bars, capture):
    """
    Query. Seams between neighbouring bar items that are not exactly one line at rest (two lines, a 2 px line, or no line).
    Reads each bar's clip at mid-height.

    Args:
        bars (list[dict]): bar records from hover_capture.cjs (file, clipX, h, seams, lineColor)
        capture (str): the capture directory, which holds the clips

    Returns:
        list[str]
    """
    found = []
    for bar in bars:
        image = Image.open(pathlib.Path(capture) / pathlib.Path(bar["file"]).name).convert("RGB")  # clips are found by name: the capture may have run elsewhere
        px = image.load()
        row = [px[x, image.height // 2] for x in range(image.width)]
        color = hex_rgb(bar["lineColor"])
        for seam in bar["seams"]:
            x = seam - bar["clipX"]
            runs = [line_run(row, column, color) for column in (x - 1, x, x + 1) if 0 <= column < len(row)]
            if max(runs) != 1:
                found.append(f"SEAM     {bar['state']:8} {pathlib.Path(bar['file']).name:22} x={seam} line run {max(runs)} px")
    return found


def check(capture):
    """
    Query. Print hover-outline and whole-square defects for every captured control.

    Args:
        capture (str): directory written by hover_capture.cjs
    """
    records = json.loads((pathlib.Path(capture) / "records.json").read_text())
    outline = squares = 0
    for record in records:
        color = parse_rgb(record["color"])
        image = Image.open(pathlib.Path(capture) / pathlib.Path(record["file"]).name)
        tries = [edges(image, record, shift) for shift in (0, 1, -1)]  # snapping can move a half-pixel edge one pixel
        colors = [color, hex_rgb(record["accent"])] if record.get("active") else [color]  # an open tab's accent underline is its bottom edge
        shares = {name: max(edge_share(found[name], c) for found in tries for c in (colors if name == "bottom" else [color])) for name in tries[0]}
        missing = [name for name, share in shares.items() if share < EDGE_MATCH]
        if missing:
            outline += 1
            print(f"OUTLINE  {record['state']:8} {record['label'][:32]:32} missing {','.join(missing):22} {pathlib.Path(record['file']).name}")
        if not record["whole"] and not record["fills"]:
            squares += 1
            print(f"SQUARES  {record['state']:8} {record['label'][:32]:32} {record['squares']} squares")
    bars = json.loads((pathlib.Path(capture) / "bars.json").read_text())
    seams = seam_defects(bars, capture)
    for line in seams:
        print(line)
    print(f"controls {len(records)}  hover outline defects {outline}  not-whole-square defects {squares}  bars {len(bars)}  seams {sum(len(b['seams']) for b in bars)}  seam defects {len(seams)}")


if __name__ == "__main__":
    fire.Fire(check)

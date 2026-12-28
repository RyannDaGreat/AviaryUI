"""
Generate the original photographs of the "Seven days on a northern coast" demo deck.

Every image is painted procedurally (numpy + scipy + pillow): layered fractal ridgelines with atmospheric perspective,
sky gradients, sun and moon glows, aurora curtains, fog banks, water with rippled reflections, stars, forest and
lighthouse silhouettes, dunes, a harbour town at dusk. No outside images are used. Output: JPEG files in
src/lib/demos/assets/ (relative to apps/slides), W x H pixels.

Run from anywhere:  python3 apps/slides/scripts/gen_photos.py          (all images)
                    python3 apps/slides/scripts/gen_photos.py --only=aurora
"""
from pathlib import Path

import fire
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

W, H = 1600, 900  # 16:9 at a size that stays sharp full-bleed on a 1280 x 720 slide and keeps files small
JPEG_QUALITY = 85  # visually clean gradients at about 150-400 KB per image
SUPERSAMPLE = 4  # polygon silhouettes are drawn 4x larger and averaged down, for smooth edges
GRAIN = 0.012  # film grain amplitude (0-1 colour units): enough to break gradient banding, too little to see as noise
OUT = Path(__file__).resolve().parent.parent / "src" / "lib" / "demos" / "assets"


# ---------- noise ----------

def fbm1d(n, octaves, seed, base=4, persistence=0.5):
    """
    Near-pure function (seeded RNG: same seed, same result). Fractal 1-D noise: smooth random curves at doubling
    frequencies, each half as strong, summed and scaled to about [-1, 1].

    Args:
        n (int): samples
        octaves (int): number of frequency layers (more = rougher detail)
        seed (int)
        base (int): knots of the coarsest layer across the whole length
        persistence (float): amplitude ratio between layers

    Returns:
        np.ndarray: (n,) float

    Examples:
        >>> fbm1d(100, 5, 1).shape
        (100,)
        >>> bool(np.abs(fbm1d(1000, 6, 2)).max() <= 1.0)
        True
    """
    rng = np.random.default_rng(seed)
    x = np.linspace(0, 1, n)
    total, amp, norm = np.zeros(n), 1.0, 0.0
    for k in range(octaves):
        knots = base * 2 ** k + 1
        values = rng.uniform(-1, 1, knots)
        pos = x * (knots - 1)
        i = np.minimum(pos.astype(int), knots - 2)
        t = pos - i
        t = t * t * (3 - 2 * t)  # smoothstep between knots: no corners at the knots
        total += amp * (values[i] * (1 - t) + values[i + 1] * t)
        norm += amp
        amp *= persistence
    return total / norm


def fbm2d(h, w, octaves, seed, base=3, persistence=0.55):
    """
    Near-pure function (seeded RNG). Fractal 2-D noise (value noise upsampled with cubic splines), about [-1, 1].

    Args:
        h (int), w (int): output size
        octaves (int): frequency layers
        seed (int)
        base (int): cells of the coarsest layer along the short side
        persistence (float): amplitude ratio between layers

    Returns:
        np.ndarray: (h, w) float

    Examples:
        >>> fbm2d(90, 160, 4, 1).shape
        (90, 160)
    """
    rng = np.random.default_rng(seed)
    total, amp, norm = np.zeros((h, w)), 1.0, 0.0
    aspect = w / h
    for k in range(octaves):
        gh = base * 2 ** k + 2
        gw = int(np.ceil(gh * aspect)) + 2
        grid = rng.uniform(-1, 1, (gh, gw))
        layer = ndimage.zoom(grid, (h / gh * 1.02, w / gw * 1.02), order=3)[:h, :w]
        total += amp * layer
        norm += amp
        amp *= persistence
    return np.clip(total / norm, -1, 1)


def stretch_x(field, factor):
    """
    Pure function. Stretch a 2-D field sideways by an integer factor (keeps its size): its features become `factor`
    times wider than tall, as clouds and fog banks are.

    Examples:
        >>> stretch_x(np.arange(8.0).reshape(1, 8), 2).shape
        (1, 8)
    """
    h, w = field.shape
    narrow = field[:, :int(np.ceil(w / factor)) + 1]
    return ndimage.zoom(narrow, (1, w / narrow.shape[1] * 1.001), order=1)[:, :w]


def hillshade(height, azimuth=315.0, altitude=35.0, relief=1.0):
    """
    Pure function. Lambert shading of a height field lit by a distant light (the cartographer's hillshade).

    Args:
        height (np.ndarray): (H, W) heights, any scale
        azimuth (float): light direction in degrees, 0 = from the top of the image, clockwise (270 = from the left)
        altitude (float): light elevation above the horizon in degrees
        relief (float): height exaggeration

    Returns:
        np.ndarray: (H, W) brightness 0-1

    Examples:
        >>> float(hillshade(np.zeros((3, 3)), altitude=90)[1, 1])
        1.0
    """
    gy, gx = np.gradient(height * relief)
    az, alt = np.radians(azimuth), np.radians(altitude)
    lx, ly, lz = np.sin(az) * np.cos(alt), -np.cos(az) * np.cos(alt), np.sin(alt)
    norm = np.sqrt(gx ** 2 + gy ** 2 + 1)
    return np.clip((-gx * lx - gy * ly + lz) / norm, 0, 1)


def rock_relief(seed, azimuth, altitude=30.0, relief=260.0, base=3):
    """
    Near-pure function (seeded RNG). Mountain-face shading: ridged fractal noise stretched downhill (gullies run down
    the slopes) and hillshaded, so a flat silhouette gains buttresses, couloirs and lit faces.

    Returns:
        np.ndarray: (H, W) brightness 0-1, mean about 0.5-0.7
    """
    GULLY = 3  # gullies run three times longer downhill than they are wide
    tall = fbm2d(H // GULLY, W, 6, seed, base=base, persistence=0.5)
    ridged = 1 - np.abs(tall)
    field = ndimage.zoom(ridged, (H / (H // GULLY), 1), order=3)[:H] / 100
    return hillshade(field, azimuth, altitude, relief)


def face_shading(line_y, azimuth, seed, detail=0.3):
    """
    Near-pure function (seeded RNG). Shading of a mountain range that follows its own ridgeline: every peak continues
    down as a spur whose two faces are lit and shaded. The height below the ridge is the ridgeline smoothed more and
    more with depth (so spurs fan out and soften toward the valley); its sideways slope, lit from `azimuth`, gives the
    brightness. Gullies (vertically stretched noise) add detail.

    Args:
        line_y (np.ndarray): (W,) ridgeline, pixels
        azimuth (float): 270 = light from the left, 90 = from the right
        seed (int)
        detail (float): strength of the gully noise

    Returns:
        np.ndarray: (H, W) brightness 0-1 (0.5 = a face square to the light's side)

    Examples:
        >>> face_shading(np.full(W, 400.0), 270, 1).shape
        (900, 1600)
    """
    SIGMAS = [1, 2, 4, 8, 16, 32, 64, 128, 256]  # smoothing per octave of depth below the ridge, pixels
    slopes = np.stack([np.gradient(ndimage.gaussian_filter1d(line_y, sg, mode="nearest")) for sg in SIGMAS])
    depth = np.clip(np.arange(H)[:, None] - line_y[None, :], 1, None)
    level = np.clip(np.log2(depth / 2), 0, len(SIGMAS) - 1.001)
    lo = level.astype(int)
    t = level - lo
    cols = np.arange(W)[None, :]
    slope = slopes[lo, cols] * (1 - t) + slopes[lo + 1, cols] * t
    side = -1 if azimuth > 180 else 1  # light from the left lights faces whose ridge rises to the right (slope < 0)
    GULLY = 4  # gullies are four times longer downhill than wide
    gullies = ndimage.zoom(fbm2d(H // GULLY, W, 6, seed, base=10), (H / (H // GULLY), 1), order=3)[:H]
    GULLY_REACH = 140  # pixels below the ridge over which gullies fade out: they score the upper faces, not the valley
    gullies = gullies * np.exp(-depth / GULLY_REACH)
    return np.clip(0.5 + side * np.tanh(slope * 1.6) * 0.5 + detail * gullies * 0.5, 0, 1)


# ---------- colour and compositing ----------

def hexrgb(hex_color):
    """
    Pure function. "#rrggbb" to an RGB float triple in 0-1.

    Examples:
        >>> hexrgb("#ff8000")
        (1.0, 0.5019607843137255, 0.0)
    """
    return tuple(int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5))


def vertical_gradient(stops, h=H, w=W):
    """
    Pure function. An image whose colour changes from top to bottom through (position 0-1, "#hex") stops.

    Args:
        stops (list[tuple[float, str]]): e.g. [(0, "#001020"), (1, "#ff9040")]

    Returns:
        np.ndarray: (h, w, 3) float RGB

    Examples:
        >>> vertical_gradient([(0, "#000000"), (1, "#ffffff")], 3, 2)[1, 0].round(2).tolist()
        [0.5, 0.5, 0.5]
    """
    ys = np.linspace(0, 1, h)
    pos = [p for p, _ in stops]
    cols = np.array([hexrgb(c) for _, c in stops])
    column = np.stack([np.interp(ys, pos, cols[:, ch]) for ch in range(3)], axis=-1)
    return np.repeat(column[:, None, :], w, axis=1)


def radial_glow(cx, cy, radius, power=2.0, h=H, w=W):
    """
    Pure function. A soft round glow: 1 at (cx, cy) falling to 0 with distance (scaled by radius, shaped by power).

    Returns:
        np.ndarray: (h, w) float 0-1

    Examples:
        >>> float(radial_glow(5, 5, 10, h=11, w=11)[5, 5])
        1.0
    """
    yy, xx = np.mgrid[0:h, 0:w]
    d = np.hypot(xx - cx, yy - cy) / radius
    return np.exp(-d ** power)


def blend(img, color, mask):
    """
    Pure function. Paint a colour (or image) over img through a 0-1 mask.

    Args:
        img (np.ndarray): (H, W, 3)
        color (tuple|np.ndarray): RGB triple, "#hex", or (H, W, 3)
        mask (np.ndarray): (H, W) 0-1

    Returns:
        np.ndarray: (H, W, 3)

    Examples:
        >>> blend(np.zeros((1, 1, 3)), (1, 1, 1), np.full((1, 1), 0.5))[0, 0].tolist()
        [0.5, 0.5, 0.5]
    """
    if isinstance(color, str):
        color = hexrgb(color)
    color = np.asarray(color, dtype=float)
    m = np.clip(mask, 0, 1)[..., None]
    return img * (1 - m) + color * m


def screen(img, light):
    """
    Pure function. Screen-blend light onto img (adds brightness without clipping harshly).

    Examples:
        >>> screen(np.full((1, 1, 3), 0.5), np.full((1, 1, 3), 0.5))[0, 0].tolist()
        [0.75, 0.75, 0.75]
    """
    return 1 - (1 - img) * (1 - np.clip(light, 0, 1))


def coloured(mask, hex_color):
    """
    Pure function. A light layer: a mask times a colour.

    Returns:
        np.ndarray: (H, W, 3)

    Examples:
        >>> coloured(np.ones((1, 1)), "#ff0000")[0, 0].tolist()
        [1.0, 0.0, 0.0]
    """
    return mask[..., None] * np.array(hexrgb(hex_color))


def below_line(line_y, softness=1.0, h=H):
    """
    Pure function. A mask that is 1 below a curve y(x) and 0 above it, anti-aliased over `softness` pixels.

    Args:
        line_y (np.ndarray): (W,) curve heights in pixels

    Returns:
        np.ndarray: (h, W) float

    Examples:
        >>> below_line(np.array([1.0]), h=3)[:, 0].tolist()
        [0.0, 0.5, 1.0]
    """
    yy = np.arange(h)[:, None]
    return np.clip((yy - line_y[None, :]) / softness + 0.5, 0, 1)


def ridge_line(base_y, amp, seed, octaves=8, sharp=0.0, base=3, w=W):
    """
    Near-pure function (seeded RNG). A mountain ridgeline: fractal noise around base_y. `sharp` (0-1) mixes in ridged
    noise (1 - |n|) for pointed peaks.

    Returns:
        np.ndarray: (w,) y in pixels (smaller is higher)

    Examples:
        >>> ridge_line(500, 100, 1).shape
        (1600,)
    """
    smooth = fbm1d(w, octaves, seed, base=base)
    ridged = 1 - 2 * np.abs(fbm1d(w, octaves, seed + 101, base=base))
    return base_y - amp * ((1 - sharp) * smooth + sharp * ridged)


def polygon_mask(polygons, h=H, w=W):
    """
    Pure function. An anti-aliased 0-1 mask of filled polygons (drawn SUPERSAMPLE times larger, then averaged).

    Args:
        polygons (list[list[tuple[float, float]]]): pixel coordinates

    Returns:
        np.ndarray: (h, w) float

    Examples:
        >>> float(polygon_mask([[(0, 0), (10, 0), (10, 10), (0, 10)]], 10, 10).mean())
        1.0
    """
    s = SUPERSAMPLE
    canvas = Image.new("L", (w * s, h * s), 0)
    draw = ImageDraw.Draw(canvas)
    for poly in polygons:
        draw.polygon([(x * s, y * s) for x, y in poly], fill=255)
    big = np.asarray(canvas, dtype=float) / 255
    return big.reshape(h, s, w, s).mean(axis=(1, 3))


def mountain_layer(img, line_y, top, bottom, haze_color, haze, mist=0.0, light=None, snow=None):
    """
    Pure function. Paint one mountain range below its ridgeline: a vertical gradient from `top` to `bottom` colour,
    shaded by a rock relief (lit faces toward the light, shadowed gullies), optional snow on the upper slopes, pulled
    toward the haze colour by `haze` (atmospheric perspective: far ranges fade into the sky), with optional mist rising
    from its foot.

    Args:
        img (np.ndarray): (H, W, 3)
        line_y (np.ndarray): (W,) ridgeline
        top, bottom (str): "#hex" colours near the ridge and at the bottom
        haze_color (str): sky colour at the horizon
        haze (float): 0 (near, full colour) to 1 (lost in the haze)
        mist (float): strength of the mist at the layer's base
        light (tuple[float, str, float, int]|None): (strength, "#hex" lit colour, azimuth, seed) of the relief shading
        snow (tuple[str, str, float]|None): ("#hex" lit snow, "#hex" shaded snow, depth in px it reaches below the ridge)

    Returns:
        np.ndarray: (H, W, 3)
    """
    yy = np.arange(H)[:, None].astype(float)
    below = yy - line_y[None, :]
    depth = np.clip(below / (H - line_y.min() + 1), 0, 1)
    layer = blend(np.broadcast_to(np.array(hexrgb(top)), (H, W, 3)).copy(), bottom, depth)
    if light:
        strength, light_color, azimuth, seed = light
        shade = face_shading(line_y, azimuth, seed)
        layer = layer * (1 - strength + strength * 1.25 * shade[..., None])
        layer = blend(layer, light_color, np.clip(shade - 0.75, 0, 1) * 2 * strength)
        if snow:
            lit_snow, shaded_snow, reach = snow
            line = reach * (0.6 + 0.6 * fbm2d(H, W, 6, seed + 1, base=8))
            cover = np.clip((line - below) / 12, 0, 1) * np.clip(shade * 1.6 - 0.2, 0.25, 1)
            snow_col = blend(np.broadcast_to(np.array(hexrgb(shaded_snow)), (H, W, 3)).copy(), lit_snow, np.clip(shade * 1.4 - 0.3, 0, 1))
            layer = blend(layer, snow_col, cover)
    layer = blend(layer, haze_color, np.full((H, W), haze))
    if mist:
        mist_mask = np.clip(depth * 1.6 - 0.1, 0, 1) ** 1.5 * mist
        layer = blend(layer, haze_color, mist_mask)
    return blend(img, layer, below_line(line_y))


def reflect(img, horizon, seed, darken=0.25, tint="#000000", ripple=6.0, streaks=0.10):
    """
    Pure function. Turn everything below `horizon` into water: the image above mirrored, rippled sideways by noise that
    grows toward the viewer, darkened and tinted, with fine horizontal light streaks.

    Args:
        img (np.ndarray): (H, W, 3)
        horizon (int): water line in pixels
        seed (int)
        darken (float): 0-1, how much darker the reflection is
        tint (str): colour the water leans to
        ripple (float): sideways displacement in pixels near the bottom
        streaks (float): strength of the horizontal glints

    Returns:
        np.ndarray: (H, W, 3)
    """
    out = img.copy()
    rows = np.arange(horizon, H)
    src_rows = np.clip(2 * horizon - rows, 0, H - 1)
    nearness = (rows - horizon) / max(1, H - horizon)
    wobble = fbm2d(H - horizon, W, 5, seed, base=6) * (1.5 + ripple * nearness[:, None])
    wobble += np.sin(rows[:, None] * (0.9 - 0.6 * nearness[:, None])) * (0.6 + 2.5 * nearness[:, None])  # wave rows
    xs = np.clip(np.arange(W)[None, :] + wobble, 0, W - 1)
    mirrored = np.stack([ndimage.map_coordinates(img[..., ch], [np.repeat(src_rows[:, None], W, axis=1), xs], order=1) for ch in range(3)], axis=-1)
    mirrored = ndimage.gaussian_filter(mirrored, (0.8, 1.6, 0))
    mirrored = blend(mirrored, tint, np.full(mirrored.shape[:2], darken))
    glints = np.clip(fbm2d(H - horizon, W, 6, seed + 7, base=40) * 3 - 1.6, 0, 1)
    glints = ndimage.gaussian_filter(glints, (0.4, 6)) * streaks * (0.4 + nearness[:, None])
    mirrored = screen(mirrored, glints[..., None] * np.array([1.0, 1.0, 1.0]))
    out[horizon:] = mirrored
    shore = np.exp(-((np.arange(H) - horizon) / 2.0) ** 2)[:, None] * 0.25  # a thin bright line where water meets land
    return screen(out, shore[..., None] * img[min(H - 1, horizon + 2)][None, :, :] * 0.4)


def starfield(n, seed, sky_mask, brightness=1.0, tint="#e8eeff"):
    """
    Near-pure function (seeded RNG). Stars: single bright pixels with a soft halo, brighter ones rarer, only where
    the sky mask is 1.

    Returns:
        np.ndarray: (H, W, 3) light layer
    """
    rng = np.random.default_rng(seed)
    field = np.zeros((H, W))
    ys, xs = rng.integers(0, H, n), rng.integers(0, W, n)
    field[ys, xs] = rng.power(0.25, n) * brightness  # power-law: many faint stars, a few bright ones
    halo = ndimage.gaussian_filter(field, 1.2) * 4
    core = ndimage.gaussian_filter(field, 0.5) * 1.6
    return coloured(np.clip(halo + core, 0, 1) * sky_mask, tint)


def aurora_layer(seed, base_y, height, colors=("#3dffa8", "#28d8a0", "#a46bff"), strength=1.0, waves=2):
    """
    Near-pure function (seeded RNG). Aurora curtains: a wandering lower edge, light that fades upward from it, fine
    vertical rays, and colour shifting from green at the edge to violet at the top.

    Args:
        seed (int)
        base_y (float): average height of the curtain's lower edge, pixels
        height (float): how far the light reaches upward, pixels
        colors (tuple[str, str, str]): edge, body and crown colours
        strength (float): overall brightness
        waves (int): big folds of the curtain across the frame

    Returns:
        np.ndarray: (H, W, 3) light layer
    """
    x = np.linspace(0, 1, W)
    edge = base_y + 90 * fbm1d(W, 5, seed, base=waves) + 40 * np.sin(x * np.pi * waves + seed)
    yy = np.arange(H)[:, None].astype(float)
    above = (edge[None, :] - yy) / height  # 0 at the edge, 1 at the top of the light
    profile = np.where(above < 0, np.exp(np.minimum(above, 0) * 30), np.exp(-np.maximum(above, 0) * 2.4))  # sharp lower edge, slow fade upward
    rays = 0.55 + 0.45 * fbm1d(W, 7, seed + 3, base=30)
    rays = ndimage.gaussian_filter1d(rays, 1.2)
    band = 0.35 + 0.65 * np.clip(fbm1d(W, 4, seed + 9, base=3) + 0.6, 0, 1)
    mask = np.clip(profile * rays[None, :] * band[None, :], 0, 1) * strength
    t = np.clip(above, 0, 1)
    c0, c1, c2 = (np.array(hexrgb(c)) for c in colors)
    col = np.where((t < 0.35)[..., None], c0 + (c1 - c0) * (t / 0.35)[..., None], c1 + (c2 - c1) * ((t - 0.35) / 0.65)[..., None])
    light = mask[..., None] * col
    return light + ndimage.gaussian_filter(light, (14, 14, 0)) * 0.6


def fog(seed, y0, y1, density, color, h=H, w=W):
    """
    Near-pure function (seeded RNG). A fog bank between heights y0 and y1: streaky noise stretched sideways, densest
    in the middle of the band.

    Returns:
        tuple[np.ndarray, str]: (mask (H, W) 0-1, colour)
    """
    yy = np.arange(h)[:, None].astype(float)
    mid, half = (y0 + y1) / 2, (y1 - y0) / 2
    band = np.exp(-((yy - mid) / half) ** 2)
    streaks = stretch_x(fbm2d(h, w, 6, seed, base=4), 5)
    return np.clip(band * (0.65 + 0.5 * streaks) * density, 0, 1), color


def finish(img, seed, vignette=0.28, warmth=None):
    """
    Near-pure function (seeded RNG). Photographic finish: a soft vignette, optional colour grade, film grain, then 8-bit.

    Args:
        img (np.ndarray): (H, W, 3) float
        seed (int)
        vignette (float): darkening at the corners, 0-1
        warmth (str|None): a colour screened very lightly over the whole frame

    Returns:
        PIL.Image.Image: RGB, W x H
    """
    yy, xx = np.mgrid[0:H, 0:W]
    d = np.hypot((xx - W / 2) / (W / 2), (yy - H / 2) / (H / 2)) / np.sqrt(2)
    img = img * (1 - vignette * d[..., None] ** 2.2)
    if warmth:
        img = screen(img, np.full_like(img, 1) * np.array(hexrgb(warmth)) * 0.06)
    rng = np.random.default_rng(seed)
    img = img + rng.normal(0, GRAIN, img.shape[:2])[..., None]
    return Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8))


# ---------- silhouettes ----------

def pine_polygons(base_x, base_y, height, seed):
    """
    Near-pure function (seeded RNG). One spruce: a trunk and tiers of jagged branches narrowing to the tip.

    Returns:
        list[list[tuple[float, float]]]
    """
    rng = np.random.default_rng(seed)
    width = height * rng.uniform(0.26, 0.36)
    tiers = int(rng.integers(7, 11))
    polys = [[(base_x - height * 0.015, base_y), (base_x + height * 0.015, base_y), (base_x + height * 0.01, base_y - height), (base_x - height * 0.01, base_y - height)]]
    for k in range(tiers):
        t0 = k / tiers
        top = base_y - height * (0.12 + 0.88 * (k + 1) / tiers) - height * 0.04
        bottom = base_y - height * (0.12 + 0.88 * t0)
        half = width / 2 * (1 - t0) ** 0.9 * rng.uniform(0.85, 1.1)
        droop = height * 0.02
        polys.append([(base_x, top), (base_x + half, bottom + droop), (base_x + half * 0.3, bottom - droop),
                      (base_x - half * 0.3, bottom - droop), (base_x - half, bottom + droop)])
    return polys


def forest_mask(ground_y, seed, count, min_h, max_h, x0=0, x1=W):
    """
    Near-pure function (seeded RNG). A row of spruces standing on a ground line y(x), plus the ground beneath.

    Args:
        ground_y (np.ndarray): (W,) ground height per column
        count (int): trees
        min_h, max_h (float): tree heights in pixels

    Returns:
        np.ndarray: (H, W) mask
    """
    rng = np.random.default_rng(seed)
    polys = []
    for i, x in enumerate(np.sort(rng.uniform(x0, x1, count))):
        gx = int(np.clip(x, 0, W - 1))
        polys += pine_polygons(x, ground_y[gx] + 4, rng.uniform(min_h, max_h), seed * 1000 + i)
    return np.maximum(polygon_mask(polys), below_line(ground_y))


# ---------- the photographs ----------

def cloud_band(seed, center, spread, cover, stretch=4, base=3):
    """
    Near-pure function (seeded RNG). A band of stretched clouds around a height: noise thresholded by `cover`
    (0 = clear, 1 = overcast), strongest at `center` and fading over `spread` pixels.

    Returns:
        np.ndarray: (H, W) 0-1
    """
    noise = stretch_x(fbm2d(H, W, 7, seed, base=base), stretch)
    band = np.exp(-((np.arange(H)[:, None] - center) / spread) ** 2)
    return np.clip((noise + cover - 0.5) * 2.2, 0, 1) * band


def photo_dawn_fjord():
    """Command (returns an image; no files). Day 1: dawn over a fjord, ranges fading into a peach sky, mirror-calm water."""
    horizon = 560
    img = vertical_gradient([(0, "#24345e"), (0.3, "#6f73a0"), (0.5, "#d9a08c"), (0.6, "#f6cc9c"), (1, "#f6cc9c")])
    sun = (1010, horizon - 30)
    img = screen(img, coloured(radial_glow(*sun, 560, 1.1), "#ffb27a") * 0.55)
    img = screen(img, coloured(radial_glow(*sun, 60, 2), "#fff3d6"))
    clouds = cloud_band(41, 200, 140, 0.45, stretch=6)
    lit_edge = np.clip(clouds - ndimage.shift(clouds, (6, 0), order=1), 0, 1)
    img = blend(img, "#9a7f9e", clouds * 0.55)
    img = screen(img, coloured(lit_edge * 1.5, "#ffc4a0"))
    layers = [(420, 190, 0.9, "#c7a7b0", "#a48ea6", 0.55, 0.15, 71, ("#ffe6d4", "#b9a6c4", 70)),
              (470, 140, 0.8, "#8f84a6", "#7d7398", 0.48, 0.3, 72, ("#f6d6c6", "#9c90b4", 40)),
              (510, 100, 0.6, "#5e5b7c", "#555372", 0.32, 0.45, 73, None),
              (540, 70, 0.4, "#383b55", "#30344c", 0.14, 0.4, 74, None),
              (562, 40, 0.3, "#1b2134", "#1b2134", 0.0, 0.0, 75, None)]
    for base_y, amp, sharp, top, bottom, haze, mist, seed, snow in layers:
        img = mountain_layer(img, ridge_line(base_y, amp, seed, sharp=sharp), top, bottom, "#efc3a6", haze, mist,
                             light=(0.55, "#ffcfa8", 100, seed), snow=snow)
    img = reflect(img, horizon, 5, darken=0.2, tint="#2a3050", ripple=2.5, streaks=0.22)
    return finish(img, 1, warmth="#ffb070")


def photo_lighthouse():
    """Command (returns an image). Day 2: a lighthouse on a headland at blue hour, its beam across a violet sky."""
    horizon = 600
    img = vertical_gradient([(0, "#0c1330"), (0.42, "#34376c"), (0.62, "#b56d8c"), (0.67, "#f1a17a"), (1, "#f1a17a")])
    img = screen(img, coloured(radial_glow(380, horizon, 620, 1.3), "#ff9a70") * 0.35)
    img = img + starfield(600, 3, np.clip(1 - np.arange(H)[:, None] / 340, 0, 1) * np.ones((1, W)), 0.7)
    clouds = cloud_band(8, 420, 60, 0.4, stretch=8)
    img = blend(img, "#4d3a66", clouds * 0.6)
    img = screen(img, coloured(np.clip(clouds - ndimage.shift(clouds, (-4, 0), order=1), 0, 1) * 1.2, "#ff9f88"))
    img = mountain_layer(img, ridge_line(585, 22, 21, sharp=0.2), "#5a4670", "#4b3f66", "#c0708a", 0.4)
    img = reflect(img, horizon, 9, darken=0.32, tint="#15183a", ripple=9, streaks=0.3)
    x = np.arange(W)
    cliff = 980 - 520 / (1 + np.exp(-(x - 1030) / 70)) + 12 * fbm1d(W, 8, 4, base=12)  # sea on the left, the headland rising to the right
    land = below_line(cliff)
    tower_x = 1300
    tower_base, tower_h = cliff[tower_x] + 8, 250
    bw, tw = 32, 21  # tower half-widths at its base and top, pixels
    gallery_y = tower_base - tower_h
    tower = [[(tower_x - bw, tower_base), (tower_x + bw, tower_base), (tower_x + tw, gallery_y), (tower_x - tw, gallery_y)]]
    lamp = [[(tower_x - 30, gallery_y), (tower_x + 30, gallery_y), (tower_x + 30, gallery_y - 8), (tower_x - 30, gallery_y - 8)],
            [(tower_x - 16, gallery_y - 8), (tower_x + 16, gallery_y - 8), (tower_x + 16, gallery_y - 44), (tower_x - 16, gallery_y - 44)],
            [(tower_x - 22, gallery_y - 44), (tower_x + 22, gallery_y - 44), (tower_x, gallery_y - 68)]]
    hx = 1195
    house = [[(hx, cliff[hx] + 10), (hx + 72, cliff[hx] + 10), (hx + 72, cliff[hx] - 38), (hx + 36, cliff[hx] - 70), (hx, cliff[hx] - 38)]]
    rocks = []
    img = blend(img, "#0b0c18", np.maximum(land, polygon_mask(tower + lamp + house + rocks)))
    lamp_c = (tower_x, gallery_y - 26)
    img = screen(img, coloured(radial_glow(*lamp_c, 13, 2), "#fff1c0"))
    img = screen(img, coloured(radial_glow(*lamp_c, 120, 1.3), "#ffcf80") * 0.6)
    windows = polygon_mask([[(hx + 14, cliff[hx] - 28), (hx + 26, cliff[hx] - 28), (hx + 26, cliff[hx] - 12), (hx + 14, cliff[hx] - 12)],
                            [(hx + 44, cliff[hx] - 28), (hx + 56, cliff[hx] - 28), (hx + 56, cliff[hx] - 12), (hx + 44, cliff[hx] - 12)]])
    img = screen(img, coloured(ndimage.gaussian_filter(windows, 1.2) * 1.6, "#ffc870"))
    yy, xx = np.mgrid[0:H, 0:W]
    angle = np.arctan2(yy - lamp_c[1], lamp_c[0] - xx)
    beam_dir, spread = 0.12, 0.06  # radians: the beam points just above the horizontal, about 7 degrees wide
    dist = np.hypot(xx - lamp_c[0], yy - lamp_c[1])
    beam = np.exp(-((angle - beam_dir) / spread) ** 2) * (xx < lamp_c[0]) * np.exp(-dist / 1300) * (1 - np.exp(-dist / 40))
    img = screen(img, coloured(beam * 0.5, "#ffe2a8"))
    return finish(img, 2, vignette=0.35)


def photo_fog_forest():
    """Command (returns an image). Day 3: spruce ridges dissolving into morning fog, the sun a pale disc."""
    img = vertical_gradient([(0, "#93a9b0"), (0.5, "#c9d3cf"), (1, "#e1e4da")])
    sun = (1150, 210)
    img = screen(img, coloured(radial_glow(*sun, 55, 2), "#fffbe8") * 0.85)
    img = screen(img, coloured(radial_glow(*sun, 420, 1.3), "#fff2d2") * 0.4)
    ranges = [(400, 45, "#8fa3a0", 21), (500, 55, "#6c8481", 22), (610, 50, "#475f5c", 23), (760, 50, "#1f302b", 24)]
    for i, (gy, amp, colour, seed) in enumerate(ranges):
        ground = ridge_line(gy, amp, seed, octaves=5, base=2)
        trees = forest_mask(ground, seed, 55 + 35 * i, 45 + 40 * i, 100 + 80 * i)
        img = blend(img, colour, trees)
        f, fc = fog(seed + 50, gy - 30, gy + 130, 0.8 - 0.1 * i, "#dde3da")
        img = blend(img, fc, f)
    yy, xx = np.mgrid[0:H, 0:W]
    ang = np.arctan2(xx - sun[0], yy - sun[1])
    rays = np.clip(fbm1d(2048, 6, 5, base=40), 0, 1)
    ray_mask = np.interp(ang, np.linspace(-np.pi, np.pi, 2048), rays) * np.exp(-np.hypot(xx - sun[0], yy - sun[1]) / 650) * (yy > sun[1])
    img = screen(img, coloured(ndimage.gaussian_filter(ray_mask, 2) * 0.35, "#fff6dc"))
    f, fc = fog(59, 820, 980, 0.7, "#e6e8de")
    img = blend(img, fc, f)
    return finish(img, 3, vignette=0.22)


def photo_aurora():
    """Command (returns an image). Day 4: aurora curtains over snowy peaks, stars, the lights doubled in a still lake."""
    horizon = 610
    img = vertical_gradient([(0, "#02050d"), (0.5, "#071722"), (0.68, "#0d2a33"), (1, "#0d2a33")])
    sky = np.clip((horizon - np.arange(H)[:, None]) / 40, 0, 1) * np.ones((1, W))
    img = img + starfield(1800, 4, sky, 0.9)
    img = screen(img, aurora_layer(11, 360, 330, strength=0.9))
    img = screen(img, aurora_layer(12, 230, 220, colors=("#8affd5", "#3fe0b0", "#d86bff"), strength=0.45, waves=3))
    ridge = ridge_line(480, 120, 31, sharp=0.75)
    img = mountain_layer(img, ridge, "#22323f", "#0e1820", "#0d2a33", 0.08, light=(0.6, "#3c6e6a", 250, 31),
                         snow=("#8fbab3", "#33505a", 60))
    near = ridge_line(590, 25, 32, octaves=6)
    img = blend(img, "#050a0e", forest_mask(near, 33, 110, 22, 64))
    img = reflect(img, horizon, 13, darken=0.3, tint="#031016", ripple=2, streaks=0.04)
    return finish(img, 4, vignette=0.4)


def photo_beach():
    """Command (returns an image). Day 5: the midnight sun low over a skerry-strewn bay, wet sand, dune grass."""
    horizon = 470
    img = vertical_gradient([(0, "#4f6f99"), (0.3, "#a9b6c0"), (0.47, "#f3c28e"), (0.53, "#f8d3a0"), (1, "#f8d3a0")])
    sun = (520, horizon - 26)
    img = screen(img, coloured(radial_glow(*sun, 600, 1.1), "#ffb070") * 0.55)
    img = screen(img, coloured(radial_glow(*sun, 34, 3), "#fff8e8"))
    img = screen(img, coloured(radial_glow(*sun, 110, 1.5), "#ffe0a8") * 0.7)
    clouds = cloud_band(61, 250, 90, 0.35, stretch=9)
    img = blend(img, "#8d7f99", clouds * 0.5)
    img = screen(img, coloured(np.clip(clouds - ndimage.shift(clouds, (-5, 0), order=1), 0, 1) * 1.5, "#ffd0a0"))
    img = mountain_layer(img, ridge_line(452, 30, 62, sharp=0.5), "#8d86a4", "#8d86a4", "#f3c28e", 0.45)
    rng = np.random.default_rng(63)
    skerries = []
    for k in range(7):
        cx, w = rng.uniform(150, 1500), rng.uniform(30, 140)
        top = horizon - rng.uniform(4, 16)
        skerries.append([(cx - w / 2, horizon + 2), (cx - w / 4, top + 3), (cx, top), (cx + w / 3, top + 4), (cx + w / 2, horizon + 2)])
    img = blend(img, "#3c3448", polygon_mask(skerries))
    img = reflect(img, horizon + 2, 64, darken=0.12, tint="#5a4f6a", ripple=8, streaks=0.35)
    yy, xx = np.mgrid[0:H, 0:W]
    near = np.clip((yy - horizon) / (H - horizon), 0, 1)
    glitter = np.clip(stretch_x(fbm2d(H, W, 6, 69, base=60), 6) * 4 - 1.2, 0, 1)
    sun_path = np.exp(-((xx - sun[0]) / (20 + 220 * near)) ** 2) * (yy > horizon + 3) * glitter
    img = screen(img, coloured(ndimage.gaussian_filter(sun_path, (0.5, 2)) * 1.1, "#fff0d0"))
    shore = 640 + 30 * fbm1d(W, 6, 65, base=3)
    sand = below_line(shore, softness=6)
    wet = np.clip(1 - (np.arange(H)[:, None] - shore[None, :]) / 140, 0, 1) * sand
    sand_col = vertical_gradient([(0, "#d9ae86"), (1, "#a77d5e")])
    ripples = 0.5 + 0.5 * np.sin(np.arange(H)[:, None] * 0.5 + 6 * fbm2d(H, W, 5, 68, base=4))
    sand_col = sand_col * (0.93 + 0.07 * ripples[..., None])
    img = blend(img, sand_col, sand * (1 - 0.75 * wet))
    foam = np.exp(-((np.arange(H)[:, None] - shore[None, :] + 2) / 3) ** 2) * (0.5 + 0.5 * np.clip(fbm2d(H, W, 6, 66, base=20) + 0.4, 0, 1))
    img = screen(img, coloured(foam * 0.8, "#fff4e6"))
    dune = 820 - 170 * np.exp(-((np.arange(W) - 1450) / 380) ** 2) + 8 * fbm1d(W, 7, 67, base=10)
    img = blend(img, "#2f2620", below_line(dune, softness=2))
    grass = []
    for gx in rng.uniform(980, W + 20, 420):
        root = dune[int(min(gx, W - 1))] + 6
        length = rng.uniform(40, 120)
        lean = rng.uniform(-0.6, 0.15)
        grass.append([(gx - 1.6, root), (gx + 1.6, root), (gx + lean * length, root - length)])
    img = blend(img, "#2a221b", polygon_mask(grass))
    return finish(img, 5, warmth="#ffb070")


def photo_harbour():
    """Command (returns an image). Day 6: a harbour town at dusk under a hill, lit windows, masts, all doubled in the water."""
    horizon = 600
    img = vertical_gradient([(0, "#142247"), (0.4, "#384b83"), (0.6, "#d38a7c"), (0.67, "#f4b680"), (1, "#f4b680")])
    img = screen(img, coloured(radial_glow(1250, horizon - 20, 520, 1.3), "#ff9e6a") * 0.4)
    clouds = cloud_band(85, 330, 80, 0.4, stretch=8)
    img = blend(img, "#4e4a7a", clouds * 0.5)
    img = mountain_layer(img, ridge_line(470, 120, 81, sharp=0.4), "#6c6a96", "#625f8c", "#e09c88", 0.45, mist=0.5)
    hill = ridge_line(540, 40, 84, octaves=6)
    img = blend(img, "#2c2c4a", forest_mask(hill, 86, 160, 14, 34))
    rng = np.random.default_rng(82)
    houses, windows, x = [], [], 40.0
    palette = ["#1d1c30", "#211f36", "#191829", "#24223a"]  # dusk silhouettes: near-black with a slight hue shift per house
    house_cols = []
    while x < W - 40:
        w = rng.uniform(46, 96)
        h = rng.uniform(60, 120) * (1.35 if 520 < x < 920 else 1)
        base = horizon + 4
        roof = rng.uniform(22, 44)
        houses.append([(x, base), (x + w, base), (x + w, base - h), (x + w / 2, base - h - roof), (x, base - h)])
        house_cols.append(palette[len(houses) % len(palette)])
        for wy in np.arange(base - h + 18, base - 22, 28):
            for wx in np.arange(x + 10, x + w - 16, 20):
                if rng.random() < 0.32:
                    windows.append([(wx, wy), (wx + 8, wy), (wx + 8, wy + 13), (wx, wy + 13)])
        x += w + rng.uniform(-4, 6)
    for poly, col in zip(houses, house_cols):
        img = blend(img, col, polygon_mask([poly]))
    church = [[(700, horizon + 4), (762, horizon + 4), (762, horizon - 210), (731, horizon - 330), (700, horizon - 210)]]
    img = blend(img, "#17162a", polygon_mask(church))
    lit = ndimage.gaussian_filter(polygon_mask(windows), 0.6)
    img = screen(img, coloured(lit * 1.3, "#ffcf7a"))
    img = screen(img, coloured(ndimage.gaussian_filter(lit, 7) * 2.2, "#ff9f50"))
    img = reflect(img, horizon + 4, 83, darken=0.3, tint="#121a35", ripple=9, streaks=0.18)
    boats = []
    for bx in [150, 320, 1000, 1130, 1390]:
        boats.append([(bx, horizon + 8), (bx + 96, horizon + 8), (bx + 82, horizon + 30), (bx + 12, horizon + 30)])
        boats.append([(bx + 46, horizon + 8), (bx + 49, horizon + 8), (bx + 49, horizon - 150), (bx + 46, horizon - 150)])
    img = blend(img, "#100d1c", polygon_mask(boats))
    return finish(img, 6, vignette=0.32)


def photo_moon_sea():
    """Command (returns an image). Day 7: the moon rising over open sea, its path of light breaking on the swell."""
    horizon = 560
    img = vertical_gradient([(0, "#050a1c"), (0.45, "#132348"), (0.62, "#2c416c"), (1, "#2c416c")])
    img = img + starfield(1000, 7, np.clip((horizon - 80 - np.arange(H)[:, None]) / 100, 0, 1) * np.ones((1, W)), 0.7)
    moon = (820, 290)
    img = screen(img, coloured(radial_glow(*moon, 400, 1.2), "#7d9cd8") * 0.45)
    disc = radial_glow(*moon, 50, 14)
    maria = 1 - 0.16 * np.clip(ndimage.gaussian_filter(fbm2d(H, W, 4, 5, base=40), 3) * 2.5, 0, 1)
    img = blend(img, np.array(hexrgb("#f4f0e2")) * maria[..., None], disc)
    clouds = cloud_band(77, 400, 70, 0.4, stretch=10)
    img = blend(img, "#16233f", clouds * 0.75)
    img = screen(img, coloured(clouds * radial_glow(*moon, 300, 1.5) * 0.6, "#c8d4f0"))
    img = mountain_layer(img, ridge_line(548, 14, 78), "#121a32", "#121a32", "#2c416c", 0.1)
    img[horizon:] = blend(img[horizon:], "#0a1430", np.ones((H - horizon, W)))
    yy, xx = np.mgrid[0:H, 0:W]
    near = np.clip((yy - horizon) / (H - horizon), 0, 1)
    swell = 0.5 + 0.5 * np.sin(yy * (0.12 + 0.5 * (1 - near)) * 3 + 4 * fbm2d(H, W, 5, 81, base=6))
    img = screen(img, coloured((yy > horizon) * swell * 0.05 * (0.3 + near), "#6d86c0"))
    path_w = 24 + 240 * near ** 1.2
    sparkle = np.clip(stretch_x(fbm2d(H, W, 6, 80, base=60), 6) * 4 - 1.3, 0, 1)
    path = np.exp(-((xx - moon[0]) / path_w) ** 2) * (yy > horizon + 1) * sparkle
    img = screen(img, coloured(ndimage.gaussian_filter(path, (0.5, 2)) * 1.3, "#f0f0ff"))
    img = screen(img, coloured(np.exp(-((xx - moon[0]) / (path_w * 1.6)) ** 2) * (yy > horizon) * 0.12, "#a8b8e8"))
    return finish(img, 7, vignette=0.4)


def photo_high_pass():
    """Command (returns an image). The high pass: sharp snowy peaks under a deep blue sky with drifting cloud."""
    img = vertical_gradient([(0, "#1a4a86"), (0.45, "#5b90c3"), (0.7, "#b6d0e4"), (1, "#b6d0e4")])
    clouds = cloud_band(91, 180, 160, 0.35, stretch=3, base=2)
    shade = np.clip(clouds - ndimage.shift(clouds, (-10, -6), order=1), 0, 1)
    img = blend(img, "#f6f8fb", clouds * 0.9)
    img = blend(img, "#9fb4cc", shade * 0.8)
    specs = [(470, 240, 0.85, "#8796a8", "#6f8296", 0.28, 92, ("#ffffff", "#9db5d0", 100)),
             (560, 200, 0.75, "#5d6c7d", "#46586a", 0.12, 93, ("#f4f8fc", "#8aa6c4", 45)),
             (690, 150, 0.5, "#4a5e6e", "#2a3b4c", 0.04, 94, None)]
    for base_y, amp, sharp, top, bottom, haze, seed, snow in specs:
        img = mountain_layer(img, ridge_line(base_y, amp, seed, sharp=sharp), top, bottom, "#b6d0e4", haze,
                             light=(0.7, "#fff4e0", 250, seed), snow=snow)
    f, fc = fog(95, 650, 770, 0.55, "#dce8f1")
    img = blend(img, fc, f)
    near = ridge_line(830, 45, 96, octaves=6)
    img = blend(img, "#16261c", forest_mask(near, 97, 150, 60, 160))
    return finish(img, 8, vignette=0.22)


def photo_sea_stacks():
    """Command (returns an image). Sea stacks off a cliffed coast under a silver overcast, surf at their feet."""
    horizon = 520
    img = vertical_gradient([(0, "#646e7b"), (0.5, "#b3b8bd"), (0.58, "#d0cec8"), (1, "#d0cec8")])
    clouds = stretch_x(fbm2d(H, W, 7, 101, base=3), 4) * 0.5 + 0.5
    img = blend(img, "#59626d", clouds * np.clip(1 - np.arange(H)[:, None] / horizon, 0, 1) * 0.5)
    img = screen(img, coloured(radial_glow(1050, 380, 320, 1.4), "#fff8ea") * 0.35)
    img = mountain_layer(img, ridge_line(505, 18, 102), "#8a9098", "#8a9098", "#c8c8c4", 0.5)
    rng = np.random.default_rng(104)
    stacks = []
    for cx, top, width in [(560, 330, 90), (700, 410, 46), (1060, 250, 130), (1220, 440, 40)]:
        ts = np.linspace(0, 1, 40)
        wobble = fbm1d(40, 5, int(cx), base=4) * width * 0.16
        flare = 1 + 0.35 * ts ** 3  # stacks widen at the foot where the sea undercuts and rubble gathers
        left = [(cx - width / 2 * f + wv, top + t * (horizon + 14 - top)) for t, f, wv in zip(ts, flare, wobble)]
        right = [(cx + width / 2 * f - wv * 0.7, top + t * (horizon + 14 - top)) for t, f, wv in zip(ts[::-1], flare[::-1], wobble[::-1])]
        crown = [(cx - width / 2 + wobble[0], top), (cx - width / 4, top - rng.uniform(4, 14)), (cx + width / 5, top - rng.uniform(2, 10)), (cx + width / 2, top + 4)]
        stacks.append(crown[:1] + left + right + crown[::-1][:-1])
    x = np.arange(W)
    cliff_top = 140 + (H + 200 - 140) / (1 + np.exp(-(x - 330) / 90)) + 12 * fbm1d(W, 8, 105, base=14)  # the cliff falls from the left into the sea
    cliff = below_line(cliff_top, softness=1.5)
    rock = np.maximum(polygon_mask(stacks), cliff)
    shade = rock_relief(106, 90, altitude=40, relief=700)
    rock_col = np.array(hexrgb("#3a3d42")) * (0.55 + 0.7 * shade[..., None])
    img = blend(img, rock_col, rock)
    img = reflect(img, horizon, 103, darken=0.45, tint="#3b4a52", ripple=10, streaks=0.3)
    img = blend(img, rock_col, cliff * (np.arange(H)[:, None] > horizon))
    rock = np.maximum(rock * (np.arange(H)[:, None] <= horizon), cliff)
    grass_top = np.clip(1 - (np.arange(H)[:, None] - cliff_top[None, :]) / 18, 0, 1) * cliff
    img = blend(img, "#5d6b4a", grass_top * 0.85)
    surf = np.zeros((H, W))
    for poly in stacks:
        xs = [p[0] for p in poly]
        surf[horizon + 6:horizon + 18, int(min(xs)) - 24:int(max(xs)) + 24] = 1
    cliff_foot = int(np.argmax(cliff_top > horizon + 10))
    surf[horizon + 4:horizon + 30, :cliff_foot + 30] = np.maximum(surf[horizon + 4:horizon + 30, :cliff_foot + 30], (np.arange(cliff_foot + 30) > cliff_foot - 300)[None, :])
    surf = ndimage.gaussian_filter(surf * np.clip(fbm2d(H, W, 6, 107, base=30) + 0.6, 0, 1), (2, 7)) * (1 - rock)
    img = screen(img, coloured(surf * 1.2, "#ffffff"))
    return finish(img, 9, vignette=0.3)


PHOTOS = {
    "dawn-fjord": photo_dawn_fjord, "lighthouse": photo_lighthouse, "fog-forest": photo_fog_forest, "aurora": photo_aurora,
    "beach": photo_beach, "harbour": photo_harbour, "moon-sea": photo_moon_sea, "high-pass": photo_high_pass, "sea-stacks": photo_sea_stacks,
}

def main(only=None):
    """
    Command. Paint the photographs and write them as JPEG files to OUT.

    Args:
        only (str|None): one photo name (a PHOTOS key), or all when None
    """
    OUT.mkdir(parents=True, exist_ok=True)
    names = [only] if only else list(PHOTOS)
    for name in names:
        if name not in PHOTOS:
            raise ValueError(f"Unknown photo {name!r}; choose one of {', '.join(PHOTOS)}")
        path = OUT / f"{name}.jpg"
        PHOTOS[name]().save(path, quality=JPEG_QUALITY, optimize=True, progressive=True)
        print(f"wrote {path} ({path.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    fire.Fire(main)

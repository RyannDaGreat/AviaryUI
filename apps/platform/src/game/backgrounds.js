/* Parallax backgrounds for the level themes. Every layer is generated in code from a seeded RNG (the same picture on
   every load), painted pixel by pixel into an offscreen strip once per theme, then blitted each frame with drawImage.
   Only small animated bits (clouds, stars, aurora, drips, crystal glow, embers, steam) are drawn per frame.
   Screen space: the ctx is scaled so 1 unit = 1 art pixel and is not translated; (0,0)-(viewW,viewH) is the view.
   Layers sit relative to the bottom (or, for cave ceilings, the top) of the view, so any view size is covered.
   Per frame only fillRect and drawImage are used: pattern fills cost ~50x more on software-rendered canvases.
   SEMANTIC BINDING: theme-list (one builder per entry of THEMES in constants.js) */

const REF_CAM_Y = 0;  // camera y at which layers sit at their designed heights: a one-screen-tall level never scrolls
const DITHER_ROWS = 2;  // rows on each side of a sky band boundary that mix the two colours with an ordered dither
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];  // 4x4 ordered-dither thresholds, in 16ths
const SLOPE_SPAN = 2;  // px either side used to decide whether a terrain column faces the top-left light
const LIGHT_SLANT = 0.5;  // the light/shade boundary leans right by this many px per px of depth (light from top-left)
const HILL_SLANT_DEPTH = 24;  // on soft hills the boundary drops straight down below this depth (long slants read as rays)
const LIGHT_SMOOTH = 8;  // box-blur radius of the skyline used for lighting, so small bumps do not streak
const AURORA_HZ = 20;  // the ribbons drift slowly: re-shaping them 20 times a second looks the same as every frame
const WIDE_TILE = 512;  // width of pre-rendered tiles for sky dither rows and the bottom glow (blitted side by side)
const OPAQUE = 255;

// ---------------------------------------------------------------------------------------------------------------------
// Small pure helpers

/**
 * Pure function. Euclidean modulo: always in [0, n), also for negative a.
 *
 * @param {number} a
 * @param {number} n - Period, > 0
 * @returns {number}
 *
 * @example mod(-3, 10) // 7
 * @example mod(23, 10) // 3
 */
function mod(a, n) {
  return ((a % n) + n) % n;
}

/**
 * Pure function. Linear interpolation from a (t = 0) to b (t = 1).
 *
 * @example lerp(10, 20, 0.25) // 12.5
 */
function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Pure function. Clamps t into [0, 1].
 *
 * @example unit(1.4) // 1
 * @example unit(0.3) // 0.3
 */
function unit(t) {
  return Math.min(1, Math.max(0, t));
}

/**
 * Pure function. A deterministic random generator (mulberry32): the same seed gives the same art on every load.
 * The returned closure advances its own state on each call.
 *
 * @param {number} seed - Any 32-bit integer
 * @returns {() => number} Next value in [0, 1)
 *
 * @example const rand = seededRandom(1); [rand(), rand()] // [0.6270739405881613, 0.002735721180215478]
 */
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure function. Ordered-dither threshold of a pixel, in (0, 1). Comparing a fraction against it gives a crisp pixel
 * pattern whose density equals the fraction.
 *
 * @example ditherThreshold(0, 0) // 0.03125
 * @example ditherThreshold(1, 0) // 0.53125
 */
function ditherThreshold(x, y) {
  return (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
}

/**
 * Pure function. "#rrggbb" to [r, g, b].
 *
 * @example hexToRgb("#ff8000") // [255, 128, 0]
 */
function hexToRgb(hex) {
  const value = parseInt(hex.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}

/**
 * Pure function. [r, g, b] to "#rrggbb".
 *
 * @example rgbToHex([255, 128, 0]) // "#ff8000"
 */
function rgbToHex(rgb) {
  return "#" + rgb.map(c => Math.round(c).toString(16).padStart(2, "0")).join("");
}

/**
 * Pure function. Mixes two "#rrggbb" colours (t = 0 gives a, t = 1 gives b).
 *
 * @example mixHex("#000000", "#ffffff", 0.5) // "#808080"
 */
function mixHex(a, b, t) {
  const ca = hexToRgb(a), cb = hexToRgb(b);
  return rgbToHex(ca.map((c, i) => lerp(c, cb[i], t)));
}

/**
 * Pure function. Smooth 1D value noise that repeats exactly every `period` px, so strips wrap seamlessly.
 * The returned closure is pure; building it draws `period / cell` values from rand.
 *
 * @param {() => number} rand - Seeded generator (advanced while building)
 * @param {number} period - Repeat length in px
 * @param {number} cell - Approximate feature size in px (rounded so a whole number of cells fits the period)
 * @returns {(x: number) => number} Value in [0, 1]
 *
 * @example const n = periodicNoise(seededRandom(1), 512, 64); n(10) === n(522) // true
 */
function periodicNoise(rand, period, cell) {
  const count = Math.round(period / cell);
  const knots = Array.from({length: count}, () => rand());
  return x => {
    const u = mod(x, period) * count / period;
    const i = Math.floor(u), f = u - i;
    return lerp(knots[i % count], knots[(i + 1) % count], f * f * (3 - 2 * f));
  };
}

/**
 * Pure function. Weighted sum of periodic noises (octaves), normalised to [0, 1].
 *
 * @param {() => number} rand - Seeded generator (advanced while building)
 * @param {number} period - Repeat length in px
 * @param {Array<[number, number]>} octaves - [cell px, weight] pairs, coarse first
 * @returns {(x: number) => number}
 *
 * @example const n = fractalNoise(seededRandom(2), 256, [[64, 1], [16, 0.5]]); n(3) === n(259) // true
 */
function fractalNoise(rand, period, octaves) {
  const parts = octaves.map(([cell, weight]) => ({noise: periodicNoise(rand, period, cell), weight}));
  const total = octaves.reduce((sum, [, weight]) => sum + weight, 0);
  return x => parts.reduce((sum, part) => sum + part.noise(x) * part.weight, 0) / total;
}

/**
 * Pure function. Smooth 2D value noise that tiles a w x h rectangle seamlessly.
 *
 * @param {() => number} rand - Seeded generator (advanced while building)
 * @param {number} w - Tile width in px
 * @param {number} h - Tile height in px
 * @param {number} cell - Approximate feature size in px
 * @returns {(x: number, y: number) => number} Value in [0, 1]
 *
 * @example const n = periodicNoise2D(seededRandom(3), 64, 32, 8); n(1, 2) === n(65, 34) // true
 */
function periodicNoise2D(rand, w, h, cell) {
  const cols = Math.round(w / cell), rows = Math.round(h / cell);
  const knots = Array.from({length: cols * rows}, () => rand());
  const knot = (i, j) => knots[(j % rows) * cols + (i % cols)];
  return (x, y) => {
    const u = mod(x, w) * cols / w, v = mod(y, h) * rows / h;
    const i = Math.floor(u), j = Math.floor(v);
    const fu = u - i, fv = v - j;
    const su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv);
    return lerp(lerp(knot(i, j), knot(i + 1, j), su), lerp(knot(i, j + 1), knot(i + 1, j + 1), su), sv);
  };
}

/**
 * Pure function. Turns smooth noise into sharp-peaked ridges (peaks where the noise crosses its middle).
 *
 * @example ridged(0.5) // 1
 * @example ridged(0) // 0
 */
function ridged(n) {
  return 1 - Math.abs(2 * n - 1);
}

/**
 * Pure function. Samples f at every integer x in [0, w).
 *
 * @example columnValues(3, x => x * 2) // Float32Array [0, 2, 4]
 */
function columnValues(w, f) {
  return Float32Array.from({length: w}, (_, x) => f(x));
}

/**
 * Pure function. Periodic box blur: each value becomes the mean of itself and `radius` neighbours either side
 * (wrapping around), so lighting follows the big shapes of a skyline and ignores small bumps.
 *
 * @example smoothColumns(Float32Array.from([0, 0, 3, 0, 0]), 1) // Float32Array [0, 1, 1, 1, 0]
 */
function smoothColumns(values, radius) {
  const w = values.length;
  return columnValues(w, x => {
    let sum = 0;
    for (let dx = -radius; dx <= radius; dx++) sum += values[mod(x + dx, w)];
    return sum / (2 * radius + 1);
  });
}

/**
 * Pure function. Whether terrain at column x, `depth` px below its surface, faces the top-left light. A column is lit
 * where the ground rises to the right; deeper pixels look further left, so the light/shade line leans like a ridge.
 *
 * @param {Float32Array} elevation - Height above the strip bottom per column (wraps)
 * @param {number} x
 * @param {number} depth - px below the surface
 * @param {number} [slantDepth] - Below this depth the boundary stops leaning and drops straight down
 * @returns {boolean}
 *
 * @example litAt(Float32Array.from([0, 1, 2, 3, 2, 1, 0, 0]), 2, 0) // true (rising slope)
 * @example litAt(Float32Array.from([0, 1, 2, 3, 2, 1, 0, 0]), 5, 0) // false (falling slope)
 * @example litAt(Float32Array.from([0, 1, 2, 3, 2, 1, 0, 0]), 5, 6) // true (deep enough to be under the lit face)
 */
function litAt(elevation, x, depth, slantDepth = Infinity) {
  const w = elevation.length, from = x - Math.round(Math.min(depth, slantDepth) * LIGHT_SLANT);
  return elevation[mod(from + SLOPE_SPAN, w)] > elevation[mod(from - SLOPE_SPAN, w)];
}

/**
 * Pure function. A colour that fades towards `haze` over the bottom `rows` rows of a strip, in dithered steps (distant
 * layers dissolve into the air near the horizon).
 *
 * @param {string} colour - "#rrggbb"
 * @param {{haze: string, rows: number, amount: number}} haze - Target colour, fade height, strength at the bottom (0-1)
 * @param {number} x
 * @param {number} y - Row in the strip
 * @param {number} h - Strip height
 * @returns {string}
 *
 * @example hazed("#000000", {haze: "#ffffff", rows: 10, amount: 1}, 0, 0, 100) // "#000000" (above the fade)
 * @example hazed("#000000", {haze: "#ffffff", rows: 10, amount: 1}, 0, 99, 100) // "#ffffff" (bottom row)
 */
function hazed(colour, haze, x, y, h) {
  const t = unit((y - (h - haze.rows) + 1) / haze.rows);
  const steps = 3;  // three visible haze bands, dithered between
  const step = Math.min(steps, Math.floor(t * steps + ditherThreshold(x, y))) / steps;
  return step > 0 ? mixHex(colour, haze.haze, step * haze.amount) : colour;
}

// ---------------------------------------------------------------------------------------------------------------------
// Raster: an RGBA pixel buffer that painters write into, turned into a canvas once at the end.

/**
 * Pure function. An empty (transparent) w x h RGBA raster.
 *
 * @example createRaster(4, 2).px.length // 32
 */
function createRaster(w, h) {
  return {w, h, px: new Uint8ClampedArray(w * h * 4)};
}

/**
 * Command (writes one pixel of the raster). x wraps around the strip width so stamps cross the seam seamlessly; rows
 * outside the raster are skipped. alpha < 1 composites over what is there (for glows).
 *
 * @param {object} raster
 * @param {number} x
 * @param {number} y
 * @param {string} hex - "#rrggbb"
 * @param {number} [alpha] - 0-1
 */
function plot(raster, x, y, hex, alpha = 1) {
  y = Math.round(y);
  if (y < 0 || y >= raster.h || alpha <= 0) return;
  const i = (y * raster.w + mod(Math.round(x), raster.w)) * 4, px = raster.px;
  const [r, g, b] = hexToRgb(hex);
  if (alpha >= 1) {
    px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = OPAQUE;
    return;
  }
  const below = px[i + 3] / OPAQUE, out = alpha + below * (1 - alpha);
  px[i] = (r * alpha + px[i] * below * (1 - alpha)) / out;
  px[i + 1] = (g * alpha + px[i + 1] * below * (1 - alpha)) / out;
  px[i + 2] = (b * alpha + px[i + 2] * below * (1 - alpha)) / out;
  px[i + 3] = out * OPAQUE;
}

/**
 * Pure function. The most common opaque colour of a raster row (the colour a layer's edge continues with), or throws
 * if the row has no opaque pixel.
 *
 * @example rowColour(raster, raster.h - 1) // "#1a2350"
 */
function rowColour(raster, y) {
  const counts = new Map();
  for (let x = 0; x < raster.w; x++) {
    const i = (y * raster.w + x) * 4, px = raster.px;
    if (px[i + 3] !== OPAQUE) continue;
    const hex = rgbToHex([px[i], px[i + 1], px[i + 2]]);
    counts.set(hex, (counts.get(hex) ?? 0) + 1);
  }
  if (!counts.size) throw new Error(`background strip edge row ${y} has no opaque pixel`);
  return [...counts].reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];
}

/**
 * Command (creates a canvas). Copies a raster into a new offscreen canvas.
 *
 * @returns {HTMLCanvasElement}
 */
function rasterToCanvas(raster) {
  const canvas = document.createElement("canvas");
  canvas.width = raster.w;
  canvas.height = raster.h;
  canvas.getContext("2d").putImageData(new ImageData(raster.px, raster.w, raster.h), 0, 0);
  return canvas;
}

// ---------------------------------------------------------------------------------------------------------------------
// Stamps and painters: each writes shapes into a raster (Commands on the raster they are given).

/**
 * Command (paints into raster). Fills every column from h - elevation[x] down to the strip bottom, colouring each
 * pixel with shade(x, y, depth below the surface); shade may return null to leave a pixel alone.
 */
function paintTerrain(raster, elevation, shade) {
  for (let x = 0; x < raster.w; x++) {
    const top = raster.h - Math.round(elevation[x]);
    for (let y = Math.max(0, top); y < raster.h; y++) {
      const colour = shade(x, y, y - top);
      if (colour) plot(raster, x, y, colour);
    }
  }
}

/**
 * Command (paints into raster). A pine silhouette in tiers, base centre at (cx, baseY), drawn with a lit left edge.
 *
 * @param {object} raster
 * @param {number} cx - Trunk column
 * @param {number} baseY - Row of the trunk foot
 * @param {number} height - Total height in px including the trunk
 * @param {{body: string, lit: string}} colours
 */
function stampPine(raster, cx, baseY, height, colours) {
  const trunk = Math.max(1, Math.round(height / 8));  // a short trunk; tiny pines still show one pixel of it
  const crown = height - trunk, tiers = Math.max(2, Math.round(crown / 6)), tierH = crown / tiers;
  const maxHalf = height * 0.28;  // pine width is about half its height
  for (let row = 0; row < crown; row++) {
    const tier = Math.floor(row / tierH), inTier = (row - tier * tierH) / tierH;
    const half = Math.round(maxHalf * ((tier + 1) / tiers) * (0.45 + 0.55 * inTier));
    for (let dx = -half; dx <= half; dx++) {
      plot(raster, cx + dx, baseY - height + row, dx === -half && half > 0 ? colours.lit : colours.body);
    }
  }
  for (let row = 0; row < trunk; row++) plot(raster, cx, baseY - trunk + row, colours.body);
}

/**
 * Command (paints into raster). A tapering spike (stalactite when dir = 1 hangs down from y0; stalagmite when dir = -1
 * grows up from y0) with a lit left edge and a darker right edge.
 *
 * @param {object} raster
 * @param {number} cx - Centre column
 * @param {number} y0 - Root row
 * @param {number} length - px
 * @param {number} half - Half-width at the root
 * @param {number} dir - 1 down, -1 up
 * @param {{body: string, lit: string, dark: string}} colours
 */
function stampSpike(raster, cx, y0, length, half, dir, colours) {
  for (let k = 0; k < length; k++) {
    const w = Math.round(half * Math.pow(1 - k / length, 0.8));
    for (let dx = -w; dx <= w; dx++) {
      const colour = dx === -w && w > 0 ? colours.lit : dx >= w - Math.floor(w / 3) && w > 1 ? colours.dark : colours.body;
      plot(raster, cx + dx, y0 + dir * k, colour);
    }
  }
}

/**
 * Command (paints into raster). A soft round glow made of a few crisp dithered alpha steps (pixel-art halo).
 *
 * @param {object} raster
 * @param {number} cx
 * @param {number} cy
 * @param {number} radius - px
 * @param {string} colour
 * @param {number} strength - Alpha at the centre (0-1)
 */
function stampGlow(raster, cx, cy, radius, colour, strength) {
  const steps = 4;  // four alpha rings, dithered between, read as a soft glow while every pixel stays hard-edged
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const falloff = 1 - Math.hypot(dx, dy) / radius;
      if (falloff <= 0) continue;
      const level = Math.floor(falloff * falloff * steps + ditherThreshold(cx + dx, cy + dy)) / steps;
      plot(raster, cx + dx, cy + dy, colour, level * strength);
    }
  }
}

/**
 * Command (paints into raster). One crystal shard growing up from (cx, baseY), leaning by `tilt` px per row, with a
 * pointed tip, a lit left face and a dark right face.
 */
function stampShard(raster, cx, baseY, height, half, tilt, colours) {
  for (let k = 0; k < height; k++) {
    const w = Math.min(half, height - 1 - k);  // the last `half` rows narrow to a point
    const x = cx + Math.round(k * tilt);
    for (let dx = -w; dx <= w; dx++) {
      plot(raster, x + dx, baseY - k, dx < 0 ? colours.lit : dx > 0 ? colours.dark : colours.body);
    }
  }
}

/**
 * Command (paints into raster). A cluster of three shards with a glow halo baked behind it.
 *
 * @param {object} raster
 * @param {() => number} rand - Seeded generator (advanced)
 * @param {number} cx
 * @param {number} baseY
 * @param {number} size - Height of the tallest shard in px
 * @param {{body: string, lit: string, dark: string, glow: string}} colours
 * @param {number} glowStrength - Halo alpha at the centre
 */
function stampCrystalCluster(raster, rand, cx, baseY, size, colours, glowStrength) {
  stampGlow(raster, cx, baseY - Math.round(size / 2), Math.round(size * 1.6), colours.glow, glowStrength);
  const half = Math.max(1, Math.round(size / 6));
  const shards = [[-half * 2, 0.6, -0.35], [0, 1, 0.05], [half * 2, 0.7, 0.3]];  // [x offset, height share, lean]
  for (const [dx, share, tilt] of shards) {
    stampShard(raster, cx + dx, baseY, Math.round(size * share * (0.8 + 0.2 * rand())), half, tilt, colours);
  }
}

/**
 * Command (paints into raster). A blob given by an inside(x, y) test, shaded for top-left light: a lit rim where the
 * pixel up-left is outside, a shade where the pixel two down-right is outside.
 */
function paintBlob(raster, inside, colours) {
  for (let y = 0; y < raster.h; y++) {
    for (let x = 0; x < raster.w; x++) {
      if (!inside(x, y)) continue;
      const colour = !inside(x - 1, y - 1) ? colours.lit : !inside(x + 2, y + 2) ? colours.shade : colours.body;
      plot(raster, x, y, colour);
    }
  }
}

/**
 * Command (advances rand). A mountain range: sharp ridged peaks, top-left lighting, snow above a ragged snow line,
 * optional rim colour along the whole skyline, optional bright edge on lit snow, and haze towards the strip bottom.
 *
 * @param {() => number} rand
 * @param {number} w - Strip width (the repeat length)
 * @param {number} h - Strip height
 * @param {object} p - {base, amp, cell, detail, snowline, snowJitter, haze,
 *   colours: {body, shade, snow, snowShade, rim?, edge?}}
 * @returns {{raster: object, elevation: Float32Array}}
 */
function paintMountains(rand, w, h, p) {
  const big = periodicNoise(rand, w, p.cell), mid = periodicNoise(rand, w, p.cell / 3);
  const detail = fractalNoise(rand, w, [[11, 1], [4, 0.4]]);
  const snowNoise = fractalNoise(rand, w, [[14, 1], [5, 0.6]]);
  const shape = x => unit((0.62 * big(x) + 0.38 * ridged(mid(x)) - 0.2) / 0.65);  // stretch the noise to fill 0-1
  const skyline = columnValues(w, x => p.base + p.amp * shape(x)), light = smoothColumns(skyline, LIGHT_SMOOTH);
  const elevation = columnValues(w, x => skyline[x] + p.detail * (detail(x) - 0.5));
  const raster = createRaster(w, h), c = p.colours;
  paintTerrain(raster, elevation, (x, y, depth) => {
    const lit = litAt(light, x, depth);
    const snowy = h - y > p.snowline + p.snowJitter * (snowNoise(x) - 0.5);
    let colour = snowy ? (lit ? c.snow : c.snowShade) : (lit ? c.body : c.shade);
    if (c.rim && depth === 0) colour = c.rim;
    if (c.edge && snowy && lit && depth === 0) colour = c.edge;
    return hazed(colour, p.haze, x, y, h);
  });
  return {raster, elevation};
}

/**
 * Command (advances rand). Rounded hills with a bright rim along the top, top-left lighting and a darker band deeper
 * down; trees are stamped first so the ground covers their feet.
 *
 * @param {() => number} rand
 * @param {number} w
 * @param {number} h
 * @param {object} p - {base, amp, cell, rimRows, deepFrom, colours: {body, shade, rim, deep}, trees?, haze?}
 * @returns {{raster: object, elevation: Float32Array}}
 */
function paintHills(rand, w, h, p) {
  const shape = fractalNoise(rand, w, [[p.cell, 1], [p.cell / 3, 0.25]]);
  const elevation = columnValues(w, x => p.base + p.amp * shape(x));
  const raster = createRaster(w, h), c = p.colours;
  if (p.trees) stampTrees(raster, rand, elevation, p.trees);
  paintTerrain(raster, elevation, (x, y, depth) => {
    let colour = depth < p.rimRows ? c.rim : litAt(elevation, x, depth, HILL_SLANT_DEPTH) ? c.body : c.shade;
    if (depth >= p.deepFrom && (depth > p.deepFrom + 1 || ditherThreshold(x, y) < 0.5)) colour = c.deep;
    return p.haze ? hazed(colour, p.haze, x, y, h) : colour;
  });
  return {raster, elevation};
}

/**
 * Command (advances rand, paints into raster). Pines on a terrain line, some in small groves.
 *
 * @param {object} raster
 * @param {() => number} rand
 * @param {Float32Array} elevation - Ground height per column
 * @param {{count: number, min: number, max: number, sink: number, grove: number, colours: object}} trees - count
 *   groves of 1..grove pines, heights min..max px, feet sunk `sink` px into the ground
 */
function stampTrees(raster, rand, elevation, trees) {
  for (let i = 0; i < trees.count; i++) {
    const x0 = Math.floor(rand() * raster.w), size = 1 + Math.floor(rand() * trees.grove);
    for (let j = 0; j < size; j++) {
      const x = mod(x0 + Math.round((j - size / 2) * trees.max * 0.35 + (rand() - 0.5) * 4), raster.w);
      const height = Math.round(lerp(trees.min, trees.max, rand()));
      stampPine(raster, x, raster.h - Math.round(elevation[x]) + trees.sink, height, trees.colours);
    }
  }
}

/**
 * Command (advances rand). A cave ceiling (dir = 1, hangs from the top row) or floor (dir = -1, rises from the bottom
 * row): an uneven rock band with tapering spikes and optional crystal clusters on the floor.
 *
 * @param {() => number} rand
 * @param {number} w
 * @param {number} h
 * @param {object} p - {dir, band, bandAmp, spikes, minLen, maxLen, minHalf, maxHalf, colours: {body, lit, dark, deep},
 *   crystals?: {count, min, max, palettes, glow}}
 * @returns {{raster: object, tips: Array<{x: number, y: number}>, crystals: Array<{x, y, palette}>}}
 */
function paintCaveEdge(rand, w, h, p) {
  const shape = fractalNoise(rand, w, [[70, 1], [19, 0.5], [5, 0.12]]);
  const band = columnValues(w, x => p.band + p.bandAmp * shape(x));
  const raster = createRaster(w, h), c = p.colours, tips = [], crystals = [];
  const rootRow = x => (p.dir > 0 ? Math.round(band[mod(x, w)]) - 1 : h - Math.round(band[mod(x, w)]));
  for (let i = 0; i < p.spikes; i++) {
    const x = Math.floor(rand() * w), length = Math.round(lerp(p.minLen, p.maxLen, rand() * rand()));
    const half = Math.round(lerp(p.minHalf, p.maxHalf, length / p.maxLen));
    stampSpike(raster, x, rootRow(x), length, half, p.dir, c);
    tips.push({x, y: rootRow(x) + p.dir * length});
  }
  for (let x = 0; x < w; x++) {
    const edge = Math.round(band[x]);
    for (let k = 0; k < edge; k++) {
      const y = p.dir > 0 ? k : h - 1 - k, depth = edge - 1 - k;
      const deep = depth > 4 || (depth > 2 && ditherThreshold(x, y) < 0.5);
      plot(raster, x, y, depth === 0 ? (litAt(band, x, 0) ? c.lit : c.body) : deep ? c.deep : c.body);
    }
  }
  for (let i = 0; p.crystals && i < p.crystals.count; i++) {
    const x = Math.floor(rand() * w), y = rootRow(x) + 1, palette = p.crystals.palettes[i % p.crystals.palettes.length];
    const size = Math.round(lerp(p.crystals.min, p.crystals.max, rand()));
    stampCrystalCluster(raster, rand, x, y, size, palette, p.crystals.glow);
    crystals.push({x, y: y - Math.round(size / 2), palette});
  }
  return {raster, tips, crystals};
}

/**
 * Command (advances rand). One puffy cloud: a few overlapping, slightly flattened discs on a flat base.
 *
 * @returns {object} raster w x h
 */
function paintCloud(rand, w, h, colours) {
  const count = 3 + Math.floor(rand() * 3);
  const puffs = Array.from({length: count}, (_, i) => {
    const r = lerp(h * 0.4, h * 0.7, rand()) * (1 - Math.abs(i / (count - 1) - 0.5));  // middle puffs are the biggest
    return {x: lerp(w * 0.2, w * 0.8, (i + 0.2 + rand() * 0.6) / count), y: h - 1 - r * 0.6, r: Math.max(r, h * 0.25)};
  });
  const inside = (x, y) => y < h - 1 && x >= 0 && x < w && y >= 0 &&
    puffs.some(puff => (x - puff.x) ** 2 + ((y - puff.y) * 1.3) ** 2 <= puff.r * puff.r);  // 1.3: discs a bit flat
  const raster = createRaster(w, h);
  paintBlob(raster, inside, colours);
  return raster;
}

// ---------------------------------------------------------------------------------------------------------------------
// Layers: a strip canvas plus where and how fast it scrolls.

/**
 * Command (creates a canvas). Wraps a painted strip as a layer. The strip's edge row (bottom for "bottom" layers, top
 * for "top" layers) gives the colour that fills the rest of the view beyond it.
 *
 * @param {object} raster
 * @param {{factor: number, factorY: number, anchor?: string, edge?: number}} opts - Horizontal / vertical parallax
 *   factors, which view edge the strip hangs from, px it reaches past that edge
 * @returns {object} layer
 */
function makeLayer(raster, {factor, factorY, anchor = "bottom", edge = 0}) {
  const fill = rowColour(raster, anchor === "bottom" ? raster.h - 1 : 0);
  return {canvas: rasterToCanvas(raster), factor, factorY, anchor, edge, fill};
}

/**
 * Pure function. Screen px a layer moves up when the camera is below REF_CAM_Y.
 *
 * @example verticalShift(200, 0.1) // 20
 */
function verticalShift(camY, factorY) {
  return Math.round((camY - REF_CAM_Y) * factorY);
}

/**
 * Pure function. Screen position of a layer's first strip copy: x0 in (-stripW, 0], top row y.
 *
 * @param {{canvas: {width: number, height: number}, factor: number, factorY: number, anchor: string, edge: number}} layer
 * @param {{camX: number, camY: number, h: number}} view
 * @returns {{x0: number, top: number}}
 *
 * @example layerOrigin({canvas: {width: 512, height: 100}, factor: 0.5, factorY: 0, anchor: "bottom", edge: 0},
 *   {camX: 100, camY: 0, h: 240}) // {x0: -50, top: 140}
 */
function layerOrigin(layer, view) {
  const {width, height} = layer.canvas;
  const x0 = -mod(Math.floor(view.camX * layer.factor), width);
  const shift = verticalShift(view.camY, layer.factorY);
  const top = layer.anchor === "bottom" ? view.h + layer.edge - height - shift : -layer.edge - shift;
  return {x0, top};
}

/**
 * Pure function. Calls fn(x) for every copy of a repeating strip of `width` px whose first copy starts at x0, as long
 * as the copy could still reach into a view `viewW` wide (with `margin` px of overhang for sprites).
 *
 * @example const xs = []; forEachCopy(-10, 100, 250, 0, x => xs.push(x)); xs // [-10, 90, 190]
 */
function forEachCopy(x0, width, viewW, margin, fn) {
  for (let x = x0 - width; x < viewW + margin; x += width) if (x + width + margin > 0) fn(x);
}

/**
 * Command (draws on ctx). Covers the rows [y0, y1) of the view with copies of a tile, the first copy at (x0, y0).
 */
function drawTiled(ctx, tile, x0, y0, y1, viewW) {
  forEachCopy(x0, tile.width, viewW, 0, x => drawColumn(ctx, tile, x, y0, y1));
}

/**
 * Command (draws on ctx). Stacks copies of a tile from row y0 down to row y1 (the last copy cut short) at column x.
 */
function drawColumn(ctx, tile, x, y0, y1) {
  for (let y = y0; y < y1; y += tile.height) {
    const rows = Math.min(tile.height, y1 - y);
    ctx.drawImage(tile, 0, 0, tile.width, rows, x, y, tile.width, rows);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Passes: each builder returns a function (ctx, view) => void that draws one part of the background each frame.

/**
 * Command (builds a closure). Draws a static layer strip across the view and fills the view beyond its anchored edge.
 */
function layerPass(layer) {
  return (ctx, view) => {
    const {x0, top} = layerOrigin(layer, view), height = layer.canvas.height;
    forEachCopy(x0, layer.canvas.width, view.w, 0, x => ctx.drawImage(layer.canvas, x, top));
    ctx.fillStyle = layer.fill;
    if (layer.anchor === "bottom" && top + height < view.h) ctx.fillRect(0, top + height, view.w, view.h - top - height);
    if (layer.anchor === "top" && top > 0) ctx.fillRect(0, 0, view.w, top);
  };
}

/**
 * Command (builds a closure with its own cache). Sky pass: horizontal colour bands with dithered borders, the last
 * band ending `horizonRise` px above the view bottom. Per view height, solid runs are drawn with fillRect and the
 * dithered border rows are blitted from a cached tile.
 *
 * @param {Array<[string, number]>} bands - [colour, height px] from the top band down; the first colour also fills
 *   everything above, the last colour everything below
 * @param {number} horizonRise - px above the view bottom where the last band ends
 * @returns {(ctx: CanvasRenderingContext2D, view: object) => void}
 */
function skyPass(bands, horizonRise) {
  let sky = null;  // layout for the latest view height only: it changes only when the window or the zoom does
  return (ctx, view) => {
    if (sky?.viewH !== view.h) sky = buildSky(bands, horizonRise, view.h);
    for (const run of sky.runs) {
      ctx.fillStyle = run.colour;
      ctx.fillRect(0, run.y0, view.w, run.y1 - run.y0);
    }
    for (const zone of sky.zones) {
      forEachCopy(0, WIDE_TILE, view.w, 0,
        x => ctx.drawImage(sky.tile, 0, zone.y0, WIDE_TILE, zone.y1 - zone.y0, x, zone.y0, WIDE_TILE, zone.y1 - zone.y0));
    }
  };
}

/**
 * Command (creates a canvas). Lays out the sky for one view height: solid runs, dithered border zones, and a
 * WIDE_TILE x viewH tile holding the dithered rows.
 *
 * @returns {{viewH: number, runs: Array<{y0, y1, colour}>, zones: Array<{y0, y1}>, tile: HTMLCanvasElement}}
 */
function buildSky(bands, horizonRise, viewH) {
  const bottoms = [];  // row where each band ends
  let y = viewH - horizonRise;
  for (let i = bands.length - 1; i >= 0; i--) {
    bottoms[i] = y;
    y -= bands[i][1];
  }
  const clip = (y0, y1) => ({y0: Math.max(0, y0), y1: Math.min(viewH, y1)});
  const runs = bands.map(([colour], i) => ({colour, ...clip(i ? bottoms[i - 1] + DITHER_ROWS : 0,
    i < bands.length - 1 ? bottoms[i] - DITHER_ROWS : viewH)})).filter(run => run.y1 > run.y0);
  const zones = bottoms.slice(0, -1).map(b => clip(b - DITHER_ROWS, b + DITHER_ROWS)).filter(zone => zone.y1 > zone.y0);
  const raster = createRaster(WIDE_TILE, viewH);
  bottoms.slice(0, -1).forEach((b, i) => {
    for (let row = Math.max(0, b - DITHER_ROWS); row < Math.min(viewH, b + DITHER_ROWS); row++) {
      const share = (row - b + DITHER_ROWS + 0.5) / (2 * DITHER_ROWS);  // share of the lower band's colour
      for (let x = 0; x < WIDE_TILE; x++) plot(raster, x, row, ditherThreshold(x, row) < share ? bands[i + 1][0] : bands[i][0]);
    }
  });
  return {viewH, runs, zones, tile: rasterToCanvas(raster)};
}

/**
 * Command (advances rand, builds sprites). Drifting clouds: cloud sprites scattered over a `wrap` px loop that slides
 * with time and scrolls with a small parallax factor.
 *
 * @param {() => number} rand
 * @param {object} p - {count, wrap, factor, factorY, rise: [min, max] px above view bottom, speed: [min, max] px/s,
 *   size: [min w, max w], colours: {body, lit, shade}}
 * @returns {(ctx, view) => void}
 */
function cloudPass(rand, p) {
  const clouds = Array.from({length: p.count}, () => {
    const w = Math.round(lerp(p.size[0], p.size[1], rand()));
    return {
      sprite: rasterToCanvas(paintCloud(rand, w, Math.round(w * 0.36), p.colours)),  // clouds are flat: 0.36 tall per wide
      x: rand() * p.wrap,
      rise: Math.round(lerp(p.rise[0], p.rise[1], rand())),
      speed: lerp(p.speed[0], p.speed[1], rand()),
    };
  });
  return (ctx, view) => {
    const shift = verticalShift(view.camY, p.factorY);
    for (const cloud of clouds) {
      const x0 = Math.floor(mod(cloud.x + view.time * cloud.speed - view.camX * p.factor, p.wrap));
      forEachCopy(x0, p.wrap, view.w, cloud.sprite.width, x => ctx.drawImage(cloud.sprite, x, view.h - cloud.rise - shift));
    }
  };
}

/**
 * Command (advances rand). Star field: a tile of fixed stars repeated above `floor` px from the view bottom, plus a few
 * twinkling stars per tile (bright, dim or off over time). All are 1 px fillRects, grouped by colour.
 *
 * @param {() => number} rand
 * @param {object} p - {tileW, tileH, count, twinkles, factor, floor, colours: [dim .. bright]}
 * @returns {(ctx, view) => void}
 */
function starPass(rand, p) {
  const fixed = p.colours.map(() => []);  // per colour: [x, y] of each fixed star
  for (let i = 0; i < p.count; i++) {
    fixed[Math.floor(rand() * rand() * p.colours.length)].push([Math.floor(rand() * p.tileW), Math.floor(rand() * p.tileH)]);
  }
  const twinkles = Array.from({length: p.twinkles}, () => ({
    x: Math.floor(rand() * p.tileW), y: Math.floor(rand() * p.tileH),
    rate: lerp(0.8, 2.6, rand()), phase: rand() * Math.PI * 2, big: rand() < 0.3,  // 30% get a cross-shaped glint
  }));
  const bright = p.colours[p.colours.length - 1], dim = p.colours[p.colours.length - 2];
  return (ctx, view) => {
    const x0 = -mod(Math.floor(view.camX * p.factor), p.tileW), skyH = view.h - p.floor;
    for (let ty = 0; ty < skyH; ty += p.tileH) {
      forEachCopy(x0, p.tileW, view.w, 0, tx => {
        fixed.forEach((stars, i) => {
          ctx.fillStyle = p.colours[i];
          for (const [x, y] of stars) if (ty + y < skyH) ctx.fillRect(tx + x, ty + y, 1, 1);
        });
        for (const star of twinkles) {
          const level = Math.sin(view.time * star.rate + star.phase), y = ty + star.y;
          if (level < 0 || y >= skyH) continue;
          ctx.fillStyle = level > 0.6 ? bright : dim;
          ctx.fillRect(tx + star.x, y, 1, 1);
          if (star.big && level > 0.85) {  // brightest moment: a small cross
            ctx.fillStyle = dim;
            ctx.fillRect(tx + star.x - 1, y, 1, 1);
            ctx.fillRect(tx + star.x + 1, y, 1, 1);
            ctx.fillRect(tx + star.x, y - 1, 1, 1);
            ctx.fillRect(tx + star.x, y + 1, 1, 1);
          }
        }
      });
    }
  };
}

/**
 * Command (advances rand, builds a texture). Aurora ribbon: a curtain texture (folds and rays across x, bright lower
 * hem, fading up) drawn in narrow column chunks whose height follows two travelling sine waves.
 *
 * @param {() => number} rand
 * @param {object} p - {texW, texH, chunk, factor, rise (px above view bottom of the hem), amp: [a1, a2],
 *   wave: [k1, k2] (rad per px), speed: [w1, w2] (rad per s), colours: [top, middle, hem], alpha, breathe}
 * @returns {(ctx, view) => void}
 */
function auroraPass(rand, p) {
  const folds = fractalNoise(rand, p.texW, [[64, 1], [21, 0.6]]);
  const rays = periodicNoise(rand, p.texW, 3);
  const ragged = fractalNoise(rand, p.texW, [[30, 1], [7, 0.6]]);
  const hemRows = 2;
  const raster = createRaster(p.texW, p.texH);
  for (let x = 0; x < p.texW; x++) {
    const strength = unit(1.6 * folds(x) - 0.25) * (0.45 + 0.55 * rays(x));  // dark gaps between curtain folds
    const start = Math.round(ragged(x) * p.texH * 0.55);
    for (let y = start; y < p.texH; y++) {
      const v = (y - start) / (p.texH - 1 - start);  // 0 at the curtain top, 1 at its lower hem
      const hem = y >= p.texH - hemRows;
      const colour = hem ? p.colours[2] : v < 0.6 ? mixHex(p.colours[0], p.colours[1], v / 0.6) : p.colours[1];
      const steps = 4;  // four crisp alpha levels, dithered between
      const level = Math.floor((hem ? 1 : Math.pow(v, 2.2)) * strength * steps + ditherThreshold(x, y)) / steps;
      plot(raster, x, y, colour, level);
    }
  }
  const texture = rasterToCanvas(raster), swing = Math.ceil(p.amp[0] + p.amp[1]);
  const buffer = document.createElement("canvas"), bctx = buffer.getContext("2d");
  let drawnKey = null;
  return (ctx, view) => {
    const offset = Math.floor(view.camX * p.factor), tick = Math.floor(view.time * AURORA_HZ);
    const key = `${offset} ${tick} ${view.w}`;
    if (key !== drawnKey) {
      drawnKey = key;
      shapeAurora(bctx, buffer, texture, p, view.w, offset, tick / AURORA_HZ, swing);
    }
    ctx.save();
    ctx.globalAlpha = p.alpha * (1 - p.breathe + p.breathe * Math.sin(view.time * 0.35));  // slow breathing brightness
    ctx.drawImage(buffer, 0, view.h - p.rise - p.texH - swing);
    ctx.restore();
  };
}

/**
 * Command (redraws the buffer canvas). Lays the aurora curtain texture across a viewW-wide buffer in p.chunk-wide
 * column chunks, each shifted down by two travelling sine waves (wave 0 sits `swing` px from the buffer top).
 *
 * @param {CanvasRenderingContext2D} bctx - Context of `buffer`
 * @param {HTMLCanvasElement} buffer - Resized to viewW x (texH + 2 swing) and cleared
 * @param {HTMLCanvasElement} texture - The curtain, p.texW x p.texH
 * @param {object} p - auroraPass parameters
 * @param {number} viewW
 * @param {number} offset - Parallax scroll in px
 * @param {number} t - Seconds
 * @param {number} swing - Largest wave displacement in px
 */
function shapeAurora(bctx, buffer, texture, p, viewW, offset, t, swing) {
  if (buffer.width !== viewW) buffer.width = viewW;
  buffer.height = p.texH + 2 * swing;  // setting the size also clears the canvas
  for (let x = -mod(offset, p.chunk); x < viewW; x += p.chunk) {
    const world = x + offset;
    const wave = p.amp[0] * Math.sin(world * p.wave[0] + t * p.speed[0]) + p.amp[1] * Math.sin(world * p.wave[1] - t * p.speed[1]);
    bctx.drawImage(texture, mod(world, p.texW), 0, p.chunk, p.texH, x, Math.round(swing + wave), p.chunk, p.texH);
  }
}

/**
 * Command (advances rand, builds a tile). A faint rock texture over the whole view (the cave's far wall): darker
 * hollows and lighter bumps, tiled and scrolled with a small parallax factor.
 *
 * @param {() => number} rand
 * @param {object} p - {tileW, tileH, factor, factorY, dark, light: each {colour, alpha}}
 * @returns {(ctx, view) => void}
 */
function rockWallPass(rand, p) {
  const big = periodicNoise2D(rand, p.tileW, p.tileH, 32), small = periodicNoise2D(rand, p.tileW, p.tileH, 8);
  const raster = createRaster(p.tileW, p.tileH);
  for (let y = 0; y < p.tileH; y++) {
    for (let x = 0; x < p.tileW; x++) {
      const n = 0.7 * big(x, y) + 0.3 * small(x, y), dither = ditherThreshold(x, y);
      if (n < 0.37 + dither * 0.06) plot(raster, x, y, p.dark.colour, p.dark.alpha);
      else if (n > 0.63 - dither * 0.06) plot(raster, x, y, p.light.colour, p.light.alpha);
    }
  }
  const tile = rasterToCanvas(raster);
  return (ctx, view) => {
    const x0 = -mod(Math.floor(view.camX * p.factor), p.tileW);
    const y0 = -mod(verticalShift(view.camY, p.factorY), p.tileH);
    drawTiled(ctx, tile, x0, y0, view.h, view.w);
  };
}

/**
 * Command (advances rand, builds a texture). Full-height rock pillars joining the cave ceiling and floor: a vertically
 * repeating pillar texture (bulging width, lit left edge) blitted down the whole view at a few places per `wrap` px.
 *
 * @param {() => number} rand
 * @param {object} p - {wrap, count, width: [min, max] px, texH, factor, colours: {body, lit, dark}}
 * @returns {(ctx, view) => void}
 */
function pillarPass(rand, p) {
  const pillars = Array.from({length: p.count}, (_, i) => {
    const w = Math.round(lerp(p.width[0], p.width[1], rand())), bulge = periodicNoise(rand, p.texH, 16);
    const raster = createRaster(w, p.texH);
    for (let y = 0; y < p.texH; y++) {
      const half = Math.round(w / 2 * lerp(0.7, 1, bulge(y)));
      for (let dx = -half; dx < half; dx++) {
        const colour = dx === -half ? p.colours.lit : dx >= half - 2 ? p.colours.dark : p.colours.body;
        plot(raster, Math.floor(w / 2) + dx, y, colour);
      }
    }
    return {canvas: rasterToCanvas(raster), x: (i + 0.25 + rand() * 0.5) * p.wrap / p.count};  // one per equal slice
  });
  return (ctx, view) => {
    for (const pillar of pillars) {
      const x0 = Math.floor(mod(pillar.x - view.camX * p.factor, p.wrap));
      forEachCopy(x0, p.wrap, view.w, pillar.canvas.width, x => drawColumn(ctx, pillar.canvas, x, 0, view.h));
    }
  };
}

/**
 * Command (builds a closure). Water drips falling from a ceiling layer's spike tips: each chosen tip swells a drop,
 * lets it fall and waits, on its own period.
 *
 * @param {object} layer - The ceiling layer the tips belong to
 * @param {Array<{x: number, y: number}>} tips - Tip positions inside the strip
 * @param {object} p - {every: n (one tip in n drips), period: [min, max] s, fall px, gravity px/s², colour, alpha}
 * @returns {(ctx, view) => void}
 */
function dripPass(layer, tips, p) {
  const rand = seededRandom(tips.length);
  const drips = tips.filter((_, i) => i % p.every === 0).map(tip => ({
    ...tip, period: lerp(p.period[0], p.period[1], rand()), phase: rand() * p.period[1],
  }));
  const fallTime = Math.sqrt(2 * p.fall / p.gravity);
  return (ctx, view) => {
    const {x0, top} = layerOrigin(layer, view);
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.colour;
    forEachCopy(x0, layer.canvas.width, view.w, 0, sx => {
      for (const drip of drips) {
        const t = mod(view.time + drip.phase, drip.period), falling = t - (drip.period - fallTime);
        if (falling > 0) ctx.fillRect(sx + drip.x, top + drip.y + Math.round(p.gravity * falling * falling / 2), 1, 2);
        else if (t > drip.period * 0.6) ctx.fillRect(sx + drip.x, top + drip.y, 1, 1);  // the drop swelling on the tip
      }
    });
    ctx.restore();
  };
}

/**
 * Command (builds halo sprites). Slowly pulsing extra glow over a layer's crystal clusters.
 *
 * @param {object} layer
 * @param {Array<{x, y, palette}>} crystals - Cluster centres inside the strip
 * @param {object} p - {radius, alpha, pulse, rate}
 * @returns {(ctx, view) => void}
 */
function crystalPulsePass(layer, crystals, p) {
  const halos = new Map();
  for (const {palette} of crystals) {
    if (halos.has(palette.glow)) continue;
    const raster = createRaster(p.radius * 2 + 1, p.radius * 2 + 1);
    stampGlow(raster, p.radius, p.radius, p.radius, palette.glow, 1);
    halos.set(palette.glow, rasterToCanvas(raster));
  }
  return (ctx, view) => {
    const {x0, top} = layerOrigin(layer, view);
    ctx.save();
    forEachCopy(x0, layer.canvas.width, view.w, p.radius, sx => {
      crystals.forEach((crystal, i) => {
        ctx.globalAlpha = p.alpha + p.pulse * Math.sin(view.time * p.rate + i * 1.7);  // 1.7 rad apart: out of step
        ctx.drawImage(halos.get(crystal.palette.glow), sx + crystal.x - p.radius, top + crystal.y - p.radius);
      });
    });
    ctx.restore();
  };
}

/**
 * Command (advances rand). Rising embers: sparks born along the view bottom that drift up `height` px with a sideways
 * wobble, cooling from yellow to orange to dull red as they rise; they repeat every tileW px across.
 *
 * @param {() => number} rand
 * @param {object} p - {tileW, count, height, factor, speed: [min, max] px/s, wobble px, colours: hot to cool}
 * @returns {(ctx, view) => void}
 */
function emberPass(rand, p) {
  const sparks = Array.from({length: p.count}, () => ({
    x: rand() * p.tileW, age: rand(), speed: lerp(p.speed[0], p.speed[1], rand()), reach: lerp(0.4, 1, rand()),
    sway: lerp(0.6, 1.8, rand()), phase: rand() * Math.PI * 2,
  }));
  return (ctx, view) => {
    const x0 = -mod(Math.floor(view.camX * p.factor), p.tileW), t = view.time;
    p.colours.forEach((colour, index) => {
      ctx.fillStyle = colour;
      forEachCopy(x0, p.tileW, view.w, p.wobble, tx => {
        for (const spark of sparks) {
          const life = mod(spark.age + t * spark.speed / (p.height * spark.reach), 1);  // 0 born .. 1 burnt out
          if (Math.min(p.colours.length - 1, Math.floor(life * p.colours.length)) !== index) continue;
          const x = tx + spark.x + p.wobble * Math.sin(t * spark.sway + spark.phase) * life;
          ctx.fillRect(Math.round(x), Math.round(view.h - life * p.height * spark.reach), 1, 1);
        }
      });
    });
  };
}

/**
 * Command (builds puff sprites). Steam puffs rising from the hot springs of a layer, growing and fading as they rise.
 *
 * @param {object} layer
 * @param {Array<{x, y}>} springs - Spring centres inside the strip
 * @param {object} p - {puffs per spring, life s, rise px, drift px, colour, alpha, sizes: [radius...]}
 * @returns {(ctx, view) => void}
 */
function steamPass(layer, springs, p) {
  const sprites = p.sizes.map(radius => {
    const raster = createRaster(radius * 2 + 1, radius * 2 + 1);
    for (let y = -radius; y <= radius; y++) {
      for (let x = -radius; x <= radius; x++) {
        const fill = 2.5 * (1 - Math.hypot(x, y) / radius);  // 2.5: solid inside, dithered only in the outer rim
        if (ditherThreshold(x, y) < fill) plot(raster, x + radius, y + radius, p.colour);
      }
    }
    return {canvas: rasterToCanvas(raster), radius};
  });
  return (ctx, view) => {
    const {x0, top} = layerOrigin(layer, view);
    ctx.save();
    forEachCopy(x0, layer.canvas.width, view.w, p.rise, sx => {
      springs.forEach((spring, s) => {
        for (let i = 0; i < p.puffs; i++) {
          const age = mod(view.time / p.life + i / p.puffs + s * 0.37, 1);  // 0.37: springs puff out of step
          const sprite = sprites[Math.min(sprites.length - 1, Math.floor(age * sprites.length))];
          ctx.globalAlpha = p.alpha * Math.sin(age * Math.PI);  // fade in, then out
          const x = sx + spring.x + Math.round(age * p.drift + 2 * Math.sin(age * 9 + s)) - sprite.radius;
          ctx.drawImage(sprite.canvas, x, top + spring.y - Math.round(age * p.rise) - sprite.radius);
        }
      });
    });
    ctx.restore();
  };
}

/**
 * Command (builds a tile). A dithered glow rising from the bottom of the view, pulsing slowly.
 *
 * @param {object} p - {height, colour, alpha, pulse, rate}
 * @returns {(ctx, view) => void}
 */
function bottomGlowPass(p) {
  const raster = createRaster(WIDE_TILE, p.height);
  for (let y = 0; y < p.height; y++) {
    const level = Math.pow((y + 1) / p.height, 2);
    for (let x = 0; x < WIDE_TILE; x++) if (ditherThreshold(x, y) < level) plot(raster, x, y, p.colour);
  }
  const tile = rasterToCanvas(raster);
  return (ctx, view) => {
    ctx.save();
    ctx.globalAlpha = p.alpha + p.pulse * Math.sin(view.time * p.rate);
    drawTiled(ctx, tile, 0, view.h - p.height, view.h, view.w);
    ctx.restore();
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Themes. Parallax factors: far 0.08-0.15, middle 0.25-0.3, near 0.5-0.55; vertical factors are about a fifth of those.

/**
 * Command (builds canvases). Glacier: a bright day. Pale blue sky, drifting clouds, a blue-white snowy range, rounded
 * snow hills with small pines, and muted blue drifts with pines in front.
 *
 * @returns {Array<Function>} passes
 */
function buildGlacier() {
  const rand = seededRandom(1101);
  const far = paintMountains(rand, 1024, 150, {
    base: 26, amp: 118, cell: 230, detail: 6, snowline: 84, snowJitter: 16,
    haze: {haze: "#e2eef8", rows: 50, amount: 0.75},
    colours: {body: "#aac2dc", shade: "#93aecb", snow: "#f2f7fc", snowShade: "#c8d9ec"},
  });
  const mid = paintHills(rand, 768, 96, {
    base: 26, amp: 44, cell: 150, rimRows: 2, deepFrom: 34,
    colours: {body: "#d3e2f1", shade: "#bed1e6", rim: "#eef5fb", deep: "#b6cae0"},
    trees: {count: 9, grove: 5, min: 9, max: 18, sink: 3, colours: {body: "#8ea9c6", lit: "#a6bdd5"}},
  });
  const near = paintHills(rand, 640, 76, {
    base: 12, amp: 24, cell: 110, rimRows: 2, deepFrom: 22,
    colours: {body: "#adc4dc", shade: "#9ab2ce", rim: "#c9d9ea", deep: "#93abc8"},
    trees: {count: 9, grove: 4, min: 26, max: 50, sink: 8, colours: {body: "#6a87a9", lit: "#829bb9"}},
  });
  return [
    skyPass([["#83b5e3", 40], ["#98c3ea", 30], ["#add1ef", 28], ["#c2ddf3", 26], ["#d6e8f7", 24], ["#e4f0fa", 0]], 40),
    cloudPass(rand, {
      count: 9, wrap: 1400, factor: 0.05, factorY: 0.01, rise: [140, 225], speed: [2, 6], size: [36, 92],
      colours: {body: "#f6faff", lit: "#ffffff", shade: "#dae7f4"},
    }),
    layerPass(makeLayer(far.raster, {factor: 0.1, factorY: 0.02})),
    layerPass(makeLayer(mid.raster, {factor: 0.25, factorY: 0.05})),
    layerPass(makeLayer(near.raster, {factor: 0.5, factorY: 0.1})),
  ];
}

/**
 * Command (builds canvases). Aurora: night. Navy-to-indigo sky, twinkling stars, two aurora ribbons, dark blue
 * mountains with cyan-lit snow, dark hills and a near pine forest.
 *
 * @returns {Array<Function>} passes
 */
function buildAurora() {
  const rand = seededRandom(2202);
  const far = paintMountains(rand, 1024, 150, {
    base: 24, amp: 112, cell: 180, detail: 6, snowline: 88, snowJitter: 18,
    haze: {haze: "#262560", rows: 44, amount: 0.6},
    colours: {body: "#1f2958", shade: "#19214a", snow: "#33507f", snowShade: "#283b6a", edge: "#6cc0d2"},
  });
  const mid = paintHills(rand, 768, 96, {
    base: 26, amp: 42, cell: 140, rimRows: 1, deepFrom: 30,
    colours: {body: "#171e45", shade: "#141a3c", rim: "#2a4170", deep: "#121736"},
    trees: {count: 10, grove: 5, min: 8, max: 16, sink: 3, colours: {body: "#111739", lit: "#1c2a52"}},
  });
  const near = paintHills(rand, 640, 80, {
    base: 12, amp: 16, cell: 90, rimRows: 1, deepFrom: 14,
    colours: {body: "#0e1330", shade: "#0c112b", rim: "#1d3158", deep: "#0b0f28"},
    trees: {count: 22, grove: 5, min: 24, max: 56, sink: 8, colours: {body: "#0b1029", lit: "#17264c"}},
  });
  return [
    skyPass([["#060a1f", 44], ["#0a0f2b", 32], ["#0f1437", 28], ["#151843", 26], ["#1c1c4f", 24], ["#25225a", 0]], 40),
    starPass(rand, {
      tileW: 384, tileH: 256, count: 160, twinkles: 14, factor: 0.02, floor: 50,
      colours: ["#38427a", "#525d98", "#7a84ba", "#b9c2ea", "#f2f4ff"],
    }),
    auroraPass(rand, {
      texW: 768, texH: 84, chunk: 4, factor: 0.04, rise: 118, amp: [12, 5], wave: [0.011, 0.031], speed: [0.25, 0.4],
      colours: ["#7a4fc0", "#2fb7a4", "#8cf7b4"], alpha: 0.75, breathe: 0.2,
    }),
    auroraPass(rand, {
      texW: 512, texH: 60, chunk: 4, factor: 0.05, rise: 150, amp: [9, 4], wave: [0.015, 0.04], speed: [0.3, 0.5],
      colours: ["#6a3fb8", "#3a9ec8", "#b0a0f0"], alpha: 0.45, breathe: 0.3,
    }),
    layerPass(makeLayer(far.raster, {factor: 0.1, factorY: 0.02})),
    layerPass(makeLayer(mid.raster, {factor: 0.25, factorY: 0.05})),
    layerPass(makeLayer(near.raster, {factor: 0.5, factorY: 0.1})),
  ];
}

/**
 * Command (builds canvases). Cavern: a dark stone hall. The "sky" is a textured far rock wall; stalactite ceilings and
 * stalagmite floors at two depths, glowing violet and teal crystals, water drips and slowly pulsing crystal glow.
 *
 * @returns {Array<Function>} passes
 */
function buildCavern() {
  const rand = seededRandom(3303);
  const violet = {body: "#7a5aa8", lit: "#a585d0", dark: "#56407a", glow: "#8f6cc8"};
  const teal = {body: "#3f8f8c", lit: "#69bdb6", dark: "#2c6463", glow: "#4fb0a8"};
  const farRock = {body: "#2a2333", lit: "#352c40", dark: "#241e2c", deep: "#262030"};
  const midRock = {body: "#201a28", lit: "#2c2436", dark: "#1a1520", deep: "#1c1723"};
  const nearRock = {body: "#16121b", lit: "#211b28", dark: "#110e15", deep: "#131017"};
  const farTop = paintCaveEdge(rand, 896, 80, {
    dir: 1, band: 8, bandAmp: 20, spikes: 50, minLen: 6, maxLen: 50, minHalf: 2, maxHalf: 7, colours: farRock,
  });
  const farBottom = paintCaveEdge(rand, 896, 120, {
    dir: -1, band: 24, bandAmp: 34, spikes: 30, minLen: 8, maxLen: 80, minHalf: 2, maxHalf: 10, colours: farRock,
    crystals: {count: 6, min: 5, max: 9, palettes: [violet, teal], glow: 0.22},
  });
  const midTop = paintCaveEdge(rand, 768, 80, {
    dir: 1, band: 6, bandAmp: 18, spikes: 30, minLen: 8, maxLen: 60, minHalf: 2, maxHalf: 9, colours: midRock,
  });
  const midBottom = paintCaveEdge(rand, 768, 110, {
    dir: -1, band: 16, bandAmp: 30, spikes: 18, minLen: 10, maxLen: 84, minHalf: 3, maxHalf: 12, colours: midRock,
    crystals: {count: 7, min: 8, max: 15, palettes: [violet, teal], glow: 0.3},
  });
  const nearBottom = paintCaveEdge(rand, 640, 70, {
    dir: -1, band: 8, bandAmp: 20, spikes: 9, minLen: 10, maxLen: 50, minHalf: 4, maxHalf: 12, colours: nearRock,
    crystals: {count: 3, min: 12, max: 20, palettes: [teal, violet], glow: 0.25},
  });
  const midTopLayer = makeLayer(midTop.raster, {factor: 0.3, factorY: 0.06, anchor: "top"});
  const midBottomLayer = makeLayer(midBottom.raster, {factor: 0.3, factorY: 0.06});
  return [
    skyPass([["#0e0b13", 44], ["#130f19", 34], ["#18131f", 30], ["#1d1725", 28], ["#211b2a", 0]], 60),
    rockWallPass(rand, {
      tileW: 448, tileH: 288, factor: 0.06, factorY: 0.012,
      dark: {colour: "#000000", alpha: 0.13}, light: {colour: "#6a5a7c", alpha: 0.06},
    }),
    pillarPass(rand, {wrap: 1100, count: 3, width: [18, 30], texH: 96, factor: 0.12,
      colours: {body: "#211b29", lit: "#2a2333", dark: "#1c1723"}}),
    layerPass(makeLayer(farTop.raster, {factor: 0.15, factorY: 0.03, anchor: "top"})),
    layerPass(makeLayer(farBottom.raster, {factor: 0.15, factorY: 0.03})),
    layerPass(midTopLayer),
    layerPass(midBottomLayer),
    crystalPulsePass(midBottomLayer, midBottom.crystals, {radius: 16, alpha: 0.12, pulse: 0.1, rate: 0.9}),
    dripPass(midTopLayer, midTop.tips, {every: 3, period: [2.5, 6], fall: 150, gravity: 260, colour: "#8fc8d0", alpha: 0.7}),
    layerPass(makeLayer(nearBottom.raster, {factor: 0.55, factorY: 0.11})),
  ];
}

/**
 * Command (advances rand). Ember far layer: concave volcano cones with notched, glowing craters and lava streaks over a
 * low ridge, fading into the orange haze.
 *
 * @returns {object} raster
 */
function paintVolcanoes(rand, w, h, p) {
  const ridge = fractalNoise(rand, w, [[90, 1], [23, 0.4]]);
  const rough = fractalNoise(rand, w, [[17, 1], [6, 0.5], [2, 0.2]]);
  const coneHeight = (cone, x) => {
    const dx = Math.abs(mod(x - cone.x + w / 2, w) - w / 2);  // distance across the seam
    if (dx < cone.crater) return cone.peak - cone.dip;
    return cone.peak * Math.pow(unit(1 - (dx - cone.crater) / cone.radius), 1.5);  // 1.5: concave flanks
  };
  const light = columnValues(w, x => Math.max(p.base + p.ridgeAmp * ridge(x), ...p.cones.map(cone => coneHeight(cone, x))));
  const elevation = columnValues(w, x => light[x] + p.rough * (rough(x) - 0.5));
  const raster = createRaster(w, h), c = p.colours;
  paintTerrain(raster, elevation, (x, y, depth) => hazed(litAt(light, x, depth) ? c.lit : c.body, p.haze, x, y, h));
  for (const cone of p.cones) {
    const craterY = h - Math.round(cone.peak - cone.dip);
    for (let s = 0; s < cone.streaks; s++) {  // lava streaks: random walks down the slope
      let x = cone.x + Math.round((rand() - 0.5) * cone.crater * 2);
      const length = cone.streakLen * (0.5 + rand() / 2);
      for (let y = craterY; y < craterY + length; y++) {
        x += rand() < 0.55 ? 0 : Math.sign(x - cone.x) || 1;  // drift outwards, following the slope
        plot(raster, x, y, c.lava, 0.85 * (1 - (y - craterY) / length));
      }
    }
    stampGlow(raster, cone.x, craterY, cone.crater * 3, c.glow, 0.6);
    for (let dx = -cone.crater; dx <= cone.crater; dx++) plot(raster, cone.x + dx, craterY, c.lava);
  }
  return raster;
}

/**
 * Command (advances rand). Ember near layer: groups of hexagonal basalt columns (flat tops with cut corners, a rim-lit
 * edge, cracks), rubble in front, and hot spring pools that glow.
 *
 * @returns {{raster: object, springs: Array<{x: number, y: number}>}}
 */
function paintBasalt(rand, w, h, p) {
  const raster = createRaster(w, h), c = p.colours;
  const heights = fractalNoise(rand, w, [[140, 1], [40, 0.5]]);
  for (let x = 0; x < w;) {
    const width = Math.min(w - x, Math.round(lerp(p.colWidth[0], p.colWidth[1], rand())));
    const height = Math.round(p.colAmp * Math.pow(unit(heights(x) * 1.6 - 0.45), 1.3) + rand() * p.colJitter);
    const top = h - p.colBase - height, crack = top + 6 + Math.floor(rand() * Math.max(1, height - 6));
    for (let dx = 0; dx < width - 1; dx++) {  // the last column of each width stays empty: the joint between columns
      const corner = dx === 0 || dx === width - 2 ? 1 : 0;  // cut corners make the top look hexagonal
      for (let y = top + corner; y < h; y++) {
        const depth = y - top;
        const colour = depth === corner ? c.rim : depth < 3 ? c.top : y === crack ? c.gap
          : dx === 0 ? c.lit : dx === width - 2 ? c.gap : c.body;
        plot(raster, x + dx, y, colour);
      }
    }
    for (let y = top + 3; y < h; y++) plot(raster, x + width - 1, y, c.gap);
    x += width;
  }
  const rubble = fractalNoise(rand, w, [[50, 1], [12, 0.5], [4, 0.2]]);
  const ground = columnValues(w, x => p.rubbleBase + p.rubbleAmp * rubble(x));
  const springs = Array.from({length: p.springs}, (_, i) => ({
    x: Math.round((i + 0.2 + rand() * 0.6) * w / p.springs),  // spread out: one per equal slice of the strip
    half: Math.round(lerp(6, 10, rand())),
  }));
  for (const spring of springs) {  // flatten the rubble into a basin under each pool
    for (let dx = -spring.half - 3; dx <= spring.half + 3; dx++) ground[mod(spring.x + dx, w)] = p.rubbleBase;
  }
  paintTerrain(raster, ground, (x, y, depth) => depth === 0 ? (litAt(ground, x, 0) ? c.rubbleRim : c.rubble)
    : depth < 3 ? c.rubble : c.body);
  const poolY = h - p.rubbleBase;
  for (const spring of springs) {
    stampGlow(raster, spring.x, poolY, spring.half * 2, c.glow, 0.35);
    for (let dx = -spring.half; dx <= spring.half; dx++) {
      plot(raster, spring.x + dx, poolY, Math.abs(dx) < spring.half - 1 ? c.pool : c.poolEdge);
      plot(raster, spring.x + dx, poolY + 1, c.poolEdge);
    }
  }
  return {raster, springs: springs.map(spring => ({x: spring.x, y: poolY}))};
}

/**
 * Command (builds canvases). Ember: volcanic dusk. Plum-to-orange sky, distant volcanoes with glowing craters, dark
 * rim-lit ridges, basalt columns with hot springs, rising embers, steam and a warm glow along the bottom.
 *
 * @returns {Array<Function>} passes
 */
function buildEmber() {
  const rand = seededRandom(4404);
  const far = paintVolcanoes(rand, 1024, 150, {
    base: 26, ridgeAmp: 30, rough: 5, haze: {haze: "#b04c30", rows: 50, amount: 0.7},
    cones: [
      {x: 190, peak: 116, dip: 5, crater: 6, radius: 120, streaks: 3, streakLen: 34},
      {x: 610, peak: 138, dip: 6, crater: 7, radius: 160, streaks: 4, streakLen: 46},
      {x: 880, peak: 88, dip: 4, crater: 5, radius: 90, streaks: 2, streakLen: 22},
    ],
    colours: {body: "#4a1d2e", lit: "#572436", lava: "#e0733a", glow: "#ff9a48"},
  });
  const mid = paintMountains(rand, 768, 108, {
    base: 14, amp: 58, cell: 170, detail: 7, snowline: Infinity, snowJitter: 0,
    haze: {haze: "#73292c", rows: 36, amount: 0.5},
    colours: {body: "#3a1922", shade: "#2e141c", snow: "#3a1922", snowShade: "#2e141c", rim: "#a24a2c"},
  });
  const near = paintBasalt(rand, 640, 84, {
    colWidth: [7, 12], colBase: 10, colAmp: 60, colJitter: 6, rubbleBase: 10, rubbleAmp: 12, springs: 3,
    colours: {body: "#231118", lit: "#3b1b20", gap: "#150a0e", top: "#3a1b21", rim: "#8e3b26",
      rubble: "#241117", rubbleRim: "#6e2d22", pool: "#f0a050", poolEdge: "#b8552c", glow: "#ff8a3a"},
  });
  const nearLayer = makeLayer(near.raster, {factor: 0.5, factorY: 0.1});
  return [
    skyPass([["#1f0b1e", 30], ["#290d22", 22], ["#361127", 20], ["#45162c", 18], ["#561b2e", 18], ["#6a222f", 18],
      ["#80292e", 16], ["#97342d", 16], ["#ae432d", 16], ["#c4562f", 0]], 44),
    layerPass(makeLayer(far, {factor: 0.08, factorY: 0.02})),
    layerPass(makeLayer(mid.raster, {factor: 0.25, factorY: 0.05})),
    layerPass(nearLayer),
    steamPass(nearLayer, near.springs, {
      puffs: 7, life: 6, rise: 72, drift: 12, colour: "#e8cfc8", alpha: 0.22, sizes: [3, 4, 5, 6, 7, 8, 9],
    }),
    emberPass(rand, {
      tileW: 300, count: 44, height: 200, factor: 0.6, speed: [10, 22], wobble: 6,
      colours: ["#ffe08a", "#ffb347", "#ff7a2f", "#b8402a"],
    }),
    bottomGlowPass({height: 56, colour: "#ff6a2a", alpha: 0.14, pulse: 0.05, rate: 0.7}),
  ];
}

const THEME_BUILDERS = {glacier: buildGlacier, aurora: buildAurora, cavern: buildCavern, ember: buildEmber};
const builtThemes = new Map();  // theme name -> passes, built on first use

/**
 * Command (builds and caches a theme on first use). The draw passes of a theme; throws on an unknown name.
 *
 * @param {string} theme
 * @returns {Array<Function>}
 */
function themePasses(theme) {
  if (!builtThemes.has(theme)) {
    const build = THEME_BUILDERS[theme];
    if (!build) throw new Error(`unknown background theme "${theme}" (known: ${Object.keys(THEME_BUILDERS).join(", ")})`);
    builtThemes.set(theme, build());
  }
  return builtThemes.get(theme);
}

/**
 * Command (draws on ctx; builds the theme's strips on first use). Fills the whole view with the theme's sky and its
 * parallax layers.
 *
 * @param {CanvasRenderingContext2D} ctx - Scaled so 1 unit = 1 art px, not translated
 * @param {string} theme - One of THEMES in constants.js
 * @param {number} camX - Camera left edge in world px
 * @param {number} camY - Camera top edge in world px (y grows downward)
 * @param {number} viewW - View width in art px
 * @param {number} viewH - View height in art px
 * @param {number} time - Seconds, drives the animated bits
 */
export function drawBackground(ctx, theme, camX, camY, viewW, viewH, time) {
  const passes = themePasses(theme);
  const view = {camX, camY, w: Math.ceil(viewW), h: Math.ceil(viewH), time};
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (const pass of passes) pass(ctx, view);
  ctx.restore();
}

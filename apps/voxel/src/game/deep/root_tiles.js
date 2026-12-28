/**
 * Tile painters of the Root Caverns blocks (deep/biomes/root_blocks.js), in the house rules of the texture set (textures.js): one base colour per tile, OKLab ramps, tiles wrap at
 * 16 px. `rootTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds them to its own list.
 */
import {N, BANDS_BARK, BANDS_FINE, grain, tones, ri} from "../textures/core.js";

/** Great root bark: contrast of the grain, fissures per tile and their length range (texels), and moss specks per tile with the two moss greens. */
const BARK_STD = 14, FISSURES = 5, FISSURE_LENGTH = [4, 9], MOSS_SPECKS = 7, MOSS_GREENS = [[74, 104, 52], [96, 124, 60]];
/** Rotten root: contrast, the cracks across the grain, and the pale fungus flecks per tile. */
const ROT_STD = 9, ROT_CRACKS = 4, ROT_FLECKS = 9, ROT_FUNGUS = [196, 184, 150];
/** Heartwood: contrast; the rings' period (texels, divides the tile) and the wobble of a ring along x. */
const WOOD_STD = 4, RING_PERIOD = 8, RING_WOBBLE = 1.2;
/** Tone steps of heartwood rings (dark line, body, pale). */
const RING_TONES = [-0.32, 0, 0.2];
/** The sap vein's seam: its glow colour, its tones from the halo to the core, and how far the seam wanders. */
const VEIN_GLOW = [255, 178, 70], VEIN_TONES = [-0.5, -0.1, 0.3, 0.7], VEIN_WANDER = 2.2;
/** Sap (a blend tile keeps at most 3 alpha values): the alphas, and the share of texels that are the clearest. */
const SAP_ALPHA = [150, 190, 225], SAP_GLINT = 0.12;
/** The root fruit: stem length (texels), the fruit's centre row and radii (texels across, down), and the tone steps from rind to the lit core. */
const STEM = [7, 0, 2, 3], FRUIT = {row: 9, rx: 4.6, ry: 5.4}, FRUIT_TONES = [-0.55, -0.2, 0.25, 0.7];
/** The fruit's stem colour. */
const STEM_COLOUR = [86, 62, 36];

/**
 * Command. Great root bark: vertical grain, dark fissures, a few moss specks.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c - bark colour @param {() => number} r
 */
function rootLog(t, c, r) {
  grain(t, r, c, {bands: BANDS_BARK, std: BARK_STD, dir: 1});
  const dark = tones(c, [-0.75])[0];
  for (let s = 0; s < FISSURES; s++) {
    const x = ri(r, N), y = ri(r, N), length = FISSURE_LENGTH[0] + ri(r, FISSURE_LENGTH[1] - FISSURE_LENGTH[0] + 1);
    for (let k = 0; k < length; k++) t.set(x + (k % 3 === 2 ? 1 : 0), y + k, dark);
  }
  for (let s = 0; s < MOSS_SPECKS; s++) t.set(ri(r, N), ri(r, N), MOSS_GREENS[ri(r, MOSS_GREENS.length)]);
}

/**
 * Command. Rotten root: dark crumbling bark with cracks across the grain and pale fungus flecks.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function rottenRoot(t, c, r) {
  grain(t, r, c, {bands: BANDS_BARK, std: ROT_STD, dir: 1});
  const crack = tones(c, [-0.8])[0];
  for (let s = 0; s < ROT_CRACKS; s++) { const y = ri(r, N), x = ri(r, N), length = 5 + ri(r, 6); for (let k = 0; k < length; k++) t.set(x + k, y + (k % 4 === 3 ? 1 : 0), crack); }
  for (let s = 0; s < ROT_FLECKS; s++) t.set(ri(r, N), ri(r, N), ROT_FUNGUS);
}

/**
 * Command. Heartwood: pale warm wood with wavy growth rings that wrap at the tile edge.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function heartwood(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: WOOD_STD});
  const tn = tones(c, RING_TONES), phase = r() * Math.PI * 2;
  t.each((x, y) => {
    const wave = Math.sin(x * Math.PI / (N / 2) + phase) * RING_WOBBLE, ring = ((y + wave) % RING_PERIOD + RING_PERIOD) % RING_PERIOD;
    return ring < 1 ? tn[0] : ring > RING_PERIOD - 2 ? tn[2] : null;
  });
}

/**
 * Command. Sap vein: heartwood with a seam of glowing sap running down it.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function sapVein(t, c, r) {
  heartwood(t, c, r);
  const tn = tones(VEIN_GLOW, VEIN_TONES), phase = r() * Math.PI * 2, base = 4 + ri(r, N - 8);
  for (let y = 0; y < N; y++) {
    const x = Math.round(base + Math.sin(y * Math.PI / (N / 2) + phase) * VEIN_WANDER);
    t.set(x - 1, y, tn[0]); t.set(x + 1, y, tn[0]);
    t.set(x, y, tn[y % 5 === 0 ? 3 : 2]);
  }
}

/**
 * Command. Sap: amber, a little clearer in glints, in three alpha steps.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c - amber @param {() => number} r
 */
function sap(t, c, r) {
  const tn = tones(c, [0, 0.3, 0.65]);
  t.each((x, y) => {
    const swirl = Math.sin(x * 0.9 + Math.sin(y * 0.7) * 1.4) + Math.sin(y * 1.1 + x * 0.3), step = swirl > 0.8 ? 2 : swirl > -0.5 ? 1 : 0, glint = r() < SAP_GLINT;
    return [...tn[glint ? 2 : step], SAP_ALPHA[glint ? 0 : step]];
  });
}

/**
 * Command. Root fruit (a cutout hanging from a root): a short stem, then a round fruit glowing from its core, with a pale highlight.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c - the rind @param {() => number} r
 */
function rootFruit(t, c) {
  const tn = tones(c, FRUIT_TONES), [sx, sy, sw, sh] = STEM;
  for (let y = sy; y < sy + sh + 1; y++) for (let x = sx; x < sx + sw; x++) t.set(x, y, STEM_COLOUR);
  t.each((x, y) => {
    const d = Math.hypot((x + 0.5 - N / 2) / FRUIT.rx, (y + 0.5 - FRUIT.row) / FRUIT.ry);
    return d > 1 ? null : [...tn[Math.min(3, Math.floor((1 - d) * 4 + (x < N / 2 - 1 && y < FRUIT.row - 1 ? 0.8 : 0)))], 255];
  });
}

/** The tile names of the root blocks that are cutouts (textures.js adds them to its CUTOUT set), and those that are alpha-blended. */
export const ROOT_CUTOUT = ["root_fruit"], ROOT_BLEND = ["sap"];

/** Query. Tile name to painter for every tile of the Root Caverns blocks. */
export const rootTileRecipes = () => ({root_log: rootLog, rotten_root: rottenRoot, heartwood, sap_vein: sapVein, sap, root_fruit: rootFruit});

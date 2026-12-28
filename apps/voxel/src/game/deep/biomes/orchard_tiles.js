/**
 * Tile painters of the Ember Orchard blocks (orchard_blocks.js), in the house rules of the texture set (textures.js): one base colour per tile, OKLab ramps, tiles wrap at 16 px.
 * No bright specks: the glow is in lines and in bands, never in single texels. `orchardTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds them to its own list.
 */
import {N, BANDS_BARK, grain, tones, ri} from "../../textures/core.js";

/** Charred bark: contrast of the grain, cracks per tile and their length range (texels), and the glow colour of a crack with its two tone steps. */
const CHAR_STD = 6, CRACKS = 5, CRACK_LENGTH = [4, 8], CRACK_GLOW = [255, 112, 36], CRACK_TONES = [-0.1, 0.25];
/** Charred end grain: the rings' period (texels) and the share of the middle that glows. */
const RING_PERIOD = 4, CORE_SHARE = 0.18;
/** Flame: tone steps from the tip to the base, how tall the tongues are (texels, least and spread), and the tongue wave (radians per texel). */
const FLAME_TONES = [-0.55, -0.1, 0.3, 0.7], FLAME_HEIGHT = [4, 9], TONGUE_WAVE = 1.1;
/** Fruit: stem (x, y, width, length in texels), the fruit's middle row and radii (texels across, down), and its tone steps from the rind to the lit middle. */
const STEM = [7, 0, 2, 4], FRUIT = {row: 9, rx: 4.4, ry: 5}, FRUIT_TONES = [-0.55, -0.15, 0.3, 0.65];
/** Bud: its middle row and radii (texels), and the tone steps. The stem colour of fruit and bud. */
const BUD = {row: 9, rx: 2.6, ry: 4}, BUD_TONES = [-0.5, -0.1, 0.25], STEM_COLOUR = [58, 40, 30];

/**
 * Command. Charred bark: dark vertical grain with a few short cracks that glow orange from inside.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c - bark colour @param {() => number} r
 */
function charredLogSide(t, c, r) {
  grain(t, r, c, {bands: BANDS_BARK, std: CHAR_STD, dir: 1});
  const glow = tones(CRACK_GLOW, CRACK_TONES);
  for (let s = 0; s < CRACKS; s++) {
    const x = ri(r, N), y = ri(r, N), length = CRACK_LENGTH[0] + ri(r, CRACK_LENGTH[1] - CRACK_LENGTH[0] + 1);
    for (let k = 0; k < length; k++) t.set(x + (k % 3 === 2 ? 1 : 0), y + k, glow[k < length / 2 ? 0 : 1]);
  }
}

/**
 * Command. Charred end grain: dark rings round a glowing middle.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function charredLogTop(t, c) {
  const ring = tones(c, [-0.2, 0.1]), glow = tones(CRACK_GLOW, CRACK_TONES);
  t.each((x, y) => {
    const d = Math.hypot(x + 0.5 - N / 2, y + 0.5 - N / 2);
    return d < N / 2 * CORE_SHARE ? glow[1] : ring[Math.floor(d / RING_PERIOD) % 2];
  });
}

/**
 * Command. Flame (a cutout): tongues of fire rising from the bottom of the tile, hot yellow at the base and red at the tips.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c - the orange of the body @param {() => number} r
 */
function emberFlame(t, c) {
  const tn = tones(c, FLAME_TONES);
  t.each((x, y) => {
    const centre = 1 - ((x + 0.5 - N / 2) / (N / 2)) ** 2, wave = 0.5 + 0.5 * Math.sin(x * TONGUE_WAVE + 1);
    const tall = Math.round(FLAME_HEIGHT[0] + FLAME_HEIGHT[1] * centre * wave), up = N - 1 - y;
    if (up >= tall) return null;
    const share = up / tall;
    return [...tn[share > 0.8 ? 0 : share > 0.5 ? 1 : share > 0.2 ? 2 : 3], 255];
  });
}

/**
 * Command. A fruit or a bud hanging by a short stem: an oval in four (three) tone steps, lit from its upper left, one texel of dark stem above.
 *
 * @param {{row: number, rx: number, ry: number}} shape @param {number[]} toneSteps @returns {Function} painter
 */
const hanging = (shape, toneSteps) => (t, c) => {
  const tn = tones(c, toneSteps), [sx, sy, sw, sh] = STEM, top = Math.floor(shape.row - shape.ry);
  for (let y = sy; y < Math.max(sy + sh, top); y++) for (let x = sx; x < sx + sw; x++) t.set(x, y, STEM_COLOUR);
  t.each((x, y) => {
    const d = Math.hypot((x + 0.5 - N / 2) / shape.rx, (y + 0.5 - shape.row) / shape.ry);
    return d > 1 ? null : [...tn[Math.min(tn.length - 1, Math.floor((1 - d) * tn.length + (x < N / 2 - 1 && y < shape.row ? 0.7 : 0)))], 255];
  });
};

/** The tile names of the orchard blocks that are cutouts (textures.js adds them to its CUTOUT set). */
export const ORCHARD_CUTOUT = ["ember_flame", "ember_bud", "ember_fruit"];

/** Query. Tile name to painter for every tile of the Ember Orchard blocks. */
export const orchardTileRecipes = () => ({
  charred_log_side: charredLogSide, charred_log_top: charredLogTop, ember_flame: emberFlame,
  ember_fruit: hanging(FRUIT, FRUIT_TONES), ember_bud: hanging(BUD, BUD_TONES),
});

/**
 * Tile painters of the Rib Halls blocks (rib_blocks.js), in the house rules of the texture set (textures.js): one base colour per tile, OKLab ramps, tiles wrap at 16 px.
 * No bright specks: the glow is in lines, never in single texels. `ribTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds them to its own list.
 */
import {N, BANDS_FINE, grain, tones, ri} from "../../textures/core.js";

/** Sinew: contrast of the fibre grain, how many darker strands run through a tile and their tone. */
const SINEW_STD = 7, STRANDS = 3, STRAND_TONE = -0.3;
/** Heart tissue: contrast of the muscle grain, veins per tile, the steps of a vein's wander (texels), and the glow colour of a vein with its two tone steps. */
const HEART_STD = 5, VEINS = 3, VEIN_WANDER = 3, VEIN_GLOW = [255, 70, 52], VEIN_TONES = [-0.15, 0.3];

/**
 * Command. Sinew: long fibres running up the tile with a few darker strands.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function sinew(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: SINEW_STD, dir: 1});
  const dark = tones(c, [STRAND_TONE])[0];
  for (let s = 0; s < STRANDS; s++) { const x = ri(r, N); for (let y = 0; y < N; y++) t.set(x + (y % VEIN_WANDER === 2 ? 1 : 0), y, dark); }
}

/**
 * Command. Heart tissue: dark red muscle crossed by veins that glow.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function heartTissue(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: HEART_STD, dir: 1});
  const glow = tones(VEIN_GLOW, VEIN_TONES);
  for (let v = 0; v < VEINS; v++) {
    let x = ri(r, N);
    for (let y = 0; y < N; y++) { t.set(x, y, glow[y % 4 < 2 ? 0 : 1]); if (r() < 0.35) x += r() < 0.5 ? -1 : 1; }
  }
}

/** Query. Tile name to painter for every tile of the Rib Halls blocks. */
export const ribTileRecipes = () => ({sinew, heart_tissue: heartTissue});

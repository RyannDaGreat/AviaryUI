/**
 * Tile painters of the lava blocks (deep/biomes/lava_blocks.js), in the house rules of the texture set (textures.js): one base colour per tile, OKLab ramps, tiles wrap at 16 px.
 * `lavaTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds them to its own list.
 */
import {N, BANDS_ROCK, cells, grain, tones, ri} from "../../textures/core.js";

/** The colours of glowing cracks, from the cool edge to the hot core (rgb). */
const GLOW = [[150, 44, 18], [226, 86, 24], [255, 150, 48], [255, 214, 120]];
/** Crust: plates per tile side, the grain contrast, and how thin (in texels, d2 - d1) a seam is at its hottest and at its dim rim. */
const PLATES = 3, CRUST_STD = 7, SEAM_HOT = 0.55, SEAM_DIM = 1.15;
/** Vent top: the slit's half length and half width (texels), and the sparks round it. */
const SLIT = {half: 5.2, width: 1.7}, SPARKS = 6;
/** Vent side: cracks per tile, their length range (texels) and how far down from the top they may start. */
const SIDE_CRACKS = 4, CRACK_LENGTH = [3, 7];

/**
 * Command. Lava crust: plates of dark cooled rock, each with a rim of glow where it meets the next, hottest where the seam is thinnest.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c - the plate colour @param {() => number} r
 */
function lavaCrust(t, c, r) {
  grain(t, r, c, {bands: BANDS_ROCK, std: CRUST_STD});
  const cl = cells(r, PLATES);
  t.each((x, y) => {
    const edge = cl.d2[y * N + x] - cl.d1[y * N + x];
    if (edge >= SEAM_DIM) return null;
    return edge < SEAM_HOT ? GLOW[2 + (r() < 0.3 ? 1 : 0)] : GLOW[edge < (SEAM_HOT + SEAM_DIM) / 2 ? 1 : 0];
  });
}

/**
 * Command. The top of an ember vent: black cinder round a glowing slit, with a few sparks thrown out of it.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function emberVentTop(t, c, r) {
  grain(t, r, c, {bands: BANDS_ROCK, std: CRUST_STD});
  t.each((x, y) => {
    const dx = Math.abs(x + 0.5 - N / 2) / SLIT.half, dy = Math.abs(y + 0.5 - N / 2) / SLIT.width, d = Math.hypot(dx, dy);
    return d > 1.5 ? null : d > 1.15 ? tones(c, [-0.9])[0] : GLOW[Math.min(3, Math.floor((1.15 - d) * 4))];
  });
  for (let i = 0; i < SPARKS; i++) t.set(ri(r, N), ri(r, N), GLOW[2]);
}

/**
 * Command. The side of an ember vent: black cinder with short glowing cracks running down from the top edge.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function emberVentSide(t, c, r) {
  grain(t, r, c, {bands: BANDS_ROCK, std: CRUST_STD});
  for (let s = 0; s < SIDE_CRACKS; s++) {
    const x = ri(r, N), length = CRACK_LENGTH[0] + ri(r, CRACK_LENGTH[1] - CRACK_LENGTH[0] + 1);
    for (let k = 0; k < length; k++) t.set(x + (k % 3 === 2 ? 1 : 0), k, GLOW[k < length / 2 ? 2 : 1]);
  }
}

/** Query. Tile name to painter for every tile of the lava blocks. */
export const lavaTileRecipes = () => ({lava_crust: lavaCrust, ember_vent_top: emberVentTop, ember_vent_side: emberVentSide});

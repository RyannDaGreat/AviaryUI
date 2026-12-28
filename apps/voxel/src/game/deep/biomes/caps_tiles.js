/**
 * Tile painter of the Hanging Caps block (deep/biomes/caps_blocks.js), in the house rules of the texture set (textures.js): one base colour per tile, OKLab ramps, tiles wrap at 16 px.
 * `capsTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds them to its own list. No white texel: the owner dislikes speckle.
 */
import {N, tones} from "../../textures/core.js";

/** The strand's braid: shade steps from the dark gap to the lit fibre, and the pattern of one braid period (indices into the steps) over PERIOD texels along the diagonal. */
const BRAID_STEPS = [-0.7, -0.4, -0.1, 0.2, 0.45, 0.65], BRAID = [5, 4, 2, 1, 0, 1, 2, 3], PERIOD = BRAID.length;

/**
 * Command. Glow strand: a braid of glowing fibre, twisting up the tile (it wraps at the top and bottom).
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c - base colour @param {() => number} r
 */
function glowStrand(t, c, r) {
  const sh = tones(c, BRAID_STEPS);
  t.each((x, y) => sh[BRAID[(x + 2 * y) % PERIOD]]);
}

/** Query. Tile name to painter for the Hanging Caps blocks. */
export const capsTileRecipes = () => ({glow_strand: glowStrand});

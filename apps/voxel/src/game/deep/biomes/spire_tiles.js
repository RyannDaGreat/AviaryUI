/**
 * Tile painter of the Spire Vent (spire_blocks.js), in the house rules of the texture set (textures.js): one base colour, OKLab ramps, tiles wrap at 16 px.
 * No bright specks: the glow is in slits. `spireTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds it to its own list.
 */
import {N, tones} from "../../textures/core.js";

/** Grate: the rows (texel y) of its slits, the columns they span, and the tone steps of the iron (frame, plate, lit edge) and the glow colour of a slit with its two steps. */
const SLIT_ROWS = [3, 7, 11], SLIT_FROM = 2, SLIT_TO = 13, IRON_TONES = [-0.5, -0.1, 0.2], GLOW = [255, 138, 58], GLOW_TONES = [-0.2, 0.25];

/**
 * Command. Spire vent: a dark iron plate with a frame and three wide slits that glow orange.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c - the iron @param {() => number} r
 */
function spireVent(t, c) {
  const iron = tones(c, IRON_TONES), glow = tones(GLOW, GLOW_TONES);
  t.each((x, y) => {
    if (x === 0 || y === 0 || x === N - 1 || y === N - 1) return iron[0];
    if (SLIT_ROWS.includes(y) && x >= SLIT_FROM && x <= SLIT_TO) return glow[0];
    if (SLIT_ROWS.includes(y - 1) && x >= SLIT_FROM && x <= SLIT_TO) return glow[1];
    return (x + y) % 8 === 0 ? iron[2] : iron[1];
  });
}

/** Query. Tile name to painter for every tile of the Ember Spires blocks. */
export const spireTileRecipes = () => ({spire_vent: spireVent});

/**
 * Tile painters of the Crystal Garden blocks (garden_blocks.js), in the house rules of the texture set (textures.js): one base colour per tile, OKLab ramps, tiles wrap at 16 px.
 * Both are matt and have no speck (owner msg 295). `gardenTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds them to its own list.
 */
import {N, cells, tones, surface, OCT_SOFT} from "../../textures/core.js";

/** Loam: how strongly the soil's tones vary, the clods per tile side, and the radius (texels) of a dark clod. */
const LOAM = {amp: 0.5, clods: 3, clodRadius: 1.4};
/** Path: pebbles per tile side, the tone steps from the dark joint between two pebbles to the lit crown of one, and how steeply a pebble rises from its joint. */
const PEBBLES = 4, PEBBLE_D = [-0.6, -0.3, 0, 0.2], PEBBLE_GAIN = 1.4;

/**
 * Command. Garden loam: soft noise in three dark browns with a few darker clods.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function loam(t, c, r) {
  surface(t, r, c, {oct: OCT_SOFT, amp: LOAM.amp});
  const clods = cells(r, LOAM.clods), [dark] = tones(c, [-0.7]);
  t.each((x, y) => clods.d1[y * N + x] < LOAM.clodRadius ? dark : null);
  t.materialAll(0, 0);
}

/**
 * Command. Garden path: round pebbles, dark in the joints between them and lit at the crown.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r
 */
function path(t, c, r) {
  const cl = cells(r, PEBBLES), sh = tones(c, PEBBLE_D);
  t.each((x, y) => sh[Math.min(sh.length - 1, Math.floor((cl.d2[y * N + x] - cl.d1[y * N + x]) * PEBBLE_GAIN))]);
  t.materialAll(0, 0);
}

/** Query. Tile name to painter for the blocks of the Crystal Garden. */
export const gardenTileRecipes = () => ({garden_loam: loam, garden_path: path});

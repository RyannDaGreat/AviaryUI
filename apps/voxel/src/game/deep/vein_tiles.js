/**
 * Tile painters of the Vein Terraces blocks (deep/biomes/vein_blocks.js), in the house rules of the texture set (textures.js): one base colour per tile, tiles wrap at 16 px.
 * `veinTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds them to its own list.
 */
import {ore} from "../textures/gems.js";
import {N, BANDS_FINE, grain, tones, ri} from "../textures/core.js";

/** Metal flecks of the ores (texels that glint: metal share, smoothness; textures/gems.js ore) and the blob count and size of a rich ore (gold and silver gleam, so more and bigger than iron). */
const METAL_FLECK = [1, 0.7], RICH_BLOBS = 6, RICH_SIZE = 1.9, RICH_HALO = 0.2;
/** Gold block: contrast of the grain, the number of bright streaks and their length (texels), and the metal and smoothness of its texels (it mirrors the lamps). No rim: the giant nugget is a smooth lump. */
const GOLD_STD = 4, GOLD_STREAKS = 4, GOLD_STREAK_LENGTH = [4, 8], GOLD_METAL = [1, 0.85];
/** Tone step of a gold block's bright streak. */
const GOLD_STREAK_TONE = 0.65;

/**
 * Command. Gold block: smooth gold with a few bright diagonal streaks, so it gleams in lamplight.
 *
 * @param {import("../textures/core.js").Pixmap} t @param {number[]} c - gold @param {() => number} r
 */
function goldBlock(t, c, r) {
  grain(t, r, c, {bands: BANDS_FINE, std: GOLD_STD, dir: 1});
  const [streak] = tones(c, [GOLD_STREAK_TONE]);
  for (let s = 0; s < GOLD_STREAKS; s++) {
    const x = ri(r, N), y = ri(r, N), length = GOLD_STREAK_LENGTH[0] + ri(r, GOLD_STREAK_LENGTH[1] - GOLD_STREAK_LENGTH[0] + 1);
    for (let k = 0; k < length; k++) t.set(x + k, y + k, streak);
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) t.material(x, y, GOLD_METAL[0], GOLD_METAL[1]);
}

/** Query. Tile name to painter for the Vein Terraces blocks. */
export const veinTileRecipes = () => ({
  gold_ore: (t, c, r) => ore(t, c, r, {blobs: RICH_BLOBS, size: RICH_SIZE, halo: RICH_HALO, flecks: METAL_FLECK}),
  silver_ore: (t, c, r) => ore(t, c, r, {blobs: RICH_BLOBS, size: RICH_SIZE, halo: RICH_HALO, flecks: METAL_FLECK}),
  gold_block: goldBlock,
});

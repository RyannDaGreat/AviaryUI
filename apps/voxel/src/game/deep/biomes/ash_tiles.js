/**
 * Tile painters of the Ash Plains blocks (deep/biomes/ash_blocks.js), in the house rules of the texture set (textures.js): one base colour per tile, OKLab ramps, tiles wrap at 16 px.
 * No bright specks: the owner dislikes white speckle. `ashTileRecipes()` returns tile name -> painter (tile, colour, rng); deep/tiles.js adds them to its own list.
 */
import {N, BANDS_BARK, BANDS_ROCK, STD_BARK, grain, tones, ri} from "../../textures/core.js";

/** Stone bark: how strongly the grooves run up the trunk (grain `dir`, 1 is vertical). */
const BARK_DIR = 0.8;
/** Log end: how many rings fit in the tile (a ring is one tone step darker), and the roughness of the ring edges in texels. */
const RINGS = 3, RING_WOBBLE = 0.9;
/** Rust: grain contrast, streaks per tile and their length range (texels), and the rivet inset from the corner (texels). */
const RUST_STD = 9, STREAKS = 5, STREAK_LENGTH = [4, 11], RIVET_INSET = 2;

/** Command. The side of a petrified log: grey stone with deep bark grooves running up. @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r */
function logSide(t, c, r) {
  grain(t, r, c, {bands: BANDS_BARK, std: STD_BARK, dir: BARK_DIR});
}

/** Command. The end of a petrified log: rings round a dark heart. @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r */
function logTop(t, c, r) {
  grain(t, r, c, {bands: BANDS_ROCK, std: 4});
  const [dark, , light] = tones(c, [-0.5, 0, 0.35]);
  t.each((x, y) => {
    const d = Math.hypot(x + 0.5 - N / 2, y + 0.5 - N / 2) + (r() - 0.5) * RING_WOBBLE;
    if (d < 1.6) return dark;
    const ring = (d / (N / 2)) * RINGS * 2;
    return Math.abs(ring - Math.round(ring)) < 0.12 ? (Math.round(ring) % 2 ? dark : light) : null;
  });
}

/** Command. Rusted plate: mottled orange-brown iron with dark streaks running down from the rivets, and a rivet in each corner. @param {import("../../textures/core.js").Pixmap} t @param {number[]} c @param {() => number} r */
function rustedPlate(t, c, r) {
  grain(t, r, c, {bands: BANDS_ROCK, std: RUST_STD});
  const [deep, , worn] = tones(c, [-0.8, 0, 0.45]);
  for (let s = 0; s < STREAKS; s++) {
    const x = ri(r, N), y0 = ri(r, N), length = STREAK_LENGTH[0] + ri(r, STREAK_LENGTH[1] - STREAK_LENGTH[0] + 1);
    for (let k = 0; k < length; k++) t.set(x, (y0 + k) % N, deep);
  }
  for (const [x, y] of [[RIVET_INSET, RIVET_INSET], [N - 1 - RIVET_INSET, RIVET_INSET], [RIVET_INSET, N - 1 - RIVET_INSET], [N - 1 - RIVET_INSET, N - 1 - RIVET_INSET]]) { t.set(x, y, worn); t.set(x + 1, y + 1, deep); }
}

/** Query. Tile name to painter for every tile of the Ash Plains blocks. Each painter is (tile, colour, rng) as the other recipe files have them. */
export const ashTileRecipes = () => ({petrified_log_side: logSide, petrified_log_top: logTop, rusted_plate: rustedPlate});

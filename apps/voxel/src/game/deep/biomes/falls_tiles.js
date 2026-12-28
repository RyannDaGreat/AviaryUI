/**
 * Tile painters of the rainbow bands (deep/biomes/falls_blocks.js), in the house rules of the texture set (textures.js): one base colour per tile. A band is a soft coloured
 * column, clearer at the edges, with a few vertical streaks, like the light shaft but stronger so that it shows against the mist.
 */
import {N} from "../../textures/core.js";
import {RAINBOW_HUES} from "./falls_blocks.js";

/** The alpha of a band's edge and of its middle (0..255), the pixels a streak is across, and the number of alpha steps (a blend tile keeps at most 3 alpha values: tests/transparency.mjs MAX_BLEND_ALPHAS). */
const BAND_ALPHA = [60, 150], BAND_STREAK = 1.9, BAND_STEPS = 3;

/**
 * Command. One rainbow band: a coloured column, clearer at the edges, with a few vertical streaks.
 *
 * @param {import("../../textures/core.js").Pixmap} t @param {number[]} c - base colour
 */
function bandTile(t, c) {
  t.each(x => {
    const centre = 1 - Math.abs(x - (N - 1) / 2) / (N / 2), streak = (Math.sin(x * BAND_STREAK) + 1) / 2;
    const step = Math.min(BAND_STEPS - 1, Math.floor(centre * (0.6 + 0.4 * streak) * BAND_STEPS));
    return [...c, Math.round(BAND_ALPHA[0] + (BAND_ALPHA[1] - BAND_ALPHA[0]) * step / (BAND_STEPS - 1))];
  });
}

/** Tile names of the six bands (textures.js adds them to its BLEND set). */
export const FALLS_BLEND = RAINBOW_HUES.map(([hue]) => `rainbow_${hue}`);

/** Query. Tile name to painter for the rainbow bands. @returns {Record<string, Function>} */
export const fallsTileRecipes = () => Object.fromEntries(FALLS_BLEND.map(name => [name, bandTile]));

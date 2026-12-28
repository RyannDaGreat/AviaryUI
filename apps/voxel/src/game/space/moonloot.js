/**
 * Loot table of the Moon's sample capsule (blocks.js: the hatch has `loot: "moon_sample"`), in the format of loot.js (`{rows, least, spread, chance}`;
 * a row is [item key, min, max, weight]). A capsule holds a few things the Moon gives, and now and then one rare find. Plain data (loot.js imports it).
 */

/** What the Moon gives: glass from the crater floors, ice from the dark, dust in a jar, a lens fragment. */
const SAMPLES = [["moon_glass", 2, 5, 4], ["lunar_ice", 1, 3, 3], ["regolith", 4, 10, 3], ["lens_fragment", 1, 2, 2], ["glow_dust", 2, 5, 2]];
/** One rare find, half of the capsules: a stone that fell from somewhere else, a lens, a coil. */
const RARE_SAMPLES = [["sunstone", 1, 2, 2], ["frostgem", 1, 2, 2], ["lens", 1, 1, 1.5]];

export const MOON_TABLES = {moon_sample: [{rows: SAMPLES, least: 2, spread: 2}, {rows: RARE_SAMPLES, least: 1, spread: 1, chance: 0.5}]};

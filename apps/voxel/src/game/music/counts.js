/**
 * Biome counting without any game imports (so it can be tested in node): the block groups, the thresholds that turn sample counts into
 * flags, and the band (hysteresis) helper. `scene.js` reads the world and feeds the counts in.
 */

/** Group names, in bit order. */
export const GROUPS = ["snow", "sand", "mud", "shroom", "crystal", "leaf", "water", "lava", "castle", "glassCity", "town", "grass", "coast", "rock"];

/**
 * Thresholds [enter, leave] in samples for the groups that become a flag. A flag turns on at `enter` samples and off again below `leave`
 * (a sample stands for 8 blocks, so snow needs about 3200 blocks of snow in the box).
 *
 * Set from counts measured in the game (agents/.scratchpad/voxel2/music/counts_table.mjs, 14 demo worlds): the box reaches 12 blocks below
 * the player, so ordinary ground always holds some sand (up to 280), mud (66), mushrooms (278), leaves (780) and crystals (56), while a real
 * mushroom hollow had 1570 mushroom samples and a blizzard 811 snow samples. Each enter value sits above what plain ground showed and below
 * the places it is meant for (the Clover Flats demo has 749 leaf samples and is a meadow, so leaf starts at 900). Desert, swamp, glass city and mountain had no demo to measure: those values are estimates.
 */
export const THRESHOLDS = {
  snow: [400, 250], sand: [800, 500], mud: [250, 150], shroom: [600, 350], crystal: [25, 12], leaf: [900, 600], lava: [60, 30], castle: [150, 90],
  glassCity: [40, 25], town: [40, 25], rock: [1500, 1000],
};
/** The sea: water samples, and water or coast samples together, for the ocean flag. */
export const SEA = {water: [260, 180], coast: 6};

/**
 * Pure function. A flag with a band: on at `enter`, off below `leave`, otherwise it keeps its last state.
 *
 * @example latch(false, 100, [90, 60]) // true
 * @example latch(true, 70, [90, 60]) // true
 * @example latch(true, 50, [90, 60]) // false
 * @example latch(false, 70, [90, 60]) // false
 */
export function latch(was, count, [enter, leave]) {
  return was ? count >= leave : count >= enter;
}

/**
 * Pure function. The biome flags from sample counts, with the previous flags for the bands.
 *
 * @param {Record<string, number>} counts - samples per group (names in `GROUPS`)
 * @param {Record<string, boolean>} was - the previous flags
 * @returns {Record<string, boolean>} flags: the THRESHOLDS groups plus `sea`
 * @example biomeFlags({snow: 100}, {}).snow // true
 * @example biomeFlags({water: 300}, {}).sea // true
 */
export function biomeFlags(counts, was) {
  const is = {};
  for (const [name, band] of Object.entries(THRESHOLDS)) is[name] = latch(!!was[name], counts[name] ?? 0, band);
  is.sea = latch(!!was.sea, counts.water ?? 0, SEA.water) || ((counts.water ?? 0) > SEA.water[1] / 3 && (counts.coast ?? 0) >= SEA.coast);
  return is;
}


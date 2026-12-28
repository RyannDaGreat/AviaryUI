/**
 * Heights relative to the place, not to the world (living-world plan D0.4). The world grew far taller than the old 128 blocks, so an absolute
 * height says little: land at y 84 is an ordinary hill (7.8% of land within 3 km of the sample spawn stands there, measured with
 * agents/.scratchpad/voxel_alive/bench/land_heights.mjs), and a cave can open at any height inside a mountain. Music and ambience read these.
 */

/** Sky light (0..15) at or under which a spot counts as shut in: a cave, a mine, a deep hall. */
export const CAVE_SKY_LIGHT = 4;
/** A shut-in spot counts as underground only this many blocks or more under the natural ground (a dark room in a house on the surface does not). */
export const CAVE_COVER = 3;
/** Feet this many blocks or more over the natural ground: up in the sky (a sky island, an airship, flying; a hill top is not). */
export const SKY_ABOVE = 20;

/**
 * Query. The natural ground height at a column: the generator's surface (no trees, buildings or sky islands) where the world's terrain
 * has one; an Age's terrain has none, so there it is the top block of the loaded column.
 * @param {{terrain: {surfaceY?: Function}, topY: Function}} world
 * @param {number} x @param {number} z - block column
 * @returns {number}
 */
export const landY = (world, x, z) => (world.terrain?.surfaceY ? world.terrain.surfaceY(Math.floor(x), Math.floor(z)) : world.topY(Math.floor(x), Math.floor(z)));

/**
 * Pure function. Whether a spot is underground: shut in from the sky and well under the natural ground.
 *
 * @param {number} sky - sky light at the spot (0..15)
 * @param {number} y - height of the spot
 * @param {number} land - natural ground height of the column (landY)
 * @returns {boolean}
 *
 * @example isUnderground(0, 90, 140) // true (a dark cave high inside a mountain)
 * @example isUnderground(2, 61, 60) // false (a dark room on the surface)
 * @example isUnderground(15, 20, 60) // false (a deep pit open to the sky)
 */
export const isUnderground = (sky, y, land) => sky <= CAVE_SKY_LIGHT && y < land - CAVE_COVER;

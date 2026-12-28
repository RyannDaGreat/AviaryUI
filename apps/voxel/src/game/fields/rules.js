/**
 * Fields: the numbers and rules of growing and harvesting crops, pure (no game state). sim.js asks `soilKeyFor` when it queues a crop's next stage and
 * `lightAllows` when the stage is due; the farmers (fields/work.js) ask `harvestOf`.
 *
 * Water and light follow the rules every farming game settled on (Minecraft's farmland: hydrated by water within 4 blocks on its own layer or the layer
 * above; crops stop growing under light level 9). Season speed already lives in seasons.js (`cropSpeed`), rain in `sim.growSpeed`.
 */

/** Soil counts as wet (grows twice as fast) when a water cell lies within this many blocks sideways: the reach of a ditch. */
export const IRRIGATION_REACH = 4;
/** Water below the soil does not wet it; water on the soil's own layer or one above does (a ditch beside the rows, or a pond edge). */
export const IRRIGATION_LAYERS = [0, 1];
/** A crop grows only where the light is at least this (0..15). Under a roof or in a cave without a lamp it waits. A stage that cannot grow looks again after LIGHT_RETRY seconds. */
export const CROP_MIN_LIGHT = 9;
export const LIGHT_RETRY = 20;
/** The farmer's share of seed: every harvest sets aside exactly the seed for one replanting (farmers have always saved seed corn). */
export const SEED_SAVED = 1;

/**
 * Pure function. Whether a water cell lies within reach of a soil cell.
 *
 * @param {(x: number, y: number, z: number) => boolean} waterAt - whether the cell holds water
 * @param {number} x @param {number} y @param {number} z - the soil block
 * @returns {boolean}
 *
 * @example irrigated((x, y, z) => x === 4 && y === 0, 0, 0, 0) // true (a ditch four blocks east, same layer)
 * @example irrigated((x, y, z) => x === 5 && y === 0, 0, 0, 0) // false (five blocks is too far)
 * @example irrigated((x, y, z) => y === -1, 0, 0, 0) // false (water under the soil does not reach it)
 */
export function irrigated(waterAt, x, y, z) {
  for (const dy of IRRIGATION_LAYERS) for (let dx = -IRRIGATION_REACH; dx <= IRRIGATION_REACH; dx++) for (let dz = -IRRIGATION_REACH; dz <= IRRIGATION_REACH; dz++) {
    if (waterAt(x + dx, y + dy, z + dz)) return true;
  }
  return false;
}

/**
 * Pure function. The key of the soil a crop grows in as far as growth speed goes: "tilled_wet" when it was watered or a ditch reaches it, else the
 * soil's own key (larder/rules.js `ripenDelay` halves the time on "tilled_wet").
 *
 * @param {string|null} belowKey - key of the block under the crop
 * @param {boolean} reached - whether water is within reach (from `irrigated`)
 *
 * @example soilKeyFor("tilled", true) // "tilled_wet"
 * @example soilKeyFor("tilled", false) // "tilled"
 * @example soilKeyFor("dirt", true) // "dirt" (only crop soil is wetted)
 * @example soilKeyFor(null, true) // null
 */
export const soilKeyFor = (belowKey, reached) => reached && belowKey === "tilled" ? "tilled_wet" : belowKey;

/**
 * Pure function. Whether a crop's stage may grow at a light reading: the brighter of sky light and block light (0..15) must reach CROP_MIN_LIGHT.
 *
 * @example lightAllows({sky: 15, block: 0}) // true
 * @example lightAllows({sky: 0, block: 14}) // true (a lamp over the plants)
 * @example lightAllows({sky: 4, block: 6}) // false (a cellar)
 */
export const lightAllows = l => Math.max(l.sky, l.block) >= CROP_MIN_LIGHT;

/**
 * Pure function. What one harvest of a ripe crop block gives: how many of the crop's item, picked by a roll, and the replanting that is paid for.
 * Roots (carrot, potato) pay the replanting with one of the roots; wheat pays it with the seed the farmer saved.
 *
 * @param {{drop: string, dropMin?: number, dropMax?: number}} def - the ripe block's definition
 * @param {number} roll - 0 up to (not including) 1
 * @returns {{item: string, n: number}} `n` is what goes to the stock after the replanting
 *
 * @example harvestOf({drop: "wheat", dropMin: 1, dropMax: 2}, 0.9) // {item: "wheat", n: 2}
 * @example harvestOf({drop: "wheat", dropMin: 1, dropMax: 2}, 0) // {item: "wheat", n: 1}
 * @example harvestOf({drop: "carrot", dropMin: 1, dropMax: 3}, 0) // {item: "carrot", n: 0} (the one root went back in the ground)
 * @example harvestOf({drop: "carrot", dropMin: 1, dropMax: 3}, 0.99) // {item: "carrot", n: 2}
 */
export function harvestOf(def, roll) {
  const lo = def.dropMin ?? 1, hi = def.dropMax ?? lo, picked = lo + Math.floor(roll * (hi - lo + 1));
  return {item: def.drop, n: ROOTS.has(def.drop) ? picked - SEED_SAVED : picked};
}
/** Crops whose seed is the crop itself. */
const ROOTS = new Set(["carrot", "potato"]);

/**
 * Pure function. The block key a harvested crop is replanted as: the sprout stage of the same crop, or null for a crop with no stages (it is not replanted).
 *
 * @example sproutKeyOf("crop_wheat") // "crop_wheat_sprout"
 * @example sproutKeyOf("crop_carrot") // "crop_carrot_sprout"
 * @example sproutKeyOf("crop_cabbage") // null
 */
export const sproutKeyOf = ripeKey => STAGED.has(ripeKey) ? `${ripeKey}_sprout` : null;
const STAGED = new Set(["crop_wheat", "crop_carrot", "crop_potato"]);

/**
 * Pure function. The strips of a field: split `width` blocks into strips of the given widths with a one block path between neighbours, until the
 * width is used. Returns [start, width] per strip, from the west edge (0). A widths list shorter than needed repeats.
 *
 * @param {number} width - blocks across
 * @param {number[]} widths - strip widths in order, repeated
 * @returns {Array<[number, number]>}
 *
 * @example stripsOf(14, [4, 3]) // [[0, 4], [5, 3], [9, 4]]
 * @example stripsOf(5, [4]) // [[0, 4]]
 * @example stripsOf(3, [4]) // [[0, 3]] (the last strip takes what is left)
 */
export function stripsOf(width, widths) {
  const out = [];
  for (let u = 0, i = 0; u < width; i++) {
    const w = Math.min(widths[i % widths.length], width - u);
    out.push([u, w]);
    u += w + 1;
  }
  return out;
}

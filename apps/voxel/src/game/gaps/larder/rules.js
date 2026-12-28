/**
 * The larder (farm and food), the numbers and rules, pure (no game state): how crops ripen and how water speeds them, which soil takes a seed,
 * the Watering Can's patch, cake slices and the Gilded Apple. The runtime (larder/runtime.js) applies them in the game; sim.js asks `ripenDelay`
 * when it queues a crop's next stage.
 */

/** Seconds a crop stage takes: [least, spread] (a roll adds up to `spread`). Three stages (sprout, young, ripe) is about 90 s on dry soil. */
export const CROP_STAGE_SECONDS = [30, 30];
/** Wet soil makes a stage take this share of the time (half: the crop grows twice as fast). */
export const WET_SPEED = 0.5;
/** Seconds wet soil stays wet: [least, spread]. Longer than the two stages a crop needs on wet soil (30 to 60 s), so one watering carries a planting to ripe. */
export const SOIL_DRY_SECONDS = [90, 30];
/** Half the side of the patch one watering wets (1 is 3 x 3 blocks). */
export const WATER_RADIUS = 1;
/** Slices in a whole cake, and the hunger points (20 = full bar) one slice gives. */
export const CAKE_SLICES = 7, SLICE_HUNGER = 2;
/** The Gilded Apple: hunger points, health points and saturation it gives (a rare food: more saturation than its size rule would give). */
export const GILDED = {hunger: 6, heal: 8, saturation: 10};
/** Block keys of soil a crop grows in, dry and wet. */
export const SOIL_KEYS = ["tilled", "tilled_wet"];

/**
 * Pure function. Seconds until a crop (or a patch of wet soil) reaches its next stage.
 *
 * @param {{ripenIn: number[]}} def - block definition: `ripenIn` is [least, spread] seconds
 * @param {string|null} belowKey - key of the block under it (null when unknown, as after loading a save)
 * @param {number} roll - a random number, 0 to 1
 * @returns {number} seconds (before weather: sim.js divides by the rain's growth speed)
 *
 * @example ripenDelay({ripenIn: [30, 30]}, "tilled", 0) // 30
 * @example ripenDelay({ripenIn: [30, 30]}, "tilled", 1) // 60
 * @example ripenDelay({ripenIn: [30, 30]}, "tilled_wet", 1) // 30
 * @example ripenDelay({ripenIn: [30, 30]}, null, 0) // 30
 */
export const ripenDelay = (def, belowKey, roll) => (def.ripenIn[0] + def.ripenIn[1] * roll) * (belowKey === "tilled_wet" ? WET_SPEED : 1);

/**
 * Pure function. Whether a block is a crop, a seedling or a sapling that Fertilizer can bring on a stage.
 *
 * @param {{key: string, ripens?: string, grows?: string}} def - block definition
 * @returns {boolean}
 *
 * @example isGrowing({key: "crop_carrot_sprout", ripens: "crop_carrot_young"}) // true
 * @example isGrowing({key: "sprout_a"}) // true
 * @example isGrowing({key: "oak_sapling", grows: "oak"}) // true
 * @example isGrowing({key: "crop_wheat"}) // false (ripe)
 */
export const isGrowing = def => Boolean(def.ripens || def.grows || def.key === "sprout_a" || def.key === "sprout_b");

/**
 * Pure function. Whether a seed or root can go in the cell above a block: crop soil below, and room above.
 *
 * @example canPlantOn("tilled", true) // true
 * @example canPlantOn("tilled_wet", true) // true
 * @example canPlantOn("dirt", true) // false
 * @example canPlantOn("tilled", false) // false
 */
export const canPlantOn = (belowKey, roomAbove) => roomAbove && SOIL_KEYS.includes(belowKey);

/**
 * Pure function. Whether a cell holds something a seed may take the place of: nothing, or a small plant that is not a crop (grass, a flower), never
 * a crop, a seedling, water or a solid block.
 *
 * @param {{key: string, replaceable?: boolean, liquid?: string|null, ripens?: string, grows?: string}|null} def - the cell's block, null for air
 *
 * @example roomForSeed(null) // true
 * @example roomForSeed({key: "tallgrass", replaceable: true}) // true
 * @example roomForSeed({key: "crop_carrot_sprout", replaceable: true, ripens: "crop_carrot_young"}) // false
 * @example roomForSeed({key: "crop_wheat", replaceable: true}) // false
 * @example roomForSeed({key: "stone"}) // false
 */
export const roomForSeed = def => def === null || (Boolean(def.replaceable) && !def.liquid && !def.key.startsWith("crop_") && !isGrowing(def));

/**
 * Pure function. The cells (x and z offsets) one watering wets round the aimed one.
 *
 * @param {number} radius
 * @returns {Array<[number, number]>}
 *
 * @example wateredPatch(0) // [[0, 0]]
 * @example wateredPatch(1).length // 9
 */
export function wateredPatch(radius) {
  const span = Array.from({length: 2 * radius + 1}, (_, i) => i - radius);
  return span.flatMap(dx => span.map(dz => [dx, dz]));
}

/**
 * Pure function. The key of a cake with `left` slices (the whole cake is plain "cake").
 *
 * @example cakeKey(7) // "cake"
 * @example cakeKey(3) // "cake_3"
 */
export const cakeKey = left => left === CAKE_SLICES ? "cake" : `cake_${left}`;

/**
 * Pure function. The key of what a cake becomes after one bite, or null when that was the last slice.
 *
 * @example afterBite(7) // "cake_6"
 * @example afterBite(1) // null
 */
export const afterBite = left => left > 1 ? cakeKey(left - 1) : null;

/**
 * Pure function. The box (16ths) of a cake with `left` slices, as [x0, y0, z0, x1, y1, z1, six face tile names in +x -x +y -y +z -z order]:
 * a full cake is 14 wide, and each bite takes 2 off the west side and shows the cut face there.
 *
 * @example cakeBox(7).slice(0, 6) // [1, 0, 1, 15, 8, 15]
 * @example cakeBox(5).slice(0, 6) // [5, 0, 1, 15, 8, 15]
 * @example cakeBox(5)[6][1] // "cake_cut"
 * @example cakeBox(7)[6][1] // "cake_side"
 */
export function cakeBox(left) {
  const eaten = CAKE_SLICES - left, west = eaten > 0 ? "cake_cut" : "cake_side";
  return [1 + 2 * eaten, 0, 1, 15, 8, 15, ["cake_side", west, "cake_top", "cake_bottom", "cake_side", "cake_side"]];
}

/**
 * Pure function. Health after a heal, never above the maximum.
 *
 * @example healed(12, 8, 20) // 20
 * @example healed(5, 8, 20) // 13
 */
export const healed = (health, amount, max) => Math.min(max, health + amount);

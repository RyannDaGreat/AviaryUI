/**
 * What the biomes of the cave layers (Flooded, Crystal, Glowcap, Basalt) share (agents/plans/underground_biomes.md section 4): their placement groups,
 * a placement row, the seeded noise a plan reads, and the column positions of a plan. The Underworld biomes have uwkit.js. A leaf file: biome modules import it,
 * it imports only constants and noise (a biome must not import deep/shape.js or deep/column.js, they import the registry).
 *
 * Groups are listed in biomes/index.js GROUPS in the order batches were built, and a group's index is hashed into its placement, so a new batch adds
 * its own groups at the END and never changes an earlier one. Groups listed first win where lenses meet.
 */
import {CS} from "../../constants.js";
import {makeNoise, smoothstep} from "../../noise.js";

/** The width of a column context, in cells (a chunk column plus a ring of one block): deep/column.js SIDE; tests/deep_upper.mjs checks that the two agree. */
export const SIDE = CS + 2, AREA = SIDE * SIDE, PAD = 1;
/** The shape mask codes of deep/shape.js that biome modules need (they may not import that file; tests/deep_upper.mjs checks the values). */
export const AIR = 0, WATER = 1, ROCK = 3;

/**
 * Placement groups of the cave layers, by SIZE of the regions they hold, never by depth (owner msg 201, 249, 282i: biomes "are not just simply elevation
 * levels ... they have X and Y variability too"). Each group is a cell grid (cell size in blocks; `none` is the weight of a cell that holds no biome); a
 * biome's row picks the group of its size and its own depth window (`clip`), and the windows of the biomes overlap widely, so at any depth several groups
 * show a mix of regions. The reach rule of field.js caps a radius at 1.2 x cell - 45. The order below is the priority (first wins where lenses meet), so
 * pockets sit inside small regions, and small ones inside the big. A group's index is hashed into its placement: append, never insert.
 */
export const GROUPS = {
  mo_pocket: {id: "mo_pocket", cell: 190, none: 3}, // radii 50 to 183: pockets, 100 to 360 blocks across
  mo_small: {id: "mo_small", cell: 300, none: 1.8}, // radii 90 to 315
  mo_mid: {id: "mo_mid", cell: 420, none: 1.2}, // radii 140 to 459
  mo_large: {id: "mo_large", cell: 600, none: 0.9}, // radii 250 to 675
  mo_huge: {id: "mo_huge", cell: 880, none: 0.9}, // radii 380 to 1011: regions up to 2000 blocks across
  mo_rare: {id: "mo_rare", cell: 360, none: 5}, // radii 90 to 380, one cell in six holds a region: the Glowworm Cave (the last group: it loses where it meets any other biome)
  mo_nook: {id: "mo_nook", cell: 180, none: 1.2}, // radii 55 to 170: the nooks (nooks.js), small rare places; after mo_rare, so they lose to every larger region
  mo_geode: {id: "mo_geode", cell: 640, none: 5}, // radii 150 to 185: the Crystal Geode Hall (geode_hall.js) alone, one cell in six, so a hall 250 blocks across stands about 1500 blocks from the next
  mo_nook2: {id: "mo_nook2", cell: 200, none: 1.2}, // radii 55 to 195: the second set of nooks (nooks2.js); after mo_nook, so they lose to it and to everything else, and no earlier nook moves
  mo_falls: {id: "mo_falls", cell: 340, none: 7}, // radii 150 to 370, one cell in eight holds a lens: Falls Reach (falls_reach.js), a place of its own (its row is `first`, so no region bites its hall); the last group
};

/**
 * Pure function. A placement row (field.js) for a biome of a big group: a lens of radius `radius`, half thickness `half`, middle height `y` and cut to `clip`.
 *
 * @param {string} group - a GROUPS id @param {number[]} radius - [least, most] blocks @param {number} half - half thickness at the middle
 * @param {number[]} y - [highest, lowest] middle height @param {number[]} clip - [top, bottom] heights the lens never leaves @param {number} [weight]
 * @returns {{group: string, weight: number, radius: number[], half: number[], y: number[], clip: number[]}}
 * @example bigPlace("mo_mid", [130, 230], 70, [-60, -80], [-6, -150]).half // [70, 70]
 */
export const bigPlace = (group, radius, half, y, clip, weight = 1) => ({group, weight, radius, half: [half, half], y, clip});

/**
 * Pure function of the seed and the position. Smooth noise in [-1, 1] that changes slowly over `scale` blocks: pick a wall block by thresholds on it and the surface falls in
 * patches. A roll per cell (`c.r`) on a plain floor gives a chequer board of two blocks, which is what the Dripstone Grove and the Still Cenote looked like.
 *
 * @param {number} seed @param {string} name - the biome's noise name (biomeNoise) @param {number} x @param {number} y @param {number} z @param {number} scale - blocks per patch
 * @returns {number}
 * @example typeof patchNoise(1, "x", 10, -100, 20, 7) // "number"
 * @example patchNoise(1, "x", 10, -100, 20, 7) === patchNoise(1, "x", 10, -100, 20, 7) // true
 */
export const patchNoise = (seed, name, x, y, z, scale) => biomeNoise(seed, name).n3(x / scale, y / scale, z / scale);

/** Pure function of the seed (memoized per name). A seeded 2D and 3D noise for a biome's own pattern. @example typeof biomeNoise(1, "x").n2 // "function" */
export const biomeNoise = (() => {
  const memo = new Map();
  return (seed, name) => {
    const key = `${seed}:${name}`;
    if (!memo.has(key)) memo.set(key, makeNoise(seed, `deep_bio_${name}`));
    return memo.get(key);
  };
})();

/**
 * Pure function. The world position of a column context cell k (deep/column.js ctxIndex).
 *
 * @param {{x0: number, z0: number}} ctx @param {number} k
 * @returns {number[]} [x, z]
 * @example columnPos({x0: 32, z0: 0}, 0) // [31, -1]
 * @example columnPos({x0: 32, z0: 0}, SIDE + 1) // [32, 0]
 */
export const columnPos = (ctx, k) => [ctx.x0 + (k % SIDE) - PAD, ctx.z0 + Math.floor(k / SIDE) - PAD];

/**
 * Pure function. How fully a column is inside its lens, 0 at the rim to 1 from `edge` blocks in: plans ease their numbers by it so nothing steps at the rim.
 *
 * @param {number} rim - blocks to the rim (field.js span rim) @param {number} edge - blocks of easing
 * @returns {number} 0..1
 * @example rimEase(0, 24) // 0
 * @example rimEase(12, 24) // 0.5
 * @example rimEase(60, 24) // 1
 */
export const rimEase = (rim, edge) => smoothstep(0, edge, rim);

/**
 * Pure function. The vertical room a lens gives a column around its middle: blocks up to the top of the span and down to its bottom (never negative).
 *
 * @param {{lo: Int16Array, hi: Int16Array, mid: Int16Array}} col - ctx.bio @param {number} i - span index
 * @returns {{up: number, down: number}}
 * @example spanRoom({lo: Int16Array.from([-100]), hi: Int16Array.from([-40]), mid: Int16Array.from([-70])}, 0) // {up: 30, down: 30}
 */
export const spanRoom = (col, i) => ({up: Math.max(0, col.hi[i] - col.mid[i]), down: Math.max(0, col.mid[i] - col.lo[i])});

/** The cave value a shaper forces for air: well above anything the layer's fades and floors subtract (deep/shape.js TOP_FADE_GAIN 1.4, SEP_GAIN 1.6 apply after the shaper). */
export const FORCE_AIR = 2;
/** The cave value a shaper forces for rock. */
export const FORCE_ROCK = -2;

/**
 * The placement table and the warp noise of the biome field, set by index.js once it has built them (a biome file may not import index.js: index.js imports it).
 * A biome whose plan needs the middle of its own lens (the Silk Warren's heart) reads them through `lensMiddle` (silk_geom.js).
 *
 * @type {{groups: object[]|null, warp: ((seed: number) => {a: Function, b: Function})|null}}
 */
export const LENSES = {groups: null, warp: null};

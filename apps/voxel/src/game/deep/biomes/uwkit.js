/**
 * What the Underworld biomes share (agents/plans/underground_biomes.md, 5.5): their placement row, the blend of a number from the column's own value
 * toward the biome's, and the wall block rules. A leaf file: biome modules import it, it imports only constants, noise and underworld.js (a biome
 * must not import deep/shape.js or deep/column.js, they import the registry).
 */
import {MIN_Y} from "../../constants.js";
import {lerp} from "../../noise.js";
import {LAYERS, BOUNDARY_WOBBLE} from "../layers.js";
import {SEA_Y, UW_DEFAULT} from "../underworld.js";

/**
 * The height column.js asks the biome field at (its UW_PROBE: the middle of the cavern over the lava sea). Underworld biomes are 2D regions, so
 * every one's lens is centred on this height and half 200 thick: far thicker than the layer, so the clip makes it flat.
 */
export const UW_PROBE_Y = SEA_Y + 30;
/** The top of an Underworld biome's clip: the layer's nominal top, -864, less BOUNDARY_WOBBLE (14), so no lens cell ever lies in the Basalt Deep. */
export const UW_CLIP_TOP = LAYERS[LAYERS.length - 1].top - BOUNDARY_WOBBLE;
/** The mask codes of an island cell and of a rib or spire cell (deep/shape.js ISLAND, RIB; a biome module must not import shape.js, so tests/deep_ash_delta.mjs checks that the two agree). */
export const ISLAND = 4, RIB = 5;
/** Half thickness (blocks) of an Underworld lens: more than the layer is tall, so the clip makes it a flat region. */
const UW_HALF = 200;
/** Placement group of the big Underworld biomes (cell size in blocks, weight of a cell with no biome); batch 1 starts it. */
export const UW_BIG_GROUP = {id: "uw_big", cell: 380, none: 0.5};
/** The Lava Delta's own group, after the first: a group's index is hashed into its placement, so a biome added to the first group (or a group before it) would move the Ash Dunes. Earlier groups win where lenses meet. */
export const UW_DELTA_GROUP = {id: "uw_delta", cell: 380, none: 0.5};
/** The wide regions of the Underworld (cells of 700 blocks: discs up to 1200 across), after the others: they sit under the small ones. Added last, so no earlier placement moves. */
export const UW_WIDE_GROUP = {id: "uw_wide", cell: 700, none: 0.4};
/** The Spire City's own group, the last of all (a group's index is hashed into its placement, so a group before the others would move them; the wide group's rows cannot change either, or the Ash Plains would move). A cell of 700 blocks, a city in about one of three. The row has `first`, so it wins where lenses meet (ember_spires.js). */
export const UW_CITY_GROUP = {id: "uw_city", cell: 700, none: 2};

/**
 * Pure function. The placement row of an Underworld biome of the big group.
 *
 * @param {number[]} radius - [least, most] disc radius in blocks (the reach rule of field.js caps the most at about 410 for this group)
 * @param {string} [group] - the placement group id (default the big group)
 * @returns {{group: string, weight: number, radius: number[], half: number[], y: number[], clip: number[]}}
 * @example uwPlace([120, 220]).clip // [-878, -1024]
 */
export const uwPlace = (radius, group = UW_BIG_GROUP.id) => ({group, weight: 1, radius, half: [UW_HALF, UW_HALF], y: [UW_PROBE_Y, UW_PROBE_Y], clip: [UW_CLIP_TOP, MIN_Y]});

/**
 * Pure function. A number blended from the column's own value toward the biome's by `w` (0 at the rim, 1 inside); `have` is the column's value, or
 * undefined when it keeps the layer's default for `key`.
 *
 * @param {string} key - a key of underworld.js UW_DEFAULT, or any key with `have` given @param {number|undefined} have @param {number} want @param {number} w
 * @returns {number}
 * @example toward("fall", undefined, 0, 1) // 0 (the biome's value inside)
 * @example toward("fall", undefined, 0, 0) // 0.4 (the layer's default at the rim)
 * @example toward("land", 0.2, -0.4, 0.5) // -0.1
 */
export const toward = (key, have, want, w) => lerp(have ?? UW_DEFAULT[key], want, w);

/**
 * Pure function. A pair [low, high] blended toward the biome's pair.
 *
 * @example towardPair("peak", undefined, [2, 6], 1) // [2, 6]
 * @example towardPair("peak", [10, 20], [0, 0], 0.5) // [5, 10]
 */
export const towardPair = (key, have, want, w) => (have ?? UW_DEFAULT[key]).map((v, i) => lerp(v, want[i], w));

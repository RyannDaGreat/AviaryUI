/**
 * Size of the giant mountain. In 2.1 it was derived from the world height (128: a summit 70 blocks over a 400 block radius). The tall
 * world (2.2) has room for a mountain of real size, so the summit is the height of the highest real mountain in metres, one block per
 * metre, and the footprint follows from the relief with the same proportions as before (see changes2.md, "landmarks").
 */
import {SEA} from "../constants.js";

/** Height of the foothill plain around the mountain: a little above the sea, so rivers and bays still sit lower. */
export const MOUNTAIN_BASE_Y = SEA + 14;
/** The highest real mountain is 8848 metres above the sea; one block is one metre. */
export const REAL_SUMMIT_HEIGHT = 8848;
export const MOUNTAIN_SUMMIT_Y = SEA + REAL_SUMMIT_HEIGHT;
export const MOUNTAIN_RELIEF = MOUNTAIN_SUMMIT_Y - MOUNTAIN_BASE_Y;
/** Footprint radius per block of relief: foothills, base camp valley and the slopes together. */
export const RADIUS_PER_RELIEF = 5.4;
/** Footprints are rounded up to this many blocks. */
const RADIUS_STEP = 50;
export const MOUNTAIN_RADIUS = Math.ceil(MOUNTAIN_RELIEF * RADIUS_PER_RELIEF / RADIUS_STEP) * RADIUS_STEP;
/** The 2.1 mountain's footprint radius: the mountain's shapes were drawn at that size, so the large features (warp, ridges, glacier) scale from it. */
export const MOUNTAIN_RADIUS_21 = 400;
/** How many times wider the mountain is than the 2.1 one (large shapes are stretched by it; small rock detail keeps its size). */
export const MOUNTAIN_SCALE = MOUNTAIN_RADIUS / MOUNTAIN_RADIUS_21;

/**
 * The liminal places, for the registries that list them: demos and Places rows of the Yellow Rooms (an endless backrooms-style level reached
 * through seams in the home world) and of the mall under the field stair.
 *
 * Files: layout.js (walls, lights, damp, piece cells), pieces.js (the set pieces), frame.js (a piece's local frame), gen.js (the column
 * generator), terrain.js (the world API), catalog.js (the Age row), runtime.js (hum, stutter, far sounds, phone, ways out), hum.js, sounds.js,
 * blocks.js, tiles.js; seam.js and mall/ for the home world.
 */
import {DEMOS} from "./demos.js";
import {PLACES} from "./places.js";
import {DEMOS as MALL_DEMOS} from "./mall/demos.js";
import {PLACES as MALL_PLACES} from "./mall/places.js";
import {LEVEL_DEMOS, LEVEL_PLACES} from "./levels/places.js";

export const LIMINAL_DEMOS = [...DEMOS, ...MALL_DEMOS, ...LEVEL_DEMOS];
export const LIMINAL_PLACES = [...PLACES, ...MALL_PLACES, ...LEVEL_PLACES];

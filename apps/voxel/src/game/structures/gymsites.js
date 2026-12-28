/**
 * The land of the Buddy gyms (universe/regions.js rows of kind "gym"), for the natural planners: a gym is raised by hand at a fixed spot, so a natural plan cannot see it
 * and has to keep out of its footprint itself (finds/common.js `blocked`). Without this a portal shrine stood across the Forge Gym's arena.
 */
import {REGIONS} from "../universe/regions.js";

/**
 * Blocks from a gym's door (x, z; z grows south, the gym runs north) to the edge of its footprint: sideways, north and south, with a margin round the gym's own rectangle.
 * SEMANTIC BINDING: gym-footprint (members: buddies/gyms/kit.js PLAN, tests/grounding.mjs gymRect; the rectangle there is x +- (half + 2), z - arenaEnd - 2 ... z - yard + 1)
 */
export const GYM_REACH = {side: 24, north: 78, south: 11};

/** The gym doors of the atlas: [x, z]. */
const DOORS = REGIONS.filter(r => r.kind === "gym").map(r => r.at);

/**
 * Pure function. Whether a world rectangle touches the footprint of a gym.
 *
 * @param {number[]} rect - [x0, z0, x1, z1]
 * @returns {boolean}
 * @example touchesGymSite([0, 0, 10, 10]) // false (the spawn is no gym)
 * @example touchesGymSite([-5729, -3764, -5689, -3683]) // true (the Forge Gym)
 */
export const touchesGymSite = rect => DOORS.some(([x, z]) => rect[0] <= x + GYM_REACH.side && x - GYM_REACH.side <= rect[2] && rect[1] <= z + GYM_REACH.south && z - GYM_REACH.north <= rect[3]);

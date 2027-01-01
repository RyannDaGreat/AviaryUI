/**
 * Where the player arrives on the varied land: in the lane east of the middle of the biggest town of the sim's year-100 plan, looking north (the same spot the plain Frontier uses in its own biggest town).
 */
import {LAND_PLANS} from "./plan.js";
import {TOWN_Y} from "./land.js";

/** Blocks east of a town's centre (its square ends 6 blocks east of it; the lane is the next 3) and the player's eye over the pad's top block. */
const LANE_EAST = 7.5, STAND_OVER_PAD = 1;

/**
 * Pure function. The arrival spot for a sim's plan.
 *
 * @param {string} sim - "v3", "v6" or "v7" @param {object} [plan] - the baked plan the world is drawn from (default: the sim's plain land plan; a start mode passes its own)
 * @returns {{spawn: number[], yaw: number, town: string}} spawn = [x, y, z] in blocks
 * @example landStart("v3") // {spawn: [827.5, 41, 700.5], yaw: 0, town: "Ashstrand"}
 */
export function landStart(sim, plan = LAND_PLANS[sim]) {
  const towns = plan.towns, big = towns.reduce((a, t) => (t.pop > a.pop ? t : a), towns[0]);
  return {spawn: [big.cx + LANE_EAST, TOWN_Y + STAND_OVER_PAD, big.cz + 0.5], yaw: 0, town: big.name};
}

/**
 * The plan of a flat Frontier sim whose lots keep off the water. The coast lakes and ponds (lakes.js lakesOf) lie where the plan's towns, reaches and roads put them, and a plan's reach
 * comes from its lots, so the two depend on each other: the lots are laid out again on the lakes of the plan before until the lakes stop moving.
 */
import {worldPlan} from "./layout.js";
import {makeGround} from "./paint.js";

/** Passes allowed for the lakes to settle. Today the worst of the four demo sims (v8) needs 2 and the others 1; 8 leaves room for a sim that needs more, so it is a stop for a loop that never settles (lakes that chase the plan back and forth), not a tuned value (not approved by owner). */
const MAX_PASSES = 8;

/**
 * Query (runs the layout and the ground, no side effects). The year plan of a sim snapshot with every lot and lane on dry ground: layout.js worldPlan with the plan's own lakes as the site's blocked and wet cells.
 * @param {object} snap - sim snapshot @returns {object} worldPlan result
 * @example flatPlanOf(sim.snapshot()).towns.length // 8
 */
export function flatPlanOf(snap) {
  let plan = worldPlan(snap);
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const ground = makeGround(plan), wet = (x, z) => ground.waterAt(x, z), next = worldPlan(snap, null, {blocked: wet, wet});
    if (JSON.stringify(makeGround(next).lakes) === JSON.stringify(ground.lakes)) return next;
    plan = next;
  }
  throw new Error(`flatPlanOf: the lakes did not settle in ${MAX_PASSES} passes`);
}

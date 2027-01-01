/**
 * The plan of a flat Frontier sim whose lots keep off the water. The coast lakes and ponds (lakes.js lakesOf) lie where the plan's towns, reaches and roads put them, and a plan's reach
 * comes from its lots, so the two depend on each other: the lots are laid out again on the lakes of the plan before until the lakes stop moving.
 */
import {worldPlan} from "./layout.js";
import {makeGround} from "./paint.js";
import {laneCells} from "./streets.js";

/** Passes allowed for the lakes to settle. Today the worst of the four demo sims (v8) needs 2 and the others 1; 8 leaves room for a sim that needs more, so it is a stop for a loop that never settles (lakes that chase the plan back and forth), not a tuned value (not approved by owner). */
const MAX_PASSES = 8;

/**
 * Query (runs the layout and the ground, no side effects). The year plan of a sim snapshot with every lot and lane on dry ground: layout.js worldPlan with the plan's own lakes as the site's blocked and wet cells.
 * @param {object} snap - sim snapshot @returns {object} worldPlan result
 * @example flatPlanOf(sim.snapshot()).towns.length // 8
 */
export function flatPlanOf(snap) {
  let plan = worldPlan(snap), graves = null;
  const seen = [JSON.stringify(makeGround(plan).lakes)];
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const ground = makeGround(plan), wet = (x, z) => ground.waterAt(x, z), next = worldPlan(snap, null, {blocked: wet, wet}, graves ? ledgersKeeping(graves) : new Map()), lakes = JSON.stringify(makeGround(next).lakes);
    if (lakes === JSON.stringify(ground.lakes)) return trimLanes(next, wet);
    if (!graves && seen.includes(lakes)) graves = gravesOf(next); // the lakes went round in a circle: a graveyard is chosen on the lakes of the pass before, a lake moves the lots and so the reach, the reach moves the lake and the graveyard jumps again (seed frontier-6: towns 2, 3, 9, two lake positions for ever). From here the graveyards stand where they are and the lots keep off them.
    seen.push(lakes);
    plan = next;
  }
  throw new Error(`flatPlanOf: the lakes did not settle in ${MAX_PASSES} passes`);
}

/**
 * Pure function. The graveyards of a plan, by town id.
 * @param {{towns: Array<{id: number, grave?: number[]}>}} plan @returns {Map<number, number[]>} town id -> [x0, z0, x1, z1]
 * @example gravesOf({towns: [{id: 2, grave: [0, 0, 15, 39]}, {id: 3}]}).get(2).length // 4
 */
export const gravesOf = plan => new Map(plan.towns.filter(t => t.grave).map(t => [t.id, t.grave]));

/**
 * Pure function. Fresh lot ledgers (layout.js worldPlan's fourth argument) that hold nothing but the graveyards: every lot is laid afresh, the graveyards are kept (layout.js townPlan: a town with a graveyard in its ledger keeps it and its lots keep off it).
 * @param {Map<number, number[]>} graves @returns {Map<number, {entries: object[], grave: number[]}>}
 * @example ledgersKeeping(new Map([[2, [0, 0, 15, 39]]])).get(2).grave.length // 4
 */
export const ledgersKeeping = graves => new Map([...graves].map(([id, grave]) => [id, {entries: [], grave}]));

/**
 * Pure function. The lot ledgers a page starts with: the baked plan's graveyards and nothing else, which is what the bake's last pass laid its lots on. Without them, in a world whose lakes chase the plan round in a
 * circle (towns 2 and 3 of ?real=1: 110 of 420 lots), the page chooses the other graveyard of the circle and its lots differ from the baked ones.
 * @param {{towns: Array<{id: number, grave?: number[]}>}} base - a baked plan @returns {Map<number, {entries: object[], grave: number[]}>}
 * @example ledgersOfBaked({towns: [{id: 2, grave: [0, 0, 15, 39]}, {id: 3}]}).get(2).grave.length // 4
 * @example ledgersOfBaked({towns: [{id: 3}]}).size // 0
 */
export const ledgersOfBaked = base => ledgersKeeping(gravesOf(base));

/**
 * Command. Cuts every lane of a settled plan at its first wet cell (mutates the plan's lanes: `to` becomes the distance before the water). Done after the lakes settled, so it cannot move them. A lane whose wet cell comes before its
 * first cell keeps `to = from` (a lane of one step).
 * @param {{towns: Array<{lanes?: object[]}>}} plan @param {(x: number, z: number) => boolean} wet - absolute cells under water
 * @returns {object} the plan
 * @example trimLanes({towns: [{lanes: []}]}, () => false).towns[0].lanes.length // 0
 */
function trimLanes(plan, wet) {
  for (const t of plan.towns) for (const lane of t.lanes ?? []) {
    for (let u = lane.from + 1; u <= lane.to; u++) if (laneCells(lane, u - 1, u).some(([x, z]) => wet(x, z))) { lane.to = u - 1; break; }
  }
  return plan;
}

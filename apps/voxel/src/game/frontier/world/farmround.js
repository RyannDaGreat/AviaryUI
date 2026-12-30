/**
 * The round of a farmer: the work of the sim day on their field (farming.js dayTasks) laid out as walking and doing, as rounds.js wants it, with every act a step of the rig (farmplans.js). A stretch is:
 * fetch the tool of an op from the rack outside the gate, work its cells, hang it back (the next op's tool in turn), and, after the reaping, lift each cut sheaf from the ground, carry it to the stack by the
 * gate and lay it on it; then the farmer rests at the rack. With nothing to do the farmer rests at the rack the whole stretch. What a farmer does is read from the field, so nobody works a field the sim
 * has no farmer for; the tasks that do not fit the stretch's seconds are left for the sim's next picture of the field (nobody is left with a tool in the hand when the stretch ends).
 * Every duration here comes from the rig (rigacts.js) and the walking pace (rounds.js); the places and numbers are invented, not approved by owner.
 */
import {doorOf} from "./paint.js";
import {registerRound} from "./roundregistry.js";
import {cellsOf, dayTasks, tasksOf, headlandX} from "./farming.js";
import {ROUND_WALK_SPEED} from "./rounds.js";
import {LIVE_STEP_SECONDS} from "./woodround.js";
import {OP_TOOL, toolId, soilY, pegOf, rackStation, toolObjects, fetchStep, stowStep, strikeStep, gatherStep, stackStep, stackSlot, stacked, unstackStep, deliverStep, carriedId, restStep, sheafOnCell, seconds, lastHit} from "./farmplans.js";

/** The ops in the order of the crop cycle (farming.js STAGES): a cell that has two ops in a day gets them in this order, so each pass over the tasks takes the ops of one rank. */
const OPS = ["reap", "plough", "sow"];
/** The working stretches of a farmer's day in order: the work leg, the market leg (a farmer without a stall carries on) and the afternoon (schedule.js LEGS). */
const STRETCHES = ["morning", "market", "afternoon"];
/** What a winding walk adds to a straight line, for the estimate of whether a stretch's tasks fit it. Not approved by owner. */
const ROUTE_SLACK = 1.4;
/** What the card of a resting farmer says (peoplecard.js knows the words). */
export const REST_DOING = "rests by the tool rack";

/**
 * Pure function. The doorstep route into a field: outside the gate, the gate, inside it, then the spot.
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {number[]} spot - [x, z]
 * @returns {number[][]}
 * @example gateRoute({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, [1.5, 1.5])[1] // [3.5, 6.5]
 */
export function gateRoute(lot, spot) {
  const {door, out} = doorOf(lot), centre = c => [c[0] + 0.5, c[1] + 0.5];
  return [centre(out), centre(door), centre([door[0] + (door[0] - out[0]), door[1] + (door[1] - out[1])]), spot];
}

/**
 * Pure function. The waypoints that take a walker from one spot to another inside a field without treading on a crop: nothing when both are in the same furrow, otherwise along the furrow to
 * the headland (the crop-free column by the fence), along it to the other furrow's row, and in.
 *
 * @param {{x0: number, z0: number}} lot @param {number[]} from - [x, z] @param {number[]} to - [x, z]
 * @returns {number[][]} points to pass between `from` and `to` (excluding both)
 * @example laneWaypoints({x0: 0, z0: 0}, [3.5, 1.25], [3.5, 3.25]) // [[1.5, 1.25], [1.5, 3.25]]
 * @example laneWaypoints({x0: 0, z0: 0}, [3.5, 1.25], [4.5, 1.5]) // []
 */
export function laneWaypoints(lot, from, to) {
  if (Math.floor(from[1]) === Math.floor(to[1])) return [];
  const x = headlandX(lot);
  return [[x, from[1]], [x, to[1]]];
}

/**
 * Pure function. Whether a point is inside the field's fence (on its soil).
 * @param {{x0: number, z0: number, x1: number, z1: number}} lot @param {number[]} p - [x, z]
 * @example insideField({x0: 0, z0: 0, x1: 6, z1: 6}, [3.5, 6.5]) // false (the doorstep)
 */
export const insideField = (lot, p) => p[0] > lot.x0 + 1 && p[0] < lot.x1 && p[1] > lot.z0 + 1 && p[1] < lot.z1;

/**
 * Pure function. The waypoints to pass between two spots of a farmer's stretch: in the field the lanes; through the gate when one spot is in and the other out.
 * @param {object} lot @param {number[]} from @param {number[]} to @returns {number[][]}
 * @example viaOf({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, [3.5, 7.5], [3.5, 3.5]).length // 3 (outside the gate, the gate, inside it)
 */
export function viaOf(lot, from, to) {
  const a = insideField(lot, from), b = insideField(lot, to), [out, door, inside] = gateRoute(lot, to);
  if (a && b) return laneWaypoints(lot, from, to);
  if (!a && b) return [out, door, inside, ...laneWaypoints(lot, inside, to)];
  if (a && !b) return [...laneWaypoints(lot, from, inside), inside, door, out];
  return [];
}

/** Pure function. A timeline step (rounds.js) of a plan step: it stands where the plan step's station is, faces the way it faces, and lasts the plan step's own seconds. @param {object} lot @param {object} planStep @param {object} fields - act, objects and the cell's op */
function stepOf(lot, planStep, {objects = {}, dur, ...rest}) {
  const {x, z, yaw} = planStep.st;
  return {at: [x, z], face: [x - Math.sin(yaw), z - Math.cos(yaw)], carry: null, lot, dur: dur ?? seconds(planStep), rig: {step: planStep, objects}, ...rest};
}

/** Pure function. The sheaf of a cell as a thing of the plan: lying on the cell from the last blow of the scythe on it. */
const sheafId = (lot, turn, k) => `sheaf:${lot.x0},${lot.z0}:${turn}:${k}`;

/**
 * Pure function. The steps of one working stretch: the ops of the given tasks, each op with its tool (fetched, used on every cell of the op, hung back), the reaped sheaves lifted and laid on the stack, in order.
 *
 * @param {object} lot @param {Array<{k: number, ops: string[]}>} tasks
 * @param {{turn: number, base: number, farmers: number, carry?: number, spot?: object}} who - turn: the farmer's turn among the field's farmers (their pegs, their share of the stack places); base: the sheaves the farmer's stack holds when the stretch begins (the first sheaf goes after them); farmers: how many farmers the field has;
 *   carry: how many sheaves, after the work, are lifted off the top of the stack and laid on the town's grain pile one by one (marketcarry.js pileSpot, `spot`)
 * @returns {object[]} timeline steps (rounds.js): {at, face, dur, act, cell, op, hitAt, via, rig}
 * @example stretchSteps({x0: 0, z0: 0, x1: 6, z1: 6, face: "s", y: 40}, [{k: 0, ops: ["reap"]}], {turn: 0, base: 0, farmers: 1}).map(s => s.act).join() // "fetch,reap,stow,gather,stack"
 */
export function stretchSteps(lot, tasks, {turn, base, farmers, carry = 0, spot = null}) {
  const cells = cellsOf(lot), ground = soilY(lot), steps = [], passes = Math.max(0, ...tasks.map(t => t.ops.length));
  let here = rackStation(pegOf(lot, turn, OP_TOOL.reap).rack), sheaves = 0;
  here = [here.x, here.z];
  const push = (planStep, fields) => { const s = stepOf(lot, planStep, fields), via = viaOf(lot, here, s.at); steps.push(via.length ? {...s, via} : s); here = s.at; };
  for (let rank = 0; rank < passes; rank++) for (const op of OPS) {
    const group = tasks.filter(t => t.ops[rank] === op), tool = OP_TOOL[op];
    if (!group.length) continue;
    push(fetchStep(lot, turn, tool), {act: "fetch", objects: toolObjects(lot, turn)});
    for (const [i, {k}] of group.entries()) {
      const strike = strikeStep(op, cells[k], ground, toolId(lot, turn, tool)), sheaf = {[sheafId(lot, turn, k)]: {thing: "sheaf", model: "sheaf", place: sheafOnCell(cells[k], ground), hold: "two_hands", appearsAtThis: true}};
      push(strike, {act: op, cell: k, op, hitAt: lastHit(strike), objects: op === "reap" && stackSlot(lot, turn, farmers, base + sheaves + i) ? sheaf : {}}); // a sheaf with no clear ground left to stack on is not drawn at all
    }
    push(stowStep(lot, turn, tool), {act: "stow"});
    if (op === "reap") for (const {k} of group) {
      const stack = stackStep(lot, turn, farmers, base + sheaves, sheafId(lot, turn, k));
      sheaves++;
      if (!stack) continue; // every place on the field's ground is full: this sheaf is not carried
      push(gatherStep(cells[k], ground, sheafId(lot, turn, k)), {act: "gather"});
      push(stack, {act: "stack"});
    }
  }
  const held = stacked(lot, turn, farmers, base + sheaves); // the sheaves on the stack once the work is done (those past the clear ground have no place)
  for (let i = 0; i < Math.min(carry, held); i++) {
    const n = held - 1 - i, id = carriedId(lot, turn, n), at = stackSlot(lot, turn, farmers, n).place;
    push(unstackStep(lot, turn, farmers, n, id), {act: "unstack", objects: {[id]: {thing: "sheaf", model: "sheaf", place: at, hold: "two_hands"}}});
    push(deliverStep(spot, id), {act: "deliver"});
  }
  return steps;
}

/**
 * Pure function. Seconds a list of steps takes from the rack: the steps' own seconds and the walks between them (a straight line stretched by ROUTE_SLACK, until the paths are known), and the walk back to the rack.
 * @param {object[]} steps @param {number[]} rackAt - [x, z] @param {number[]} [from] - where the stretch begins (default: the rack) @returns {number}
 * @example secondsOf([{at: [0, 3], dur: 2}], [0, 0]) // about 5.5 (2 s of work, 3 blocks there and 3 back at 1.4 times as long)
 */
export function secondsOf(steps, rackAt, from = rackAt) {
  let at = from, total = 0;
  for (const s of steps) { total += s.dur + (Math.hypot(s.at[0] - at[0], s.at[1] - at[1]) * ROUTE_SLACK) / ROUND_WALK_SPEED; at = s.at; }
  return total + (Math.hypot(rackAt[0] - at[0], rackAt[1] - at[1]) * ROUTE_SLACK) / ROUND_WALK_SPEED;
}

/**
 * Pure function. The most tasks, from the first, whose stretch fits the seconds the stretch has (so nothing is left in a hand when it ends).
 * @param {object} lot @param {Array<{k: number, ops: string[]}>} tasks @param {number} turn @param {number} budget - seconds @param {number[]} [from] - where the stretch begins @param {number} [farmers] @param {number} [base] - the sheaves on the stack when it begins @returns {Array<{k: number, ops: string[]}>}
 * @example fitTasks({x0: 0, z0: 0, x1: 6, z1: 6, face: "s", y: 40}, [{k: 0, ops: ["reap"]}], 0, 1) // [] (one second is not enough)
 */
export function fitTasks(lot, tasks, turn, budget, from, farmers = 1, base = 0) {
  const rack = rackStation(pegOf(lot, turn, OP_TOOL.reap).rack), rackAt = [rack.x, rack.z];
  for (let n = tasks.length; n > 0; n--) if (secondsOf(stretchSteps(lot, tasks.slice(0, n), {turn, base, farmers}), rackAt, from) <= budget) return tasks.slice(0, n);
  return [];
}

/**
 * Pure function. The most sheaves, from the top of the stack, that the stretch has the seconds to carry to the town's pile after its work (the walk back to the rack included), so nothing is half-carried when it ends.
 * @param {object} lot @param {Array<{k: number, ops: string[]}>} tasks - the stretch's work @param {{turn: number, base: number, farmers: number, spot: object|null}} who @param {number} budget - seconds @param {number[]} [from] - where the stretch begins
 * @returns {number} 0 when the town has no pile to carry to
 * @example fitCarry({x0: 0, z0: 0, x1: 6, z1: 6, face: "s", y: 40}, [], {turn: 0, base: 0, farmers: 1, spot: null}, 100) // 0
 */
export function fitCarry(lot, tasks, {turn, base, farmers, spot}, budget, from) {
  if (!spot) return 0;
  const rack = rackStation(pegOf(lot, turn, OP_TOOL.reap).rack), rackAt = [rack.x, rack.z], held = stacked(lot, turn, farmers, base + tasks.filter(t => t.ops.includes("reap")).length);
  for (let n = held; n > 0; n--) if (secondsOf(stretchSteps(lot, tasks, {turn, base, farmers, carry: n, spot}), rackAt, from) <= budget) return n;
  return 0;
}

/**
 * Pure function. The round of a farmer of a field: a function of the sim day (tasks differ by day) and of the seconds a stretch has, with the rest round (rest at the rack) as its plain form.
 * A stretch also says who it is for (`who`: the field and the farmer's turn, whose stack it lays on) and how many sheaves the stack holds when it begins (`base`). The stack shows only what is cut and not yet
 * carried: the market leg lifts sheaves off it one by one and lays them on the town's grain pile (`spot`, marketcarry.js; the pile is drawn from the stock), and the afternoon does the same with the time its work leaves.
 * The day's sheaves that are still on the stack when the day ends are taken in overnight (invented, not approved by owner): the stack begins every day empty.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot - their field @param {number} turn - 0, 1, 2... among the farmers of this field @param {number} farmers - farmers of this field @param {object|null} [spot] - the town's grain pile (marketcarry.js pileSpot)
 * byDay(day, {budgets, froms}) gives the three stretches of the day (STRETCHES): the day's tasks dealt out in order, each stretch taking what fits its seconds (budgets[i]) from where it begins (froms[i]).
 * @returns {{carryOut: null, morning: object, afternoon: object, byDay: (day: number, ctx: {budgets: number[], froms: Array<number[]|undefined>}) => {morning: object, market: object, afternoon: object}}}
 * @example farmerRound({x0: 0, z0: 0, x1: 6, z1: 6, face: "s", y: 40}, 0, 1).morning.loop[0].act // "rest"
 */
export function farmerRound(lot, turn, farmers, spot = null) {
  const rack = rackStation(pegOf(lot, turn, OP_TOOL.reap).rack), who = {lot, turn};
  const loop = () => [stepOf(lot, restStep(rack, LIVE_STEP_SECONDS), {act: "rest", doing: REST_DOING})];
  const stretch = (pre, base) => ({pre, loop: loop(), who, base});
  const reaps = ts => ts.filter(t => t.ops.includes("reap")).length;
  const byDay = (day, {budgets, froms}) => {
    let rest = tasksOf(dayTasks(lot, day, farmers), turn, farmers), base = 0;
    return Object.fromEntries(STRETCHES.map((name, i) => {
      const ctx = {turn, base, farmers, spot}, carriesFirst = name === "market" ? fitCarry(lot, [], ctx, budgets[i], froms[i]) : 0; // the market leg is for carrying; with nothing on the stack it does the work the morning had no time for
      const part = carriesFirst ? [] : fitTasks(lot, rest, turn, budgets[i], froms[i], farmers, base), carry = fitCarry(lot, part, ctx, budgets[i], froms[i]);
      rest = rest.slice(part.length);
      const before = base;
      base = stacked(lot, turn, farmers, base + reaps(part)) - carry;
      return [name, stretch(stretchSteps(lot, part, {turn, base: before, farmers, carry, spot}), before)];
    }));
  };
  return {carryOut: null, morning: stretch([], 0), afternoon: stretch([], 0), byDay};
}

registerRound("farmer", (person, slot, sites) => (sites.field?.lot ? farmerRound(sites.field.lot, sites.field.turn, sites.field.farmers, sites.grain ?? null) : null));

/**
 * The round of a farmer: the work of the sim day on their field (farming.js dayTasks) laid out as walking and doing, as rounds.js wants it. The morning stretch does the first half of the
 * farmer's tasks, the afternoon stretch the rest; each cell's ops are done in order at the furrow beside it (plough, sow, reap then bind), the sheaves of a stretch are carried to the field's
 * store at its end, and with nothing to do the farmer mends the fence at the gate. What a farmer does is read from the field, so nobody works a field the sim has no farmer for.
 * Every duration here comes from farmacts.js (invented, not approved by owner).
 */
import {doorOf} from "./paint.js";
import {registerRound} from "./roundregistry.js";
import {cellsOf, dayTasks, tasksOf, headlandX} from "./farming.js";
import {FARM_CYCLE, STAND_SIDE, STAND_BACK} from "./farmacts.js";

/** Seconds the farmer mends the fence between tasks (activities.js CYCLE.repair is 8). */
const TEND_SECONDS = 8;
/** The good the farmer carries to the store (a prop name of activities.js). */
const SHEAF_PROP = "wheat";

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
 * Pure function. Where sheaves are stacked: the far corner of the field (fieldpaint.js STORE), reached from the furrow beside it.
 * @param {{x1: number, z1: number}} lot @returns {{stand: number[], face: number[]}}
 * @example storeOf({x1: 6, z1: 6}) // {stand: [4.3, 5.5], face: [5.5, 5.5]}
 */
export const storeOf = lot => ({stand: [lot.x1 - 1.5 - STAND_BACK.stack, lot.z1 - 0.5], face: [lot.x1 - 0.5, lot.z1 - 0.5]});

/**
 * Pure function. The steps of one working stretch: the given tasks in order, then (if a sheaf was cut) the walk to the store.
 *
 * @param {object} lot @param {Array<{k: number, ops: string[]}>} tasks @returns {object[]} steps (rounds.js): {at, face, act, dur, carry, cell, op, lot}
 * @example stretchSteps({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, [{k: 0, ops: ["reap"]}]).map(s => s.act).join() // "reap,bind,stack"
 */
export function stretchSteps(lot, tasks) {
  const cells = cellsOf(lot), steps = [];
  const push = step => { const prev = steps.at(-1), via = prev ? laneWaypoints(lot, prev.at, step.at) : []; steps.push(via.length ? {...step, via} : step); };
  for (const {k, ops} of tasks) for (const op of ops) {
    const c = cells[k], at = standOf(c, op), base = {at, face: [at[0], at[1] + 1], carry: null, cell: k, lot};
    push({...base, act: op, dur: FARM_CYCLE[op], op});
    if (op === "reap") push({...base, at: standOf(c, "bind"), face: [standOf(c, "bind")[0], at[1] + 1], act: "bind", dur: FARM_CYCLE.bind, op: "bind"});
  }
  if (steps.some(s => s.op === "reap")) { const s = storeOf(lot); push({at: s.stand, face: s.face, act: "stack", dur: FARM_CYCLE.stack, carry: SHEAF_PROP, op: "stack", lot}); }
  return steps;
}

/**
 * Pure function. Where a farmer stands to do an act on a cell: in the furrow north of it, shifted east by the act's side and back from the cell by STAND_BACK (farmacts.js), facing south.
 * @param {{x: number, z: number}} cell - a cellsOf row @param {string} op @returns {number[]} [x, z]
 * @example standOf({x: 2, z: 4}, "plough") // [2.9, 2.75]
 */
export const standOf = (cell, op) => [cell.x + 0.5 + STAND_SIDE[op], cell.z - 0.5 - STAND_BACK[op]];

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
 * Pure function. The round of a farmer of a field: a function of the sim day (tasks differ by day) with the rest round (mend the fence at the gate) as its plain form.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot - their field @param {number} turn - 0, 1, 2... among the farmers of this field @param {number} farmers - farmers of this field
 * @returns {{carryOut: null, leave: number[][], morning: object, afternoon: object, byDay: (day: number) => {morning: object, afternoon: object}}}
 * @example farmerRound({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, 0, 1).morning.loop[0].act // "repair"
 * @example farmerRound({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, 0, 1).byDay(4).morning.pre.length >= 0 // true
 */
export function farmerRound(lot, turn, farmers) {
  const cells = cellsOf(lot), rest = cells[(turn * 3) % cells.length], restAt = standOf(rest, "plough"), gate = gateRoute(lot, restAt), inside = gate[2];
  const leave = [...gate.slice(0, 3), ...laneWaypoints(lot, inside, restAt), restAt]; // the way in and out: through the gate, along the furrow and the headland, to the spot
  const loopAt = at => [{at, face: [at[0], at[1] + 1], act: "repair", dur: TEND_SECONDS, carry: null}];
  const viaGate = s => ({...s, via: [...gate.slice(0, 3), ...laneWaypoints(lot, inside, s.at)]}); // the first walk of a stretch goes in through the gate and by the lanes
  const stretch = pre => (pre.length ? {pre: pre.map((s, i) => (i === 0 ? viaGate(s) : s)), loop: loopAt(pre.at(-1).at)} : {pre: [], loop: loopAt(restAt).map(viaGate)});
  const plain = () => stretch([]);
  let memo = null;
  const byDay = day => {
    if (memo?.day !== day) {
      const mine = tasksOf(dayTasks(lot, day, farmers), turn, farmers), half = Math.ceil(mine.length / 2);
      memo = {day, rounds: {morning: stretch(stretchSteps(lot, mine.slice(0, half))), afternoon: stretch(stretchSteps(lot, mine.slice(half)))}};
    }
    return memo.rounds;
  };
  return {carryOut: null, leave, morning: plain(), afternoon: plain(), byDay};
}

registerRound("farmer", (person, slot, sites) => (sites.field?.lot ? farmerRound(sites.field.lot, sites.field.turn, sites.field.farmers) : null));

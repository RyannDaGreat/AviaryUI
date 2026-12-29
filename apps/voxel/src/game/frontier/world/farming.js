/**
 * The crop cycle of the Frontier's fields: what every crop cell of a field lot looks like on a sim day, and the work (ploughing, sowing, reaping) the farmers do on that day to get from
 * the morning's picture to the next. A field's picture is a pure function of (lot, sim day, farmers on the lot, the town's blight), never replayed: after a time jump the field is
 * simply at the right stage, and speed x1 and x100 agree. There is no second source of truth: the sim makes grain every day, times a seasonal factor (FARM_SEASON), and the field clock
 * below runs on that same factor, so the harvests the player sees come at the pace the sim's numbers say. The sim has no sowing or harvest calendar, so what is drawn is a continuous
 * rotation across the field's cells: every cell goes round the cycle once a year on average, each a different part of the way round.
 *
 * Glossary: cell = one crop block of a field (the crop rows are every second row of the lot, furrows between them); unit = one step of the field clock (a day of spring, 1.3 of a summer day);
 * stage = how far round the cycle a cell is (STAGES); op = the work a farmer does at a stage change (plough, sow, reap); task = the ops of one cell on one day (a farmer does both ops of a cell).
 * Every number here is invented, not approved by owner, except FARM_SEASON and BLIGHT, which are the sim's own.
 */
import {FARM_SEASON, SEASON_DAYS, DAYS_PER_YEAR} from "../v7/data.js";
import {hash3, rand01, seedToInt} from "../../noise.js";

/** Field clock units in one cycle. The sim's year makes exactly this many units (the factors of FARM_SEASON sum to DAYS_PER_YEAR), so a cell goes round once a year. */
export const CYCLE_UNITS = DAYS_PER_YEAR;
/**
 * The stages in order round the cycle and the units each lasts (they add up to CYCLE_UNITS). `op` = the work that brings a cell INTO the stage. Reaping brings in stubble, so ripe grain stands
 * until a farmer comes to it. Invented: the sim keeps no crop calendar.
 */
export const STAGES = [
  {id: "stubble", units: 1, op: "reap"}, {id: "ploughed", units: 1, op: "plough"}, {id: "sown", units: 1, op: "sow"},
  {id: "sprout", units: 2, op: null}, {id: "young", units: 4, op: null}, {id: "ripe", units: 3, op: null},
];
/** Stages with a living crop on them (a blight withers them). */
export const CROP_STAGES = new Set(["sprout", "young", "ripe"]);
/** The ops in order of the cycle, with the stage each one leaves the cell in. */
export const OP_RESULT = Object.fromEntries(STAGES.filter(s => s.op).map(s => [s.op, s.id]));
/** Seed of the per-field phase: a fixed world (the demo has one sim seed). */
const SALT = seedToInt("frontier-farming");

/**
 * Pure function. The sim's seasonal factor of a day (how much more or less a farmer brings in than in an average day).
 * @param {number} day - sim day @returns {number}
 * @example seasonFactor(0) // 1
 * @example seasonFactor(4) // 1.3 (summer)
 * @example seasonFactor(10) // 0.5 (winter)
 */
export const seasonFactor = day => FARM_SEASON[Math.floor((((day % DAYS_PER_YEAR) + DAYS_PER_YEAR) % DAYS_PER_YEAR) / SEASON_DAYS)];

/**
 * Pure function. The field clock at the start of a sim day: the sim's seasonal factors added up over all the days before it (closed form: a year adds CYCLE_UNITS).
 * @param {number} day - whole sim day @returns {number} units
 * @example fieldClock(0) // 0
 * @example fieldClock(3) // 3 (a spring of 3 days at factor 1)
 * @example fieldClock(6) // 6.9
 * @example fieldClock(12) // 12
 * @example fieldClock(1212) // 1212
 */
export function fieldClock(day) {
  const year = Math.floor(day / DAYS_PER_YEAR), inYear = day - year * DAYS_PER_YEAR;
  let units = year * CYCLE_UNITS;
  for (let d = 0; d < inYear; d++) units += FARM_SEASON[Math.floor(d / SEASON_DAYS)];
  return units;
}

/**
 * Pure function. The stage a point of the cycle is in.
 * @param {number} u - units into the cycle (any number; taken modulo the cycle) @returns {{id: string, index: number, into: number}} into = units since the stage began
 * @example stageAt(0.5).id // "stubble"
 * @example stageAt(1).id // "ploughed"
 * @example stageAt(9.5).id // "ripe"
 * @example stageAt(12.25).id // "stubble"
 */
export function stageAt(u) {
  let at = ((u % CYCLE_UNITS) + CYCLE_UNITS) % CYCLE_UNITS;
  for (let index = 0; index < STAGES.length; index++) { if (at < STAGES[index].units) return {id: STAGES[index].id, index, into: at}; at -= STAGES[index].units; }
  return {id: STAGES[0].id, index: 0, into: 0};
}

/**
 * Pure function. The crop cells of a field lot, in the order the cycle runs through them (west to east, the near row then the far row of each column), and where a farmer stands (in the
 * furrow on the cell's north side) and what they face. The first column inside the fence (x0 + 1) grows nothing: it is the headland, the path along which farmers go from one furrow to the next
 * without treading on a crop.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number}} lot
 * @returns {Array<{k: number, x: number, z: number, stand: number[], face: number[]}>} stand and face are [x, z] block centres
 * @example cellsOf({x0: 0, z0: 0, x1: 6, z1: 6}).length // 8
 * @example cellsOf({x0: 0, z0: 0, x1: 6, z1: 6})[1] // {k: 1, x: 2, z: 4, stand: [2.5, 3.5], face: [2.5, 4.5]}
 */
export function cellsOf({x0, z0, x1, z1}) {
  const rows = []; for (let z = z0 + 2; z < z1; z += 2) rows.push(z);
  const cells = []; for (let x = x0 + 2; x < x1; x++) for (const z of rows) cells.push({k: cells.length, x, z, stand: [x + 0.5, z - 0.5], face: [x + 0.5, z + 0.5]});
  return cells;
}

/**
 * Pure function. The cells of a field lot where nothing grows and farmers walk: the furrows (the odd rows between the crop rows) and the headland (the column beside the fence).
 * @example furrowsOf({x0: 0, z0: 0, x1: 6, z1: 6}).length // 17
 */
export function furrowsOf({x0, z0, x1, z1}) {
  const out = []; for (let z = z0 + 1; z < z1; z++) for (let x = x0 + 1; x < x1; x++) if (z % 2 === (z0 + 1) % 2 || x === x0 + 1) out.push([x, z]);
  return out;
}

/**
 * Pure function. The headland lane of a field lot: the x of the path along the fence on its west side, which links all furrow rows.
 * @example headlandX({x0: 10}) // 11.5
 */
export const headlandX = ({x0}) => x0 + 1.5;

/**
 * Pure function. The units into the cycle cell `k` of a field is at on a sim day: the field clock, plus the cell's own start (cells are spread evenly round the cycle, so some part of the
 * field is always being reaped, ploughed or sown) and a start of the whole field (a hash of its place, so no two fields turn together).
 *
 * @param {{x0: number, z0: number}} lot @param {number} k - cell number @param {number} count - cells in the field @param {number} day - sim day
 * @returns {number} units, 0 to CYCLE_UNITS
 * @example cellUnits({x0: 0, z0: 0}, 0, 10, 0) === cellUnits({x0: 0, z0: 0}, 0, 10, 12) // true (a year later: the same picture)
 */
export function cellUnits(lot, k, count, day) {
  const start = rand01(hash3(SALT, lot.x0, 5, lot.z0)) * CYCLE_UNITS;
  return (((fieldClock(day) + start + (k / count) * CYCLE_UNITS) % CYCLE_UNITS) + CYCLE_UNITS) % CYCLE_UNITS;
}

/**
 * Pure function. What a field looks like at the start of a sim day.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number}} lot @param {number} day - sim day @param {number} farmers - farmers who work this field (0: nobody does, the field lies fallow)
 * @param {number} [blightUntil] - the town's blight lasts to this sim day (-1 or less than `day`: none)
 * @returns {{fallow: boolean, blight: boolean, stages: string[]}} stages[k] = the stage id of cell k (see STAGES); fallow fields show none
 * @example fieldState({x0: 0, z0: 0, x1: 6, z1: 6}, 100, 2).stages.length // 10
 * @example fieldState({x0: 0, z0: 0, x1: 6, z1: 6}, 100, 0).fallow // true
 * @example fieldState({x0: 0, z0: 0, x1: 6, z1: 6}, 100, 1, 105).blight // true
 */
export function fieldState(lot, day, farmers, blightUntil = -1) {
  const cells = cellsOf(lot), fallow = farmers <= 0;
  return {fallow, blight: blightUntil > day, stages: fallow ? [] : cells.map(c => stageAt(cellUnits(lot, c.k, cells.length, day)).id)};
}

/**
 * Pure function. The work of a sim day on a field: for each cell whose stage changes by ploughing, sowing or reaping during the day, the ops in the order they happen. A cell that crosses
 * more than one op in a day (reaped and then ploughed, when summer days run 1.3 units) has both in one task, so one farmer does them in order.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number}} lot @param {number} day - sim day @param {number} farmers - 0: nobody works the field, there is no work
 * @returns {Array<{k: number, ops: string[]}>} in cell order
 * @example dayTasks({x0: 0, z0: 0, x1: 6, z1: 6}, 100, 0) // []
 * @example dayTasks({x0: 0, z0: 0, x1: 6, z1: 6}, 100, 2).every(t => t.ops.length >= 1) // true
 */
export function dayTasks(lot, day, farmers) {
  if (farmers <= 0) return [];
  const cells = cellsOf(lot), span = seasonFactor(day), tasks = [];
  for (const c of cells) {
    const from = cellUnits(lot, c.k, cells.length, day), ops = [];
    let edge = 0;
    for (const s of STAGES) { // the units into the cycle at which each stage begins (the ripe stage ends at CYCLE_UNITS, where stubble begins again)
      if (s.op) for (const at of [edge, edge + CYCLE_UNITS]) if (at > from && at <= from + span) ops.push({at, op: s.op});
      edge += s.units;
    }
    if (ops.length) tasks.push({k: c.k, ops: ops.sort((a, b) => a.at - b.at).map(o => o.op)});
  }
  return tasks;
}

/**
 * Pure function. The tasks a farmer does: the field's tasks dealt out in turn (task i to the farmer with turn i mod farmers), so each farmer has a stretch of the field.
 * @param {Array<{k: number, ops: string[]}>} tasks @param {number} turn - 0, 1, 2... the farmer's turn among the field's farmers @param {number} farmers
 * @returns {Array<{k: number, ops: string[]}>}
 * @example tasksOf([{k: 0, ops: ["reap"]}, {k: 1, ops: ["sow"]}, {k: 2, ops: ["reap"]}], 1, 2) // [{k: 1, ops: ["sow"]}]
 */
export const tasksOf = (tasks, turn, farmers) => tasks.filter((_, i) => i % farmers === turn);

/**
 * Pure function. The stage a cell is left in by an op (reap: stubble, plough: ploughed, sow: sown).
 * @param {string} op @returns {string}
 * @example opResult("reap") // "stubble"
 */
export const opResult = op => OP_RESULT[op];

/**
 * Pure function. How many farmers work each field lot of a town: the town's farmers of working age share its field lots in the order schedule.js rankSlot gives (the same turns
 * placesOf gives them), so a field with no farmer lies fallow.
 *
 * @param {number} fieldCount - field lots of the town @param {number} farmerCount - farmers of working age who have a field (schedule.js hasWork)
 * @returns {number[]} farmers per field lot, in lot order
 * @example farmersPerField(3, 7) // [3, 2, 2]
 * @example farmersPerField(2, 0) // [0, 0]
 */
export const farmersPerField = (fieldCount, farmerCount) => Array.from({length: fieldCount}, (_, i) => Math.floor(farmerCount / fieldCount) + (i < farmerCount % fieldCount ? 1 : 0));

/**
 * Pure function. Whether a sim day is in winter (the last season of the sim's year).
 * @param {number} day @returns {boolean}
 * @example isWinter(10) // true
 * @example isWinter(9) // true
 * @example isWinter(8) // false
 */
export const isWinter = day => Math.floor((((day % DAYS_PER_YEAR) + DAYS_PER_YEAR) % DAYS_PER_YEAR) / SEASON_DAYS) === FARM_SEASON.length - 1;

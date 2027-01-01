// Frontier v9 physical rates: the quantities that come from the game's bodies (how much a villager makes per WORKING second, how long setup takes, what share of a month is walking, being
// blocked, eating and sleeping, how fast a tool wears, how many blocks a builder places in a day), read from a rates file and never typed into the sim as constants.
// The real file is apps/voxel/src/game/frontier/match/rates.json, written only by match1's harness; until it exists the sim uses rates_standin.json (the old v8 values, invented, NOT approved by owner).
// Switch ID.v9.rates.on: 0 (default) = the sim reads its old constants (the goods table's `base`, TOOL_WEAR), bit-identical to before this file; 1 = it reads the rates through the functions below.
// Shape of the file (see rates_standin.json): {source, workSecondsPerMonth, walkShare, blockedShare, mealSecondsPerMonth, sleepSecondsPerMonth, toolWearPerUse, builder: {blocksPerBuilderDay}, jobs: {<job>: {unitsPerWorkSecond, setupSeconds}}}.
import standin from "./rates_standin.json" with {type: "json"};
import bodyRates from "./rates_body.json" with {type: "json"};
import {ID, JOB, TOOL_WEAR, FARM_V2, DAYS_PER_YEAR} from "./data.js";

const SECONDS_FIELDS = ["workSecondsPerMonth", "mealSecondsPerMonth", "sleepSecondsPerMonth"], SHARE_FIELDS = ["walkShare", "blockedShare"];

/**
 * Pure function. Checks a rates object and returns it; throws on a missing or impossible number (nothing is guessed).
 * @param {object} r a rates file's contents
 * @returns {object} r
 * @example checkRates({workSecondsPerMonth: 1000, mealSecondsPerMonth: 0, sleepSecondsPerMonth: 0, walkShare: 0, blockedShare: 0, toolWearPerUse: 0.03, builder: {blocksPerBuilderDay: 40}, jobs: {farmer: {unitsPerWorkSecond: 0.005, setupSeconds: 0}}}).jobs.farmer.unitsPerWorkSecond // 0.005
 * @example checkRates({}) // throws "frontier v9 rates: workSecondsPerMonth must be a number of 0 or more"
 */
export function checkRates(r) {
  const nonNeg = (x, what) => { if (typeof x !== "number" || !Number.isFinite(x) || x < 0) throw new Error("frontier v9 rates: " + what + " must be a number of 0 or more"); };
  for (const k of SECONDS_FIELDS) nonNeg(r[k], k);
  for (const k of SHARE_FIELDS) { nonNeg(r[k], k); if (r[k] > 1) throw new Error("frontier v9 rates: " + k + " is a share of the month, at most 1"); }
  nonNeg(r.toolWearPerUse, "toolWearPerUse"); nonNeg(r.builder && r.builder.blocksPerBuilderDay, "builder.blocksPerBuilderDay");
  if (!r.jobs) throw new Error("frontier v9 rates: jobs missing");
  for (const j in r.jobs) { if (!JOB[j]) throw new Error("frontier v9 rates: unknown job " + j); nonNeg(r.jobs[j].unitsPerWorkSecond, j + ".unitsPerWorkSecond"); nonNeg(r.jobs[j].setupSeconds, j + ".setupSeconds"); }
  return r;
}

let RATES = checkRates(standin);
const BODY = checkRates(bodyRates);
/** Query. The rates in force: the standin (or loaded) file, or with ID.v9.rates.body the measured body file (rates_body.json). */
const current = () => (ID.v9.rates.body ? BODY : RATES);

/** Command. Replaces the rates (match1's harness, or a test, calls it with the contents of rates.json). Mutates the module's rates. */
export function loadRates(r) { RATES = checkRates(r); }

/** Query. The rates in force. */
export const ratesNow = () => RATES;

/**
 * Pure function. Seconds of a month a person spends working a job: the month's work seconds less walking and being blocked (shares), less the job's setup seconds, never below 0.
 * @example workSecondsOf({workSecondsPerMonth: 1000, walkShare: 0.2, blockedShare: 0.1}, 50) // 650
 */
export const workSecondsOf = (r, setupSeconds) => Math.max(0, r.workSecondsPerMonth * (1 - r.walkShare - r.blockedShare) - setupSeconds);

/**
 * Pure function. Units a worker makes in a month at skill factor 1 from the rates: units per working second x the month's working seconds (after walking, blocking and setup).
 * @example unitsPerMonthOf({workSecondsPerMonth: 100000, walkShare: 0, blockedShare: 0, jobs: {farmer: {unitsPerWorkSecond: 0.00005, setupSeconds: 0}}}, "farmer") // 5
 */
export const unitsPerMonthOf = (r, job) => r.jobs[job].unitsPerWorkSecond * workSecondsOf(r, r.jobs[job].setupSeconds);

/**
 * Query. The units a worker of a trade makes in a month at skill factor 1: the goods table's `base` with the switch off, the rates' physical number with it on (a trade the rates do not list keeps its table value).
 * @param {string} job job name
 */
export function baseOf(job) {
  const spec = JOB[job];
  if (ID.v9.farmV2 && !ID.v9.farmOldRate && job === "farmer") return FARM_V2.cellsInTime * FARM_V2.cropsPerYear * FARM_V2.wheatPerCell / DAYS_PER_YEAR; // far farmer v2: a farmer's wheat a day from the cells sown in time
  if (!ID.v9.rates.on || !current().jobs[job]) return spec.base;
  return unitsPerMonthOf(current(), job);
}

/** Query. Share of a tool lost per use of a tool-trade: TOOL_WEAR with the switch off, the rates' number with it on. */
export const toolWearOf = () => (ID.v9.rates.on ? RATES.toolWearPerUse : TOOL_WEAR);

/** Query. Blocks a builder places in one working day (from the rates; the sim's builder labour is still in builder-days until buildings carry block counts). */
export const blocksPerBuilderDay = () => RATES.builder.blocksPerBuilderDay;

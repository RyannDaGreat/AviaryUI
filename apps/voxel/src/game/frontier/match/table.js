/**
 * The comparison table: for one town over some game days, what the embodied villagers (real bodies on the real blocks, real trade crews) did, beside what the sim says for the same town and days, and the difference in percent.
 * Glossary: embodied = counted from the bodies and crews (counters.js, timeshares.js); sim = the sim's own cumulative `produced` of the town between the first and the last day; diff = (embodied - sim) / sim in percent.
 */
import {CLASSES, shareOf, sumTallies} from "./timeshares.js";
import {simUnits} from "./counters.js";
import {JOB_GOOD} from "../world/goods.js";
import {DAY_SECONDS} from "../../weather/model.js";

/** The jobs the first comparison covers: the six trades that are on the rig. */
export const RIG_JOBS = ["woodcutter", "farmer", "smith", "sawyer", "miner", "fisher"];

/**
 * Pure function. Difference of an embodied number from the sim's, in percent of the sim's. Null when the sim's is 0 (no base to measure against).
 * @example diffPercent(2, 8) // -75
 * @example diffPercent(10, 8) // 25
 * @example diffPercent(1, 0) // null
 */
export const diffPercent = (embodied, sim) => (sim === 0 ? null : ((embodied - sim) / sim) * 100);

/**
 * Pure function. One output row of the table for a job.
 * @param {string} job @param {number} workers - mean workers of the job in the town @param {number} days @param {number} simProduced - the sim's cumulative production of the job's good over the days (units) @param {Object<string, number>} counts - counters.js tally of the job @param {Object<string, number>} [capacityCounts] - the same from the unlimited run (what the bodies could do)
 * @returns {{job: string, workers: number, simPerDay: number, embodiedPerDay: number|null, diff: number|null, counts: object}}
 * @example outputRow("smith", 2, 10, 6, {pieces: 2}) // {job: "smith", workers: 2, simPerDay: 0.6, embodiedPerDay: 0.2, diff: -66.67, counts: {pieces: 2}}
 */
export function outputRow(job, workers, days, simProduced, counts, capacityCounts = {}) {
  const units = simUnits(job, counts), simPerDay = simProduced / days, embodiedPerDay = units === null ? null : units / days, d = embodiedPerDay === null ? null : diffPercent(embodiedPerDay, simPerDay);
  const cap = simUnits(job, capacityCounts), capacityPerDay = cap === null || !workers ? null : cap / days;
  return {job, workers, simPerDay, embodiedPerDay, diff: d === null ? null : Math.round(d * 100) / 100, counts, capacityPerDay, capacityPerWorker: capacityPerDay === null ? null : capacityPerDay / workers};
}

/**
 * Pure function. The time shares of a set of person records (embodied body view, and the plan view), as percent of the day and of the waking day (not asleep).
 * @param {Array<{body: object, plan: object}>} records @returns {{body: object, plan: object, bodyAwake: object, planAwake: object}} each {class: percent}
 */
export function timeRow(records) {
  const pct = t => Object.fromEntries(CLASSES.map(c => [c, Math.round(shareOf(t)[c] * 1000) / 10]));
  const awake = t => ({...t, asleep: 0, indoors: 0});
  const body = sumTallies(records.map(r => r.body)), plan = sumTallies(records.map(r => r.plan));
  return {body: pct(body), plan: pct(plan), bodyAwake: pct(awake(body)), planAwake: pct(awake(plan))};
}

/** Pure function. A line of text: label, then columns padded to width. @example pad(["a", 1], [4, 3]) // "a    1  " */
export const pad = (cells, widths) => cells.map((c, i) => String(c).padEnd(widths[i])).join("");

/**
 * Pure function. The table as plain text lines.
 * @param {{town: string, days: number, simId: string, outputs: object[], times: Object<string, object>, stuck: number, gap: {mean: number, max: number}}} data
 * @returns {string[]}
 */
export function formatTable(data) {
  const out = [`MATCH TABLE: ${data.town}, ${data.days} game days, sim ${data.simId}. embodied = real bodies on the real blocks with the real trade crews; sim = the sim's own production of the same town over the same days.`, ""];
  out.push("LIMIT OF THE 'embodied' COLUMN: the crews only work the amount the sim says is owed, so embodied can never be more than sim; the column shows how much of the owed work the bodies got done.", "The 'capacity' columns are from a second run in which the work is unlimited (a steady backlog all day): what the bodies COULD do in the working stretches given the real walk.", "");
  out.push("OUTPUT PER DAY (sim units of the job's good)", pad(["job", "workers", "sim/day", "embodied/day", "diff %", "capacity/day", "capacity/worker", "what was counted"], [12, 9, 10, 14, 9, 14, 17, 0]));
  for (const r of data.outputs) out.push(pad([r.job, r.workers.toFixed(1), r.simPerDay.toFixed(2), r.embodiedPerDay === null ? "no unit" : r.embodiedPerDay.toFixed(2), r.diff === null ? "-" : r.diff.toFixed(0) + "%", r.capacityPerDay === null ? "no unit" : r.capacityPerDay.toFixed(2), r.capacityPerWorker === null ? "no unit" : r.capacityPerWorker.toFixed(2), JSON.stringify(r.counts)], [12, 9, 10, 14, 9, 14, 17, 0]));
  out.push("", "TIME SHARES (percent of the whole day / of the waking day)", pad(["who", ...CLASSES.filter(c => c !== "asleep" && c !== "indoors").map(c => (c === "working" ? "working*" : c))], [14, 12, 12, 12, 12, 12]));
  for (const [who, t] of Object.entries(data.times)) {
    for (const view of ["body", "plan"]) out.push(pad([`${who} ${view}`, ...["walking", "working", "eating", "other"].map(c => `${t[view][c]} / ${t[view + "Awake"][c]}`)], [14, 12, 12, 12, 12, 12]));
  }
  out.push("", "* working = the day's own label (works), NOT measured: a body's share equals the plan's by construction. Measured work is the strokes, pieces and fish in the output table (rig events).", `EATING per person-day: bodies ${(data.times.everyone.body.eating / 100 * DAY_SECONDS).toFixed(0)} s (the plan says ${(data.times.everyone.plan.eating / 100 * DAY_SECONDS).toFixed(0)} s); sim 0 s (the sim has no eating)`);
  out.push("", "the sim's own picture of the day: no walking time inside a town at all, a worker-day is a whole day of effort (time shares are not in the sim)");
  out.push(`bodies that could not reach where the day sends them: ${data.stuck}; distance from the body to the plan's spot: mean ${data.gap.mean.toFixed(1)} blocks, max ${data.gap.max.toFixed(0)}`);
  return out;
}

export {JOB_GOOD};

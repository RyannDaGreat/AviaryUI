// Frontier harness: what the hire switch (v8/hire.js) did in a run, as flat counts per seed (summed across seeds by the comparison script), and how long house repairs waited (any run, hire on or off).
// A sim-day is a month, so waits are in months.

/** Skill bins for the report: a builder skill in [0, 100] falls in bin floor(skill / SKILL_BIN) (the last bin holds 100). */
const SKILL_BIN = 25, SKILL_BINS = 4, INCOME_BINS = 4;

/** Pure function. The bin of a value in [0, 1) or [0, 100]: min(bins - 1, floor(v / width)). @example binOf(60, SKILL_BIN, SKILL_BINS) // 2 */
const binOf = (v, width, bins) => Math.min(bins - 1, Math.floor(v / width));

/**
 * Pure function. Months each rebuilt or mended house waited, from the storm (or damage) that took it to the repair: one row per "building_repaired" event of a house whose cause is a logged event.
 * @param {{day: number, kind: string, cause: number, data: object}[]} events
 * @returns {number[]}
 * @example repairWaits([{day: 5, kind: "hazard", cause: -1, data: {}}, {day: 9, kind: "building_repaired", cause: 0, data: {kind: "house"}}]) // [4]
 */
export function repairWaits(events) {
  const out = [];
  for (const e of events) if (e.kind === "building_repaired" && e.data.kind === "house" && e.cause >= 0 && events[e.cause]) out.push(e.day - events[e.cause].day);
  return out;
}

/**
 * Pure function. Flat per-seed numbers: repairWaitSum and repairWaitN always; with `on` (the hire switch) also the decisions of households (hireDec: every decision, hireYes: those that paid) and how they split by job (build, repair, mend), by the
 * doers' mean builder skill bin (doer0..3), the hired person's skill bin (hired0..3, of those hired), by whether the household owned a tool (tool0/tool1), by income rank quartile (rank0..3), by relation (rel kin, friend, stranger), the sum of prices quoted
 * to those who hired (priceSum), the coin that moved (coinPaid, days worked), decisions where the cheapest hire cost less than their own time but the household could not pay (priced out), and the town-years.
 * @param {object[]} series - yearly snapshots (index 0 at day 0) @param {object[]} events @param {boolean} on - whether the hire switch was on
 * @returns {Object<string, number>}
 * @example hireScalars([{towns: [{alive: true}]}, {towns: [{alive: true}]}], [], true).hireDec // 0
 */
export function hireScalars(series, events, on) {
  const waits = repairWaits(events), died = events.filter(e => e.kind === "died");
  const out = {repairWaitSum: waits.reduce((s, x) => s + x, 0), repairWaitN: waits.length, popEnd: series[series.length - 1].people.alive, deathsAll: died.length, starvedDeaths: died.filter(e => e.data.cause === "starvation").length,
    housesDone: events.filter(e => e.kind === "building_done" && e.data.kind === "house").length, townYearsAll: series.slice(1).reduce((s, snap) => s + snap.towns.filter(t => t.alive !== false).length, 0)};
  if (!on) return out;
  const add = (key, by = 1) => { out[key] = (out[key] || 0) + by; };
  out.hireTownYears = series.slice(1).reduce((s, snap) => s + snap.towns.filter(t => t.alive !== false).length, 0);
  for (const key of ["hireDec", "hireYes", "hirePricedOut", "hirePriceSum", "hireCoinPaid", "hireDaysWorked", "hireEnded"]) out[key] = 0;
  for (const e of events) {
    if (e.kind === "hire_ended") { add("hireEnded"); add("hireCoinPaid", e.data.paid); add("hireDaysWorked", e.data.days); add("hireEnd_" + e.data.why.replace(/[^a-z]+/g, "_"), 1); continue; }
    if (e.kind !== "hire_decision") continue;
    const d = e.data, yes = d.choice === "hire" ? 1 : 0, cut = [["job", d.job], ["doer", binOf(d.doerSkill, SKILL_BIN, SKILL_BINS)], ["tool", d.doerTool], ["rank", binOf(d.incomeRank, 1 / INCOME_BINS, INCOME_BINS)]];
    add("hireDec"); add("hireYes", yes);
    for (const [name, v] of cut) { add("hireDec_" + name + v); add("hireYes_" + name + v, yes); }
    if (yes) {
      add("hirePriceSum", d.price); add("hireDecDays", d.days); add("hireRel_" + d.rel); add("hireHired" + binOf(d.hiredSkill, SKILL_BIN, SKILL_BINS)); add("hireHiredTool" + d.hiredTool);
      add("hireWageSum", d.wage);
    } else if (d.numbers.cheapest !== undefined && d.numbers.cheapest < d.numbers.selfCost) add("hirePricedOut");
  }
  return out;
}

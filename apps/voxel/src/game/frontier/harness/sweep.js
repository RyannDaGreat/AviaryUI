// Frontier seed sweep: runs one iteration over many seeds in parallel worker threads, computes the metric suite per seed, and judges the
// result against the kill / statistical criteria (thresholds from agents/.scratchpad/frontier295/ideas/08_red_team.md section 6).
// The worker is this same file (see the bottom). Iterations come from ../index.js (`iterations`) or, for tests, from any module path.
import {Worker, isMainThread, parentPort, workerData} from "node:worker_threads";
import {cpus} from "node:os";
import {pathToFileURL} from "node:url";
import {isAbsolute, resolve} from "node:path";
import {performance} from "node:perf_hooks";
import {synthWalks} from "./walks.js";
import {hireScalars} from "./hirestats.js";
import {ID} from "../v8/data.js";
import {
  populationStats, deathStats, priceStats, wealthStats, wealthSplit, moneyDrift, specialization, goodsTrades, monopoly, trade, eventStats, nonStationarity,
  seedDivergence, median, mean, percentile,
} from "./metrics.js";

/** Default worker count ceiling: the machine is shared with many other agents, so 16 busy workers is the polite CPU share (override with `workers`). */
const DEFAULT_MAX_WORKERS = 16;
/** Fields that may legitimately be negative (world coordinates). Every other number in a snapshot must be finite and >= 0. */
const SIGNED_FIELDS = new Set(["x", "z", "crossings"]); // crossings: [x, z, total] rows of a town (paths switch), the cell coordinates can be negative
/** The throughput criterion is quoted for a 10-town world. */
const THROUGHPUT_TOWNS = 10;
const MS_PER_SECOND = 1000;

// ---------------------------------------------------------------- running one seed

/**
 * Command. Runs one seed to completion (advances a fresh sim; no other state touched).
 *
 * @param {{id: string, create: Function}} iteration - adapter iteration
 * @param {string} seed
 * @param {{years?: number, options?: object}} [opt] - years to simulate (default 100); options go to iteration.create
 * @returns {{seed: string, series: object[], events: object[], hash: number, ms: number}} series = one SNAPSHOT per year, index 0 at day 0
 * @example runSeed(iterations.v1, "s1", {years: 100, options: {towns: 5}}) // -> {seed: "s1", series: [101 snapshots], events: [...], hash: 123456, ms: 840}
 */
export function runSeed(iteration, seed, {years = 100, options = {}} = {}) {
  const {walk, ...createOptions} = options; // walk: "synthetic" sends the sim a synthetic world layer's crossings every month (walks.js; v8 with the paths switch on), "day" the same with crossings that follow the stand-in day (walks.js); it is not an option of the iteration
  if (walk !== undefined && walk !== "synthetic" && walk !== "day") throw new Error("runSeed: walk must be \"synthetic\" or \"day\", got " + JSON.stringify(walk));
  const t0 = performance.now(), sim = iteration.create(seed, createOptions), series = [sim.snapshot()], perYear = series[0].daysPerYear, jobs = Object.keys(series[0].jobKinds), walked = {seconds: 0, blocks: 0, personMonths: 0}; // walked: what the world layer says people walked, whatever the sim does with it
  for (let y = 0; y < years; y++) {
    if (walk) for (let m = 0; m < perYear; m++) { // a month at a time, so the world layer can say where people walked
      sim.step(1);
      for (const {town, crossings, persons} of synthWalks(sim, jobs, {day: walk === "day"})) {
        for (const id in persons) { walked.seconds += persons[id].seconds; walked.blocks += persons[id].blocks; walked.personMonths++; }
        sim.command({kind: "walked", town, crossings, persons});
      }
    } else sim.step(perYear);
    const snap = sim.snapshot();
    if (walk && y < years - 1) for (const t of snap.towns) if (t.paths) { t.paths = {cells: t.paths.cells.length}; t.crossings = t.crossings.length; } // the lists are long and only the last year's are kept
    series.push(snap);
  }
  return {seed, series, events: sim.events(0), hash: sim.hash(), ms: performance.now() - t0, walked: walk ? walked : null};
}

/**
 * Pure function. Path measures of a v8 run with the paths switch on (null when the snapshots carry no paths): paths bought per town-year, cells made, coin paid, households per purchase, the biggest payer's share of a
 * purchase, hours saved a month per living person (the hours the bought cells save at the rates they had when bought, over the people alive at the end), the share of the crossings that fall on a made path in the last year's snapshot.
 * @example pathScalars(series, events) // {pathDealsPerTownYear: 0.8, pathCellsPerTownYear: 21, pathCoinPerTownYear: 9, pathPayersPerDeal: 3.1, pathTopPayerShare: 0.55, pathHoursPerPersonMonth: 0.004, pathCoveredShare: 0.3}
 */
export function pathScalars(series, events) {
  const last = series[series.length - 1];
  if (!last.towns.some(t => t.paths)) return null;
  const townYears = series.slice(1).reduce((s, snap) => s + snap.towns.filter(t => t.alive !== false).length, 0), deals = events.filter(e => e.kind === "path_made");
  const sum = f => deals.reduce((s, e) => s + f(e), 0), alive = last.people.alive;
  const covered = last.towns.reduce((s, t) => s + (t.crossings.length ? t.paths.cells.length : 0), 0), seen = last.towns.reduce((s, t) => s + t.crossings.length, 0);
  return {
    pathDealsPerTownYear: deals.length / townYears, pathCellsPerTownYear: sum(e => e.data.numbers.cells) / townYears, pathCoinPerTownYear: sum(e => e.data.numbers.paid) / townYears,
    pathPayersPerDeal: deals.length ? sum(e => e.data.payers.length) / deals.length : 0, pathTopPayerShare: deals.length ? sum(e => Math.max(...e.data.payers.map(p => p.pay)) / e.data.numbers.paid) / deals.length : 0,
    pathHoursPerPersonMonth: alive ? sum(e => e.data.numbers.hoursSavedPerMonth) / alive : 0, pathCoveredShare: seen ? covered / seen : 0,
  };
}

/**
 * Pure function. What the towns made per person-year over the run, per good ({producedPerPersonYear_grain: ...}): the towns' produced totals in the last snapshot over the people alive at the end of each year (null when the snapshots have no `produced`).
 * @example producedScalars([{towns: [{produced: {grain: 0}}], people: {alive: 10}}, {towns: [{produced: {grain: 50}}], people: {alive: 10}}]) // {populationEnd: 10, producedPerPersonYear_grain: 5}
 */
export function producedScalars(series) {
  const last = series[series.length - 1], personYears = series.slice(1).reduce((s, snap) => s + (snap.people?.alive ?? 0), 0);
  if (!last.towns.length || !last.towns[0].produced || !personYears) return null;
  const goods = Object.keys(last.towns[0].produced);
  return {populationEnd: last.people.alive, ...Object.fromEntries(goods.map(g => ["producedPerPersonYear_" + g, last.towns.reduce((s, t) => s + t.produced[g], 0) / personYears]))};
}

/**
 * Pure function. Walking measures of a run with a world layer (null without one): hours the world layer says each named person walked a month (walkHoursPerPersonMonth), blocks (walkBlocksPerPersonMonth), and with the walkCredit
 * switch on the work hours the sim lost to it (walkWorkHoursLostPerPersonMonth: the hours of the work month taken by walking, over the same person-months).
 * @example walkScalars([{towns: [{walked: {hoursLost: 6, personMonths: 12}}]}], {seconds: 7200, blocks: 8000, personMonths: 12}) // {walkHoursPerPersonMonth: 0.1667, walkBlocksPerPersonMonth: 666.7, walkWorkHoursLostPerPersonMonth: 0.5}
 */
export function walkScalars(series, walked) {
  if (!walked || !walked.personMonths) return null;
  const lost = series[series.length - 1].towns.reduce((s, t) => (t.walked ? {hours: s.hours + t.walked.hoursLost, months: s.months + t.walked.personMonths} : s), {hours: 0, months: 0});
  return {walkHoursPerPersonMonth: walked.seconds / 3600 / walked.personMonths, walkBlocksPerPersonMonth: walked.blocks / walked.personMonths, ...(lost.months ? {walkWorkHoursLostPerPersonMonth: lost.hours / lost.months} : {})};
}

// ---------------------------------------------------------------- hard fails

/**
 * Pure function. Lists every numeric leaf in a value that is undefined, NaN, infinite or negative (fields in SIGNED_FIELDS may be negative).
 * Paths have array indices replaced by [] so one broken field is reported once, at its first occurrence.
 *
 * @param {*} value - a SNAPSHOT or any JSON
 * @param {string} [path]
 * @returns {Array<{path: string, value: *}>}
 * @example badNumbers({towns: [{pop: -1, x: -5}, {pop: NaN}]}) // [{path: "towns[].pop", value: -1}]
 */
export function badNumbers(value, path = "") {
  const found = new Map(), walk = (v, p, key) => {
    if (v === undefined) found.has(p) || found.set(p, v);
    else if (typeof v === "number") { if (!Number.isFinite(v) || (v < 0 && !SIGNED_FIELDS.has(key))) found.has(p) || found.set(p, v); }
    else if (Array.isArray(v)) v.forEach(x => walk(x, p + "[]", key));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, p ? p + "." + k : k, k);
  };
  walk(value, path, "");
  return [...found].map(([p, v]) => ({path: p, value: v}));
}

/**
 * Pure function. Hard failures of a seed's series: bad numbers in any snapshot (first year each path breaks) and money not constant when reported.
 *
 * @param {object[]} series
 * @returns {string[]} human-readable failure lines, empty if clean
 * @example hardFails(series) // ["year 5: towns[].price.grain = NaN", "money changed 100000 -> 99990 at year 7"]
 */
export function hardFails(series) {
  const seen = new Set(), out = [];
  series.forEach((snap, year) => {
    for (const b of badNumbers(snap)) if (!seen.has(b.path)) { seen.add(b.path); out.push("year " + year + ": " + b.path + " = " + b.value); }
    if (snap.money !== undefined && series[0].money !== undefined && snap.money !== series[0].money && !seen.has("money")) {
      seen.add("money");
      out.push("money changed " + series[0].money + " -> " + snap.money + " at year " + year);
    }
  });
  return out;
}

// ---------------------------------------------------------------- per-seed summary

/**
 * Pure function. All metrics of one seed, plus `scalars`: the flat numbers the criteria read (booleans as 0/1, absent = null).
 *
 * @param {object[]} series
 * @param {object[]} events
 * @returns {{metrics: object, scalars: Object<string, number|null>}}
 * @example summarizeSeed(series, events).scalars // {extinctEver: 0, giniEnd: 0.41, specializationMean: 0.52, ...}
 */
export function summarizeSeed(series, events) {
  const metrics = {
    population: populationStats(series), deaths: deathStats(series), prices: priceStats(series), wealth: wealthStats(series),
    money: moneyDrift(series), specialization: specialization(series), goodsTrades: goodsTrades(series), monopoly: monopoly(series), trade: trade(series),
    events: eventStats(events, series), nonStationarity: nonStationarity(series),
  };
  const m = metrics, flag = b => (b ? 1 : 0);
  const scalars = {
    extinctEver: flag(m.population.extinctEver.length > 0), worldZeroYears: m.population.worldZeroYears,
    worldRatioInBand: m.population.worldRatioInBand, starvationShare: m.deaths.starvationShareAfterSettle,
    deathsPerPersonYear: m.deaths.deathsPerPersonYear, priceCvMedian: m.prices.cvMedian, limitCycleShare: m.prices.limitCycleShare,
    anyLimitCycle: flag(m.prices.anyLimitCycle), giniEnd: m.wealth.giniEnd, topTownWealthShare: m.wealth.topTownWealthShare,
    treasuryShare: m.wealth.treasuryShare, moneyMaxAbsChange: m.money?.maxAbsChange ?? null, moneyPerCapitaDrift: m.money?.perCapitaDrift ?? null,
    specializationMean: m.specialization.mean, distinctDominant: m.specialization.distinctDominant, jsMean: m.specialization.jsMean,
    townsWithTrade: m.goodsTrades?.townsWithTrade ?? null, tradeVariety: m.goodsTrades?.variety ?? null, goodsJs: m.goodsTrades?.goodsJs ?? null,
    maxMonopolyShare: m.monopoly?.maxShare ?? null, isolatedTowns: m.trade.isolatedTowns?.length ?? null, roadProgressEnd: m.trade.progressEnd,
    notablePer5Years: m.events.notablePerTownPer5Years, fano: m.events.fanoMedian, jobSwitchesPerPersonYear: m.events.jobSwitchesPerPersonYear,
    nonStationarity: m.nonStationarity.mean, ...wealthSplit(series[series.length - 1]),
  };
  return {metrics, scalars};
}

// ---------------------------------------------------------------- criteria

/**
 * Pure function. Compares a value with a threshold. op is one of "<", "<=", ">", ">=", "in" (threshold [lo, hi], inclusive). Throws on an unknown op.
 *
 * @param {string} op
 * @param {number} value
 * @param {number|number[]} threshold
 * @returns {boolean}
 * @example compare(">=", 0.4, 0.4) // true
 * @example compare("in", 0.9, [0.25, 0.75]) // false
 */
export function compare(op, value, threshold) {
  if (value === null || value === undefined || Number.isNaN(value)) return false;
  switch (op) {
    case "<": return value < threshold;
    case "<=": return value <= threshold;
    case ">": return value > threshold;
    case ">=": return value >= threshold;
    case "in": return value >= threshold[0] && value <= threshold[1];
    default: throw new Error("compare: unknown op " + op);
  }
}

// Criterion = {name, why, scalar (key in a seed's scalars), agg, op, threshold, seedTest?}.
//   agg "median" / "mean": aggregate the scalar over seeds, then compare with (op, threshold).
//   agg "share": fraction of seeds whose scalar passes seedTest {op, threshold}; that fraction is compared with (op, threshold).
// Seeds that threw are excluded here (the "no hard fails" kill criterion catches them); a scalar that is null on a seed that ran fails its criterion.

/** Kill criteria: failing any of these means "stop and rethink" (08_red_team section 7). */
export const KILL_CRITERIA = [
  {name: "no hard fails", scalar: "failed", agg: "mean", op: "<=", threshold: 0,
    why: "A thrown error, NaN/negative number or money leak in any seed is a bug, not balance."},
  {name: "extinction", scalar: "extinctEver", agg: "mean", op: "<=", threshold: 0.05,
    why: "P1: a town dying out in more than 5% of seeds means the food/birth loop is not self-regulating."},
  {name: "world extinction", scalar: "worldZeroYears", agg: "share", seedTest: {op: ">", threshold: 0}, op: "<=", threshold: 0,
    why: "The whole world dying in any seed is never acceptable."},
  {name: "population band", scalar: "worldRatioInBand", agg: "share", seedTest: {op: ">=", threshold: 0.95}, op: ">=", threshold: 0.95,
    why: "P1: world population ratio vs year 0 must stay within [0.3, 4] at 95% of yearly checkpoints in 95% of seeds."},
  {name: "limit cycles", scalar: "anyLimitCycle", agg: "mean", op: "<=", threshold: 0.3,
    why: "P2: price limit cycles (autocorr peak > 0.5 at lag 2..20 and CV > 0.3) in more than 30% of seeds means greedy best response needs replacing."},
  // P3, pre-registered 2026-12-28 before any sweep was scored with it (replaces the all-jobs index, now a stat below; report section 19)
  {name: "towns with a trade", scalar: "townsWithTrade", agg: "share", seedTest: {op: ">=", threshold: 0.5}, op: ">=", threshold: 0.8,
    why: "P3: in 80% of seeds at least half of all town-years have a trade (5+ goods workers, one goods job holds half of them): most towns are 'the X town'."},
  {name: "trade variety", scalar: "tradeVariety", agg: "share", seedTest: {op: ">=", threshold: 0.5}, op: ">=", threshold: 0.8,
    why: "P3 between towns: in 80% of seeds, distinct trades / min(goods jobs, trade towns) >= 0.5 on average, so at most every second trade town copies another."},
  {name: "distinct dominant jobs", scalar: "distinctDominant", agg: "share", seedTest: {op: ">=", threshold: 2}, op: ">=", threshold: 0.8,
    why: "P3: at least 2 different dominant jobs among towns in 80% of seeds, else all towns converge on the same profession."},
];

/** Statistical criteria: tuned from the first honest run, then frozen (08_red_team section 6). */
export const STAT_CRITERIA = [
  {name: "all-jobs specialization (old P3)", scalar: "specializationMean", agg: "share", seedTest: {op: ">=", threshold: 0.4}, op: ">=", threshold: 0.8,
    why: "The kill criterion until 2026-12-28, kept for comparison: mean index 1 - H/log2(K) over all jobs >= 0.4 in 80% of seeds. Food and service jobs dominate it."},
  {name: "starvation share", scalar: "starvationShare", agg: "median", op: "<", threshold: 0.25,
    why: "Starvation should be under 25% of deaths after year 10 (median seed); more means the world lives on the edge of famine."},
  {name: "price CV", scalar: "priceCvMedian", agg: "median", op: "<", threshold: 0.6,
    why: "Median good's rolling 5-year price coefficient of variation under 0.6; above it prices are noise."},
  {name: "gini", scalar: "giniEnd", agg: "share", seedTest: {op: "in", threshold: [0.25, 0.75]}, op: ">=", threshold: 0.9,
    why: "Final wealth Gini in [0.25, 0.75] in at least 90% of seeds: some inequality, no feudal collapse."},
  {name: "top-town money share", scalar: "topTownWealthShare", agg: "median", op: "<", threshold: 0.6,
    why: "The richest town should hold under 60% of all money (median seed)."},
  {name: "event rate", scalar: "notablePer5Years", agg: "share", seedTest: {op: ">=", threshold: 1}, op: ">=", threshold: 0.9,
    why: "At least 1 notable event per town per 5 years in 90% of seeds, else the world is boring."},
  {name: "event burstiness", scalar: "fano", agg: "median", op: ">", threshold: 1,
    why: "Fano factor of yearly notable events above 1 (clustered, story-like); ~0 is a metronome."},
  {name: "throughput", scalar: "simYearsPerSecPer10Towns", agg: "median", op: ">=", threshold: 50,
    why: "At least 50 sim-years per second for a 10-town world (median seed), so 1000x catch-up and big sweeps stay cheap."},
];

/**
 * Pure function. Judges a sweep against criteria. Each row: {name, value, threshold (text), pass, kill, why, note?}.
 * value = the aggregate (median / mean / share) over seeds that ran; pass is false if the value is null (metric absent from some seed; `note` says how many).
 *
 * @param {{seeds: Array<{scalars: object, error?: string}>}} results - runSweep output
 * @param {object[]} [criteria] - default KILL_CRITERIA then STAT_CRITERIA
 * @returns {{rows: object[], killFailed: boolean, allPass: boolean}}
 * @example evaluate(sweep).rows[0] // {name: "no hard fails", value: 0, threshold: "<= 0", pass: true, kill: true, why: "..."}
 */
export function evaluate(results, criteria = [...KILL_CRITERIA, ...STAT_CRITERIA]) {
  const ran = results.seeds.filter(s => !s.error);
  const rows = criteria.map(c => {
    const kill = KILL_CRITERIA.includes(c), all = c.scalar === "failed" ? results.seeds : ran;
    const raw = all.map(s => s.scalars?.[c.scalar] ?? null), missing = raw.filter(v => v === null).length;
    let value = null, note;
    if (!raw.length) note = "no seeds ran";
    else if (missing) note = "metric absent in " + missing + " of " + raw.length + " seeds";
    else if (c.agg === "median") value = median(raw);
    else if (c.agg === "mean") value = mean(raw);
    else if (c.agg === "share") value = raw.filter(v => compare(c.seedTest.op, v, c.seedTest.threshold)).length / raw.length;
    else throw new Error("evaluate: unknown agg " + c.agg);
    const th = Array.isArray(c.threshold) ? "[" + c.threshold.join(", ") + "]" : c.threshold;
    const seedText = c.agg === "share" ? "share(seed " + c.seedTest.op + " " + JSON.stringify(c.seedTest.threshold) + ") " : c.agg + " ";
    return {name: c.name, value, threshold: seedText + c.op + " " + th, pass: compare(c.op, value, c.threshold), kill, why: c.why, ...(note && {note})};
  });
  return {rows, killFailed: rows.some(r => r.kill && !r.pass), allPass: rows.every(r => r.pass)};
}

/**
 * Pure function. Markdown table of verdict rows (columns criterion, value, threshold, pass, kind).
 *
 * @param {object[]} rows - evaluate().rows
 * @returns {string}
 * @example formatTable([{name: "gini", value: 0.4, threshold: "x", pass: true, kill: false}]) // "| criterion | value | ... |\n|---|...\n| gini | 0.4 | ... | PASS | stat |"
 */
export function formatTable(rows) {
  const num = v => (v === null || v === undefined ? "n/a" : Number.isInteger(v) ? String(v) : v.toFixed(3));
  const lines = rows.map(r => "| " + [r.name, num(r.value) + (r.note ? " (" + r.note + ")" : ""), r.threshold, r.pass ? "PASS" : "FAIL", r.kill ? "kill" : "stat"].join(" | ") + " |");
  return ["| criterion | value | threshold | pass | kind |", "|---|---|---|---|---|", ...lines].join("\n");
}

// ---------------------------------------------------------------- loading iterations

/**
 * Query. Loads an iteration: from `iterationModule` (file URL or path) export `iterationExport` (default "default"), else from ../index.js `iterations[iterationId]`.
 *
 * @param {{iterationId?: string, iterationModule?: string, iterationExport?: string}} spec
 * @returns {Promise<object>} the iteration
 * @example await loadIteration({iterationId: "v1"}) // iterations.v1
 * @example await loadIteration({iterationModule: "tests/frontier/toy_iteration.mjs", iterationExport: "cycle"})
 */
export async function loadIteration({iterationId = "v1", iterationModule, iterationExport = "default"}) {
  if (iterationModule) {
    const url = /^file:/.test(iterationModule) ? iterationModule : pathToFileURL(isAbsolute(iterationModule) ? iterationModule : resolve(iterationModule)).href;
    const it = (await import(url))[iterationExport];
    if (!it) throw new Error("loadIteration: " + iterationModule + " has no export " + iterationExport);
    return it;
  }
  const it = (await import("../index.js")).iterations?.[iterationId];
  if (!it) throw new Error("loadIteration: no iteration " + iterationId + " in frontier/index.js");
  return it;
}

// ---------------------------------------------------------------- the sweep

/**
 * Command. Runs one seed and boils it down: a thrown error is recorded (not hidden) as `error`. Used by the workers.
 *
 * @param {object} iteration
 * @param {string} seed
 * @param {{years: number, options: object}} opt
 * @returns {{seed: string, hash: number|null, ms: number, towns: number|null, failures: string[], error?: string, scalars: object, metrics?: object, final?: object}}
 */
export function runAndSummarize(iteration, seed, opt) {
  const t0 = performance.now();
  try {
    const r = runSeed(iteration, seed, opt), failures = hardFails(r.series), {metrics, scalars} = summarizeSeed(r.series, r.events);
    Object.assign(scalars, producedScalars(r.series), walkScalars(r.series, r.walked));
    const towns = r.series[0].towns.length;
    Object.assign(scalars, pathScalars(r.series, r.events), hireScalars(r.series, r.events, ID.hire.on === 1)); // hirestats.js: house repair waits always, the hire switch's counts when it is on
    scalars.failed = failures.length ? 1 : 0;
    scalars.simYearsPerSecPer10Towns = r.ms > 0 ? (opt.years / (r.ms / MS_PER_SECOND)) * (towns / THROUGHPUT_TOWNS) : null;
    return {seed, hash: r.hash, ms: r.ms, towns, failures, scalars, metrics, final: r.series[r.series.length - 1]};
  } catch (e) {
    return {seed, hash: null, ms: performance.now() - t0, towns: null, failures: ["threw: " + (e.stack ?? e)], error: String(e.message ?? e), scalars: {failed: 1}};
  }
}

/**
 * Command. Runs many seeds in parallel worker threads (each worker re-imports the iteration) and collects the per-seed summaries.
 * A worker that crashes outside a seed (e.g. the iteration module fails to import) rejects the whole sweep.
 *
 * @param {string} iterationId - key of ../index.js `iterations`
 * @param {{seeds?: number|string[], years?: number, options?: object, workers?: number, iterationModule?: string, iterationExport?: string}} [opt]
 *   seeds: a count (seeds "s0".."sN-1") or an explicit list (default 40); years default 100; workers default min(16, cpu count).
 * @returns {Promise<{iteration: string, years: number, options: object, workers: number, wallMs: number, seeds: object[], failures: Array<{seed: string, reasons: string[]}>, divergence: object|null}>}
 * @example await runSweep("v1", {seeds: 40, years: 100, options: {towns: 5}}) // -> {seeds: [40 summaries], failures: [], ...}
 */
export async function runSweep(iterationId, {seeds = 40, years = 100, options = {}, workers, iterationModule, iterationExport} = {}) {
  const seedList = typeof seeds === "number" ? Array.from({length: seeds}, (_, i) => "s" + i) : seeds;
  if (!seedList.length) throw new Error("runSweep: no seeds");
  const count = Math.min(workers ?? Math.min(DEFAULT_MAX_WORKERS, cpus().length), seedList.length), t0 = performance.now();
  if (count < 1) throw new Error("runSweep: workers must be >= 1");
  const parts = Array.from({length: count}, (_, w) => seedList.filter((_, i) => i % count === w));
  const spec = {iterationId, iterationModule, iterationExport};
  const done = await Promise.all(parts.map(part => new Promise((ok, fail) => {
    const worker = new Worker(new URL(import.meta.url), {workerData: {frontierSweepWorker: true, spec, seeds: part, years, options}});
    worker.once("message", ok);
    worker.once("error", fail);
    worker.once("exit", code => code !== 0 && fail(new Error("sweep worker exited with code " + code)));
  })));
  const order = new Map(seedList.map((s, i) => [s, i]));
  const results = done.flat().sort((a, b) => order.get(a.seed) - order.get(b.seed));
  const finals = results.filter(r => r.final).map(r => r.final);
  return {
    iteration: iterationId, years, options, workers: count, wallMs: performance.now() - t0,
    seeds: results.map(({final, ...rest}) => rest),
    failures: results.filter(r => r.failures.length).map(r => ({seed: r.seed, reasons: r.failures})),
    divergence: seedDivergence(finals),
  };
}

/**
 * Pure function. Min / p5 / p25 / median / p75 / p95 / max of each scalar over the seeds that ran (null entries ignored).
 *
 * @param {object[]} seedResults
 * @returns {Object<string, Object<string, number|null>>}
 * @example scalarPercentiles(sweep.seeds).giniEnd // {min: 0.3, p5: 0.31, p25: 0.35, median: 0.4, p75: 0.45, p95: 0.5, max: 0.52}
 */
export function scalarPercentiles(seedResults) {
  const ran = seedResults.filter(s => !s.error), keys = [...new Set(ran.flatMap(s => Object.keys(s.scalars)))].sort(), out = {};
  for (const k of keys) {
    const v = ran.map(s => s.scalars[k] ?? null);
    out[k] = {min: percentile(v, 0), p5: percentile(v, 0.05), p25: percentile(v, 0.25), median: percentile(v, 0.5), p75: percentile(v, 0.75), p95: percentile(v, 0.95), max: percentile(v, 1)};
  }
  return out;
}

// ---------------------------------------------------------------- worker side

if (!isMainThread && workerData?.frontierSweepWorker) {
  const {spec, seeds, years, options} = workerData, iteration = await loadIteration(spec);
  parentPort.postMessage(seeds.map(seed => runAndSummarize(iteration, seed, {years, options})));
}

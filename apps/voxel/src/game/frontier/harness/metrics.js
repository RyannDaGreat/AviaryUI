// Frontier balance metrics: pure functions over a series of yearly SNAPSHOTs (index = sim year, first at day 0) and the event list.
// Contract: see ../adapter.js. A metric whose optional field is absent returns null (never a made-up number). Metrics are not state paths,
// so Math.log / Math.sqrt are fine here. No I/O anywhere in this file.

const LN2 = Math.log(2); // natural log -> bits

/** Event kinds that are NOT "notable" (routine life); every other kind counts toward the event rate. */
export const NON_NOTABLE_KINDS = ["born", "died", "job_change", "skill_milestone", "caravan_arrived", "performance"];
/** Detrending used before autocorrelation: first difference (removes slow drift and random-walk persistence that a linear fit would leave as fake cycles). */
export const DETREND = "first difference";
/** Autocorrelation lags (years): "short" catches period-2/3 flip-flop (negative), "peak" catches limit cycles (positive peak). */
export const SHORT_LAGS = [1, 2];
export const PEAK_LAGS = [2, 20];
/** A town-good is a limit cycle when its detrended price autocorrelation peaks above LIMIT_CYCLE.peak at lag 2..20 AND its rolling CV exceeds LIMIT_CYCLE.cv (a real swing, not tiny noise). */
export const LIMIT_CYCLE = {peak: 0.5, cv: 0.3};
/** Starvation share is judged after this year, so the founding-generation shake-out does not count. */
export const DEATH_SETTLE_YEAR = 10;
/** Monopoly looks at production over this many most-recent years. */
export const MONOPOLY_YEARS = 10;
/** Towns are called isolated only after roads had this many years to get built. */
export const ISOLATION_YEAR = 30;
/** Non-stationarity compares each year with this many years earlier. */
export const DRIFT_YEARS = 10;
/**
 * Goods trades (pre-registered 2026-12-28, before any sweep was scored with them). A town "has a trade" in a year when it has at least
 * TRADE_MIN_WORKERS workers in goods jobs (snapshot.jobKinds "goods": makers of non-food goods) and one goods job holds at least
 * TRADE_MAJORITY of them. Why 5: below 5 a majority is 2 people, which is noise, not an industry. Why 0.5: the job a visitor would
 * name the town for ("the mining town") employs at least half of its goods workers.
 */
export const TRADE_MIN_WORKERS = 5, TRADE_MAJORITY = 0.5;

// ---------------------------------------------------------------- generic helpers

/**
 * Pure function. Sum of a number array.
 *
 * @param {number[]} xs
 * @returns {number}
 * @example sum([1, 2, 3.5]) // 6.5
 */
export const sum = xs => xs.reduce((a, b) => a + b, 0);

/**
 * Pure function. Mean of a number array; null when empty.
 *
 * @param {number[]} xs
 * @returns {number|null}
 * @example mean([2, 4, 9]) // 5
 * @example mean([]) // null
 */
export const mean = xs => (xs.length ? sum(xs) / xs.length : null);

/**
 * Pure function. Population standard deviation; null when empty.
 *
 * @param {number[]} xs
 * @returns {number|null}
 * @example stdev([2, 4, 4, 4, 5, 5, 7, 9]) // 2
 */
export const stdev = xs => {
  if (!xs.length) return null;
  const m = mean(xs);
  return Math.sqrt(mean(xs.map(x => (x - m) * (x - m))));
};

/**
 * Pure function. Percentile with linear interpolation (p in 0..1); null when empty. Ignores null entries.
 *
 * @param {Array<number|null>} xs
 * @param {number} p - 0..1
 * @returns {number|null}
 * @example percentile([1, 2, 3, 4, 5], 0.5) // 3
 * @example percentile([10, 20], 0.25) // 12.5
 */
export function percentile(xs, p) {
  const v = xs.filter(x => x !== null && x !== undefined).sort((a, b) => a - b);
  if (!v.length) return null;
  const at = p * (v.length - 1), lo = Math.floor(at), hi = Math.ceil(at);
  return v[lo] + (v[hi] - v[lo]) * (at - lo);
}

/**
 * Pure function. Median (null entries ignored; null when nothing is left).
 *
 * @param {Array<number|null>} xs
 * @returns {number|null}
 * @example median([5, null, 1, 3]) // 3
 */
export const median = xs => percentile(xs, 0.5);

/**
 * Pure function. Gini coefficient of non-negative values (0 = equal, ->1 = one holds everything); null when empty, 0 when all zero.
 *
 * @param {number[]} xs
 * @returns {number|null}
 * @example gini([1, 1, 1, 1]) // 0
 * @example gini([0, 0, 0, 10]) // 0.75
 */
export function gini(xs) {
  if (!xs.length) return null;
  const v = [...xs].sort((a, b) => a - b), n = v.length, total = sum(v);
  if (total === 0) return 0;
  return (2 * sum(v.map((x, i) => (i + 1) * x))) / (n * total) - (n + 1) / n;
}

/**
 * Pure function. Shannon entropy in bits of a count vector (zeros ignored); null when the total is 0.
 *
 * @param {number[]} counts
 * @returns {number|null}
 * @example shannonBits([5, 5]) // 1
 * @example shannonBits([10, 0, 0]) // 0
 */
export function shannonBits(counts) {
  const total = sum(counts);
  if (total <= 0) return null;
  return -sum(counts.filter(c => c > 0).map(c => (c / total) * (Math.log(c / total) / LN2)));
}

/**
 * Pure function. Jensen-Shannon divergence in bits (base 2, range 0..1) between two count vectors of equal length; null if either is empty.
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number|null}
 * @example jsDivergence([1, 0], [0, 1]) // 1
 * @example jsDivergence([3, 1], [3, 1]) // 0
 */
export function jsDivergence(a, b) {
  const ta = sum(a), tb = sum(b);
  if (ta <= 0 || tb <= 0) return null;
  const pa = a.map(x => x / ta), pb = b.map(x => x / tb), mid = pa.map((x, i) => (x + pb[i]) / 2);
  return shannonBits(mid) - (shannonBits(pa) + shannonBits(pb)) / 2;
}

/**
 * Pure function. Autocorrelation at one lag (biased estimator: sum over pairs / total variance); null for a constant series or a lag >= length.
 *
 * @param {number[]} xs
 * @param {number} lag - in samples (years)
 * @returns {number|null}
 * @example autocorrelation([1, -1, 1, -1, 1, -1], 2) // 0.667 (period 2 repeats at lag 2)
 */
export function autocorrelation(xs, lag) {
  const n = xs.length, m = mean(xs);
  if (lag >= n) return null;
  const denom = sum(xs.map(x => (x - m) * (x - m)));
  if (denom === 0) return null;
  let num = 0;
  for (let i = 0; i + lag < n; i++) num += (xs[i] - m) * (xs[i + lag] - m);
  return num / denom;
}

/**
 * Pure function. First difference x[i+1]-x[i] (length n-1).
 *
 * @param {number[]} xs
 * @returns {number[]}
 * @example firstDifference([1, 4, 9]) // [3, 5]
 */
export const firstDifference = xs => xs.slice(1).map((x, i) => x - xs[i]);

/**
 * Pure function. Sum of |a_i - b_i| over two equal-length vectors.
 *
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number}
 * @example l1Distance([0.5, 0.5], [1, 0]) // 1
 */
export const l1Distance = (a, b) => sum(a.map((x, i) => Math.abs(x - b[i])));

/**
 * Pure function. Person-years lived across the series (trapezoid over people.alive between snapshots, years from day / daysPerYear).
 *
 * @param {object[]} series
 * @returns {number}
 * @example personYears([{day: 0, daysPerYear: 100, people: {alive: 10}}, {day: 100, daysPerYear: 100, people: {alive: 20}}]) // 15
 */
export function personYears(series) {
  let total = 0;
  for (let i = 1; i < series.length; i++) {
    total += ((series[i - 1].people.alive + series[i].people.alive) / 2) * ((series[i].day - series[i - 1].day) / series[i].daysPerYear);
  }
  return total;
}

/**
 * Pure function. Town ids in order of first appearance across the series.
 *
 * @param {object[]} series
 * @returns {number[]}
 * @example townIds([{towns: [{id: 0}, {id: 1}]}, {towns: [{id: 1}, {id: 2}]}]) // [0, 1, 2]
 */
export const townIds = series => [...new Set(series.flatMap(s => s.towns.map(t => t.id)))];

/** Pure function. Town with this id in a snapshot, or undefined. */
const townIn = (snap, id) => snap.towns.find(t => t.id === id);

/** Pure function. Counts of every key in `keys` (missing = 0). */
const countsOver = (obj, keys) => keys.map(k => obj[k] ?? 0);

/** Pure function. Sorted union of keys of the given objects. */
const unionKeys = objs => [...new Set(objs.flatMap(o => Object.keys(o)))].sort();

// ---------------------------------------------------------------- population

/**
 * Pure function. World and per-town population against year 0.
 * A town present earlier but absent from the last snapshot counts as extinct at the end. Throws if world pop is 0 at year 0.
 *
 * @param {object[]} series - yearly SNAPSHOTs
 * @param {{band?: number[]}} [opt] - band [lo, hi] for worldRatioInBand (default [0.3, 4])
 * @returns {{worldRatios: number[], worldRatioMin: number, worldRatioMax: number, worldRatioInBand: number, towns: Object<number,{min: number|null, max: number|null}>, extinctEver: number[], extinctAtEnd: number[], worldZeroYears: number}}
 *   worldRatioInBand = share of years 1..end whose ratio is inside the band.
 * @example populationStats([{towns: [{id: 0, pop: 10}]}, {towns: [{id: 0, pop: 5}]}, {towns: [{id: 0, pop: 0}]}])
 * // -> {worldRatioMin: 0, worldRatioMax: 1, extinctEver: [0], extinctAtEnd: [0], worldZeroYears: 1, ...}
 */
export function populationStats(series, {band = [0.3, 4]} = {}) {
  const world = series.map(s => sum(s.towns.map(t => t.pop)));
  if (world[0] === 0) throw new Error("populationStats: world population is 0 at year 0");
  const worldRatios = world.map(p => p / world[0]);
  const towns = {}, extinctEver = [], extinctAtEnd = [];
  const last = series[series.length - 1];
  for (const id of townIds(series)) {
    const pops = series.map(s => townIn(s, id)).filter(Boolean).map(t => t.pop);
    towns[id] = pops[0] > 0 ? {min: Math.min(...pops) / pops[0], max: Math.max(...pops) / pops[0]} : {min: null, max: null};
    if (pops.includes(0)) extinctEver.push(id);
    const end = townIn(last, id);
    if (!end || end.pop === 0) extinctAtEnd.push(id);
  }
  const checkpoints = worldRatios.slice(1);
  return {
    worldRatios, worldRatioMin: Math.min(...worldRatios), worldRatioMax: Math.max(...worldRatios),
    worldRatioInBand: checkpoints.length ? checkpoints.filter(r => r >= band[0] && r <= band[1]).length / checkpoints.length : null,
    towns, extinctEver, extinctAtEnd, worldZeroYears: world.filter(p => p === 0).length,
  };
}

// ---------------------------------------------------------------- deaths

/**
 * Pure function. Starvation share of deaths after DEATH_SETTLE_YEAR, and deaths per person-year over the whole run.
 * Needs people.deaths; starved needs people.starved (else null). Series shorter than the settle year gives null share.
 *
 * @param {object[]} series
 * @returns {{starvationShareAfterSettle: number|null, deathsAfterSettle: number|null, deathsPerPersonYear: number|null}}
 * @example deathStats(series) // {starvationShareAfterSettle: 0.1, deathsAfterSettle: 450, deathsPerPersonYear: 0.02}
 */
export function deathStats(series) {
  const last = series[series.length - 1], py = personYears(series);
  const out = {starvationShareAfterSettle: null, deathsAfterSettle: null, deathsPerPersonYear: py > 0 ? last.people.deaths / py : null};
  if (series.length <= DEATH_SETTLE_YEAR) return out;
  const settled = series[DEATH_SETTLE_YEAR], deaths = last.people.deaths - settled.people.deaths;
  out.deathsAfterSettle = deaths;
  if (deaths > 0 && last.people.starved !== undefined) out.starvationShareAfterSettle = (last.people.starved - settled.people.starved) / deaths;
  return out;
}

// ---------------------------------------------------------------- prices

/**
 * Pure function. Median over rolling windows of stdev/mean for one price series; null when shorter than the window or all windows have mean 0.
 *
 * @param {number[]} prices - yearly
 * @param {number} window - years per window
 * @returns {number|null}
 * @example rollingCv([10, 10, 10, 10, 10], 5) // 0
 * @example rollingCv([5, 15, 5, 15, 5], 5) // 0.4 (stdev 4.9 over mean 9)
 */
export function rollingCv(prices, window) {
  const cvs = [];
  for (let i = 0; i + window <= prices.length; i++) {
    const w = prices.slice(i, i + window), m = mean(w);
    if (m > 0) cvs.push(stdev(w) / m);
  }
  return median(cvs);
}

/**
 * Pure function. Oscillation of a yearly series, after DETREND (first difference).
 * minShort = most negative autocorrelation at lags SHORT_LAGS (flip-flop); peak/peakLag = largest autocorrelation at lags PEAK_LAGS
 * (the upper lag is capped at length-2 of the differenced series, because beyond that too few pairs remain). All null if the differenced series is constant or too short.
 *
 * @param {number[]} prices
 * @returns {{minShort: number|null, peak: number|null, peakLag: number|null}}
 * @example oscillation([10, 16, 10, 4, 10, 16, 10, 4, 10, 16, 10, 4, 10, 16, 10, 4]) // {minShort: -0.9, peak: 0.8, peakLag: 4}  (4-year cycle)
 */
export function oscillation(prices) {
  const d = firstDifference(prices), maxLag = Math.min(PEAK_LAGS[1], d.length - 2);
  const acf = lag => (lag <= maxLag ? autocorrelation(d, lag) : null);
  const short = SHORT_LAGS.map(acf).filter(v => v !== null);
  let peak = null, peakLag = null;
  for (let lag = PEAK_LAGS[0]; lag <= maxLag; lag++) {
    const v = acf(lag);
    if (v !== null && (peak === null || v > peak)) { peak = v; peakLag = lag; }
  }
  return {minShort: short.length ? Math.min(...short) : null, peak, peakLag};
}

/**
 * Pure function. Price stability per good: rolling-window CV and oscillation per town, plus the limit-cycle flag.
 * Limit cycle (per town-good) = oscillation peak > LIMIT_CYCLE.peak AND rolling CV > LIMIT_CYCLE.cv.
 * Per good, cv = median over towns of each town's median-over-windows CV. cvMedian = median over goods. anyLimitCycle = any town-good flagged.
 *
 * @param {object[]} series
 * @param {{window?: number}} [opt] - rolling window in years (default 5)
 * @returns {{goods: Object<string,{cv: number|null, towns: Object<number,{cv: number|null, minShort: number|null, peak: number|null, peakLag: number|null, limitCycle: boolean}>, limitCycleTowns: number}>, cvMedian: number|null, limitCycleShare: number|null, anyLimitCycle: boolean}}
 * @example priceStats(series).goods.grain.towns[0] // {cv: 0.42, minShort: -0.9, peak: 0.8, peakLag: 4, limitCycle: true}
 */
export function priceStats(series, {window = 5} = {}) {
  const goods = {}, flags = [];
  for (const good of unionKeys(series.flatMap(s => s.towns.map(t => t.price)))) {
    const towns = {};
    for (const id of townIds(series)) {
      const prices = series.map(s => townIn(s, id)?.price?.[good]).filter(p => p !== undefined);
      if (!prices.length) continue;
      const cv = rollingCv(prices, window), osc = oscillation(prices);
      const limitCycle = osc.peak !== null && cv !== null && osc.peak > LIMIT_CYCLE.peak && cv > LIMIT_CYCLE.cv;
      towns[id] = {cv, ...osc, limitCycle};
      flags.push(limitCycle);
    }
    const entries = Object.values(towns);
    goods[good] = {cv: median(entries.map(e => e.cv)), towns, limitCycleTowns: entries.filter(e => e.limitCycle).length};
  }
  return {
    goods, cvMedian: median(Object.values(goods).map(g => g.cv)),
    limitCycleShare: flags.length ? flags.filter(Boolean).length / flags.length : null, anyLimitCycle: flags.some(Boolean),
  };
}

// ---------------------------------------------------------------- wealth and money

/**
 * Pure function. Wealth distribution. giniEnd/giniByYear from people.coins (null if absent); topTownWealthShare from town.wealth at the last
 * year (null if absent); treasuryShare = sum of town treasuries / snapshot.money at the last year (null if money absent or 0).
 *
 * @param {object[]} series
 * @returns {{giniEnd: number|null, giniByYear: Array<number|null>, giniMean: number|null, topTownWealthShare: number|null, treasuryShare: number|null}}
 * @example wealthStats(series) // {giniEnd: 0.41, topTownWealthShare: 0.38, treasuryShare: 0.2, ...}
 */
export function wealthStats(series) {
  const last = series[series.length - 1];
  const giniByYear = series.map(s => (s.people.coins ? gini(s.people.coins) : null));
  const wealths = last.towns.map(t => t.wealth);
  const wealthTotal = wealths.every(w => w !== undefined) ? sum(wealths) : null;
  return {
    giniEnd: giniByYear[giniByYear.length - 1], giniByYear, giniMean: mean(giniByYear.filter(g => g !== null)),
    topTownWealthShare: wealthTotal > 0 ? Math.max(...wealths) / wealthTotal : null,
    treasuryShare: last.money > 0 ? sum(last.towns.map(t => t.treasury)) / last.money : null,
  };
}

/** Age in whole years from which a resident counts as an adult in wealthSplit (the v8 ADULT_AGE; the harness has no iteration constants). */
const ADULT_YEARS = 18;

/**
 * Pure function. The last year's coin split three more ways than the person Gini: adult-only Gini, household Gini (coin summed per household), the share of adults with
 * 0 coin, and the share of married couples (both alive in the same town, the two partners' coin summed) with 0 coin. Needs towns[].residents and towns[].households (null when absent).
 *
 * @param {object} last - the last SNAPSHOT
 * @returns {{giniAdultEnd: number|null, giniHouseholdEnd: number|null, zeroAdultShare: number|null, zeroCoupleShare: number|null}}
 * @example wealthSplit(last) // {giniAdultEnd: 0.88, giniHouseholdEnd: 0.8, zeroAdultShare: 0.3, zeroCoupleShare: 0.1}
 */
export function wealthSplit(last) {
  if (!last.towns.every(t => t.residents && t.households)) return {giniAdultEnd: null, giniHouseholdEnd: null, zeroAdultShare: null, zeroCoupleShare: null};
  const adults = [], households = [], couples = [];
  for (const t of last.towns) {
    const coin = new Map(t.residents.map(r => [r.id, r.coin]));
    adults.push(...t.residents.filter(r => r.age >= ADULT_YEARS));
    households.push(...t.households.map(h => sum(h.members.map(id => coin.get(id)))));
    couples.push(...t.residents.filter(r => r.partner !== null && r.id < r.partner && coin.has(r.partner)).map(r => r.coin + coin.get(r.partner)));
  }
  const zeroShare = xs => (xs.length ? xs.filter(x => x === 0).length / xs.length : null);
  return {giniAdultEnd: gini(adults.map(r => r.coin)), giniHouseholdEnd: gini(households), zeroAdultShare: zeroShare(adults.map(r => r.coin)), zeroCoupleShare: zeroShare(couples)};
}

/**
 * Pure function. Money conservation and inflation proxy. maxAbsChange = largest |money[t] - money[t-1]| (0 if closed);
 * perCapita = money / people.alive per year; perCapitaDrift = last / first - 1. Null when snapshot.money is absent.
 *
 * @param {object[]} series
 * @returns {{maxAbsChange: number, perCapita: number[], perCapitaDrift: number|null}|null}
 * @example moneyDrift(series) // {maxAbsChange: 0, perCapita: [100, 95, ...], perCapitaDrift: -0.2}
 */
export function moneyDrift(series) {
  if (series.some(s => s.money === undefined)) return null;
  const perCapita = series.map(s => (s.people.alive > 0 ? s.money / s.people.alive : null));
  let maxAbsChange = 0;
  for (let i = 1; i < series.length; i++) maxAbsChange = Math.max(maxAbsChange, Math.abs(series[i].money - series[i - 1].money));
  const [first, last] = [perCapita[0], perCapita[perCapita.length - 1]];
  return {maxAbsChange, perCapita, perCapitaDrift: first > 0 && last !== null ? last / first - 1 : null};
}

// ---------------------------------------------------------------- specialization

/**
 * Pure function. Specialization of a job-count vector: 1 - H/log2(K) (0 = uniform, 1 = one job); null if no people; 1 if only one key exists.
 *
 * @param {number[]} counts - one entry per job key (all keys given count, idle and children included)
 * @returns {number|null}
 * @example concentration([10, 0, 0]) // 1
 * @example concentration([5, 5]) // 0
 */
export function concentration(counts) {
  const h = shannonBits(counts);
  if (h === null) return null;
  return counts.length <= 1 ? 1 : 1 - h / (Math.log(counts.length) / LN2);
}

/**
 * Pure function. Job specialization. Uses ALL keys of town.jobs (nothing excluded; an iteration that wants idle/children ignored must omit them).
 * K for the entropy normalisation = the union of job keys across towns in that year. Dominant job = largest count (first key alphabetically on ties).
 * jsMean* = mean pairwise Jensen-Shannon divergence (base 2) between towns' job counts.
 *
 * @param {object[]} series
 * @returns {{byTown: Object<number,Array<number|null>>, mean: number|null, meanEnd: number|null, dominantEnd: Object<number,string|null>, distinctDominant: number, jsMean: number|null, jsMeanEnd: number|null}}
 * @example specialization(series).dominantEnd // {0: "farmer", 1: "miner", 2: "smith"}
 */
export function specialization(series) {
  const byTown = {}, jsByYear = [];
  for (const id of townIds(series)) byTown[id] = [];
  for (const snap of series) {
    const keys = unionKeys(snap.towns.map(t => t.jobs)), vecs = {};
    for (const id of Object.keys(byTown)) {
      const t = townIn(snap, +id);
      vecs[id] = t ? countsOver(t.jobs, keys) : null;
      byTown[id].push(vecs[id] ? concentration(vecs[id]) : null);
    }
    const present = Object.values(vecs).filter(Boolean), js = [];
    for (let i = 0; i < present.length; i++) for (let j = i + 1; j < present.length; j++) js.push(jsDivergence(present[i], present[j]));
    jsByYear.push(mean(js.filter(v => v !== null)));
  }
  const last = series[series.length - 1], keys = unionKeys(last.towns.map(t => t.jobs)), dominantEnd = {};
  for (const t of last.towns) {
    const c = countsOver(t.jobs, keys);
    dominantEnd[t.id] = sum(c) > 0 ? keys[c.indexOf(Math.max(...c))] : null;
  }
  const endVals = last.towns.map(t => byTown[t.id][byTown[t.id].length - 1]).filter(v => v !== null);
  return {
    byTown, mean: mean(Object.values(byTown).flat().filter(v => v !== null)), meanEnd: mean(endVals), dominantEnd,
    distinctDominant: new Set(Object.values(dominantEnd).filter(Boolean)).size,
    jsMean: mean(jsByYear.filter(v => v !== null)), jsMeanEnd: jsByYear[jsByYear.length - 1],
  };
}

// ---------------------------------------------------------------- monopoly

/**
 * Pure function. Production concentration over the last MONOPOLY_YEARS years (differences of cumulative town.produced).
 * Per good: maxShare = biggest single town's share of world output; gini = Gini of the towns' outputs. Null if any town lacks `produced`.
 *
 * @param {object[]} series
 * @returns {{goods: Object<string,{maxShare: number|null, gini: number|null, total: number}>, maxShare: number|null}|null}
 * @example monopoly(series).goods.grain // {maxShare: 0.34, gini: 0.05, total: 3000}
 */
export function monopoly(series) {
  const last = series[series.length - 1], start = series[Math.max(0, series.length - 1 - MONOPOLY_YEARS)];
  if (last.towns.some(t => !t.produced)) return null;
  const goods = {};
  for (const good of unionKeys(last.towns.map(t => t.produced))) {
    const out = last.towns.map(t => t.produced[good] - (townIn(start, t.id)?.produced?.[good] ?? 0)), total = sum(out);
    goods[good] = {maxShare: total > 0 ? Math.max(...out) / total : null, gini: gini(out), total};
  }
  return {goods, maxShare: Math.max(...Object.values(goods).map(g => g.maxShare ?? 0))};
}

// ---------------------------------------------------------------- goods trades (pre-registered kill metric)

/**
 * Pure function. Goods-trade specialization and between-town variety. Needs snapshot.jobKinds ({job: "food"|"goods"|"service"}); null without it.
 * Per year: a town's trade = its largest goods job if it has >= TRADE_MIN_WORKERS goods workers and that job holds >= TRADE_MAJORITY of them.
 * - townsWithTrade = share of all alive town-years (pop > 0) that have a trade (towns without an industry count as "no trade").
 * - variety = mean over years with >= 2 trade towns of distinct trades / min(goods job count, trade towns): 1 = no two towns share a trade.
 * - goodsJs = mean over years of the mean pairwise Jensen-Shannon divergence of goods-job counts between towns with >= TRADE_MIN_WORKERS
 *   goods workers. Reported only: with 4-16 workers per town, sampling noise alone gives 0.16-0.56, more than the 0.24 of two towns with
 *   different majority trades, so it cannot be a pass/fail test.
 *
 * @param {object[]} series
 * @returns {{townsWithTrade: number|null, variety: number|null, goodsJs: number|null, tradesEnd: Object<number, string|null>}|null}
 * @example goodsTrades(series) // {townsWithTrade: 0.67, variety: 1, goodsJs: 0.71, tradesEnd: {0: null, 1: "miner", 2: "smith"}}
 */
export function goodsTrades(series) {
  if (series.some(s => !s.jobKinds)) return null;
  let townYears = 0, withTrade = 0, tradesEnd = {};
  const varieties = [], jsYears = [];
  for (const snap of series) {
    const goodsJobs = Object.keys(snap.jobKinds).filter(j => snap.jobKinds[j] === "goods").sort();
    const trades = [], vecs = [];
    tradesEnd = {};
    for (const t of snap.towns) {
      if (!(t.pop > 0)) continue;
      townYears++;
      const c = goodsJobs.map(j => t.jobs[j] || 0), total = sum(c), top = Math.max(0, ...c);
      const trade = total >= TRADE_MIN_WORKERS && top >= TRADE_MAJORITY * total ? goodsJobs[c.indexOf(top)] : null;
      tradesEnd[t.id] = trade;
      if (trade) { withTrade++; trades.push(trade); }
      if (total >= TRADE_MIN_WORKERS) vecs.push(c);
    }
    if (trades.length >= 2) varieties.push(new Set(trades).size / Math.min(goodsJobs.length, trades.length));
    const js = [];
    for (let i = 0; i < vecs.length; i++) for (let j = i + 1; j < vecs.length; j++) js.push(jsDivergence(vecs[i], vecs[j]));
    if (js.length) jsYears.push(mean(js));
  }
  return {townsWithTrade: townYears ? withTrade / townYears : null, variety: mean(varieties), goodsJs: mean(jsYears), tradesEnd};
}

// ---------------------------------------------------------------- trade

/**
 * Pure function. Road and trade state.
 * trafficPerYear[i] = goods carried over all edges in year i+1 (null if no edge reports traffic); progressMean[i] = mean edge progress per snapshot (null if no edges).
 * isolatedTowns (null if the series is not longer than ISOLATION_YEAR): towns, at the end, with no incident edge that has progress > 0
 * and (when traffic is reported) positive traffic since ISOLATION_YEAR. Without traffic fields, progress alone decides.
 *
 * @param {object[]} series
 * @returns {{trafficPerYear: Array<number>|null, progressMean: Array<number|null>, progressEnd: number|null, isolatedTowns: number[]|null}}
 * @example trade(series) // {trafficPerYear: [0, 50, ...], progressEnd: 1, isolatedTowns: []}
 */
export function trade(series) {
  const last = series[series.length - 1];
  const reportsTraffic = last.edges.length > 0 && last.edges.every(e => e.traffic !== undefined);
  const progressMean = series.map(s => mean(s.edges.map(e => e.progress)));
  const total = s => sum(s.edges.map(e => e.traffic));
  const trafficPerYear = reportsTraffic ? series.slice(1).map((s, i) => total(s) - total(series[i])) : null;
  let isolatedTowns = null;
  if (series.length > ISOLATION_YEAR + 1) {
    const base = series[ISOLATION_YEAR];
    const alive = e => e.progress > 0 && (!reportsTraffic || e.traffic - (base.edges.find(b => b.id === e.id)?.traffic ?? 0) > 0);
    isolatedTowns = last.towns.filter(t => !last.edges.some(e => (e.a === t.id || e.b === t.id) && alive(e))).map(t => t.id);
  }
  return {trafficPerYear, progressMean, progressEnd: progressMean[progressMean.length - 1], isolatedTowns};
}

// ---------------------------------------------------------------- events

/**
 * Pure function. Event statistics. Year of an event = floor(day / daysPerYear); events at or after the last snapshot's year are counted in `outOfRange`, not bucketed.
 * Town-level only (town -1 world events are in the histogram but not in per-town rates). notablePerTownPer5Years = notable events / (towns * years) * 5.
 * fanoMedian = median over towns of variance/mean of the yearly notable counts (>1 bursty, ~0 metronome; null for towns with no notable events).
 * jobSwitchesPerPersonYear = job_change events / person-years.
 *
 * @param {object[]} events - EVENTs
 * @param {object[]} series
 * @returns {{kinds: Object<string,number>, notableByTownYear: Object<number,number[]>, notablePerTownPer5Years: number|null, fanoMedian: number|null, fanoByTown: Object<number,number|null>, jobSwitchesPerPersonYear: number|null, outOfRange: number}}
 * @example eventStats(events, series).kinds // {born: 120, hazard: 6, ...}
 */
export function eventStats(events, series) {
  const years = series.length - 1, last = series[series.length - 1], dpy = last.daysPerYear;
  const kinds = {}, notableByTownYear = {};
  for (const t of last.towns) notableByTownYear[t.id] = new Array(years).fill(0);
  let outOfRange = 0;
  for (const e of events) {
    kinds[e.kind] = (kinds[e.kind] ?? 0) + 1;
    if (NON_NOTABLE_KINDS.includes(e.kind) || e.town < 0) continue;
    const year = Math.floor(e.day / dpy), row = notableByTownYear[e.town];
    if (!row) continue; // event of a town absent at the end (abandoned): kept in `kinds` only
    if (year < years) row[year]++; else outOfRange++;
  }
  const rows = Object.values(notableByTownYear), fanoByTown = {};
  for (const [id, row] of Object.entries(notableByTownYear)) {
    const m = mean(row);
    fanoByTown[id] = m > 0 ? stdev(row) ** 2 / m : null;
  }
  const py = personYears(series);
  return {
    kinds, notableByTownYear, outOfRange, fanoByTown,
    notablePerTownPer5Years: rows.length && years > 0 ? (sum(rows.map(sum)) / (rows.length * years)) * 5 : null,
    fanoMedian: median(Object.values(fanoByTown)),
    jobSwitchesPerPersonYear: py > 0 ? (kinds.job_change ?? 0) / py : null,
  };
}

// ---------------------------------------------------------------- change over time

/**
 * Pure function. Non-stationarity: mean over towns of the L1 distance between a town's job-share vector at year t and t-DRIFT_YEARS.
 * A frozen steady state scores ~0. mean = average over all years t >= DRIFT_YEARS; null if the series is not longer than DRIFT_YEARS.
 *
 * @param {object[]} series
 * @returns {{mean: number|null, byYear: number[]}}
 * @example nonStationarity(series) // {mean: 0.18, byYear: [0.12, 0.2, ...]}
 */
export function nonStationarity(series) {
  const byYear = [];
  for (let t = DRIFT_YEARS; t < series.length; t++) {
    const keys = unionKeys([...series[t].towns, ...series[t - DRIFT_YEARS].towns].map(x => x.jobs)), dists = [];
    for (const now of series[t].towns) {
      const then = townIn(series[t - DRIFT_YEARS], now.id), a = countsOver(now.jobs, keys), b = then ? countsOver(then.jobs, keys) : null;
      if (b && sum(a) > 0 && sum(b) > 0) dists.push(l1Distance(a.map(x => x / sum(a)), b.map(x => x / sum(b))));
    }
    if (dists.length) byYear.push(mean(dists));
  }
  return {mean: mean(byYear), byYear};
}

/**
 * Pure function. Seed divergence: mean pairwise distance between seeds' final worlds. A world vector = towns' job shares (each town a vector over
 * the global job list, towns sorted lexicographically so town order does not matter, shorter worlds padded with zero towns) followed by the mean
 * price of every good divided by that good's mean over all seeds. Distance = mean absolute difference per element. Null with fewer than 2 snapshots.
 *
 * @param {object[]} finalSnapshots - last SNAPSHOT of each seed
 * @returns {{meanPairwise: number}|null}
 * @example seedDivergence([finalSeedA, finalSeedB]) // {meanPairwise: 0.07}  (0 = identical worlds)
 */
export function seedDivergence(finalSnapshots) {
  if (finalSnapshots.length < 2) return null;
  const jobs = unionKeys(finalSnapshots.flatMap(s => s.towns.map(t => t.jobs)));
  const goods = unionKeys(finalSnapshots.flatMap(s => s.towns.map(t => t.price)));
  const nTowns = Math.max(...finalSnapshots.map(s => s.towns.length));
  const worldMeanPrice = goods.map(g => mean(finalSnapshots.flatMap(s => s.towns.map(t => t.price[g]).filter(p => p !== undefined))));
  const vectors = finalSnapshots.map(s => {
    const shares = s.towns.map(t => { const c = countsOver(t.jobs, jobs), tot = sum(c); return tot > 0 ? c.map(x => x / tot) : c; });
    while (shares.length < nTowns) shares.push(jobs.map(() => 0));
    shares.sort((a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; });
    const prices = goods.map((g, i) => {
      const ps = s.towns.map(t => t.price[g]).filter(p => p !== undefined);
      return ps.length && worldMeanPrice[i] > 0 ? mean(ps) / worldMeanPrice[i] : 0;
    });
    return [...shares.flat(), ...prices];
  });
  const dists = [];
  for (let i = 0; i < vectors.length; i++) for (let j = i + 1; j < vectors.length; j++) dists.push(l1Distance(vectors[i], vectors[j]) / vectors[i].length);
  return {meanPairwise: mean(dists)};
}

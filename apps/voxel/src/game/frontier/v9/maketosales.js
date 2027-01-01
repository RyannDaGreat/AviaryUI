// Frontier v9 make to sales (switch makeToSales, econ17; theory23's rule 'BAKE TO SALES, THE RULE' and BS1 bar, not approved by the owner; far only; default 0).
// PROBLEM: a maker's planned output is his full capacity and nothing in the far counts his stock, so a good that does not spoil and sells below capacity piles up for 100 years (a baker's bread, a sawyer's planks).
// RULE, per maker n and output good g (units, not centi): D = his expected daily demand, h = his household's daily use (units he keeps at home), S = his unsold stock (his household store plus his listing).
//   D learns from the buyers: D <- D + LAMBDA (sold today + his share of today's SHORT units - D); D starts at his capacity on his first day in the job. Short units: the units of orders for g left unfilled whose bid >= the cheapest ask (split equally over the town's makers of g).
//   He makes m = max(0, min(capacity, D + h + RESERVE_DAYS (D + h) - S)) today. His input order buys for m (the ratio m / capacity of his last day), not for capacity. The share of the day not worked (capacity - m) / capacity is IDLE and is counted (mtsStats).
// Levels (one rule, a list of jobs; switch values are only 0 or 1, so two flags): makeToSales = bakers (level 1); makeToSalesAll = every daily maker (a job with an output) except farmers (a crop is sown a season ahead: no rule written) and hunters (a hunt is a whole deer or nothing) (level 2).
// STAND-INS (invented): LAMBDA 1/7 a day, RESERVE_DAYS 2, h = what the maker's household kept of his own output (learned at the same rate), idle time simply idle.
import {ID, J, JOB, JOBS} from "./data.js";

export const LAMBDA = 1 / 7, RESERVE_DAYS = 2;
/** Per job name: {days: maker-days the rule ran, idle: sum of the idle share, short: units short, sold: units sold}. Measurement only (read by probes). */
export const mtsStats = {};

/**
 * Pure function. Whether job index j works to sales at switch level `level`.
 * @example jobWorksToSales(1, J.baker) // true
 * @example jobWorksToSales(1, J.sawyer) // false
 * @example jobWorksToSales(2, J.farmer) // false
 * @example jobWorksToSales(0, J.baker) // false
 */
export function jobWorksToSales(level, j) {
  const spec = JOB[JOBS[j]];
  if (level === 1) return j === J.baker;
  return level === 2 && !!spec && !!spec.out && !spec.herd && j !== J.farmer;
}

/** Query (reads ID.v9.makeToSales, ID.v9.makeToSalesAll). The level of the rule: 2 with makeToSalesAll, else 1 with makeToSales, else 0. */
export const mtsLevel = () => (ID.v9.makeToSalesAll ? 2 : ID.v9.makeToSales ? 1 : 0);

/** Query (reads the switches). Whether job index j works to sales now. */
export const mtsOn = j => jobWorksToSales(mtsLevel(), j);

/**
 * Pure function. One step of an exponential memory: x moves a share `rate` of the way to `signal`.
 * @example learnStep(10, 3, 1 / 7) // 9 (10 + (3 - 10) / 7)
 * @example learnStep(0, 7, 1 / 7) // 1
 */
export const learnStep = (x, signal, rate) => x + rate * (signal - x);

/**
 * Pure function. Units to make today: what he expects to sell and use (D + h), plus what refills the reserve of RESERVE_DAYS days (RESERVE_DAYS (D + h) - S), never below 0 and never above capacity.
 * @param {number} D expected daily demand, units @param {number} h household daily use, units @param {number} S unsold stock, units @param {number} capacity most he can make today, units @returns {number} units
 * @example unitsToMake(10, 2, 5, 100) // 31 (12 expected + 2 x 12 reserve - 5 in stock)
 * @example unitsToMake(10, 2, 500, 100) // 0 (a pile above the reserve: nothing made until it sells down)
 * @example unitsToMake(10, 2, 0, 20) // 20 (capped by capacity)
 */
export const unitsToMake = (D, h, S, capacity) => Math.max(0, Math.min(capacity, D + h + RESERVE_DAYS * (D + h) - S));

/**
 * Command. Today's plan of maker n in job j (units): updates his memory n.mts = {job, D, h, kept, ratio} and the idle books, returns the units to make today. His first day in a job starts D at capacity (as today's sim). Mutates n.mts and mtsStats.
 * @param {number} capacity units he could make today @param {number} stock his unsold stock of the good, units
 */
export function mtsPlan(n, j, capacity, stock) {
  if (!n.mts || n.mts.job !== j) n.mts = {job: j, D: capacity, h: 0, kept: 0, ratio: 1};
  const s = n.mts;
  s.h = learnStep(s.h, s.kept, LAMBDA); s.kept = 0;
  const m = unitsToMake(s.D, s.h, stock, capacity);
  s.ratio = capacity > 0 ? m / capacity : 1;
  const st = mtsStats[JOBS[j]] ??= {days: 0, idle: 0, short: 0, sold: 0};
  st.days++; st.idle += capacity > 0 ? 1 - s.ratio : 0;
  return m;
}

/** Query (reads ID.v9.makeToSales). The share of his capacity maker n in job j plans to make (his last day's m / capacity), 1 when the rule is off or he has no memory yet: what his input order scales by. */
export const mtsRatio = (n, j) => (mtsOn(j) && n.mts && n.mts.job === j ? n.mts.ratio : 1);

/**
 * Command. After the day's auction for good g: every maker of g who works to sales learns his demand: units he sold today plus his share of the units short.
 * @param {object[]} list the town's people @param {number} g good id @param {number} outId id of the good a job makes (job index -> good id) @param {object[]} sellers the day's listings [{c: [id, centi, askK], who}] @param {Map} before listing -> centi before the auction @param {number} shortUnits units short today @param {number} Q centi per unit
 */
export function mtsDemand(list, g, outOf, sellers, before, shortUnits, Q) {
  const makers = list.filter(m => m.mts && m.mts.job === m.job && outOf(m.job) === g);
  if (!makers.length) return;
  const share = shortUnits / makers.length;
  for (const m of makers) {
    const sold = sellers.reduce((s, x) => (x.who === m ? s + (before.get(x) - x.c[1]) / Q : s), 0);
    m.mts.D = learnStep(m.mts.D, sold + share, LAMBDA);
    const st = mtsStats[JOBS[m.job]] ??= {days: 0, idle: 0, short: 0, sold: 0};
    st.sold += sold; st.short += share;
  }
}

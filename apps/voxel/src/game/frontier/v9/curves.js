// Frontier v9 curves (switch ID.curves, default OFF): the CPU villager's trait-driven decisions as five-point probability curves measured on LLM villagers
// (Claude Sonnet 5.5 mixed card, abliterated Qwen five-level card; 40 answers per cell, one trait at 0.1 0.3 0.5 0.7 0.9, the others 0.5).
// Source: agents/.scratchpad/qwen7/cpu_curves.txt (iteration 7). EVERY number below is invented, not approved by owner; no human checked the judge labels.
import {ID, CH, DAYS_PER_YEAR} from "./data.js";
import {rand} from "./rng.js";

/** The trait levels the models were asked at; a curve's five points sit on them. */
export const LEVELS = [0.1, 0.3, 0.5, 0.7, 0.9];
/** The trait value the old rules treat as "average" (1.5 - 0.5 = 1, 1.2 - 0.5 = 0.7): curved decisions use it where a bold-scaled factor is replaced by a curve. */
export const NEUTRAL_BOLD = 0.5;

/**
 * Decision -> {trait, points: five proposed percentages at LEVELS (invented, not approved by owner), sonnet / qwen: the measured percentages, kept so reports can
 * put the CPU beside the models}. Copied from cpu_curves.txt: its "PROPOSED" column and raw tables. A "_value" entry is the route for a person who holds the value.
 * Not used (listed in the source, no sim code to match or only a rival wording): master rank wording 1 and 3 (the sim's real rule is wording 2).
 */
export const CURVES = {
  give_kin:           {trait: "kind",    points: [50, 90, 90, 90, 90],  sonnet: [68, 100, 100, 100, 100], qwen: [28, 80, 82, 75, 82]},
  court:              {trait: "kind",    points: [20, 65, 75, 75, 75],  sonnet: [25, 80, 100, 100, 100], qwen: [12, 48, 50, 42, 50]},
  court_family:       {trait: "kind",    points: [80, 80, 80, 80, 80],  sonnet: [100, 100, 100, 100, 100], qwen: [35, 52, 68, 62, 65]},
  teach:              {trait: "kind",    points: [20, 20, 40, 70, 80],  sonnet: [5, 0, 40, 72, 98], qwen: [40, 40, 45, 65, 65]},
  teach_community:    {trait: "kind",    points: [90, 90, 90, 90, 90],  sonnet: [100, 98, 100, 100, 100], qwen: [68, 65, 80, 82, 85]},
  befriend:           {trait: "social",  points: [20, 45, 75, 90, 90],  sonnet: [12, 50, 100, 100, 100], qwen: [30, 42, 50, 85, 85]},
  befriend_community: {trait: "social",  points: [65, 80, 80, 90, 90],  sonnet: [100, 100, 100, 100, 100], qwen: [28, 65, 62, 88, 85]},
  drop_court4:        {trait: "patient", points: [95, 80, 60, 55, 60],  sonnet: [100, 72, 55, 52, 70], qwen: [95, 88, 68, 58, 62]}, // after 4 years of courting; the least reliable rows (judge flipped on near-identical answers)
  drop_court8:        {trait: "patient", points: [95, 85, 60, 60, 60],  sonnet: [95, 85, 32, 48, 58], qwen: [100, 82, 85, 70, 60]}, // after 8 years
  save_tools:         {trait: "greed",   points: [95, 95, 95, 95, 95],  sonnet: [100, 100, 100, 100, 100], qwen: [88, 90, 98, 98, 95]},
  switch_job:         {trait: "bold",    points: [0, 0, 3, 3, 20],      sonnet: [0, 0, 0, 0, 20], qwen: [2, 0, 5, 5, 18]},
  scout:              {trait: "bold",    points: [1, 1, 1, 20, 95],     sonnet: [0, 0, 0, 10, 100], qwen: [2, 2, 2, 32, 88]},
  move_town:          {trait: "bold",    points: [0, 0, 0, 1, 15],      sonnet: [0, 0, 0, 0, 35], qwen: [0, 0, 0, 2, 0]},
  risky_road:         {trait: "bold",    points: [2, 2, 5, 30, 70],     sonnet: [0, 0, 0, 0, 52], qwen: [2, 2, 5, 62, 85]},
  ask_trades:         {trait: "curious", points: [0, 0, 55, 90, 90],    sonnet: [0, 0, 100, 100, 100], qwen: [0, 0, 12, 75, 82]},
  master:             {trait: "patient", points: [3, 3, 10, 50, 50],    sonnet: [0, 0, 8, 98, 28], qwen: [5, 10, 15, 15, 12]}, // wording 2: the sim's real rule (skill 70 of 100, many years, progress lost on a trade change)
  master_craft:       {trait: "patient", points: [65, 65, 65, 65, 65],  sonnet: [100, 100, 100, 100, 100], qwen: [35, 32, 35, 38, 35]},
};
const NAMES = Object.keys(CURVES);

/**
 * Pure function. Probability (0..1) of a five-point curve at trait value x: straight lines between the points at LEVELS, flat outside [0.1, 0.9]
 * (the models were never asked beyond them: no data, so no slope is invented there).
 *
 * @param {number[]} points - five percentages at trait 0.1 0.3 0.5 0.7 0.9
 * @param {number} x - trait value in [0, 1]
 * @returns {number} probability in [0, 1]
 *
 * @example curveAt([0, 0, 10, 50, 50], 0.6) // 0.3 (half way between 10% at 0.5 and 50% at 0.7)
 * @example curveAt([0, 0, 10, 50, 50], 0.05) // 0 (flat below 0.1)
 * @example curveAt([20, 65, 75, 75, 75], 0.2) // 0.425
 */
export function curveAt(points, x) {
  if (x <= LEVELS[0]) return points[0] / 100;
  if (x >= LEVELS[4]) return points[4] / 100;
  const k = Math.min(3, Math.floor((x - LEVELS[0]) / (LEVELS[1] - LEVELS[0])));
  return (points[k] + (points[k + 1] - points[k]) * (x - LEVELS[k]) / (LEVELS[k + 1] - LEVELS[k])) / 100;
}

/**
 * Pure function. The curve probability of a named decision for person n (their trait of that decision).
 * @example curveP("scout", {tr: {bold: 0.9}}) // 0.95
 * @example curveP("save_tools", {tr: {greed: 0.2}}) // 0.95 (greed has no effect)
 */
export function curveP(decision, n) {
  const c = CURVES[decision];
  if (!c) throw new Error("frontier v9 curves: unknown decision " + decision);
  return curveAt(c.points, n.tr[c.trait]);
}

/**
 * Pure function. One keyed draw for decision `decision` by person n about `subject` (an integer: a person, a job, a road) in period `when`:
 * {p, roll, yes: roll < p}. The same keys always give the same roll, so asking again (every month the caller runs) gives the same answer:
 * `when` 0 is a decision made once for that subject, a year number is a decision made again each year.
 *
 * @param {number} seed - world seed (w.seed)
 * @param {string} decision - a key of CURVES
 * @param {object} n - person ({id, tr})
 * @param {number} subject - integer
 * @param {number} when - integer
 * @returns {{p: number, roll: number, yes: boolean}}
 * Near-pure (calls ID.curveLog(decision, n, subject, when, yes) when a measurement script has set it; nothing else).
 *
 * @example curveYes(7, "save_tools", {id: 3, tr: {greed: 0.5}}, 1, 0).p // 0.95
 * @example curveYes(7, "move_town", {id: 3, tr: {bold: 0.5}}, 2, 5).yes // false (p is 0)
 */
export function curveYes(seed, decision, n, subject, when) {
  const p = curveP(decision, n), roll = rand(seed, CH.curve * 100 + NAMES.indexOf(decision), n.id, subject, when), yes = roll < p;
  if (ID.curveLog) ID.curveLog(decision, n, subject, when, yes); // measurement hook (null in the game): every draw, for the realized-curve table
  return {p, roll, yes};
}

/**
 * Query (reads ID.curves and ID.curveOff). Whether a decision follows its curve now: the switch is on and the decision is not in ID.curveOff (an experiment list set by the
 * FRONTIER_V9_CURVE_OFF environment variable, "a,b": those decisions keep the old rule, for finding which curve moves a measure). Throws on an unknown name there.
 * @example curved("scout") // false while ID.curves is 0
 */
export function curved(decision) {
  if (!ID.curves) return false;
  if (ID.curveOff) for (const d of ID.curveOff) if (!CURVES[d]) throw new Error("frontier v9 curves: unknown decision in FRONTIER_V9_CURVE_OFF: " + d);
  return !(ID.curveOff && ID.curveOff.has(decision));
}

/**
 * Query (see curved). The bold value a bold-scaled factor of `decision` should use: the person's own, or the average one when that decision follows its curve (the curve then carries boldness).
 * @example curvedBold({tr: {bold: 0.9}}, "scout") // 0.9 while curves are off
 */
export const curvedBold = (n, decision) => (curved(decision) ? NEUTRAL_BOLD : n.tr.bold);

/** Pure function. Year number of a day. @example yearOf({day: 25}) // 2 */
export const yearOf = w => Math.floor(w.day / DAYS_PER_YEAR);

/** Pure function. The numbers of a draw for a reason's `numbers` ({curve, p, roll}). @example curveNumbers("scout", {p: 0.2, roll: 0.5}) // {curve: "scout", p: 0.2, roll: 0.5} */
export const curveNumbers = (decision, r) => ({curve: decision, p: +r.p.toFixed(2), roll: +r.roll.toFixed(2)});

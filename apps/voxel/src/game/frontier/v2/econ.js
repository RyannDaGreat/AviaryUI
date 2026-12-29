// Frontier v2 production function, shared by world creation (starting size) and the day step (job board, work).
import {G, JOBS, JOB, SITE_K, POOR_SITE, WORKPLACE_MULT, WORKPLACE_SLOTS, TOOL_BONUS, GOOD, MEALS} from "./data.js";

/** Pure function. Site richness a job works at in a town (POOR_SITE if the town has none). */
function richness(t, j) { const site = JOB[JOBS[j]].site; return site ? Math.max(POOR_SITE, t.res[site]) : 1; }

/**
 * Pure function. Units of output per day of L average workers of job j in town t (skill factor 1, tools if the town has them, average season).
 * Site jobs fall off as 1 / (1 + L / SITE_K); the first WORKPLACE_SLOTS x workplaces workers get WORKPLACE_MULT.
 *
 * @example output(t, J.farmer, 10) // about 34 for a rich plains town with two farms
 */
export function output(t, j, L) {
  if (L <= 0) return 0;
  const spec = JOB[JOBS[j]], rich = richness(t, j);
  const fall = spec.site ? 1 / (1 + L / SITE_K) : 1;
  const slots = (t.workplaces[j] || 0) * WORKPLACE_SLOTS;
  const wp = (Math.min(L, slots) * WORKPLACE_MULT + Math.max(0, L - slots)) / L;
  const tools = spec.tools && t.stock[G.tools] > 0 ? TOOL_BONUS : 1;
  return L * spec.base * rich * fall * wp * tools;
}

/** Share of residents who can work the food sites (the rest are children, elders, builders, woodcutters...). */
const FOOD_HANDS = 0.45;
/** Largest size scanned: site food tends to base x richness x SITE_K per job (under 200 meals), far below this. */
const SCAN_MAX = 400;
/** A starting town begins at most at this share of the residents its food sites can feed. */
const START_FILL = 0.75;

/**
 * Pure function. Largest number of residents a town's own fields and fishing grounds feed when FOOD_HANDS of them work there with
 * workshops and tools (no trade): the starting size cap, so no town starts above what its land carries.
 *
 * @param {{res: object, workplaces: object, stock: number[]}} t - town (only res is read for site output)
 * @returns {number}
 *
 * @example foodCapacity({res: {fertile: 0.95, fish: 0.2}, workplaces: {}, stock: [0]}) // about 80
 */
export function foodCapacity(t) {
  // a fully equipped town: every food worker in a workshop slot, tools in store
  const equipped = {res: t.res, workplaces: {[JOBS.indexOf("farmer")]: Infinity, [JOBS.indexOf("fisher")]: Infinity}, stock: new Array(Object.keys(G).length).fill(1)};
  const meals = L => {
    let best = 0;
    for (let a = 0; a <= L; a++) best = Math.max(best, output(equipped, JOBS.indexOf("farmer"), a) * GOOD.grain.food + output(equipped, JOBS.indexOf("fisher"), L - a) * GOOD.fish.food);
    return best;
  };
  let best = 0;
  for (let P = 1; P <= SCAN_MAX; P++) if (meals(Math.floor(P * FOOD_HANDS)) >= P * MEALS.adult) best = P;
  return best;
}

/** Pure function. Starting residents for a town: the drawn size, at most START_FILL of its food capacity. @example startPop(t, 50) // 38 for a poor forest town */
export function startPop(t, drawn) { return Math.min(drawn, Math.floor(foodCapacity(t) * START_FILL)); }

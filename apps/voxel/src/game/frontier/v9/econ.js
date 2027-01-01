// Frontier v4 (copied from v3; v4 adds the blight factor) production function, shared by world creation (starting size) and the day step (job board, work).
import {G, mealsPerUnit, JOBS, JOB, SITE_K, POOR_SITE, WORKPLACE_MULT, WORKPLACE_SLOTS, TOOL_BONUS, GOOD, MEALS, GOODS_RICH_POWER, GOODS_SITES, GOODS_SITE_K, GUILD_GAIN,
  GUILD_HALF, GUILD_JOBS, FOOD_WORKS, ID, J, FARM_V2, CELLS_PER_RICHNESS} from "./data.js";
import {baseOf} from "./rates.js";
import {expectedChop} from "./hunt.js";

/**
 * Pure function. Site yield factor of a job in a town: richness (0 under SITE_MIN: no such site, no such work; else at least POOR_SITE), raised to GOODS_RICH_POWER on forest, stone and ore sites; 1 for workshop jobs.
 * @example richness({res: {forest: 0.3}}, J.woodcutter) // 0.09
 * @example richness({res: {fish: 0.02}}, J.fisher) // 0
 * @example richness({res: {fertile: 0.3}}, J.farmer) // 0.3
 */
export function richness(t, j) {
  const site = JOB[JOBS[j]].site;
  if (!site) return 1;
  if (t.res[site] < ID.siteMin) return 0;
  const r = Math.max(POOR_SITE, t.res[site]);
  return GOODS_SITES.includes(site) ? r ** GOODS_RICH_POWER : r;
}

/**
 * Pure function. Farm and fishing output factor of the first n food works (v5).
 * @example worksYield(0) // 1
 * @example worksYield(1) // 1.3 (a mill)
 * @example worksYield(4) // 2.925 (mill 1.3 x granary 1 x irrigation 1.5 x plough teams 1.5)
 */
export function worksYield(n) { let k = 1; for (let i = 0; i < n; i++) k *= FOOD_WORKS[i].yield; return k; }

/**
 * Pure function. Food spoilage factor of the first n food works (v5).
 * @example worksSpoil(1) // 1
 * @example worksSpoil(2) // 0.3 (a granary)
 */
export function worksSpoil(n) { let k = 1; for (let i = 0; i < n; i++) k *= FOOD_WORKS[i].spoil; return k; }

/** Pure function. Guild factor for L workers of job j: 1 + GUILD_GAIN x L / (L + GUILD_HALF) for workshop crafts, else 1. @example guild(J.smith, 8) // 1.25 */
export function guild(j, L) { return GUILD_JOBS.includes(JOBS[j]) ? 1 + GUILD_GAIN * L / (L + GUILD_HALF) : 1; }

/**
 * Pure function. Units of output per day of L average workers of job j in town t (skill factor 1, tools if the town has them, average season).
 * Site jobs fall off as 1 / (1 + L / SITE_K); the first WORKPLACE_SLOTS x workplaces workers get WORKPLACE_MULT; workshop crafts get the guild factor.
 *
 * @example output(t, J.farmer, 10) // about 34 for a rich plains town with two farms
 */
export function output(t, j, L) {
  if (L <= 0) return 0;
  const spec = JOB[JOBS[j]], rich = richness(t, j);
  if (spec.herd) return expectedChop(t.herd, L); // hunt.js: a hunter's chop is what the town's herd gives, not a site rate: no deer, no chop
  if ((ID.v9.farmLand || ID.v9.farmFlat) && ID.v9.farmV2 && !ID.v9.farmOldRate && j === J.farmer) { // farmLand: the crop is the game's, the same on every arable cell; richness only counts the cells in reach, shared by the farmers
    // farmRF1 drops foodMult (FOOD_WORKS mill 1.3, irrigation 1.5, plough teams 1.5): the near has no mill, irrigation or plough; when one is built near and measured, its term returns
    const blightK = t.blight * (ID.v9.farmRF1 ? 1 : t.foodMult), held = ID.v9.farmFlat ? 1 : Math.min(1, rich * CELLS_PER_RICHNESS / (FARM_V2.cellsInTime * L)); // held: each farmer's cells as a share of the cells their time can hold
    return L * baseOf(JOBS[j]) * held * blightK;
  }
  const fall = spec.site ? 1 / (1 + L / (GOODS_SITES.includes(spec.site) ? GOODS_SITE_K : SITE_K)) : 1;
  const slots = (t.workplaces[j] || 0) * WORKPLACE_SLOTS;
  const wp = (Math.min(L, slots) * WORKPLACE_MULT + Math.max(0, L - slots)) / L;
  const tools = spec.tools && t.stock[G.tools] > 0 && !(ID.v9.farmV2 && j === J.farmer) ? TOOL_BONUS : 1; // farmV2: a farmer's tool is their own (mind.js toolK), not the town's stock
  const blight = spec.site === "fertile" || spec.site === "fish" ? t.blight * t.foodMult : 1; // v4: a blight cuts farm and fishing yields for a while; v5: food works raise them
  return L * baseOf(JOBS[j]) * rich * fall * wp * tools * guild(j, L) * blight;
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
  const equipped = {res: t.res, workplaces: {[JOBS.indexOf("farmer")]: Infinity, [JOBS.indexOf("fisher")]: Infinity}, stock: new Array(Object.keys(G).length).fill(1), blight: 1, foodMult: 1}; // blight 1: no blight (v4); no food works (v5)
  const meals = L => {
    let best = 0;
    for (let a = 0; a <= L; a++) best = Math.max(best, output(equipped, JOBS.indexOf("farmer"), a) * mealsPerUnit(G.grain) + output(equipped, JOBS.indexOf("fisher"), L - a) * GOOD.fish.food);
    return best;
  };
  let best = 0;
  for (let P = 1; P <= SCAN_MAX; P++) if (meals(Math.floor(P * FOOD_HANDS)) >= P * MEALS.adult) best = P;
  return best;
}

/** Pure function. Starting residents for a town: the drawn size, at most START_FILL of its food capacity. @example startPop(t, 50) // 38 for a poor forest town */
export function startPop(t, drawn) { return Math.min(drawn, Math.floor(foodCapacity(t) * START_FILL)); }

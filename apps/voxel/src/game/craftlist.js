/**
 * The crafting list: every recipe checked against what the player carries and the stations in reach. Pure data for the crafting panel.
 * No grid and no shapes: a recipe is a list of ingredients and a station, nothing else.
 */
import {items, ITEM} from "./items.js";
import {specName, specKey} from "./describe.js";

/**
 * Query. One recipe against the pack and the stations.
 *
 * @param {{out: string, n: number, in: Array<[string, number]>, station: string}} recipe
 * @param {{count: (spec: string) => number}} inv - the inventory (only `count` is used)
 * @param {Set<string>} stations - stations in reach ("bench", "kiln", "forge")
 * @returns {{r: object, name: string, label: string, can: boolean, stationOk: boolean, missing: Array<{name: string, have: number, n: number}>, chain: null}}
 *   `label` is the name to show (see `craftRows`: it names the first ingredient when several recipes make the same thing).
 *   `missing` lists the ingredients the pack lacks (with how many it has and needs). `chain` is null here; `craftRows` fills it from the planner.
 *
 * @example craftRow({out: "torch", n: 4, in: [["stick", 1], ["coal", 1]], station: "hand"}, {count: k => k === "stick" ? 5 : 0}, new Set()).missing // [{name: "Coal", have: 0, n: 1}]
 */
export function craftRow(recipe, inv, stations) {
  const stationOk = recipe.station === "hand" || stations.has(recipe.station);
  const missing = recipe.in.map(([spec, n]) => ({name: specName(spec), have: inv.count(spec), n})).filter(m => m.have < m.n);
  const name = items[ITEM[recipe.out]].name;
  return {r: recipe, name, label: name, can: stationOk && !missing.length, stationOk, missing, chain: null};
}

/**
 * Pure function. The planner's entry for a recipe when the pack reaches its product only through a chain whose last step is this recipe, else null.
 *
 * @param {object} recipe
 * @param {Map<string, {status: string, best: {steps: Array<{recipe: object}>}}>|null} reach
 * @returns {object|null}
 *
 * @example chainOf(r, new Map([["torch", {status: "chain", best: {steps: [{recipe: r}]}}]])) // the entry, for r = the torch recipe
 * @example chainOf(r, new Map([["torch", {status: "direct", best: {steps: [{recipe: r}]}}]])) // null: one craft from the pack is not a chain
 */
export function chainOf(recipe, reach) {
  const entry = reach?.get(recipe.out);
  return entry && entry.status !== "direct" && entry.best.steps.at(-1).recipe === recipe ? entry : null;
}

/** Pure function. Sort key of a row: chains in reach first (fewer steps first), a chain that needs a station out of reach after them, no chain last. */
const chainRank = x => !x.chain ? NO_CHAIN_RANK : x.chain.best.steps.length + (x.chain.status === "station" ? CHAIN_STATION_PENALTY : 0);
/** Rank of a row with no chain: after every chain (a finite number, so two such rows subtract to 0, not NaN, in the sort). */
const NO_CHAIN_RANK = Number.MAX_SAFE_INTEGER;
/** A chain that needs a station out of reach sorts after every chain in reach: a step count no real chain reaches. */
const CHAIN_STATION_PENALTY = 1000;

/**
 * Query. The recipe rows to show, best first: what you can make now, then what is closest (fewest missing ingredients), then by name.
 * With `showAll` or a search, recipes you cannot make yet are listed too. A product with several recipes is labelled with the first ingredient of each.
 *
 * @param {Array<object>} recipes
 * @param {{count: (spec: string) => number}} inv
 * @param {Set<string>} stations
 * @param {{showAll?: boolean, needle?: string, reach?: Map<string, {status: string, best: object}>|null}} [options] - needle: lower-case text the product name must contain;
 *   reach: what the pack can reach through chains (craftplanrun.js `reachable`): a recipe that is the last step of such a chain is listed too, with `chain` set to that entry,
 *   after the ones you can make now and before the rest (fewest steps first, a missing station after the ones in reach)
 * @returns {Array<ReturnType<typeof craftRow>>}
 */
export function craftRows(recipes, inv, stations, {showAll = false, needle = "", reach = null} = {}) {
  const everything = showAll || !!needle;
  const gap = x => x.missing.length + (x.stationOk ? 0 : 1);
  const makers = new Map();
  for (const r of recipes) makers.set(r.out, (makers.get(r.out) ?? 0) + 1);
  return recipes
    .map(r => ({...craftRow(r, inv, stations), chain: chainOf(r, reach)}))
    .map(x => makers.get(x.r.out) > 1 ? {...x, label: `${x.name} (from ${specName(x.r.in[0][0])})`} : x) // two recipes for one thing must not look like a duplicate row
    .filter(x => (everything || x.can || x.chain) && (!needle || x.name.toLowerCase().includes(needle)))
    .sort((a, b) => (b.can - a.can) || (chainRank(a) - chainRank(b)) || (gap(a) - gap(b)) || a.name.localeCompare(b.name));
}

/**
 * Query. The ingredients of a recipe with how many the pack holds.
 *
 * @param {{in: Array<[string, number]>}} recipe
 * @param {{count: (spec: string) => number}} inv
 * @returns {Array<{spec: string, name: string, icon: number, have: number, n: number}>} icon: item id to draw (the first match for a tag)
 */
export const ingredientNeeds = (recipe, inv) => recipe.in.map(([spec, n]) => ({spec, name: specName(spec), icon: ITEM[specKey(spec)], have: inv.count(spec), n}));

/**
 * The craft planner on the real game: the recipes and items of the game fed to craftplan.js, the pack turned into a stock, and a plan
 * run step by step through `game.craft` (so stations, sounds and drops behave as for a hand craft). The planner itself is craftplan.js.
 */
import {items, ITEM, recipes, matchesTag} from "./items.js";
import {Inventory} from "./inventory.js";
import {stationLabel} from "./describe.js";
import {makeCatalog, makeAnalyzer} from "./craftplan.js";

/** Built on first use: every module has registered its items and recipes by then (describe.js does the same). */
let shared = null;
const tools = () => shared ?? (shared = (() => {
  const catalog = makeCatalog({recipes, keys: items.filter(d => d && !d.replacedBy).map(d => d.key), matchesTag});
  return {catalog, analyzer: makeAnalyzer(catalog)};
})());

/**
 * Query. The pack as a stock: item key to how many it holds (worn armour is not in the pack).
 *
 * @param {{slots: Array<{id: number, n: number}|null>}} inventory
 * @returns {Map<string, number>}
 */
export function stockOf(inventory) {
  const stock = new Map();
  for (const s of inventory.slots) if (s) { const key = items[s.id].key; stock.set(key, (stock.get(key) ?? 0) + s.n); }
  return stock;
}

/**
 * Query. Every item the pack can reach, with its status ("direct", "chain" or "station") and one plan. Remembered while the pack and stations stay the same.
 *
 * @param {{inventory: object, stations: () => Set<string>}} game
 * @returns {Map<string, {key: string, status: string, best: object}>}
 */
export const reachable = game => tools().analyzer.summary(stockOf(game.inventory), game.stations());

/**
 * Query. All plans (up to a handful, best first) that make one batch of an item from the pack.
 *
 * @param {{inventory: object, stations: () => Set<string>}} game
 * @param {string} key - item key
 * @returns {Array<object>}
 */
export const plansOf = (game, key) => tools().analyzer.plans(key, stockOf(game.inventory), game.stations());

/**
 * Query. Why a plan cannot be run on this pack right now ("" when it can): the real pack is played through on a copy, so slot room counts.
 * A craft whose product does not fit would drop on the ground; the plan never does that.
 *
 * @param {{slots: object[]}} inventory
 * @param {{steps: Array<{out: string, makes: number, uses: Array<[string, number]>}>}} plan
 * @returns {string}
 */
export function packProblem(inventory, plan) {
  const copy = new Inventory();
  copy.fromJSON(inventory.toJSON());
  for (const step of plan.steps) {
    for (const [key, n] of step.uses) if (copy.remove(key, n) < n) return `Not enough ${items[ITEM[key]].name}`;
    if (copy.add(ITEM[step.out], step.makes) > 0) return "Make room in the pack first";
  }
  return "";
}

/**
 * Command. Runs one step of a plan: crafts it with exactly the items the plan names (not "any planks" but the planks the plan chose), through `game.craft`.
 *
 * @param {{craft: (recipe: object, all?: boolean) => number}} game
 * @param {{out: string, makes: number, uses: Array<[string, number]>, station: string}} step
 * @returns {boolean} whether it was crafted (false when the pack or the stations no longer allow it)
 */
export const runStep = (game, step) => game.craft({out: step.out, n: step.makes, in: step.uses, station: step.station}, false) === 1;

/**
 * Command. Runs steps in order and stops at the first that fails; what was crafted before it stays crafted.
 *
 * @param {object} game
 * @param {Array<object>} steps
 * @returns {number} how many steps were crafted
 */
export function runSteps(game, steps) {
  let done = 0;
  for (const step of steps) { if (!runStep(game, step)) break; done++; }
  return done;
}

/* ---------- words for the plan screens ---------- */

/** Pure function. The shown name of an item key. @example itemName("oak_log") // "Oak Log" */
export const itemName = key => items[ITEM[key]].name;

/** Pure function. "Oak Log x2". @example amountText(["oak_log", 2]) // "Oak Log x2" */
export const amountText = ([key, n]) => `${itemName(key)} x${n}`;

/** Pure function. A list of amounts in one line, "nothing" for none. @example amountsText([["oak_log", 2], ["coal", 1]]) // "Oak Log x2, Coal x1" */
export const amountsText = pairs => pairs.length ? pairs.map(amountText).join(", ") : "nothing";

/** Pure function. "1 step", "3 steps". @example stepsText(3) // "3 steps" */
export const stepsText = n => n === 1 ? "1 step" : `${n} steps`;

/**
 * Pure function. What a row or a marker says about a plan: its step count, or the station it lacks.
 *
 * @param {{steps: object[], missing: string[]}} plan
 * @returns {{text: string, short: string, bad: boolean}} short: for a one-line tooltip; bad: a station is missing (shown in the error colour)
 *
 * @example chipOf({steps: [{}, {}, {}], missing: []}) // {text: "3 steps", short: "3 steps", bad: false}
 * @example chipOf({steps: [{}], missing: ["forge"]}) // {text: "Needs forge", short: "Needs forge, 1 step", bad: true}
 */
export function chipOf(plan) {
  const steps = stepsText(plan.steps.length);
  if (!plan.missing.length) return {text: steps, short: steps, bad: false};
  const text = `Needs ${plan.missing.map(stationLabel).join(", ")}`;
  return {text, short: `${text}, ${steps}`, bad: true};
}

/** Pure function. Where a plan is crafted, in words. @example stationsText({stations: [], missing: []}) // "By hand" */
export const stationsText = plan => plan.stations.length ? `At the ${plan.stations.map(stationLabel).join(", ")}` : "By hand";

/**
 * What a page asks of a demo world, as plain data and pure functions (no sim, no DOM): the settings from the query string, the switch spec they make, and which BAKED plan (plan.js) the world is
 * drawn from. demosim.js re-exports all of it and adds what needs the sims. This file is light on purpose: world/demos.js (loaded with the game's demo list) reads it to pick the seed.
 *
 * Glossary: settings = {hunger, packs, emergent, near, tabs, actors} of one world (demoSettingsOf); sim key = the text of what the SIM is given (switch spec, near, tabs): two settings with one sim key
 * run one history, so they have one plan (emergent and actors only steer the bodies); start mode = a named set of settings whose plan is baked next to the plain one (PLAN_MODES); plan base = the seed base
 * the world is drawn from: "v9" (the plain plan) or "v9~real" (the plan of start mode "real").
 */

/**
 * The hunger rate of each iteration's demo world (1 = the player's own rule, the default of every iteration not listed). v9: 3, the working value chosen by the economy agent econ4 (1 is lighter,
 * 8 collapses the world); NOT approved by the owner. It does not apply to the player's own hunger (not built; the owner decides).
 */
export const DEMO_HUNGER_RATE = {v9: 3};

/**
 * What an iteration's demo world turns on so that its market can be seen (main's ruling, NOT approved by the owner): `packs` = the sim switch packs (people carry goods: shoppers, stalls that sell
 * from a pack), `emergent` = the bodies' day rule for everyone (the stall and shop duties live there). Each can be turned off from the URL: ?packs=0, ?emergent=0.
 */
export const DEMO_VIEW = {v9: {packs: 1, emergent: "all", near: 1, tabs: 1, actors: ["farmer", "woodcutter", "baker", "miner", "quarrier"]}};

/** What a demo world shows without ?real=1 (master's own demo: no packs, no day rule, no near marks, no tabs, no actor errands). */
const PLAIN_VIEW = {packs: 0, emergent: null, near: 0, tabs: 0, actors: null};

/**
 * The switch set of each iteration that has one (the value is the spec applySwitches reads, without the hunger rate and packs: see switchSpecOf).
 * v9: the current best base measured by econ4 (24 seeds x 100 years, headless node, never run in a browser): the person-to-person market with households, items, no spoilage, kiln bread,
 * and traders who pack food.
 */
export const SWITCH_BASE = {
  v9: "adopt=1,feed=1,own=1,shop=1,order=1,diy=1,garden=1,keepValue=1,payJobs=1,bake=1,items=1,kiln=1,homeBake=1,noSpoil=1,cargoOnce=1,provisions=1",
};

/**
 * The start modes whose year-100 plan is baked (plan.js MODE_PLANS, by tests/frontier_world.mjs --write) next to the iteration's plain plan (PLANS): iteration -> mode name -> the query that starts it.
 * ONE table: the bake, the test and the page all read it. A start whose sim key matches none of these (and not the plain one) has no baked plan: the page says so (planModeOf).
 * The set is finite because each mode is a 100-year pre-sim to bake and a plan of about 100 KB in plan.js; hunger can be any number, so not every URL can have one.
 */
export const PLAN_MODES = {v9: {real: "?real=1"}};

/**
 * Pure function. The settings of an iteration's demo world, from the page's query string: `hunger` (?hunger=1, 3, 8 ...: a number of 0 or more, else it throws; only for an iteration with a DEMO_HUNGER_RATE),
 * and `real` (?real=1: turns on what DEMO_VIEW lists: packs, the day rule for everyone, near marks, tabs, the actor errands of farmer, woodcutter, baker, miner and quarrier; without it the demo is the plain one). With ?real=1, ?packs=0, ?emergent=0, ?near=0, ?tabs=0 and ?actors=0 turn each part off again. An iteration with no DEMO_VIEW gets hunger 1 and nothing else.
 * @param {string} id @param {string} [search] - location.search
 * @returns {{hunger: number, packs: number, emergent: string|null, near: number, tabs: number, actors: string[]|null}}
 * @example demoSettingsOf("v9", "?sim=v9") // {hunger: 3, packs: 0, emergent: null, near: 0, tabs: 0, actors: null} (plain)
 * @example demoSettingsOf("v9", "?sim=v9&real=1") // {hunger: 1, packs: 1, emergent: "all", near: 1, tabs: 1, actors: ["farmer", "woodcutter", "baker", "miner", "quarrier"]}
 * @example demoSettingsOf("v9", "?real=1&hunger=1&emergent=0&near=0") // {hunger: 1, packs: 1, emergent: null, near: 0, tabs: 1, actors: [...]}
 * @example demoSettingsOf("v7", "?hunger=8") // {hunger: 1, packs: 0, emergent: null, near: 0, tabs: 0, actors: null} (v7 has no demo settings)
 */
export function demoSettingsOf(id, search = "") {
  const query = new URLSearchParams(search), real = DEMO_VIEW[id] !== undefined && query.get("real") === "1", view = real ? DEMO_VIEW[id] : PLAIN_VIEW;
  let hunger = 1;
  if (DEMO_HUNGER_RATE[id] !== undefined) {
    const given = query.get("hunger");
    hunger = given === null ? (real ? 1 : DEMO_HUNGER_RATE[id]) : Number(given); // ?real=1 runs the player rule (1); the demo value 3 was NOT approved by the owner
    if (given === "" || !Number.isFinite(hunger) || hunger < 0) throw new Error(`frontier: ?hunger=${given} is not a number of 0 or more`);
  }
  const off = name => real && query.get(name) === "0";
  const packs = off("packs") ? 0 : view.packs;
  return {hunger, packs, emergent: off("emergent") ? null : view.emergent, near: packs && !off("near") ? view.near : 0, tabs: off("tabs") ? 0 : view.tabs, actors: off("actors") ? null : view.actors}; // near marks need packs; tabs lets a household with no coin buy on credit (market10, not approved by the owner)
}

/**
 * Pure function. The full switch spec of an iteration's demo world, or null when it has none.
 * @param {string} id @param {{hunger: number, packs: number}} [settings] - default: demoSettingsOf(id)
 * @example switchSpecOf("v9") // "adopt=1,...,provisions=1,packs=1,hungerRate=3"
 * @example switchSpecOf("v9", {hunger: 1, packs: 0}) // "adopt=1,...,provisions=1,packs=0,hungerRate=1"
 * @example switchSpecOf("v7") // null
 */
export const switchSpecOf = (id, settings = demoSettingsOf(id)) => (SWITCH_BASE[id] ? `${SWITCH_BASE[id]},packs=${settings.packs},hungerRate=${settings.hunger}` : null);

/**
 * Pure function. The sim key of a world: the text of everything the SIM is given (the switch spec, and the near and tabs switches createDemoSim sets beside it). Equal keys run the same 100 years,
 * so they have the same plan. "" for an iteration with no switch set (its sim does not read the settings).
 * @param {string} id @param {{hunger: number, packs: number, near: number, tabs: number}} settings
 * @example simKeyOf("v7", demoSettingsOf("v7", "?hunger=8")) // ""
 * @example simKeyOf("v9", demoSettingsOf("v9", "?real=1&emergent=0")) === simKeyOf("v9", demoSettingsOf("v9", "?real=1")) // true (emergent only steers the bodies)
 * @example simKeyOf("v9", demoSettingsOf("v9", "?real=1")).endsWith("packs=1,hungerRate=1;near=1;tabs=1") // true
 */
export const simKeyOf = (id, settings) => (SWITCH_BASE[id] ? `${switchSpecOf(id, settings)};near=${settings.near};tabs=${settings.tabs}` : "");

/**
 * Pure function. Which baked plan a page start draws its world from: the plain plan when the start's sim key is the plain one, the start mode of PLAN_MODES with the same sim key, else none.
 * @param {string} id @param {string} [search] - location.search
 * @returns {{mode: string, baked: boolean, base: string}} mode: "" for the plain plan; baked false = no plan was baked for this start (base is then the plain plan's); base: the seed base to draw from
 * @example planModeOf("v9", "?sim=v9") // {mode: "", baked: true, base: "v9"}
 * @example planModeOf("v9", "?sim=v9&real=1&emergent=0") // {mode: "real", baked: true, base: "v9~real"}
 * @example planModeOf("v9", "?real=1&hunger=3") // {mode: "", baked: false, base: "v9"}
 * @example planModeOf("v7", "?hunger=8") // {mode: "", baked: true, base: "v7"}
 */
export function planModeOf(id, search = "") {
  const key = simKeyOf(id, demoSettingsOf(id, search));
  if (key === simKeyOf(id, demoSettingsOf(id, ""))) return {mode: "", baked: true, base: id};
  const mode = Object.entries(PLAN_MODES[id] ?? {}).find(([, query]) => simKeyOf(id, demoSettingsOf(id, query)) === key)?.[0];
  return mode === undefined ? {mode: "", baked: false, base: id} : {mode, baked: true, base: `${id}~${mode}`};
}

/**
 * Pure function. The sentence for a world drawn from the wrong plan, or null when it is the right one: what is wrong and what the player then sees. Wrong = the start has no baked plan, or the world was
 * drawn from another plan than the start's (a saved world kept its old seed).
 * @param {string} drawnBase - the seed base the land was drawn from @param {{baked: boolean, base: string}} planMode - planModeOf @param {string} search - location.search
 * @example startPlanWords("v9", planModeOf("v9", "?real=1&hunger=3"), "?real=1&hunger=3") // "this start (?real=1&hunger=3) has no baked town plan: the land is drawn from the plain plan of v9, so houses, crates and fields on it will not match the people"
 * @example startPlanWords("v9", planModeOf("v9", "?real=1"), "?real=1") // "this world was drawn from the plan \"v9\" but this start (?real=1) lives on the plan \"v9~real\": houses, crates and fields on it will not match the people"
 * @example startPlanWords("v9~real", planModeOf("v9", "?real=1"), "?real=1") // null
 */
export function startPlanWords(drawnBase, planMode, search) {
  const outcome = "houses, crates and fields on it will not match the people";
  if (!planMode.baked) return `this start (${search}) has no baked town plan: the land is drawn from the plain plan of ${planMode.base}, so ${outcome}`;
  if (drawnBase !== planMode.base) return `this world was drawn from the plan "${drawnBase}" but this start (${search}) lives on the plan "${planMode.base}": ${outcome}`;
  return null;
}

/**
 * What a villager trades, by job (owner: "why the fisher not selling fish? the farmer not selling crops?"). A plain gnome used to draw its offers
 * from one shared pool of unrelated goods (torches, gliders, pebbles); now every job has its own row: what its work produces, and what its work needs.
 *
 * One table (`JOB_TRADES`), one function (`jobOffers`). The rules the rows must keep are in shops/traderules.js and checked by tests/trade_rules.mjs.
 * Prices come from the one table (shops/value.js) like every other price; the land of the town moves them (`landMood`) and what the town lacks makes
 * the trader pay for it (`lacks` of `jobOffers`).
 */
import {sellOffer, buyOffer} from "./offers.js";
import {allowedItems, TRADERS} from "./traderules.js";

/**
 * One row per job. `sells`: [item, pack] the job produces; `buys`: items its work needs (it pays coins for them); `tags`: what is shown on the card.
 * Keys are the occupation ids of occupations/table.js, or the figure ids of its FIGURES, plus `resident` (a gnome with no trade).
 * Miller is not here: no gnome mills yet (the mill has no figure), so nothing could offer it.
 */
export const JOB_TRADES = {
  farmer: {title: "Farmer",
    sells: [["wheat", 12], ["potato", 8], ["carrot", 8], ["berries", 10], ["pumpkin", 1], ["watermelon", 1], ["wheat_seeds", 8], ["seedling", 3], ["egg", 6], ["wool_white", 4], ["milk_pail", 1], ["hay_bale", 1]],
    buys: ["fertilizer", "bone", "copper_hoe", "watering_can", "shears"]},
  fisher: {title: "Fisher",
    sells: [["raw_fish", 4], ["raw_salmon", 3], ["smoked_fish", 3], ["bait", 8], ["fishing_rod", 1], ["dried_kelp", 4], ["eel_skin", 2], ["tide_pearl", 1]],
    buys: ["string", "rope", "rock_salt", "salt", "pail", "fiber"]},
  gardener: {title: "Gardener",
    sells: [["flower_sunpoppy", 6], ["flower_bluebell", 6], ["apple", 6], ["cherries", 6], ["blueberries", 6], ["sapling_oak", 2], ["sapling_cherry", 1], ["fertilizer", 4], ["flower_pot", 2]],
    buys: ["bone", "watering_can", "shears", "wheat_seeds"]},
  baker: {title: "Baker",
    sells: [["trail_loaf", 3], ["bread", 3], ["cookie", 4], ["jelly_pop", 3], ["fruit_tart", 1], ["pumpkin_pie", 1], ["cake", 1]],
    buys: ["flour", "honey", "berries", "egg", "pumpkin", "sugar"]},
  smith: {title: "Tinker",
    sells: [["copper_pickaxe", 1], ["copper_hatchet", 1], ["copper_spade", 1], ["iron_pickaxe", 1], ["iron_hatchet", 1], ["iron_spade", 1], ["shears", 1], ["flint_steel", 1], ["copper_hoe", 1], ["pail", 1]],
    buys: ["copper_lump", "iron_lump", "copper_ingot", "iron_ingot", "coal", "oak_planks"]},
  scribe: {title: "Scribe",
    sells: [["wayfarer_map", 1], ["field_guide", 1], ["almanac", 1], ["songbook", 1], ["paper", 8], ["ink", 2]],
    buys: ["paper", "ink", "feather", "loose_page", "wax"]},
  lamplighter: {title: "Lamplighter",
    sells: [["torch", 8], ["lantern", 1], ["candle", 4], ["glow_stick", 6], ["hand_lantern", 1]],
    buys: ["coal", "wax", "string", "glow_dust"]},
  courier: {title: "Courier",
    sells: [["paper", 8], ["ink", 2], ["wayfarer_map", 1], ["trail_loaf", 2]],
    buys: ["map_scrap", "loose_page", "feather"]},
  cook: {title: "Cook",
    sells: [["bread", 3], ["glow_stew", 2], ["grilled_chop", 2], ["roasted_cap", 2]],
    buys: ["berries", "glowcap", "egg", "potato", "carrot", "salt"]},
  resident: {title: "Villager",
    sells: [["potato", 6], ["carrot", 6], ["egg", 4], ["wool_white", 2]],
    buys: ["trail_loaf", "bread", "torch", "candle", "glow_stew"]},
};

/** Pure function. The key of a job in TRADERS (traderules.js). @example ruleKey("fisher") // "job:fisher" */
export const ruleKey = job => `job:${job}`;

/**
 * Land and trade: what a place makes plenty of is cheaper there and what it cannot make is dearer. A culture (shops/placement.js CULTURES) is the
 * land of a town; `LAND` says, per culture, which produce class is plentiful (cheap) and which is scarce (dear). A class is a theme of traderules.js.
 * `CHEAP`/`DEAR` are the price factors of the table's rate: both asking and paying move by the same factor, so a trader never pays more than it asks.
 */
export const LAND = {
  harbour: {cheap: ["fish"], dear: ["farm", "metal"]},
  farming: {cheap: ["farm", "orchard"], dear: ["fish", "metal"]},
  mining: {cheap: ["metal"], dear: ["farm", "orchard", "fish"]},
  market: {cheap: [], dear: []},
};
export const CHEAP = 0.88, DEAR = 1.12;

const classOfCache = new Map();
/** Pure function. The produce classes (themes of LAND) an item belongs to. */
const classesOf = item => {
  if (!classOfCache.size) for (const c of ["fish", "farm", "orchard", "metal"]) for (const i of allowedItems({themes: [c]})) classOfCache.set(i, [...(classOfCache.get(i) ?? []), c]);
  return classOfCache.get(item) ?? [];
};

/**
 * Pure function. The price factor the land of a town puts on an item: cheap where the land makes it, dear where it cannot.
 *
 * @param {string} culture - a key of LAND (the town's culture); anything else (no town: a village) is neutral
 * @param {string} item
 * @returns {number}
 *
 * @example landMood("harbour", "raw_fish") // 0.88 (fish by the sea)
 * @example landMood("harbour", "wheat") // 1.12 (a harbour has no fields)
 * @example landMood("farming", "wheat") // 0.88
 * @example landMood(undefined, "wheat") // 1
 */
export function landMood(culture, item) {
  const land = LAND[culture];
  if (!land) return 1;
  const cs = classesOf(item);
  if (cs.some(c => land.cheap.includes(c))) return CHEAP;
  if (cs.some(c => land.dear.includes(c))) return DEAR;
  return 1;
}

/**
 * Pure function. The offers of a villager of a job: what its work makes, for coins, and the coins it pays for what its work needs and what its
 * town lacks of its trade.
 *
 * @param {string} job - a key of JOB_TRADES
 * @param {{culture?: string, lacks?: string[], mood?: (item: string) => number, ask?: number, pay?: number}} [ctx] - `culture` of the town (landMood); `lacks`: goods the town is short of (the trader
 *   pays for those of its own trade); `mood`: the price mood of a good from the town's stock (1 = neutral); `ask`, `pay`: the town's opinion of the player (shops/standing.js factors)
 * @returns {{sells: object[], buys: object[]}} offers in the form of shops/offers.js: {give: [item, n], get: [item, n]}
 *
 * @example jobOffers("fisher").sells[0].get[0] // "raw_fish"
 * @example jobOffers("farmer").sells.some(o => o.get[0] === "wheat") // true
 * @example jobOffers("farmer", {culture: "harbour"}).sells.find(o => o.get[0] === "wheat").give[1] > jobOffers("farmer").sells.find(o => o.get[0] === "wheat").give[1] // true (dear: no fields by the sea)
 * @example jobOffers("fisher", {lacks: ["rope", "wheat"]}).buys.some(o => o.give[0] === "rope") // true
 */
export function jobOffers(job, {culture, lacks = [], mood = () => 1, ask = 1, pay = 1} = {}) {
  const row = JOB_TRADES[job];
  if (!row) throw new Error(`jobtrades: no job "${job}"`);
  const factor = item => landMood(culture, item) * mood(item), own = allowedItems(TRADERS[ruleKey(job)]);
  const sells = row.sells.map(([item, n]) => sellOffer(item, n, factor(item) * ask));
  const wanted = [...new Set([...row.buys, ...row.sells.map(s => s[0]), ...lacks.filter(i => own.has(i))])];
  return {sells, buys: wanted.map(item => buyOffer(item, factor(item) * pay))};
}

/**
 * Pure function. Which job trade a gnome offers when it has no shop theme: its occupation's row, `resident` for a gnome with no trade (or no job
 * record yet), and null for a gnome that must not trade by its job (a colony worker, a store staff member: the keeper of the colony trades by its own code).
 *
 * @param {{job?: {occ?: string, colony?: boolean}, colony?: boolean, staff?: boolean}} m - the gnome
 * @returns {string|null} a key of JOB_TRADES, or null
 *
 * @example tradeKeyOf({job: {occ: "fisher"}}) // "fisher"
 * @example tradeKeyOf({}) // "resident"
 * @example tradeKeyOf({job: {occ: "shopkeeper"}}) // "resident"
 * @example tradeKeyOf({colony: true, job: {colony: true}}) // null
 */
export function tradeKeyOf(m) {
  if (m.colony || m.staff || m.job?.colony) return null;
  return JOB_TRADES[m.job?.occ] ? m.job.occ : "resident";
}

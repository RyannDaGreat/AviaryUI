/**
 * Cave folk: friendly gnomes that live in small camps in some of the underground nooks (deep/biomes/nooks.js, nooks2.js) and trade. This file is the data and the
 * pure rules; the camp is built by site.js, the people and the talk are run by runtime.js.
 *
 * Seven kinds of folk, one for each trade that suits a nook: lantern-keepers (light), mole-miners (ore), crystal-tuners (shards), fossil-hunters (bones and fossil stone),
 * the deep-market trader (whatever the deep gives up), the librarian of the Sunken Library (books, paper and ink) and the bath keeper of the Sinter Terraces (tea, pails, bath salts and candles; buys sinter). A camp keeps one trader (a gnome with a `folk_<role>` shop in trades.js) and two guards (soldier gnomes,
 * alive/soldiers.js). Hostile nests are not part of this: the creatures of the nook stay hostile, and the guards fight them like any soldier does.
 *
 * Standing with a camp reuses the town standing numbers (shops/standing.js): the same levels, price factors, back-room goods and points for trades and jobs.
 * Jobs are two: a request (bring some of a good the folk want, paid above the shop price) and a nest job (clear some of the nook's own creatures).
 */
import {sellOffer, buyOffer, COIN} from "../../shops/offers.js";
import {valueOf, ASK_RATE} from "../../shops/value.js";
import {EARLY_TOMES, itemKeyOf} from "../../tomes/catalog.js"; // the books of the shelves are late items (tomes/catalog.js FIRST_TOMES) and stay off the Librarian's shelves
import {hashString, priceFactors, levelOf, backRoomGoods, tradePoints, QUEST_WEIGHT, BACK_ROOM_MARKUP, weekOf} from "../../shops/standing.js";

/** Days a request or a nest job stays the same before the folk want something else. */
export const JOB_DAYS = 3;
/** A request asks for about this much in value (coins), up to twice as much; it pays this many times the price a shop would ask. */
export const REQUEST_WORTH = 6, REQUEST_PREMIUM = 1.5;
/** A nest job asks for between NEST_MIN and NEST_MIN + NEST_SPREAD - 1 creatures and pays this many coins per NEST_HEALTH points of a creature's health (at least one coin each). */
export const NEST_MIN = 3, NEST_SPREAD = 3, NEST_HEALTH = 4;

/**
 * The six kinds of folk. `sells`: [item, pack] they offer; `buys`: items they take from you; `wants`: what their requests ask for; `title`: what a card calls them;
 * `tunic`: colour of the gnome; `shop`: the key in trades.js.
 */
export const ROLES = {
  lantern_keeper: {title: "Lantern-keeper", tunic: "#c9a24a", sells: [["torch", 8], ["lantern", 1], ["glow_stick", 4], ["hand_lantern", 1]], buys: ["glow_dust", "lumen_resin", "glow_thread", "spore"], wants: ["glow_dust", "lumen_resin"]},
  mole_miner: {title: "Mole-miner", tunic: "#7a6a58", sells: [["coal", 8], ["copper_ingot", 2], ["iron_ingot", 2], ["rope", 4]], buys: ["copper_lump", "iron_lump", "ore_pellet", "coal"], wants: ["iron_lump", "copper_lump", "ore_pellet"]},
  crystal_tuner: {title: "Crystal-tuner", tunic: "#6a4fa0", sells: [["lens", 1], ["glow_stick", 4], ["light_rod", 2]], buys: ["shard_amber", "shard_teal", "shard_rose", "shard_jade", "shard_azure", "shard_violet", "geode_shell", "rime_crystal"], wants: ["shard_amber", "shard_teal", "shard_rose", "shard_jade", "shard_azure", "shard_violet", "rime_crystal"]},
  fossil_hunter: {title: "Fossil-hunter", tunic: "#a89a78", sells: [["rope", 4], ["bridge_roll", 1], ["trail_loaf", 3], ["torch", 8], ["dig_brush", 1]], buys: ["fossil_stone", "bone", "chalk", "agate_chip", "snail_shell", "ammonite_shell", "giant_tooth", "fossil_bone", "fossil_skull", "fo_amber_clear", "fo_amber_beetle", "fo_amber_fern", "fo_amber_feather"], wants: ["fossil_stone", "bone"]},
  deep_trader: {title: "Deep trader", tunic: "#3f6a64", sells: [["wayfarer_map", 1], ["pointer", 1], ["trail_loaf", 3], ["torch", 8]], buys: ["lumen_pearl", "tide_pearl", "rock_salt", "ore_pellet", "root_fibre", "glow_antler", "lumen_resin"], wants: ["tide_pearl", "lumen_pearl", "glow_antler", "rock_salt"]},
  librarian: {title: "Librarian", tunic: "#6b4a6e", sells: [...EARLY_TOMES.map(t => [itemKeyOf(t.id), 1]), ["paper", 8], ["ink", 2]], buys: ["paper", "ink", "loose_page", "feather", "wax"], wants: ["loose_page", "ink", "paper"]},
  fire_keeper: {title: "Fire-keeper", tunic: "#b8482a", sells: [["ember_jam", 3], ["torch", 8], ["ember_hood", 1]], buys: ["ember_fruit", "glow_antler", "flower_emberlily"], wants: ["ember_fruit", "glow_antler"]},
  potter: {title: "Potter", tunic: "#b5654a", sells: [["flower_pot", 3], ["red_brick", 8], ["big_pot", 1], ["terracotta", 4]], buys: ["clay", "red_clay", "ochre_clay", "white_clay", "blue_clay"], wants: ["red_clay", "ochre_clay", "white_clay", "blue_clay"]},
  spire_smith: {title: "Spire smith", tunic: "#8a3a22", sells: [["slag_steel", 2], ["iron_ingot", 4], ["hang_glider", 1], ["flint_steel", 1]], buys: ["slag_chunk", "iron_lump", "coal", "copper_lump"], wants: ["slag_chunk", "iron_lump"]},
  bath_keeper: {title: "Bath keeper", tunic: "#4fa6a0", sells: [["herbal_tea", 2], ["pail", 1], ["water_pail", 1], ["candle", 4], ["rock_salt", 4]], buys: ["travertine", "chalk", "sinter_teal", "sinter_green", "sinter_yellow", "sinter_orange", "sinter_rust"], wants: ["sinter_yellow", "sinter_orange"]},
};

/**
 * Pure function. The offers of a folk trader at the neutral prices (what trades.js SHOPS holds), sells first.
 *
 * @param {string} role - a key of ROLES
 * @returns {{sells: object[], buys: object[]}}
 * @example neutralOffers("fossil_hunter").sells[0].get[0] // "rope"
 * @example neutralOffers("fossil_hunter").buys.some(o => o.give[0] === "bone") // true
 */
export const neutralOffers = role => offersAt(role, 1, 1);

/**
 * Pure function. The offers of a folk trader at the price factors of a standing: `ask` multiplies what they sell for, `pay` what they pay.
 *
 * @param {string} role @param {number} ask @param {number} pay
 * @returns {{sells: object[], buys: object[]}}
 * @example offersAt("mole_miner", 0.9, 1.1).sells.length // 4
 */
export function offersAt(role, ask, pay) {
  const r = ROLES[role];
  return {sells: r.sells.map(([item, n]) => sellOffer(item, n, ask)), buys: r.buys.map(item => buyOffer(item, pay))};
}

/**
 * Pure function. The shop rows trades.js adds for the folk: one `folk_<role>` per role, special (no town draws them).
 *
 * @returns {Object<string, {name: string, tunic: string, special: boolean, sells: object[], buys: object[]}>}
 * @example Object.keys(folkShops()).length // 6
 * @example folkShops().folk_mole_miner.name // "Mole-miner"
 */
export function folkShops() {
  return Object.fromEntries(Object.entries(ROLES).map(([role, r]) => [`folk_${role}`, {name: r.title, tunic: r.tunic, special: true, ...neutralOffers(role)}]));
}

/**
 * Pure function. The back-room offers of a camp at a standing: rare goods at a markup, as many as the level allows, one set a week (shops/standing.js backRoomGoods).
 *
 * @param {string} id - siteId @param {string} role @param {number} points @param {number} day - world days
 * @returns {{item: string, offer: object}[]}
 * @example backRoomOf("folk:0,-300,0", "fossil_hunter", 0, 0).length // 0
 * @example backRoomOf("folk:0,-300,0", "fossil_hunter", 50, 0).length // 1
 */
export function backRoomOf(id, role, points, day) {
  const f = priceFactors(points);
  return backRoomGoods(id, `folk_${role}`, weekOf(day), levelOf(points).backRoom).map(item => ({item, offer: sellOffer(item, 1, BACK_ROOM_MARKUP * f.ask)}));
}

/**
 * Pure function. The request of the folk on a day: a good they want, in the number that is worth about REQUEST_WORTH coins, paid REQUEST_PREMIUM times the price a shop asks.
 * The same for JOB_DAYS days.
 *
 * @param {string} id - siteId @param {string} role @param {number} day
 * @returns {{key: string, item: string, n: number, coins: number}}
 * @example requestOf("folk:0,-300,0", "fossil_hunter", 0).key // "folk:0,-300,0|0|request"
 * @example requestOf("folk:0,-300,0", "fossil_hunter", 2).key // "folk:0,-300,0|0|request" (the same job for three days)
 * @example requestOf("folk:0,-300,0", "fossil_hunter", 3).key // "folk:0,-300,0|1|request"
 */
export function requestOf(id, role, day) {
  const period = Math.floor(day / JOB_DAYS), key = `${id}|${period}|request`, h = hashString(key), wants = ROLES[role].wants;
  const item = wants[h % wants.length], value = valueOf(item), n = Math.max(1, Math.round(REQUEST_WORTH * (1 + (h >>> 8) % 3 / 2) / value));
  return {key, item, n, coins: Math.ceil(n * value * ASK_RATE * REQUEST_PREMIUM)};
}

/**
 * Pure function. The nest job of the folk on a day: how many of which of the nook's creatures to clear, and the pay.
 *
 * @param {string} id - siteId @param {{kind: string, health: number}[]} nest - the hostile creatures of the nook (at least one)
 * @param {number} day
 * @returns {{key: string, mob: string, count: number, coins: number}}
 * @example nestJobOf("folk:0,-300,0", [{kind: "mite", health: 6}], 0).mob // "mite"
 * @example nestJobOf("folk:0,-300,0", [{kind: "boulderback", health: 44}], 0).coins >= 33 // true (a count of 3 to 5, 11 coins each)
 */
export function nestJobOf(id, nest, day) {
  const period = Math.floor(day / JOB_DAYS), key = `${id}|${period}|nest`, h = hashString(key), target = nest[h % nest.length];
  const count = NEST_MIN + (h >>> 8) % NEST_SPREAD;
  return {key, mob: target.kind, count, coins: count * Math.max(1, Math.round(target.health / NEST_HEALTH))};
}

/**
 * Pure function. Standing points a request or a nest job earns: its coins count QUEST_WEIGHT times as much as a trade of the same coins.
 *
 * @param {number} coins
 * @returns {number}
 * @example jobPoints(4) // 6
 */
export const jobPoints = coins => tradePoints(coins) * QUEST_WEIGHT;

export * from "./camps.js";
export * from "./talk.js";
export {COIN};

/**
 * The Armory: a keeper who sells ammunition, gun upgrades and medicine for Supply Credits, the currency of the Front. A mission pays credits by its rank
 * (front/armory.js hands them out); the keeper stands at the start of the Front and on the deck of each friendly carrier (front/armory.js places them).
 * This file holds the plain data (item, stock, prices); `ARMORY_SHOPS` is merged into trades.js `SHOPS` like the gunsmith's list.
 */

/** The currency item key. */
export const CREDIT = "supply_credit";

/** Credits a mission pays by its rank, before the mission's own scale (`creditsFor`). */
export const RANK_CREDITS = {S: 50, A: 40, B: 30, C: 20, D: 10};
/** Each mission later in the route pays this much more of the base (a share: 0.2 is a fifth of the base per mission). */
export const MISSION_SCALE = 0.2;

/**
 * Command. Registers the currency item. Appended last in items.js so no older item id moves. The picture is the brass coin's, in blue.
 * @param {Function} item - items.js `item`
 */
export function registerArmoryItems(item) {
  item(CREDIT, "Supply Credit", "material", {icon: {kind: "gnome_coin", c1: "#5f9ad8"}, desc: "Paid for missions. Spend it at an Armory."});
}

/**
 * Pure function. The credits a finished mission pays.
 *
 * @param {string} rank - "S".."D" (front/score.js)
 * @param {number} mission - mission index in the route (0 is the first)
 * @returns {number} whole credits
 *
 * @example creditsFor("S", 0) // 50
 * @example creditsFor("B", 5) // 60
 * @example creditsFor("D", 8) // 26
 */
export const creditsFor = (rank, mission) => Math.round(RANK_CREDITS[rank] * (1 + MISSION_SCALE * mission));

/** What the keeper sells: [item key, how many in a pack, credits for the pack]. Ammunition first, then the gun upgrades, then medicine. */
export const STOCK = [
  ["rnd_light", 40, 3], ["rnd_rifle", 30, 4], ["rnd_heavy", 24, 5], ["rnd_long", 16, 5], ["rnd_shell", 12, 3], ["rnd_slug", 8, 4],
  ["rnd_fire", 20, 7], ["rnd_pierce", 20, 8], ["rnd_flare", 4, 3], ["rnd_grenade", 4, 8], ["rnd_rocket", 2, 10], ["tank_shell", 4, 12],
  ["rnd_antimat", 5, 10], ["rnd_gel", 20, 6], ["rnd_rail", 4, 12], ["rnd_rocket_heavy", 2, 14], ["rnd_hollow", 24, 7], ["rnd_match", 20, 8], ["rnd_dragon", 12, 8],
  ["rnd_flechette", 12, 6], ["rnd_mortar", 4, 10], ["rnd_cell", 30, 5], ["rnd_overcharge", 20, 9], ["rnd_plasma", 20, 8], ["rnd_explosive", 12, 9], ["rnd_ap", 24, 9],
  ["rnd_shock", 20, 7], ["rnd_frost", 20, 7], ["rnd_thermite", 12, 8], ["tank_ap_shell", 4, 14], ["tank_canister", 4, 12],
  ["rnd_arrow", 12, 3], ["rnd_fire_arrow", 8, 5], ["rnd_blast_arrow", 6, 7], ["rnd_shock_arrow", 6, 7], ["rnd_frost_arrow", 6, 6],
  ["scope_x4", 1, 40], ["suppressor", 1, 40], ["extended_mag", 1, 30], ["match_barrel", 1, 30], ["laser_sight", 1, 30], ["recoil_buffer", 1, 35], ["speed_loader", 1, 40], ["heavy_receiver", 1, 60],
  ["red_dot", 1, 25], ["short_scope", 1, 35], ["long_scope", 1, 50], ["vertical_grip", 1, 25], ["angled_grip", 1, 25],
  ["compensator", 1, 30], ["long_barrel", 1, 45], ["quick_mag", 1, 30], ["drum_mag", 1, 55],
  ["bandage", 3, 2], ["medkit", 1, 6],
];

/**
 * Pure function. The offer that sells one pack of the stock for credits (the trade window's `{give, get}`).
 * @example offerOf(["rnd_rifle", 30, 4]) // {give: ["supply_credit", 4], get: ["rnd_rifle", 30]}
 */
export const offerOf = ([key, n, credits]) => ({give: [CREDIT, credits], get: [key, n]});

/** Shop entry to add to trades.js `SHOPS`; `special` keeps towns from using it as a theme; `currency` says it is not paid in brass coins (tests/shops.mjs leaves it out of the one-price-table check). It buys nothing: credits come from missions. */
export const ARMORY_SHOPS = {
  armory: {name: "Armory", tunic: "#4e5a3c", special: true, currency: CREDIT, sells: STOCK.map(offerOf), buys: []},
};

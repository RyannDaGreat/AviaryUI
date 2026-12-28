/**
 * The traders of the airport (people with a shop theme, spawned by terminal.js and buildings.js): the cafe keeper, the gift shop keeper, a charter pilot, the ground crew and the tower
 * controller. They are "special" shops (people, not buildings), so the towns never draw them. Prices are repriced from the one table (shops/value.js) by trades.js.
 * The names are descriptive (a cafe, a shop), not brands. Items are real items of the game.
 */

const sell = (coins, item, n) => ({give: ["gnome_coin", coins], get: [item, n]});
const buy = (item, n, coins) => ({give: [item, n], get: ["gnome_coin", coins]});

/** @type {Record<string, {name: string, tunic: string, special: boolean, sells: object[], buys: object[]}>} */
export const AIRPORT_SHOPS = {
  airport_cafe: {name: "Gate Cafe", tunic: "#8a4b2a", special: true, sells: [sell(1, "cookie", 4), sell(3, "cake", 1), sell(2, "bread", 3), sell(2, "apple", 3), sell(2, "pumpkin_pie", 1)], buys: []},
  airport_gifts: {name: "Airport Shop", tunic: "#2f7f8a", special: true, sells: [sell(8, "wayfarer_map", 1), sell(6, "pointer", 1), sell(8, "old_compass", 1), sell(10, "spyglass", 1), sell(2, "rock_candy", 3)], buys: []},
  airport_pilot: {name: "Charter Pilot", tunic: "#2f3f5c", special: true, sells: [sell(8, "wayfarer_map", 1), sell(10, "spyglass", 1), sell(8, "old_compass", 1)], buys: [buy("map_scrap", 1, 2)]},
  airport_crew: {name: "Ground Crew", tunic: "#e07a1f", special: true, sells: [sell(1, "torch", 12), sell(1, "rope", 6), sell(3, "hand_lantern", 1), sell(4, "fuel_can", 1)], buys: []},
  airport_tower: {name: "Tower Controller", tunic: "#f2f2ea", special: true, sells: [sell(6, "pointer", 1), sell(8, "wayfarer_map", 1), sell(8, "old_compass", 1)], buys: []},
};

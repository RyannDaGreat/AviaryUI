/**
 * The ore buyer of the Deep Mine (deepmine/surface.js): the assay office at the mouth of the shaft pays brass coins for what the mine brings up and sells the miners' gear.
 * Data only, no imports, so trades.js can merge it without a cycle. Prices come from the one table (shops/value.js, applied by trades.js `reprice`).
 */
const sell = (coins, item, n) => ({give: ["gnome_coin", coins], get: [item, n]});
const buy = (item, n, coins) => ({give: [item, n], get: ["gnome_coin", coins]});

export const MINE_SHOPS = {
  mine_buyer: {name: "Assay Office", tunic: "#6a5a3a", special: true,
    sells: [sell(1, "torch", 8), sell(2, "lantern", 1), sell(1, "rope", 4), sell(3, "copper_pickaxe", 1), sell(5, "iron_pickaxe", 1), sell(2, "trail_loaf", 2)],
    buys: [buy("coal", 8, 1), buy("iron_lump", 4, 3), buy("copper_lump", 4, 2), buy("iron_ingot", 3, 3), buy("copper_ingot", 3, 2), buy("sunstone", 1, 3), buy("frostgem", 1, 3)]},
};

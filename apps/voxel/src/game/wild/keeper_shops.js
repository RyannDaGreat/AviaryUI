/**
 * The stock of the keepers of the rare vivid biomes (wild/vivid_keepers.js): the Cap Cutter of Toadcap Hollow, the Beekeeper of Bloom Meadow and the Orchard Keeper of Blossom Dell.
 * Data only, no imports, so trades.js can merge it without a cycle. Each sells what only that biome grows or keeps and buys what it grows. Prices come from the one table (shops/value.js).
 */
const sell = (coins, item, n) => ({give: ["gnome_coin", coins], get: [item, n]});
const buy = (item, n, coins) => ({give: [item, n], get: ["gnome_coin", coins]});

export const KEEPER_SHOPS = {
  cap_cutter: {name: "Cap Cutter", tunic: "#6a4a8a", special: true,
    sells: [sell(2, "spore", 6), sell(2, "toadcap", 4), sell(3, "potion_antidote", 1), sell(1, "cap_red", 4), sell(1, "cap_brown", 4), sell(1, "cap_stem", 4), sell(2, "moon_spore", 3)],
    buys: [buy("toadcap", 6, 1), buy("spore", 6, 1)]},
  beekeeper: {name: "Beekeeper", tunic: "#e8e4d8", special: true,
    sells: [sell(3, "honey", 2), sell(2, "wax", 3), sell(2, "honey_drop", 3), sell(2, "candle", 3), sell(6, "beehive", 1)],
    buys: [buy("flower_sunpoppy", 6, 1), buy("flower_marigold", 6, 1), buy("flower_pinkwhorl", 6, 1), buy("flower_tulip", 6, 1)]},
  orchard_keeper: {name: "Orchard Keeper", tunic: "#c8607a", special: true,
    sells: [sell(2, "cider", 2), sell(3, "fruit_tart", 1), sell(2, "dye_pink", 3), sell(2, "dye_purple", 3), sell(1, "petals_pink", 6), sell(1, "blossom_leaves", 6)],
    buys: [buy("apple", 6, 1), buy("berries", 8, 1), buy("petals_pink", 8, 1)]},
};

/**
 * The gunsmith's trade list (a shopkeeper gnome of the gun shop). Merged into trades.js `SHOPS`; `special` keeps towns from using it as a theme.
 * Prices are brass coins. The shop buys scrap metal and coal, the things a gun needs.
 */
const sell = (coins, item, n) => ({give: ["gnome_coin", coins], get: [item, n]});
const buy = (item, n, coins) => ({give: [item, n], get: ["gnome_coin", coins]});

/** Shop entries to add to `SHOPS`. */
export const MILITARY_SHOPS = {
  gunsmith: {name: "Gunsmith", tunic: "#5a5e68", special: true,
    sells: [sell(14, "pocket_pistol", 1), sell(22, "scatter_gun", 1), sell(2, "rnd_light", 24), sell(3, "rnd_shell", 8), sell(3, "rnd_heavy", 12), sell(1, "bandage", 3), sell(3, "medkit", 1)],
    buys: [buy("iron_ingot", 4, 1), buy("copper_ingot", 4, 1), buy("coal", 8, 1), buy("slag_chunk", 4, 1)]},
};

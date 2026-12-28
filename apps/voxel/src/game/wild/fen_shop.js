/**
 * The stock of the Spore Hermit of the Moonspore Fen (wild/fen_hermit.js). Data only, no imports, so trades.js can merge it without a cycle.
 * The hermit sells what only grows in the fen (glowing caps for light, the stew, the cap hat) and buys what the fen gives. Prices come from the one table (shops/value.js).
 */
const sell = (coins, item, n) => ({give: ["gnome_coin", coins], get: [item, n]});
const buy = (item, n, coins) => ({give: [item, n], get: ["gnome_coin", coins]});

export const FEN_SHOPS = {
  fen_hermit: {name: "Spore Hermit", tunic: "#4a4a7a", special: true,
    sells: [sell(3, "lumcap_blue", 2), sell(3, "lumcap_violet", 2), sell(3, "lumcap_pink", 2), sell(3, "moon_stew", 2), sell(2, "glowcap", 4), sell(2, "moon_spore", 6), sell(4, "potion_night", 1), sell(8, "sporecap_hat", 1)],
    buys: [buy("toadcap", 4, 1), buy("glowcap", 6, 1), buy("snail_shell", 3, 1), buy("spore_heart", 1, 3)]},
};

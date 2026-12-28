/**
 * Night market data: opening hours and the shop themes of the night stalls. No imports, so trades.js can merge the shops without a cycle
 * (the stall drawing, sundries/nightmarket.js, imports the town pieces, which import trades.js).
 */

/** Part of the day (time of day 0..1, 0 = dawn, 0.5 = dusk) when the night market is open. */
export const NIGHT_OPEN = 0.53, NIGHT_CLOSE = 0.96;

const sell = (coins, item, n) => ({give: ["gnome_coin", coins], get: [item, n]});
const buy = (item, n, coins) => ({give: [item, n], get: ["gnome_coin", coins]});

/**
 * Shop themes of the night stalls (merged into trades.js SHOPS; `special`, so the day shops never use them). `awning` = the two cloth colours
 * of the stall: dark night cloth and one colour of the theme.
 */
export const NIGHT_SHOPS = {
  night_lights: {name: "Lanternwright", tunic: "#3a3f6a", special: true, awning: ["blue", "black"],
    sells: [sell(3, "lantern", 2), sell(5, "hand_lantern", 1), sell(2, "glow_stick", 8), sell(3, "light_rod", 4), sell(2, "glimmer_lichen", 6)], buys: [buy("glow_dust", 3, 1), buy("coal", 6, 1)]},
  night_herbs: {name: "Moon Herbalist", tunic: "#2f5a52", special: true, awning: ["teal", "black"],
    sells: [sell(2, "glowcap", 4), sell(2, "moon_spore", 6), sell(3, "glow_stew", 2), sell(2, "hush_moss", 4)], buys: [buy("toadcap", 4, 1), buy("berries", 12, 1)]},
  night_curios: {name: "Curio Stall", tunic: "#5a3a6a", special: true, awning: ["purple", "black"],
    sells: [sell(4, "chimestone", 4), sell(3, "tinted_glass", 4), sell(6, "jelly_block", 2)], buys: [buy("bat_wing", 3, 1), buy("wisp_dust", 2, 1), buy("prism_eye", 1, 3), buy("lumen_pearl", 1, 3), buy("moth_brooch", 1, 4)]},
  night_stars: {name: "Stargazer", tunic: "#1f2a4a", special: true, awning: ["black", "yellow"],
    sells: [sell(8, "wayfarer_map", 1), sell(3, "pointer", 1), sell(18, "skybeam", 1), sell(18, "tide_heart", 1)], buys: [buy("frostgem", 1, 3), buy("sunstone", 1, 3)]},
};

/**
 * Pure function. Whether the night market is open at a time of day.
 * @param {number} tod - time of day 0..1
 * @returns {boolean}
 * @example nightOpen(0.75) // true (midnight)
 * @example nightOpen(0.25) // false (noon)
 */
export const nightOpen = tod => tod >= NIGHT_OPEN && tod < NIGHT_CLOSE;

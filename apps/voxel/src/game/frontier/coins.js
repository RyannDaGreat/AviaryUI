/**
 * The money of the Frontier: three metal coins that villagers mint from mined metal and pay each other with. 100 copper coins are 1 silver coin and 100 silver coins are 1 gold coin
 * (the owner's rule). They are plain items, so people hold, carry, drop, put in chests and trade them with the same verbs as anything else. The brass coin (`gnome_coin`) is the
 * money of the gnome traders (trades.js): it is a different thing and stays as it is. No recipe yet: the people who mine and mint the metal add it.
 * Registered at the very end of summon/register.js (after the spawn eggs), so saved item ids never move.
 */

/** Copper coins in one silver coin, and silver coins in one gold coin. */
export const COPPER_PER_SILVER = 100, SILVER_PER_GOLD = 100;

/** The coins, smallest first: [key, name, colour of the icon]. */
export const COINS = [["copper_coin", "Copper Coin", "#c47a4a"], ["silver_coin", "Silver Coin", "#d4d8dc"], ["gold_coin", "Gold Coin", "#f2c63a"]];

/**
 * Pure function. What a set of coins is worth in copper coins.
 *
 * @param {{copper_coin?: number, silver_coin?: number, gold_coin?: number}} coins
 * @returns {number}
 *
 * @example copperValue({copper_coin: 5, silver_coin: 2}) // 205
 * @example copperValue({gold_coin: 1}) // 10000
 */
export const copperValue = ({copper_coin = 0, silver_coin = 0, gold_coin = 0}) => copper_coin + silver_coin * COPPER_PER_SILVER + gold_coin * COPPER_PER_SILVER * SILVER_PER_GOLD;

/**
 * Striking: what one piece of metal makes, and what it is struck from, at a forge (the game's station block; no anvil station exists). Copper is smelted first at a kiln (items.js: copper_ingot = copper_lump +
 * coal); the game has no silver or gold ingot, so a silver lump or a gold nugget is struck as it is, with a coal for the heat. [coin key, coins struck, [input key, count] pieces]. The counts of coins
 * are invented, not approved by the owner (a silver coin is worth 100 copper coins, so one silver lump struck into 4 coins is worth 400 copper coins: the owner's rule fixes the ratio, not these).
 */
export const STRIKES = [["copper_coin", 10, [["copper_ingot", 1]]], ["silver_coin", 4, [["silver_lump", 1], ["coal", 1]]], ["gold_coin", 2, [["gold_nugget", 1], ["coal", 1]]]];

/**
 * Command. Registers the coin items (the brass coin's icon in the coin's own metal) and the recipes that strike them (STRIKES, at a forge).
 *
 * @param {Function} item - items.js `item(key, name, kind, options)` @param {Function} R - items.js `R(out, n, inputs, station)`
 */
export function registerCoinItems(item, R) {
  for (const [key, name, c1] of COINS) item(key, name, "material", {icon: {kind: "gnome_coin", c1}, desc: "A coin of mined metal, the money of the Frontier."});
  for (const [key, n, ins] of STRIKES) R(key, n, ins, "forge");
}

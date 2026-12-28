/**
 * What a Big Pot of the Clay Beds holds (block `big_pot`, loot "potter_pot"): rows [item key, least, most, weight] (loot.js). The potters keep their own small stock in them: bricks and
 * pots first, then loose clay, and now and then a coin or two.
 */
const STOCK = [["red_brick", 2, 6, 3], ["flower_pot", 1, 3, 2], ["clay", 3, 8, 3]];
const CLAYS = [["red_clay", 2, 5, 2], ["ochre_clay", 2, 5, 2], ["white_clay", 1, 4, 1], ["blue_clay", 1, 4, 1]];
const PURSE = [["gnome_coin", 2, 6, 2]];

export const CLAY_TABLES = {
  potter_pot: [
    {rows: STOCK, least: 1, spread: 2},
    {rows: CLAYS, least: 1, spread: 1},
    {rows: PURSE, least: 1, spread: 0, chance: 0.4},
  ],
};

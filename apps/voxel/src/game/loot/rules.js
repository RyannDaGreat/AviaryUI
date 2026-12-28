/**
 * The loot rules, as pure checks. A table is a list of rolls `{rows, least, spread, chance}` (loot.js); a place is a row of places.js. `auditTable` returns every rule a table breaks
 * and a summary of what one container of it holds. tests/loot_rules.mjs runs it over every table. These are rules for the content (who owns what, how rare, how much), not limits on the player.
 *
 *   R1 theme    every item shares a theme with the place (itemthemes.js)
 *   R2 tier     no item is rarer than the place's tier
 *   R3 unique   an item of tier 5 only in a place that names it in `unique`
 *   R4 quantity one stack holds at most QTY_MAX[class][tier - 1]
 *   R5 chance   a container holds a tier 4 item with probability at most P_MAX[4], a tier 5 item at most P_MAX[5]
 *   R6 size     the stacks of a container lie within STACKS_BY_SIZE of the place's size
 *   R7 needs    a place that asks for basics gets them (needRolls) and shares the theme "basic" so the basics belong there
 */
import {itemInfo} from "./itemthemes.js";
import {needRolls} from "./places.js";

/** Stacks a container of each size holds: [fewest it may hold, most it may hold]. A container has 27 slots at most (a technical limit of the crate screen), so these are well inside. */
export const STACKS_BY_SIZE = {empty: [0, 0], small: [1, 5], medium: [2, 8], large: [3, 12], huge: [4, 20]};

/** Largest stack of each quantity class by the tier of the place (index tier - 1). Coins grow with the wealth of a place; ammunition with the weight of the war. */
export const QTY_MAX = {
  coin: [12, 20, 30, 48, 64],
  bulk: [16, 16, 16, 16, 16],
  pile: [80, 80, 80, 80, 80],
  metal: [6, 8, 8, 10, 12],
  gem: [3, 4, 5, 6, 6],
  ammo: [40, 40, 48, 64, 80],
  one: [2, 2, 2, 2, 2],
};

/** Most likely a container may be to hold at least one item of that tier. */
export const P_MAX = {4: 0.5, 5: 0.15};

/**
 * Pure function. The chance that one roll puts at least one row matching `test` in the container.
 *
 * @param {{rows: Array, least: number, spread: number, chance?: number}} roll
 * @param {(row: Array) => boolean} test
 * @returns {number} 0..1
 * @example probRow({rows: [["a", 1, 1, 1], ["b", 1, 1, 3]], least: 1, spread: 1}, r => r[0] === "a") // 0.25
 * @example probRow({rows: [["a", 1, 1, 1]], least: 1, spread: 1, chance: 0.5}, r => r[0] === "a") // 0.5
 */
export function probRow(roll, test) {
  const total = roll.rows.reduce((sum, r) => sum + r[3], 0), share = roll.rows.filter(test).reduce((sum, r) => sum + r[3], 0) / total;
  let mean = 0;
  const kinds = Math.max(roll.spread, 1); // a spread of 0 always rolls exactly `least` stacks
  for (let k = 0; k < kinds; k++) mean += 1 - (1 - share) ** (roll.least + k);
  return (roll.chance ?? 1) * mean / kinds;
}

/**
 * Pure function. The chance that a container holds at least one item for which `test(key, info)` is true, rolls being independent.
 *
 * @param {Array} rolls @param {(key: string, info: object) => boolean} test
 * @returns {number}
 * @example probItem([{rows: [["portal_gun", 1, 1, 1]], least: 1, spread: 1, chance: 0.1}], (k, i) => i.tier === 5) // 0.1
 */
export const probItem = (rolls, test) => 1 - rolls.reduce((none, roll) => none * (1 - probRow(roll, row => test(row[0], itemInfo(row[0]) ?? {}))), 1);

/**
 * Pure function. Fewest and most stacks a container of these rolls holds (each roll adds `least` to `least + spread - 1`, a roll with a chance below 1 may add none).
 *
 * @param {Array} rolls
 * @returns {{min: number, max: number}}
 * @example stackRange([{rows: [], least: 2, spread: 3}, {rows: [], least: 1, spread: 1, chance: 0.5}]) // {min: 2, max: 5}
 */
export const stackRange = rolls => ({
  min: rolls.reduce((sum, r) => sum + ((r.chance ?? 1) >= 1 ? r.least : 0), 0),
  max: rolls.reduce((sum, r) => sum + r.least + Math.max(r.spread - 1, 0), 0),
});

/**
 * Query (reads the item tags). Every rule a table breaks, and a summary of one container of it.
 *
 * @param {string} name - table name
 * @param {Array} rolls - the table, without the place's needs
 * @param {{themes: string, tier: number, size: string, needs?: string[], unique?: string[]}} place
 * @returns {{problems: string[], summary: {stacks: [number, number], p3: number, p4: number, p5: number, coins: number}}}
 * @example auditTable("t", [{rows: [["portal_gun", 1, 1, 1]], least: 1, spread: 1}], {themes: "wild", tier: 2, size: "small"}).problems.length > 0 // true
 */
export function auditTable(name, rolls, place) {
  const problems = [], themes = new Set(place.themes.split(" ").filter(Boolean)), all = [...rolls, ...needRolls(place.needs)];
  if (place.needs?.length && !themes.has("basic")) problems.push(`R7: needs ${place.needs} but the place has no "basic" theme`);
  for (const roll of all) for (const [key, least, most, weight] of roll.rows) {
    const info = itemInfo(key);
    if (!info) { problems.push(`R1: "${key}" has no theme tags (loot/itemthemes.js)`); continue; }
    if (![...info.themes].some(t => themes.has(t))) problems.push(`R1: ${key} (${[...info.themes].join("/")}) does not belong to a place of ${[...themes].join("/")}`);
    if (info.tier > place.tier) problems.push(`R2: ${key} is tier ${info.tier} in a tier ${place.tier} place`);
    if (info.tier === 5 && !place.unique?.includes(key)) problems.push(`R3: ${key} is a unique item and this place does not name it`);
    const cap = QTY_MAX[info.qty][place.tier - 1];
    if (most > cap) problems.push(`R4: ${key} x${most} is over ${cap} for a ${info.qty} stack in a tier ${place.tier} place`);
    if (!(least >= 1 && least <= most && weight > 0)) problems.push(`R4: ${key} has a bad row [${least}, ${most}, ${weight}]`);
  }
  const p = tier => probItem(all, (key, info) => info.tier >= tier && !place.always?.includes(key)), {min, max} = stackRange(all), [lo, hi] = STACKS_BY_SIZE[place.size];
  if (p(4) > P_MAX[4] + 1e-9) problems.push(`R5: ${(p(4) * 100).toFixed(0)}% of containers hold a tier 4 item (most ${P_MAX[4] * 100}%)`);
  if (p(5) > P_MAX[5] + 1e-9) problems.push(`R5: ${(p(5) * 100).toFixed(0)}% of containers hold a tier 5 item (most ${P_MAX[5] * 100}%)`);
  if (min < lo || max > hi) problems.push(`R6: ${min} to ${max} stacks in a ${place.size} container (${lo} to ${hi})`);
  const coins = all.reduce((sum, roll) => sum + roll.rows.filter(r => r[0] === "gnome_coin").reduce((s, r) => s + (r[1] + r[2]) / 2 * r[3], 0) / roll.rows.reduce((s, r) => s + r[3], 0) * (roll.chance ?? 1) * (roll.least + (roll.spread - 1) / 2), 0);
  return {problems, summary: {stacks: [min, max], p3: p(3), p4: p(4), p5: p(5), coins}};
}

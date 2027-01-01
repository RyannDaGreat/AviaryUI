/**
 * Trading rules between two packs, shared by the player's trade (game.js `trade`) and an actor's hand-over (actor/actor.js `give`, `trade`). An offer is the game's own shape,
 * seen from the BUYER: `{give: [key, n], get: [key, n]}` (the buyer pays `give`, the buyer gets `get`). A pack that pays first and receives after may reuse the slot it
 * just emptied. Nothing here knows who owns what: it only says whether goods can change hands (who holds a thing is not who it belongs to).
 */
import {items, ITEM} from "./items.js";
import {Inventory} from "./inventory.js";

/** Pure function (reads item names). The display name of an item key. @example nameOf("copper_coin") // "Copper Coin" */
export const nameOf = key => items[ITEM[key]]?.name ?? key;

/**
 * Query (reads the pack, copies it). Whether a pack has room for `addN` of an item once it has given up `removeN` of another.
 *
 * @param {Inventory} inv
 * @param {string} removeKey @param {number} removeN - taken out first (so its slot can be reused)
 * @param {string} addKey @param {number} addN
 * @returns {boolean}
 *
 * @example fitsAfter(fullPackOfCoins, "gnome_coin", 12, "torch", 8) // true: the coins' slots are free for the torches
 */
export function fitsAfter(inv, removeKey, removeN, addKey, addN) {
  const after = new Inventory();
  after.slots = inv.slots.map(s => s && {...s});
  after.remove(removeKey, removeN);
  return after.canFit(ITEM[addKey], addN);
}

/**
 * Query. Why the BUYER's pack cannot do the offer ("" when it can): not enough to pay, or no room for the goods.
 *
 * @param {Inventory} inv - the buyer's pack
 * @param {{give: [string, number], get: [string, number]}} offer
 * @returns {string}
 *
 * @example buyerProblem(packWith2Coins, {give: ["copper_coin", 5], get: ["bread", 1]}) // "has 2 of the 5 Copper Coin to pay"
 */
export function buyerProblem(inv, {give: [giveKey, giveN], get: [getKey, getN]}) {
  const have = inv.count(giveKey);
  if (have < giveN) return `has ${have} of the ${giveN} ${nameOf(giveKey)} to pay`;
  return fitsAfter(inv, giveKey, giveN, getKey, getN) ? "" : `has no room for ${getN} ${nameOf(getKey)}`;
}

/**
 * Query. Why the SELLER's pack cannot do the offer ("" when it can): not enough goods, or no room for the payment.
 *
 * @param {Inventory} inv - the seller's pack
 * @param {{give: [string, number], get: [string, number]}} offer
 * @returns {string}
 *
 * @example sellerProblem(packWith1Bread, {give: ["copper_coin", 5], get: ["bread", 2]}) // "has 1 of the 2 Bread to sell"
 */
export function sellerProblem(inv, {give: [giveKey, giveN], get: [getKey, getN]}) {
  const have = inv.count(getKey);
  if (have < getN) return `has ${have} of the ${getN} ${nameOf(getKey)} to sell`;
  return fitsAfter(inv, getKey, getN, giveKey, giveN) ? "" : `has no room for ${giveN} ${nameOf(giveKey)}`;
}

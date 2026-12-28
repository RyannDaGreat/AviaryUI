/**
 * The words of the trade window when you cannot pay (owner msg 295: a shop showed zero coins against a price of twelve and only said "can't trade").
 * It says the price, what you hold, and how many more you need.
 */
import {items, ITEM} from "./items.js";

/**
 * Pure function. The sentence for a payment the player cannot make: the price, what is held, what is missing.
 *
 * @param {string} name - the item's display name @param {number} need - the price @param {number} have - how many the player holds
 * @returns {string}
 * @example shortSentence("Brass Coin", 12, 0) // "Costs 12 Brass Coin. You have 0, so you need 12 more."
 * @example shortSentence("Brass Coin", 12, 9) // "Costs 12 Brass Coin. You have 9, so you need 3 more."
 */
export const shortSentence = (name, need, have) => `Costs ${need} ${name}. You have ${have}, so you need ${need - have} more.`;

/**
 * Query (reads the item table). The reason a payment of `n` of an item key cannot be made when the player holds `have`.
 *
 * @param {string} key - item key @param {number} n @param {number} have
 * @returns {string}
 * @example shortText("gnome_coin", 12, 0) // "Costs 12 Brass Coin. You have 0, so you need 12 more."
 */
export const shortText = (key, n, have) => shortSentence(items[ITEM[key]].name, n, have);

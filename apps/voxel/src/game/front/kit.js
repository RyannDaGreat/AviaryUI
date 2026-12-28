/**
 * The soldier's kit of the Front: what the Front demos start with, and what a Warp to a mission tops the pack up to (a survival player who warps in with
 * an empty pack has no gun against soldiers who shoot back).
 */
import {ITEM} from "../items.js";

/** The kit: two guns with spare rounds, medicine and armour (the Front's crates and rewards add more). */
export const KIT = [["buzz_smg", 1], ["ranger_rifle", 1], ["rnd_light", 120], ["rnd_rifle", 50], ["bandage", 6], ["medkit", 2], ["ballistic_vest", 1], ["army_helmet", 1], ["combat_boots", 1]];

/**
 * Pure function. The part of a kit a pack lacks: each entry cut down to what is missing, entries with nothing missing dropped.
 *
 * @param {[string, number][]} kit - [item key, count] @param {(key: string) => number} have - how many of a key the pack holds
 * @returns {[string, number][]}
 *
 * @example missing([["gun", 1], ["rounds", 100]], key => ({gun: 1, rounds: 40})[key]) // [["rounds", 60]]
 * @example missing([["gun", 1]], () => 0) // [["gun", 1]]
 */
export const missing = (kit, have) => kit.map(([key, n]) => [key, n - have(key)]).filter(([, n]) => n > 0);

/**
 * Command. Tops the player's pack up to the Front kit when playing in survival (a creative player has everything). Adds only what is missing, so warping
 * to another mission again gives nothing twice.
 *
 * @param {object} game @returns {string} what to tell the player: "" when nothing was added
 */
export function giveKit(game) {
  if (game.player.mode !== "survival") return "";
  const lacking = missing(KIT, key => game.inventory.count(key));
  for (const [key, n] of lacking) game.inventory.add(ITEM[key], n);
  return lacking.length ? "a soldier's kit is in your pack" : "";
}

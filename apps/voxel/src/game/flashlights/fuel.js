/**
 * The tank of a light: burning it down, feeding it, charging it in the sun, and how dim a low tank makes the light. All of it is a small state
 * machine on one number, the tank in seconds of light (the stack's `dur`, so saves and the slot bar already carry it). Pure functions; the runtime
 * (index.js) reads the pack and calls them.
 */

/** Seconds of light left at which an auto-fed lamp (the Mushroom Lamp) eats the next item from the pack. Under this it would start to dim. */
export const AUTO_FEED_AT = 8;

/**
 * Pure function. The tank after burning for dt seconds (never below 0; a light with no `burn` or an unlimited one does not burn).
 *
 * @param {number} tank - seconds left
 * @param {{burn?: number}} def - a row of the LIGHTS table
 * @param {number} dt - seconds lit
 * @returns {number}
 *
 * @example burnTank(100, {burn: 1.6}, 10) // 84
 * @example burnTank(3, {burn: 1}, 10) // 0
 * @example burnTank(5, {}, 10) // 5 (a Magma Lantern has no tank to burn)
 */
export const burnTank = (tank, def, dt) => def.burn ? Math.max(0, tank - def.burn * dt) : tank;

/**
 * Pure function. The tank after dt seconds of daylight charge (never above the full tank; a light with no `charge` does not charge).
 *
 * @param {number} tank @param {{tank?: number, charge?: {recharge: number}}} def
 * @param {number} sun - 0..1 how much sun the lens sees (night 0, noon under open sky 1)
 * @param {number} dt - seconds
 * @returns {number}
 *
 * @example chargeTank(100, {tank: 360, charge: {recharge: 2}}, 1, 10) // 120
 * @example chargeTank(100, {tank: 360, charge: {recharge: 2}}, 0, 10) // 100 (no sun, no charge)
 * @example chargeTank(355, {tank: 360, charge: {recharge: 2}}, 1, 10) // 360 (full is the item's own capacity)
 * @example chargeTank(100, {tank: 900, feed: {how: "manual", items: {}}}, 1, 10) // 100 (this light is fed, not charged)
 */
export const chargeTank = (tank, def, sun, dt) => def.charge ? Math.min(def.tank, tank + def.charge.recharge * sun * dt) : tank;

/**
 * Pure function. How bright a tank leaves the light, 0..1: full above `dimBelow` of the tank, falling smoothly to 0 at an empty tank. A light with
 * no tank (the Magma Lantern) is always 1.
 *
 * @param {number} tank @param {{tank?: number, dimBelow?: number}} def
 * @returns {number}
 *
 * @example dimOf(900, {tank: 900, dimBelow: 0.1}) // 1
 * @example dimOf(45, {tank: 900, dimBelow: 0.1}) // 0.5 (half way down the fade, 90 s is where the fade starts)
 * @example dimOf(0, {tank: 900, dimBelow: 0.1}) // 0
 * @example dimOf(0, {}) // 1
 */
export function dimOf(tank, def) {
  if (!def.tank) return 1;
  if (!def.dimBelow) return tank > 0 ? 1 : 0;
  return Math.min(1, Math.max(0, tank / (def.tank * def.dimBelow)));
}

/**
 * Pure function. Which item a light would eat from the pack: the first of its feed list (small items first) that the pack has, or null.
 *
 * @param {{feed?: {items: Record<string, number>}}} def
 * @param {(key: string) => number} countOf - how many of an item the pack holds
 * @returns {string|null}
 *
 * @example feedChoice({feed: {items: {spore: 30, glowcap: 90}}}, k => k === "glowcap" ? 2 : 0) // "glowcap"
 * @example feedChoice({feed: {items: {spore: 30, glowcap: 90}}}, () => 0) // null
 * @example feedChoice({}, () => 5) // null (a light with no tank takes nothing)
 */
export const feedChoice = (def, countOf) => Object.keys(def.feed?.items ?? {}).find(key => countOf(key) > 0) ?? null;

/**
 * Pure function. The tank after eating one item, never above the full tank.
 *
 * @example eatItem(5, {tank: 120, feed: {items: {glowcap: 90}}}, "glowcap") // 95
 * @example eatItem(100, {tank: 120, feed: {items: {glowcap: 90}}}, "glowcap") // 120
 */
export const eatItem = (tank, def, key) => Math.min(def.tank, tank + def.feed.items[key]);

/**
 * Pure function. One frame of an auto-fed light: the item it eats this frame (null for none), judged on the tank before the frame's burn.
 *
 * @param {number} tank @param {object} def @param {(key: string) => number} countOf
 * @returns {string|null}
 *
 * @example autoFeedChoice(5, {feed: {how: "auto", items: {glowcap: 90}}}, () => 3) // "glowcap"
 * @example autoFeedChoice(60, {feed: {how: "auto", items: {glowcap: 90}}}, () => 3) // null (still plenty)
 * @example autoFeedChoice(5, {feed: {how: "manual", items: {grub_oil: 600}}}, () => 3) // null (a hand-fed light is not fed by itself)
 */
export const autoFeedChoice = (tank, def, countOf) => def.feed?.how === "auto" && tank <= AUTO_FEED_AT ? feedChoice(def, countOf) : null;

/**
 * Pure function. How much sun a lens sees: daylight (0..1) times the open sky above the head (sky light 0..15 of the cell).
 *
 * @param {number} day - 0 at night, 1 at noon (skyState().day)
 * @param {number} skyLevel - sky light level 0..15 at the head
 * @returns {number} 0..1
 *
 * @example sunShare(1, 15) // 1
 * @example sunShare(1, 0) // 0 (in a cave)
 * @example sunShare(0, 15) // 0 (at night)
 * @example sunShare(0.8, 12).toFixed(2) // "0.64"
 */
export const sunShare = (day, skyLevel) => Math.min(1, Math.max(0, day)) * Math.min(1, Math.max(0, skyLevel / 15));

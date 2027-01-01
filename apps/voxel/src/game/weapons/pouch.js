/**
 * The Ammo Pouch: keep one in your pack and every reload uses a quarter fewer rounds (a magazine of 30 takes 23 from the pack, a shell gun's fourth shell is free).
 * `reloadCost` and `shellIsFree` are read by military/guns.js. Registered by `registerPouchItems`, called last in items.js.
 */
/** Share of the rounds of a reload that the pouch saves. */
export const POUCH_SAVE = 0.25;
/** Every this-many-th shell loaded into a shell gun is free with a pouch (the reciprocal of POUCH_SAVE). */
const FREE_SHELL_EVERY = 4;

/**
 * Pure function. Rounds a magazine reload takes from the pack.
 *
 * @param {number} n - rounds loaded into the gun
 * @param {boolean} pouch - an Ammo Pouch is in the pack
 * @returns {number}
 *
 * @example reloadCost(30, true) // 23
 * @example reloadCost(30, false) // 30
 * @example reloadCost(3, true) // 3  (a small reload saves nothing)
 */
export const reloadCost = (n, pouch) => pouch ? n - Math.floor(n * POUCH_SAVE) : n;

/**
 * Pure function. Whether the shell loaded now is free: every fourth one with a pouch.
 *
 * @param {number} fed - shells loaded so far in this reload, counting this one
 * @param {boolean} pouch
 * @returns {boolean}
 *
 * @example [1, 2, 3, 4, 5, 8].map(n => shellIsFree(n, true)) // [false, false, false, true, false, true]
 * @example shellIsFree(4, false) // false
 */
export const shellIsFree = (fed, pouch) => pouch && fed % FREE_SHELL_EVERY === 0;

/**
 * Command (mutates the magazine). One shot leaves the magazine. A thrifty gun's free shot keeps its round in; otherwise the round goes, and it is a free one
 * (loaded for nothing by a pouch, in creative) before any paid one. Only a PAID round that leaves may come down as an arrow item: the pack never lost the others.
 *
 * @param {{n: number, free: number}} mag - rounds in the gun, and how many of them cost the pack nothing
 * @param {boolean} freeShot - the gun's thrifty perk spares this round
 * @returns {boolean} true when a round paid from the pack left the gun
 *
 * @example const m = {n: 2, free: 1}; [spentRound(m, false), spentRound(m, false), m.n] // [false, true, 0]
 * @example const m = {n: 1, free: 0}; [spentRound(m, true), m.n] // [false, 1]
 */
export function spentRound(mag, freeShot) {
  if (freeShot) return false;
  mag.n -= 1;
  if (mag.free <= 0) return true;
  mag.free -= 1;
  return false;
}

/** Command. Registers the Ammo Pouch. @param {Function} item - items.js `item` @param {Function} R - items.js `R` */
export function registerPouchItems(item, R) {
  item("ammo_pouch", "Ammo Pouch", "gadget", {pouch: true, stack: 1, desc: "Keep in your pack. Reloads use a quarter fewer rounds.", icon: {kind: "wpn_pouch", c1: "#7a5a32", c2: "#c4c8cc", style: "ammo_pouch"}});
  R("ammo_pouch", 1, [["hide", 3], ["fiber", 2], ["copper_ingot", 1]], "bench");
}

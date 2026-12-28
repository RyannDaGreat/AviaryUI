/**
 * Items of the front-line arsenal (data.js): guns, ammo, attachments and four armour sets, with recipes. Registered at the very end of items.js
 * (saved item ids never move). The guns and ammo are merged into military/data.js GUNS and AMMO here, at registration, so the older ids
 * stay where they are. Guns are kind "gun" with `mil: true`, run by military/guns.js.
 */
import {pieceOptions} from "./setbonus.js";
import {AMMO, GUNS} from "../military/data.js";
import {ATTACHMENTS, MILITARY_SETS, MORE_GUNS, WEAPON_AMMO, WEAPON_GUNS} from "./data.js";

/** Wear of a gun (shots before it breaks), like the military guns. */
const GUN_WEAR = 600;
/** Pack slot size of ammo, like the military ammo. */
const AMMO_STACK = 60;
/** Material count of each slot's recipe (armor/catalog.js uses the same). */
const SLOT_COST = {head: 5, chest: 8, legs: 7, feet: 4};
const SLOTS = ["head", "chest", "legs", "feet"];
const SLOT_ICON = {head: "helmet", chest: "vest", legs: "legs", feet: "boots"};

/** Gun recipes: [gun, inputs, station]. Heavy guns are found, not made. */
const GUN_RECIPES = [
  ["assault_rifle", [["iron_ingot", 6], ["copper_ingot", 2], ["#plank", 2]], "forge"],
  ["combat_shotgun", [["iron_ingot", 5], ["copper_ingot", 2], ["#plank", 2]], "forge"],
  ["double_barrel", [["iron_ingot", 4], ["#plank", 3]], "forge"],
  ["suppressed_pistol", [["iron_ingot", 4], ["copper_ingot", 2], ["fiber", 2]], "forge"],
  ["machine_pistol", [["iron_ingot", 4], ["copper_ingot", 3], ["coal", 1]], "forge"],
  ["flamethrower", [["iron_ingot", 6], ["slag_chunk", 3], ["copper_ingot", 2], ["rope", 2]], "forge"],
];
/** Ammo recipes: [ammo, inputs, station] (each makes the `per` of its AMMO entry). The old launchers' ammo had none, so these feed them too. */
const AMMO_RECIPES = [
  ["rnd_gel", [["coal", 3], ["slag_chunk", 1], ["fiber", 1]], "bench"],
  ["rnd_antimat", [["iron_ingot", 2], ["coal", 2]], "bench"],
  ["rnd_rail", [["iron_ingot", 2], ["copper_ingot", 1], ["glow_dust", 2]], "bench"],
  ["rnd_rocket", [["iron_ingot", 2], ["coal", 3], ["slag_chunk", 1]], "bench"],
  ["rnd_grenade", [["iron_ingot", 1], ["coal", 2], ["slag_chunk", 1]], "bench"],
  ["rnd_long", [["iron_ingot", 1], ["coal", 1], ["copper_ingot", 1]], "bench"],
  ["rnd_slug", [["iron_ingot", 1], ["coal", 1], ["fiber", 1]], "bench"],
];

/** Command. Registers armour sets (data.js MILITARY_SETS format): four pieces each, `effects` by slot, and their recipes. */
export function registerSets(item, R, sets) {
  for (const set of sets) SLOTS.forEach((slot, i) => {
    const key = `${set.key}_${["helmet", "vest", "legs", "boots"][i]}`;
    item(key, set.names[i], "armor", {slot, defense: set.points[i], dur: set.wear, stack: 1, ...set.effects?.[slot], ...pieceOptions(set.key, key), icon: {kind: SLOT_ICON[slot], c1: set.c1, c2: set.c2}, desc: set.blurbs[i]});
    R(key, 1, [[set.mat, SLOT_COST[slot]], set.extra], set.station);
  });
}

/**
 * Command. Registers the front-line guns, ammo, attachments and armour sets and their recipes.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, inputs, station)`
 */
export function registerWeaponItems(item, R) {
  Object.assign(GUNS, WEAPON_GUNS);
  Object.assign(AMMO, WEAPON_AMMO);
  for (const [key, g] of Object.entries(WEAPON_GUNS)) item(key, g.name, "gun", {gun: key, mil: true, pose: g.pose, dur: GUN_WEAR, stack: 1, desc: g.desc, icon: {kind: "wpn_gun", c1: g.c1, c2: g.c2, style: key}});
  for (const [key, a] of Object.entries(WEAPON_AMMO)) item(key, a.name, "ammo", {stack: AMMO_STACK, desc: a.desc, icon: {kind: "mil_ammo", c1: a.c1, style: key === "rnd_rocket_heavy" ? "rnd_rocket" : key}});
  for (const [key, a] of Object.entries(ATTACHMENTS)) { item(key, a.name, "gadget", {stack: 1, desc: a.desc, icon: {kind: "wpn_attach", c1: a.c1, style: key}}); R(key, 1, a.recipe[0], a.recipe[1]); }
  registerSets(item, R, MILITARY_SETS);
  for (const [key, inputs, station] of GUN_RECIPES) R(key, 1, inputs, station);
  for (const [key, inputs, station] of AMMO_RECIPES) R(key, (AMMO[key] ?? WEAPON_AMMO[key]).per, inputs, station);
}

/** Recipes of the second batch: [gun, inputs, station]. */
const MORE_RECIPES = [
  ["carbine", [["iron_ingot", 4], ["copper_ingot", 2], ["#plank", 2]], "forge"],
  ["sawed_off", [["iron_ingot", 3], ["#plank", 2]], "forge"],
  ["trench_gun", [["iron_ingot", 5], ["#plank", 3], ["copper_ingot", 1]], "forge"],
];

/**
 * Command. Registers the second batch of guns (data.js MORE_GUNS) after the first, so the ids of the first never move.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function
 */
export function registerMoreWeaponItems(item, R) {
  Object.assign(GUNS, MORE_GUNS);
  for (const [key, g] of Object.entries(MORE_GUNS)) item(key, g.name, "gun", {gun: key, mil: true, pose: g.pose, dur: GUN_WEAR, stack: 1, desc: g.desc, icon: {kind: "wpn_gun", c1: g.c1, c2: g.c2, style: key}});
  for (const [key, inputs, station] of MORE_RECIPES) R(key, 1, inputs, station);
}

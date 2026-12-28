/**
 * Items of the arsenal (designs.js): the weapons, their ammunition and the recipes. Registered at the very end of items.js (saved item ids
 * never move). Weapons are kind "gun" with `arsenal` set to their design key, so the old gun code and the military guns leave them alone and
 * arsenal/runtime.js runs them.
 */
import {ARSENAL_AMMO, BASE_WEAPONS, LATE_WEAPONS} from "./designs.js";

/** Wear of a weapon: shots (or throws, or seconds of beam) before it breaks. */
const WEAPON_WEAR = 500;
/** Grenades come in stacks; this many fit one pack slot. */
const GRENADE_STACK = 16;

/** Recipes: [item key, how many it makes, inputs, station]. Ammo takes real metal and a fuel; the weapons need the forge. */
const RECIPES = [
  ["rivet_bow", 1, [["iron_ingot", 5], ["#log", 2], ["rope", 2]], "forge"],
  ["heavy_bolt", 6, [["iron_ingot", 1], ["stick", 2], ["feather", 1]], "bench"],
  ["seeker_tube", 1, [["slag_steel", 3], ["iron_ingot", 4], ["lens", 1], ["sunstone", 1]], "forge"],
  ["seeker_rocket", 2, [["iron_ingot", 1], ["coal", 2], ["sunstone", 1]], "bench"],
  ["skip_mortar", 1, [["iron_ingot", 6], ["slag_chunk", 2]], "forge"],
  ["cluster_shell", 3, [["copper_ingot", 1], ["coal", 3], ["slag_chunk", 1]], "bench"],
  ["glint_beam", 1, [["copper_ingot", 3], ["lens", 2], ["frostgem", 1], ["glow_dust", 4]], "forge"],
  ["power_cell", 4, [["copper_ingot", 1], ["glow_dust", 3], ["sunstone", 1]], "bench"],
  ["volt_lance", 1, [["iron_ingot", 4], ["copper_ingot", 6], ["lens", 1], ["frostgem", 2]], "forge"],
  ["heave_gauntlet", 1, [["iron_ingot", 5], ["copper_ingot", 4], ["sunstone", 2], ["jelly", 2]], "forge"],
  ["burst_grenade", 2, [["iron_ingot", 1], ["coal", 2], ["slag_chunk", 1]], "bench"],
];

/**
 * Command. Registers the arsenal's items and recipes.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, inputs, station)`
 */
export function registerArsenalItems(item, R) {
  registerWeapons(item, BASE_WEAPONS);
  for (const [key, a] of Object.entries(ARSENAL_AMMO)) item(key, a.name, "ammo", {stack: a.stack, desc: a.desc, icon: {kind: "arsenal_ammo", style: key, c1: a.c1, c2: a.c2}});
  for (const [out, n, ins, station] of RECIPES) R(out, n, ins, station);
}

/** Command. Registers the weapons of a design table as items (thrown ones stack, the rest wear out). */
export function registerWeapons(item, designs) {
  for (const [key, w] of Object.entries(designs)) {
    const thrown = w.kind === "grenade";
    item(key, w.name, "gun", {arsenal: key, pose: w.pose, stack: thrown ? GRENADE_STACK : 1, ...(thrown ? {} : {dur: WEAPON_WEAR}), desc: w.desc, icon: {kind: "arsenal", style: key}});
  }
}

/** Recipes of the late weapons. Jelly is the sticky, bouncy part; the powder and the casing are the burst grenade's. */
const LATE_RECIPES = [
  ["sticky_grenade", 2, [["iron_ingot", 1], ["coal", 2], ["jelly", 2]], "bench"],
  ["bouncy_grenade", 2, [["iron_ingot", 1], ["coal", 1], ["jelly", 4]], "bench"],
];

/**
 * Command. Registers the sticky and bouncy grenades and their recipes. Called at the very end of items.js (not inside registerArsenalItems),
 * so the ids of everything saved before them never move.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, inputs, station)`
 */
export function registerLateArsenalItems(item, R) {
  registerWeapons(item, LATE_WEAPONS);
  for (const [out, n, ins, station] of LATE_RECIPES) R(out, n, ins, station);
}

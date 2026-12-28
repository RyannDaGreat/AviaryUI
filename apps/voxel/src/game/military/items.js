/**
 * Items of the military module: guns, ammo, keys, a fuel can, bandages, ballistic armour. Registered at the very end of items.js (saved item ids never move).
 * Every item has a `desc` (one plain line). Guns are kind "gun" with `mil: true`, so the old gun code skips them and `military/guns.js` runs them.
 */
import {AMMO, GUNS} from "./data.js";

/** Health points a bandage and a medkit give. */
export const HEAL = {bandage: 5, medkit: 12};
/** Fuel units in a can and in a full vehicle tank (a jeep burns about one unit per second at full throttle). */
export const FUEL_CAN = 60, FUEL_TANK = 120;

/**
 * Command. Registers the military items and their recipes.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function
 */
export function registerMilitaryItems(item, R) {
  for (const [key, g] of Object.entries(GUNS)) item(key, g.name, "gun", {gun: key, mil: true, pose: g.pose, dur: 600, stack: 1, desc: g.desc, icon: {kind: "mil_gun", c1: g.c1, c2: g.c2, style: key}});
  for (const [key, a] of Object.entries(AMMO)) item(key, a.name, "ammo", {stack: 60, desc: a.desc, icon: {kind: "mil_ammo", c1: a.c1, style: key}});
  item("armoury_key", "Armoury Key", "material", {stack: 1, desc: "Opens armoury crates and gun cages.", icon: {kind: "mil_key", c1: "#c8a040"}});
  item("fuel_can", "Fuel Can", "gadget", {stack: 4, desc: "Right click a vehicle to fill its tank.", icon: {kind: "mil_can", c1: "#c8463a"}});
  item("bandage", "Bandage", "gadget", {stack: 8, heal: HEAL.bandage, desc: "Right click to heal five points.", icon: {kind: "mil_med", c1: "#f2f2ee", style: "bandage"}});
  item("medkit", "Medkit", "gadget", {stack: 4, heal: HEAL.medkit, desc: "Right click to heal twelve points.", icon: {kind: "mil_med", c1: "#d8463a", style: "medkit"}});
  item("ballistic_vest", "Ballistic Vest", "armor", {slot: "chest", defense: 8, icon: {kind: "vest", c1: "#4a5a40"}, desc: "Heavy chest armour. Stops most bites and bullets."});
  item("army_helmet", "Army Helmet", "armor", {slot: "head", defense: 4, icon: {kind: "helmet", c1: "#5a6a48"}, desc: "A hard helmet."});
  item("combat_boots", "Combat Boots", "armor", {slot: "feet", defense: 3, icon: {kind: "boots", c1: "#3a3a3e"}, desc: "Heavy boots."});
  // recipes: ammo is the limit, so it needs a bench and real metal; guns are found, not made (only the plainest is craftable)
  R("rnd_light", 12, [["copper_ingot", 1], ["coal", 1]], "bench");
  R("rnd_heavy", 6, [["iron_ingot", 1], ["coal", 1]], "bench");
  R("rnd_rifle", 10, [["iron_ingot", 1], ["coal", 1]], "bench");
  R("rnd_shell", 4, [["copper_ingot", 1], ["coal", 1], ["fiber", 1]], "bench");
  R("rnd_flare", 2, [["glow_dust", 2], ["coal", 1], ["copper_ingot", 1]], "bench");
  R("bandage", 2, [["fiber", 3], ["tuft", 1]]);
  R("fuel_can", 1, [["iron_ingot", 2], ["coal", 4]], "bench");
  R("pocket_pistol", 1, [["iron_ingot", 4], ["copper_ingot", 2], ["#plank", 2]], "forge");
  R("sandbag_tan", 4, [["sand", 4], ["fiber", 2]]);
  R("sandbag_olive", 4, [["dirt", 4], ["fiber", 2]]);
  R("sandbag_snow", 4, [["snow", 4], ["fiber", 2]]);
  R("razor_wire", 4, [["iron_ingot", 1], ["fiber", 2]], "bench");
}

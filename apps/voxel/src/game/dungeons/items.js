/**
 * Items of the dungeons: the 24 relics (kinds.js), the Temple Key (opens one keyhole door, used up) and the Sand Bag (as heavy as a plinth's
 * relic: swap it in and the plinth does not notice). Registered from items.js at its end (`registerDungeonItems(item, R)`), so no older item id
 * moves. The relic sprites are in icons.js (DUNGEON_ICON_PAINTERS).
 */
import {CORE_RELICS, LATE_RELICS} from "./kinds.js";
import {DELVE_KEY} from "./tier.js";

/** What a collector would pay for a relic, in brass coins (the trinkets of finds/items.js are worth 2 to 5; a relic is the reward of a dungeon). */
export const RELIC_VALUE = 12;

/**
 * Command. Registers the dungeon items and their recipes.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe registrar `R(out, n, ins, station)`
 */
export function registerDungeonItems(item, R) {
  for (const [key, name, story, kind] of CORE_RELICS) item(key, name, "material", {stack: 1, relic: kind, value: RELIC_VALUE, icon: {kind: "relic"}, desc: story});
  item("dg_key", "Temple Key", "material", {stack: 16, icon: {kind: "relic"}, desc: "An old key. It opens one keyhole door, and stays in it."});
  item("dg_sand_bag", "Sand Bag", "material", {stack: 16, icon: {kind: "relic"}, desc: "A leather sand bag, as heavy as a small gold idol."});
  R("dg_sand_bag", 1, [["sand", 4], ["hide", 1]], "bench");
  R("dg_case", 1, [["glass", 3], ["#plank", 2], ["copper_ingot", 1]], "bench");
}

/**
 * Command. The Delve Key: carry one or more into a dungeon and it is tougher and pays better (tier.js). Keys are not used up. Registered from items.js
 * after every other registration of its time, so no older item id moves.
 *
 * @param {Function} item - items.js registrar
 * @param {Function} R - items.js recipe registrar `R(out, n, ins, station)`
 */
export function registerDelveItems(item, R) {
  item(DELVE_KEY, "Delve Key", "material", {stack: 16, icon: {kind: "relic"}, desc: "Carry it into a dungeon: tougher foes, richer loot."});
  R(DELVE_KEY, 1, [["dg_key", 1], ["gnome_coin", 12], ["glow_dust", 4]], "bench");
}

/**
 * Command. The block items of the later kinds (their blocks are `noItem` + `delveItem`, so the block-item loops in the middle of items.js skip them) and the
 * relics of those kinds. Registered from items.js at its very end, after every other registration, so no older item id moves.
 *
 * @param {Function} item - items.js registrar
 * @param {object[]} blocks - the block registry
 * @param {Record<string, number>} ITEM - item key to id
 */
export function registerLateKindItems(item, blocks, ITEM) {
  for (const b of blocks) if (b.delveItem && ITEM[b.item] === undefined) item(b.item, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  for (const [key, name, story, kind] of LATE_RELICS) item(key, name, "material", {stack: 1, relic: kind, value: RELIC_VALUE, icon: {kind: "relic"}, desc: story});
}

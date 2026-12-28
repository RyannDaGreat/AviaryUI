/**
 * Item helpers for the UI: rarity names, equip rules, and the lines of an item's info.
 */
import {ITEM} from "../game/data/items.js";
import {TILES} from "../game/data/tiles.js";

export const RARITY_NAMES = ["Common", "Uncommon", "Fine", "Rare", "Epic", "Mythic", "Unique"];
const ARMOR_SLOTS = ["head", "body", "legs"];
const GEAR_KINDS = new Set(["accessory", "wings"]);
const TICKS_PER_SECOND = 60;

/** Pure function. Which list and index an item equips into: armour by `slot`, accessories and wings into the accessory row. @example equipTarget({kind: "armor", slot: "body"}) // {list: "armor", index: 1} */
export function equipTarget(def) {
  if (def.kind === "armor") return {list: "armor", index: ARMOR_SLOTS.indexOf(def.slot)};
  if (GEAR_KINDS.has(def.kind)) return {list: "accessories", index: null};
  return null;
}

/** Pure function. May an item be put in slot `index` of a list ("pack", "chest", "armor", "accessories")? @example canPlace("armor", 0, {kind: "armor", slot: "head"}) // true */
export function canPlace(list, index, def) {
  if (list === "armor") return def.kind === "armor" && ARMOR_SLOTS.indexOf(def.slot) === index;
  if (list === "accessories") return GEAR_KINDS.has(def.kind);
  return true;
}

/** Pure function. Seconds from a use time in ticks, one decimal. @example secondsText(30) // "0.5 s" */
export const secondsText = ticks => `${(ticks / TICKS_PER_SECOND).toFixed(2).replace(/0$/, "")} s`;

/**
 * Pure function. The info lines of an item: kind and tier first, then the numbers that matter for its kind.
 *
 * @example infoLines({kind: "sword", tier: 2, rarity: 1, dmg: 22, speed: 30, kb: 4, crit: 4}) // ["Sword, tier 2", "22 damage", "0.5 s per swing", "4 knockback", "4% critical"]
 */
export function infoLines(def) {
  const out = [`${def.kind[0].toUpperCase()}${def.kind.slice(1)}${def.tier ? `, tier ${def.tier}` : ""}`];
  const add = (ok, text) => { if (ok) out.push(text); };
  add(def.dmg, `${def.dmg} damage`);
  add(def.speed && ["sword", "spear", "bow", "gun", "staff", "tome", "thrown", "boomerang", "spinner"].includes(def.kind), `${secondsText(def.speed)} per use`);
  add(def.kb, `${def.kb} knockback`);
  add(def.crit, `${def.crit}% critical`);
  add(def.power && ["pick", "axe", "hammer"].includes(def.kind), `${def.power}% power`);
  add(def.defense, `${def.defense} defense`);
  add(def.mana && def.kind !== "potion", `${def.mana} mana`);
  add(def.heal, `Heals ${def.heal}`);
  add(def.kind === "potion" && def.mana, `Restores ${def.mana} mana`);
  add(def.duration && def.buff, `${Math.round(def.duration / 60)} min effect`);
  add(def.station, `Works as a ${def.station}`);
  add(def.place && TILES.find(t => t.key === def.place)?.station, "Crafting station");
  add(def.kind === "summon", `Uses ${def.slots ?? 1} summon slot`);
  add(def.value, `Sells for ${def.value}c`);
  return out;
}

/** Query. The item definition for a key, or throws (an unknown key in a slot is a bug worth seeing). */
export function defOf(key) {
  const d = ITEM[key];
  if (!d) throw new Error(`unknown item "${key}"`);
  return d;
}

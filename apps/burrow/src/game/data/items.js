/**
 * Item table of Penguin Burrow. The items are written in family modules under `items/` (each next to its recipe);
 * this file joins them, checks the keys and exports the lookups. See SCHEMA.md for the item format.
 *
 * Extra item fields beyond SCHEMA.md (listed in the content report): `state` (style passed to placeObject), `debuff` and `lifeSteal` on weapons,
 * `count` on guns, `liquid` on buckets, `event` and `via` on consumables, `amount` on hearts and stars, `icon.state`.
 */
import {splitCrafts} from "./items/kit.js";
import {MATERIALS} from "./items/materials.js";
import {TOOLS} from "./items/tools.js";
import {MELEE} from "./items/melee.js";
import {RANGED} from "./items/ranged.js";
import {MAGIC, MINIONS} from "./items/magic.js";
import {ARMOR, ARMOR_SETS} from "./items/armor.js";
import {GEAR} from "./items/gear.js";
import {CONSUMABLES} from "./items/consumables.js";
import {UNIQUE, BOSS_UNIQUE} from "./items/unique.js";
import {TILE_ITEMS} from "./items/tileitems.js";
import {FURNITURE} from "./items/furniture.js";

export {ARMOR_SETS, MINIONS, BOSS_UNIQUE};
export {TILE_TIER} from "./items/tileitems.js";
export {METALS, KEY_MAT} from "./items/materials.js";
export {TOOL_GRADES} from "./items/tools.js";

const built = splitCrafts([...TILE_ITEMS, ...FURNITURE, ...MATERIALS, ...TOOLS, ...MELEE, ...RANGED, ...MAGIC, ...ARMOR, ...GEAR, ...CONSUMABLES, ...UNIQUE]);

/** All items, in definition order. */
export const ITEMS = built.items;

/** The recipes that were written next to the items (recipes.js adds the rest and exports RECIPES). */
export const ITEM_RECIPES = built.recipes;

/** Items by key. Throws on a duplicate key. */
export const ITEM = {};
for (const item of ITEMS) {
  if (ITEM[item.key]) throw new Error(`duplicate item key ${item.key}`);
  ITEM[item.key] = item;
}

/**
 * Pure function. All items of a kind.
 *
 * @example itemsOfKind("pick").length // 16
 */
export const itemsOfKind = kind => ITEMS.filter(item => item.kind === kind);

/**
 * Query. Display name of an item key; throws on an unknown key.
 *
 * @example itemName("ferrite_bar") // "Ferrite Bar"
 */
export function itemName(key) {
  const item = ITEM[key];
  if (!item) throw new Error(`unknown item key ${key}`);
  return item.name;
}

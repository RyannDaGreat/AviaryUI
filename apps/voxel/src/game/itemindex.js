/**
 * The item list (ui/ItemList.svelte): every item and block of the game, searchable. Pure data helpers; the recipes themselves come from describe.js.
 */

/**
 * Pure function. The items the list shows: every registered item but the old ones that load as another (`replacedBy`), in registration order
 * (blocks first, then materials, tools and the rest, as items.js registers them).
 *
 * @param {Array<object|null>} all - items.js `items` (index 0 is unused)
 * @returns {Array<object>}
 *
 * @example listedItems([null, {key: "stone"}, {key: "old_rock", replacedBy: "stone"}]).map(d => d.key) // ["stone"]
 */
export const listedItems = all => all.filter(d => d && !d.replacedBy);

/**
 * Pure function. The text a search looks in: the name, the key with spaces, the kind, the category and the aliases (the name a thing had
 * before it got its standard name, and names other games call it by: itemnames.js).
 *
 * @param {{name: string, key: string, kind: string, cat?: string, aliases?: string[]}} d
 * @returns {string} lower case
 *
 * @example searchText({name: "Oak Planks", key: "oak_planks", kind: "block", cat: "wood"}) // "oak planks oak planks block wood"
 * @example searchText({name: "Bucket", key: "pail", kind: "gadget", aliases: ["pail"]}) // "bucket pail gadget pail"
 */
export const searchText = d => `${d.name} ${d.key.replaceAll("_", " ")} ${d.kind} ${d.cat ?? ""} ${(d.aliases ?? []).join(" ")}`.trim().toLowerCase();

/**
 * Pure function. The items whose search text holds every word of the query (any order); an empty query keeps them all.
 *
 * @param {Array<object>} list
 * @param {string} query
 * @returns {Array<object>}
 *
 * @example filterItems([{name: "Oak Planks", key: "oak_planks", kind: "block"}, {name: "Iron Pickaxe", key: "iron_pickaxe", kind: "tool"}], "pick iron").map(d => d.key) // ["iron_pickaxe"]
 * @example filterItems([{name: "Oak Planks", key: "oak_planks", kind: "block", cat: "wood"}], "WOOD").length // 1: the category counts, any case
 */
export function filterItems(list, query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter(d => { const text = searchText(d); return words.every(w => text.includes(w)); });
}

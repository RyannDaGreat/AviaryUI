/**
 * The items of the world finds: the holdable map, torn map scraps that lead to treasure, lens recipe fragments, firework rockets and original
 * trinkets. Registered into the item table by items.js (`defineFindItems(item)`), so this file imports nothing from it.
 */

/** Trinkets: [key, name, what a collector pays in brass coins]. Found in vault chests and urns, sold to Pell and the storekeepers. */
export const TRINKETS = [
  ["lumen_pearl", "Lumen Pearl", 3], ["glass_acorn", "Glass Acorn", 2], ["brass_whistle", "Brass Whistle", 2], ["salt_idol", "Salt Idol", 3],
  ["tide_coin", "Tide Coin", 2], ["moth_brooch", "Moth Brooch", 4], ["old_compass", "Old Compass", 5],
];

/**
 * Command. Registers the find items.
 *
 * @param {(key: string, name: string, kind: string, o?: object) => object} item - the registrar from items.js
 */
export function defineFindItems(item) {
  item("wayfarer_map", "Wayfarer's Map", "gadget", {stack: 1, icon: {kind: "find"}});
  item("map_scrap", "Map Scrap", "material", {stack: 1, icon: {kind: "find"}});
  item("lens_fragment", "Lens Fragment", "material", {stack: 16, icon: {kind: "find"}});
  item("firework_rocket", "Firework Rocket", "gadget", {stack: 32, icon: {kind: "find"}});
  for (const [key, name] of TRINKETS) item(key, name, "material", {stack: 16, icon: {kind: "find"}});
}

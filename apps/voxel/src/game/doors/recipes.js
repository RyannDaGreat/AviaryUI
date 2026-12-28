/**
 * Bench recipes of the door kinds (the items are block items of kind keys; see doors/kinds.js). items.js calls `registerDoorRecipes(R)` after
 * the furniture recipes. Wood doors take the planks of their own wood; the oak door takes planks of any wood (it replaces the old plank door recipe).
 */

/** Wood keys, as in doors/tiles.js. */
const WOODS = ["oak", "pine", "cloud", "bog"];

/**
 * Command. Adds every door recipe.
 *
 * @param {(out: string, n: number, ins: Array, station?: string) => void} R - items.js recipe function
 */
export function registerDoorRecipes(R) {
  R("door_oak", 2, [["#plank", 6]], "bench");
  for (const w of WOODS) {
    if (w !== "oak") R(`door_${w}`, 2, [[`${w}_planks`, 6]], "bench");
    R(`door_panel_${w}`, 2, [[`${w}_planks`, 4], ["stick", 2]], "bench");
    R(`gate_${w}`, 1, [[`${w}_planks`, 2], ["stick", 4]], "bench");
    R(`gate_${w}_double`, 1, [[`${w}_planks`, 4], ["stick", 8]], "bench");
    R(`trapdoor_${w}`, 2, [[`${w}_planks`, 6]], "bench");
  }
  R("door_iron", 1, [["iron_ingot", 6]], "bench");
  R("door_vault", 1, [["iron_ingot", 10], ["copper_ingot", 1]], "bench");
  R("door_jail", 1, [["cage_bars", 6]], "bench");
  R("door_jail_double", 1, [["cage_bars", 10]], "bench");
  R("door_glass", 1, [["glass", 4], ["iron_ingot", 2]], "bench");
  R("door_glass_wood", 1, [["glass", 3], ["oak_planks", 3]], "bench");
  R("door_barn", 1, [["#plank", 8], ["iron_ingot", 1], ["plaster_white", 1]], "bench");
  R("door_castle", 1, [["oak_planks", 12], ["iron_ingot", 6]], "bench");
  R("door_brass", 1, [["copper_ingot", 8], ["#plank", 4]], "bench");
  R("gate_iron", 1, [["iron_ingot", 4], ["cage_bars", 2]], "bench");
  R("gate_iron_double", 1, [["iron_ingot", 8], ["cage_bars", 4]], "bench");
  R("trapdoor_iron", 1, [["iron_ingot", 3]], "bench");
  R("door_shoji", 1, [["fiber", 6], ["stick", 6]], "bench");
  R("door_secret", 1, [["stone_brick", 6], ["iron_ingot", 1]], "bench");
  R("garage_steel", 1, [["iron_ingot", 12]], "bench");
  R("garage_cream", 1, [["iron_ingot", 12], ["plaster_white", 2]], "bench");
  R("shutter_steel", 1, [["iron_ingot", 6]], "bench");
  R("portcullis", 1, [["iron_ingot", 8], ["cage_bars", 4], ["rope", 2]], "bench");
  R("portcullis_wide", 1, [["iron_ingot", 12], ["cage_bars", 6], ["rope", 3]], "bench");
  R("door_auto", 1, [["glass", 4], ["iron_ingot", 4], ["copper_ingot", 1]], "bench");
  R("door_auto_wide", 1, [["glass", 6], ["iron_ingot", 6], ["copper_ingot", 2]], "bench");
  R("door_revolving", 1, [["glass", 8], ["iron_ingot", 8], ["copper_ingot", 4]], "bench");
}

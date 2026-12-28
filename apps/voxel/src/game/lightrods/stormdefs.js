/**
 * Blocks of the places that use lightning: the Storm Orb (a crystal on a plinth that fills with light when a rod nearby is struck), the Coil (a copper
 * coil for a laboratory), the Lab Table and the Patched Table (a table with a patched-together figure lying on it, which a strike brings to life).
 * blocks.js calls `registerStormBlocks({def, registerTile})` after the rod blocks and summon/register.js calls `registerStormItems` at its very end,
 * so no saved block or item id moves. Only existing tiles are used (no new tile layer). What they do is in works.js; `stormMark` is the key it reads.
 */

/** One tile on every face of a box (box faces: +x -x +y -y +z -z). */
const allFaces = name => Array(6).fill(name);
/** Existing tiles: iron and copper for the metal, azure crystal for the glow, oak for the table, and mismatched stone and plaster for the parts of the patched figure. */
const IRON = "age_iron", COPPER = "copper_fresh", AGED_COPPER = "copper_weathered", COIL = "lvl_coil", CRYSTAL = "crystal_azure", OAK = "oak_planks", STEEL = "fm_steel";
const TORSO = "mossstone", HEAD = "plaster_green", ARM_L = "slate", ARM_R = "rustrock", LEG_L = "age_cloth", LEG_R = "plaster_gray";

/** Boxes in 16ths: [x0, y0, z0, x1, y1, z1, tile]. */
const ORB = [[4, 0, 4, 12, 3, 12, IRON], [5, 3, 5, 11, 4, 11, AGED_COPPER], [4, 4, 4, 12, 12, 12, CRYSTAL]];
const COIL_BOXES = [[4, 0, 4, 12, 2, 12, IRON], [6, 2, 6, 10, 12, 10, COIL], [5, 12, 5, 11, 14, 11, COPPER], [6, 14, 6, 10, 16, 10, CRYSTAL]];
const TABLE = [[0, 8, 0, 16, 10, 16, OAK], [1, 0, 1, 3, 8, 3, IRON], [13, 0, 1, 15, 8, 3, IRON], [1, 0, 13, 3, 8, 15, IRON], [13, 0, 13, 15, 8, 15, IRON]];
/** The patched figure lies on the table along x, head toward +x: every part another material, seams of iron across the joins, two bolts in the neck. */
const FIGURE = [[4, 10, 4, 10, 14, 12, TORSO], [10.5, 10, 5, 15, 14.5, 11, HEAD], [0, 10, 4, 4, 13, 7.5, LEG_L], [0, 10, 8.5, 4, 13, 12, LEG_R], [5, 10, 2, 10, 12.5, 4, ARM_L], [5, 10, 12, 10, 12.5, 14, ARM_R],
  [4, 14, 4, 4.8, 14.6, 12, IRON], [10, 12, 3.5, 10.8, 13, 12.5, IRON], [10.4, 12, 3.8, 11.4, 13, 4.8, STEEL], [10.4, 12, 11.2, 11.4, 13, 12.2, STEEL]];

/**
 * Command. Registers the storm blocks (appends to the registry). All are `late` and `noItem` (items come from `registerStormItems`). The Patched Table has
 * no item: it is only found in laboratories, and a strike turns it into a Lab Table.
 *
 * @param {{def: Function, registerTile: Function}} api - blocks.js helpers
 */
export function registerStormBlocks({def, registerTile}) {
  const layered = (boxes, color) => boxes.map(([x0, y0, z0, x1, y1, z1, tile]) => [x0, y0, z0, x1, y1, z1, allFaces(registerTile(tile, color))]);
  const common = {shape: "box", opaque: false, lightBlock: 0, sound: "metal", late: true, noItem: true};
  def("storm_orb", "Storm Orb", CRYSTAL, {...common, hardness: 1.5, tool: "pick", color: "#6ab0ff", light: 3, cat: "function", stormMark: "orb", stormItem: true, boxes: layered(ORB, "#6ab0ff"),
    desc: "A crystal that fills with light when a Lightning Rod near it is struck. Right click it while it glows to take a charged shard."});
  def("lab_coil", "Lab Coil", COIL, {...common, hardness: 1.5, tool: "pick", color: "#c97a4e", light: 2, cat: "build", stormItem: true, boxes: layered(COIL_BOXES, "#c97a4e"),
    desc: "A copper coil with a crystal on top, for a laboratory."});
  def("lab_table", "Lab Table", OAK, {...common, hardness: 1, tool: "axe", sound: "wood", color: "#a9824f", cat: "build", stormItem: true, boxes: layered(TABLE, "#a9824f"),
    desc: "A sturdy table with iron legs."});
  def("patch_table", "Patched Table", OAK, {...common, hardness: 1, tool: "axe", sound: "wood", color: "#7a9a6a", cat: "function", stormMark: "table", drop: "lab_table", boxes: layered([...TABLE, ...FIGURE], "#7a9a6a"),
    desc: "A figure sewn together from odd parts lies on it. It needs one thing: a lightning strike nearby."});
}

/**
 * Command. Registers the storm items and their recipes (a bench).
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 * @param {object[]} blocks - the block registry
 */
export function registerStormItems(item, R, blocks) {
  for (const b of blocks) if (b.stormItem) item(b.item, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  R("storm_orb", 1, [["shard_azure", 3], ["copper_ingot", 2], ["glass", 1]], "bench");
  R("lab_coil", 1, [["copper_ingot", 4], ["iron_ingot", 1]], "bench");
  R("lab_table", 1, [["#plank", 4], ["iron_ingot", 1]], "bench");
}

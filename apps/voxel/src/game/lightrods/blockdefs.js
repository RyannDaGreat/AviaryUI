/**
 * Lightning rod blocks: the Lightning Rod (a copper mast with a ball and a spike, one block tall) and the Rod Pole (a plain mast piece to stack
 * under it, so a rod can stand on a tower). blocks.js calls `registerRodBlocks({def, registerTile})` at its end and items.js calls
 * `registerRodItems(item, R, blocks)` at its end, so no saved block or item id moves. Only existing tiles are used (no new tile layer).
 * The rod's job (bolts land on it, the space around it is safe) is in targeting.js and index.js; the block only carries `lightningRod: true`.
 */

/** Face order of a box: +x -x +y -y +z -z. One tile on every face of a box. */
const allFaces = name => Array(6).fill(name);
/** Tiles (all existing): copper for the mast, iron for the flange, brass for the pole band. */
const COPPER = "copper_fresh", IRON = "age_iron", BRASS = "age_brass";

/** Rod boxes in 16ths: [x0, y0, z0, x1, y1, z1, tile]. A thin mast with a flange, a ball and a spike at the top. */
const ROD_BOXES = [[7, 0, 7, 9, 9, 9, COPPER], [6, 0, 6, 10, 1, 10, IRON], [6, 8, 6, 10, 11, 10, COPPER], [7.5, 11, 7.5, 8.5, 16, 8.5, COPPER]];
/** Pole boxes in 16ths: the same mast the full height of the block, with a band in the middle. */
const POLE_BOXES = [[7, 0, 7, 9, 16, 9, COPPER], [6, 7, 6, 10, 9, 10, BRASS]];
/** The thin mast the player bumps into (16ths); the ball and the spike do not collide. */
const MAST_COLLIDE = [[6, 0, 6, 10, 16, 10]];

/**
 * Command. Registers the rod blocks (appends to the registry). Both are `late` and `noItem`: items.js makes block items in block order, so a new
 * block's item would move every later item id; `registerRodItems` makes them at the very end instead.
 *
 * @param {{def: Function, registerTile: Function}} api - blocks.js helpers
 */
export function registerRodBlocks({def, registerTile}) {
  const layered = (boxes, color) => boxes.map(([x0, y0, z0, x1, y1, z1, tile]) => [x0, y0, z0, x1, y1, z1, allFaces(registerTile(tile, color))]);
  const common = {shape: "box", opaque: false, lightBlock: 0, hardness: 1.2, tool: "pick", sound: "metal", cat: "build", late: true, noItem: true, rodItem: true, collide: MAST_COLLIDE};
  def("lightning_rod", "Lightning Rod", COPPER, {...common, color: "#c97a4e", lightningRod: true, boxes: layered(ROD_BOXES, "#c97a4e"),
    desc: "Set it on the highest point. In a thunderstorm bolts land on it, and fires and strikes stay away from the ground around it."});
  def("rod_pole", "Rod Pole", COPPER, {...common, color: "#b8683e", boxes: layered(POLE_BOXES, "#b8683e"),
    desc: "A copper mast piece. Stack it under a Lightning Rod to make the rod taller."});
}

/**
 * Command. Registers the rod items and their recipes (a bench).
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 * @param {object[]} blocks - the block registry
 */
export function registerRodItems(item, R, blocks) {
  for (const b of blocks) if (b.rodItem) item(b.item, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  R("lightning_rod", 1, [["copper_ingot", 3], ["iron_ingot", 1]], "bench");
  R("rod_pole", 4, [["copper_ingot", 2]], "bench");
}

/**
 * The blocks of a full-size pool table. The old table (poolblocks.js) is two blocks by one, a cloth of 1.6 by 0.6 blocks: about two thirds the length and half the width of a real
 * table (2.7 by 1.4 m, a playing surface of 2.5 by 1.3 m). This one is 4 blocks long and 2 wide (a cabinet of 8 blocks, a cloth of 3.25 by 1.25: the real table's width and a little more than its length), with the cloth, rails, pockets and spots painted by
 * leisure/bigpoolsite.js on its top: no tile layers are added. The corner block is the Pool Table (the one the site is found by, in four facings); the other seven are Pool
 * Table Cells. Like the other leisure blocks they are `late` and `noItem`, registered last in blocks.js; the items are in leisure/alleyitems.js.
 */
import {turnBox} from "../sundries/blockdefs.js";

/** Facing letters in block keys: the root is "pool_table" (north), then `_e`, `_s`, `_w`. */
const FACING_LETTERS = "nesw";
/** The cabinet's wood (the tile of the small table's cabinet), the map colour, and the strength of a block. */
const CABINET = "pool_cabinet", COLOUR = "#2c7c4c", HARDNESS = 1.5;
/** Cells of a table: along its long side, and across it. */
export const TABLE_CELLS = {long: 4, wide: 2};
/** Blocks of a table unit: a table drawn in the small table's units (2 by 1, pool.js) is this many blocks to the unit, so the table is 4 by 2 blocks and fills its cabinet exactly. */
export const TABLE_K = 2;
/** Height of the top of the cabinet above the block floor (blocks). */
export const TOP_HEIGHT = 14 / 16;

/** Pure function. A box with one tile on all six faces. */
const box = (x0, y0, z0, x1, y1, z1) => [x0, y0, z0, x1, y1, z1, Array(6).fill(CABINET)];
/** The cabinet of one cell: a top slab, the apron under it, a foot. */
export const CELL_BOXES = [box(0, 10, 0, 16, 14, 16), box(1, 3, 1, 15, 10, 15), box(1, 0, 1, 15, 3, 15)];

/**
 * Pure function. The key of the Pool Table block in a facing (0 north, 1 east, 2 south, 3 west).
 *
 * @example bigPoolKey(0) // "pool_table"
 * @example bigPoolKey(2) // "pool_table_s"
 */
export const bigPoolKey = facing => facing ? `pool_table_${FACING_LETTERS[facing]}` : "pool_table";

/**
 * Command. Registers the full-size pool table blocks (appends to the registry): the Pool Table in four facings and the Pool Table Cell.
 *
 * @param {Function} def - blocks.js `def` @param {Function} registerTile - blocks.js `registerTile(name, color)` @param {Record<string, number>} ID - key to id, read when a click places one
 */
export function registerBigPoolBlocks(def, registerTile, ID) {
  const own = {late: true, noItem: true, shape: "box", opaque: false, lightBlock: 0, hardness: HARDNESS, tool: "axe", sound: "wood", cat: "function", color: COLOUR};
  const layered = boxes => boxes.map(b => [...b.slice(0, 6), b[6].map(n => registerTile(n, COLOUR))]);
  for (let f = 0; f < 4; f++) {
    def(bigPoolKey(f), "Pool Table", CABINET, {...own, facing: f, item: "pool_table", pool: "big", boxes: layered(CELL_BOXES.map(b => turnBox(b, f))),
      placeVia: (hit, facing) => ID[bigPoolKey((facing + 2) % 4)], desc: "Corner of a 4 by 2 pool table. Add seven Cells."});
  }
  def("pool_table_cell", "Pool Table Cell", CABINET, {...own, item: "pool_table_cell", boxes: layered(CELL_BOXES), desc: "One block of a pool table. Seven finish the 4 by 2."});
}

/**
 * Box models for the stored-goods and workshop blocks that used to be plain cubes: chests, caches, barrels, pots, a hamper, a planter, bookshelves, work
 * tables, a loom, a forge, a compost bin, racks. Every function is pure and returns boxes [x0, y0, z0, x1, y1, z1, tile spec] in 16ths of a block; a tile
 * spec is a tile name or {top, bottom, side, "+x" .. "-z"} (blocks.js faceTileNames). Only tiles that already exist are named here (no new tile layer).
 *
 * A model with a front (`faced` in fixtures.js) is drawn with its front on -z. Tiles are sampled by world position, so a flat face that spans a part of
 * the cell shows that part of its tile: a box that is one pixel proud of the one behind it shows the same picture one pixel nearer.
 */

/** Wood of the plain parts, and the metals. */
const WOOD = "oak_planks", DARK_WOOD = "bog_planks", IRON = "age_iron", BRASS = "age_brass", STEEL = "fm_steel", ROPE = "rope", CLOTH = "age_cloth", STONE = "stone";

/**
 * Pure function. An octagonal prism from two crossed boxes: the plan of the cut-off corners of a barrel or a pot, seen from above.
 *
 * @param {number} y0 @param {number} y1 - bottom and top
 * @param {number} half - half width of the long sides
 * @param {number} cut - how far the corners are cut off (the short sides are 2 * (half - cut) wide)
 * @param {object|string} spec - tile spec
 * @returns {Array} two boxes
 *
 * @example octagon(0, 4, 7, 2, "stone") // [[1, 0, 3, 15, 4, 13, "stone"], [3, 0, 1, 13, 4, 15, "stone"]]
 */
export function octagon(y0, y1, half, cut, spec) {
  const lo = 8 - half, hi = 8 + half, in0 = lo + cut, in1 = hi - cut;
  return [[lo, y0, in0, hi, y1, in1, spec], [in0, y0, lo, in1, y1, hi, spec]];
}

/**
 * Pure function. A chest with a domed lid and a front on -z: body, lid, crown, iron straps across the lid, a latch plate and a lock one pixel proud.
 *
 * @param {object} s - {body, top, band, latch}: tile names (the body and top tile are the block's own)
 * @returns {Array}
 *
 * @example chestBoxes({body: "crate_side", top: "crate_top", band: "age_iron", latch: "age_brass"}).length // 15
 */
export function chestBoxes({body, top, band, latch}) {
  const wood = {side: body, top, bottom: top}, strap = {all: band};
  return [
    [1, 0, 2, 15, 8, 14, wood], [1, 8, 2, 15, 11, 14, wood], [2, 11, 3, 14, 13, 13, wood],
    ...[3, 11].flatMap(x => [[x, 0, 1, x + 2, 11, 2, strap], [x, 11, 2, x + 2, 13, 3, strap], [x, 13, 3, x + 2, 14, 13, strap], [x, 11, 13, x + 2, 13, 14, strap], [x, 0, 14, x + 2, 11, 15, strap]]),
    [6, 6, 1, 10, 11, 2, {all: latch}], [7, 7, 0, 9, 9, 1, {all: IRON}],
  ];
}

/**
 * Pure function. A trunk (footlocker): long and low, flat lid, corner caps, two straps and a side handle on each end. Front on -z.
 *
 * @param {object} s - {body, top, band, latch}
 * @returns {Array}
 *
 * @example trunkBoxes({body: "footlocker_side", top: "footlocker_top", band: "age_iron", latch: "age_brass"}).length // 13
 */
export function trunkBoxes({body, top, band, latch}) {
  const wood = {side: body, top, bottom: top}, metal = {all: band};
  return [
    [0, 0, 3, 16, 7, 13, wood], [0, 7, 3, 16, 10, 13, wood],
    [0, 0, 2, 2, 10, 3, metal], [14, 0, 2, 16, 10, 3, metal], [0, 0, 13, 2, 10, 14, metal], [14, 0, 13, 16, 10, 14, metal],
    [4, 7, 2, 6, 10, 3, metal], [10, 7, 2, 12, 10, 3, metal], [4, 10, 3, 6, 11, 13, metal], [10, 10, 3, 12, 11, 13, metal],
    [7, 6, 2, 9, 9, 3, {all: latch}], [0, 3, 6, 1, 6, 10, {all: IRON}], [15, 3, 6, 16, 6, 10, {all: IRON}],
  ];
}

/**
 * Pure function. A small iron-bound cache box (strongbox, smuggler cache): 12 wide, a flat lid, a clasp. Front on -z.
 *
 * @param {object} s - {body, top, band, latch}
 * @returns {Array}
 *
 * @example cacheBoxes({body: "cache_side", top: "cache_top", band: "age_iron", latch: "age_brass"}).length // 8
 */
export function cacheBoxes({body, top, band, latch}) {
  const wood = {side: body, top, bottom: top}, metal = {all: band};
  return [
    [2, 0, 3, 14, 6, 13, wood], [2, 6, 3, 14, 9, 13, wood],
    [2, 5, 2, 14, 6, 3, metal], [2, 8, 2, 14, 9, 3, metal], [2, 5, 13, 14, 6, 14, metal],
    [6, 5, 2, 10, 9, 3, {all: latch}], [7, 6, 1, 9, 8, 2, {all: IRON}], [3, 9, 4, 13, 10, 12, {side: band, top}],
  ];
}

/**
 * Pure function. A barrel: staves bulging at the middle (octagon plan), a cap, two raised hoops, a bung. No front.
 *
 * @param {{side: string, top: string}} s - the block's own tiles
 * @returns {Array}
 *
 * @example barrelBoxes({side: "barrel_side", top: "barrel_top"}).length // 11
 */
export function barrelBoxes({side, top}) {
  const staves = {side, top: side, bottom: side}, hoop = {all: IRON};
  return [
    ...octagon(0, 2, 5, 2, staves), ...octagon(2, 14, 7, 3, staves), ...octagon(14, 15, 5, 2, staves),
    [3, 15, 3, 13, 16, 13, {side: IRON, top, bottom: top}],
    ...octagon(3, 5, 8, 3, hoop), ...octagon(11, 13, 8, 3, hoop),
  ];
}

/**
 * Pure function. A pot or urn: foot, belly (octagon plan), shoulder, neck, rim and a dark mouth. Handles when `handles` is true.
 *
 * @param {{side: string, rim: string, mouth: string, foot: string}} s - tile names
 * @param {boolean} handles - two ring handles on the belly
 * @param {number} belly - half width of the belly
 * @returns {Array}
 *
 * @example potBoxes({side: "big_pot_side", rim: "terracotta", mouth: "big_pot_top", foot: "terracotta"}, false, 7).length // 7
 */
export function potBoxes({side, rim, mouth, foot}, handles, belly) {
  const body = {side, top: rim, bottom: foot};
  return [
    [4, 0, 4, 12, 2, 12, {all: foot}], ...octagon(2, 9, belly, 3, body), ...octagon(9, 11, belly - 2, 1, body),
    [5, 11, 5, 11, 13, 11, body], [4, 13, 4, 12, 15, 12, {side: rim, top: mouth, bottom: rim}],
    ...(handles ? [[1, 6, 7, 3, 10, 9, {all: rim}], [13, 6, 7, 15, 10, 9, {all: rim}]] : []),
  ];
}

/** Pure function. A picnic hamper: a wicker basket, a checked cloth lid, two handle posts and a bar. @example hamperBoxes({side: "picnic_hamper_side", top: "picnic_hamper_top"}).length // 7 */
export function hamperBoxes({side, top}) {
  return [
    [2, 0, 3, 14, 8, 13, {all: ROPE}], [2, 8, 3, 14, 10, 13, {side, top, bottom: top}], [1, 7, 6, 2, 9, 10, {all: ROPE}], [14, 7, 6, 15, 9, 10, {all: ROPE}],
    [3, 10, 7, 5, 13, 9, {all: ROPE}], [11, 10, 7, 13, 13, 9, {all: ROPE}], [3, 13, 7, 13, 14, 9, {all: ROPE}],
  ];
}

/** Pure function. A planter: a box of wall tiles with soil, a bush and a rim. @example planterBoxes({side: "mall_planter"}).length // 6 */
export function planterBoxes({side}) {
  return [
    [1, 0, 1, 15, 9, 15, {side, top: "dirt", bottom: "dirt"}], [0, 8, 0, 16, 10, 2, {all: side}], [0, 8, 14, 16, 10, 16, {all: side}], [0, 8, 2, 2, 10, 14, {all: side}], [14, 8, 2, 16, 10, 14, {all: side}],
    [3, 9, 3, 13, 15, 13, {side: "hedge_leaf", top: "hedge_leaf"}],
  ];
}

/**
 * Pure function. A tall bookshelf with its front on -z: planks for the back, sides, top and three boards, and a row of books on each of the two shelves, one
 * pixel proud of the shelf (the books are the block's own tile, sampled where they were painted).
 *
 * @param {string} books - the block's own tile
 * @param {string} wood - the plank tile
 * @returns {Array}
 *
 * @example bookshelfBoxes("bookshelf", "oak_planks").length // 9
 */
export function bookshelfBoxes(books, wood) {
  const w = {all: wood}, front = {side: wood, top: wood, bottom: wood, "-z": books};
  return [
    [0, 0, 13, 16, 16, 16, w], [0, 0, 0, 2, 16, 13, w], [14, 0, 0, 16, 16, 13, w], [2, 14, 0, 14, 16, 13, w],
    [2, 0, 0, 14, 2, 13, w], [2, 7, 0, 14, 9, 13, w],
    [2, 2, 1, 14, 7, 12, front], [2, 9, 1, 14, 14, 12, front], [2, 2, 12, 14, 14, 13, {all: DARK_WOOD}],
  ];
}

/**
 * Pure function. A work table: a three-pixel top (the block's own top tile, the crafting picture), four legs, a low shelf and a back rail. Symmetric (no front).
 *
 * @param {string} top - the block's own top tile
 * @param {string} wood - plank tile
 * @returns {Array}
 *
 * @example tableBoxes("workbench_top", "oak_planks").length // 7
 */
export function tableBoxes(top, wood) {
  const w = {all: wood}, leg = {all: DARK_WOOD};
  return [
    [0, 11, 0, 16, 14, 16, {side: wood, top, bottom: wood}],
    ...[[1, 1], [12, 1], [1, 12], [12, 12]].map(([x, z]) => [x, 0, z, x + 3, 11, z + 3, leg]),
    [4, 3, 2, 12, 5, 14, w], [4, 8, 13, 12, 11, 14, leg],
  ];
}

/**
 * Pure function. The tools lying on a table (raised boxes one to three pixels above the top at y 14), per kind.
 *
 * @param {string} kind - "bench" | "tinker" | "fletch" | "maps" | "gunsmith"
 * @returns {Array}
 *
 * @example toolBoxes("bench").length // 8
 * @example toolBoxes("maps").length // 6
 */
export function toolBoxes(kind) {
  const steel = {all: STEEL}, iron = {all: IRON}, wood = {all: WOOD}, dark = {all: DARK_WOOD}, brass = {all: BRASS};
  switch (kind) {
    case "bench": return [ // vise, a saw, a plane, a hammer, a stack of boards
      [1, 14, 1, 5, 16, 5, iron], [7, 14, 3, 15, 15, 4, steel], [7, 14, 4, 9, 15, 6, dark], [5, 14, 10, 11, 15, 14, wood], [5, 15, 11, 8, 16, 13, iron],
      [12, 14, 9, 14, 15, 15, dark], [12, 15, 9, 15, 16, 11, steel], [11, 14, 1, 15, 15, 2, wood],
    ];
    case "tinker": return [ // a small anvil, pliers, a gear tray
      [2, 14, 2, 8, 15, 6, {all: "anvil_side"}], [3, 15, 3, 7, 16, 5, {all: "anvil_side"}], [9, 14, 3, 15, 15, 9, steel], [10, 15, 4, 12, 16, 6, brass], [13, 15, 6, 14, 16, 8, brass],
      [3, 14, 9, 5, 15, 14, iron], [6, 14, 9, 8, 15, 14, iron], [10, 14, 11, 13, 15, 13, dark],
    ];
    case "fletch": return [ // arrows in a row, a quiver, a feather bundle, a knife
      ...[3, 5, 7, 9].map(z => [2, 14, z, 12, 15, z + 1, {all: "hay_side"}]), ...[3, 5, 7, 9].map(z => [12, 14, z, 14, 15, z + 1, {all: "plaster_red"}]),
      [12, 14, 11, 15, 16, 14, dark], [2, 14, 12, 8, 15, 13, steel], [2, 14, 13, 4, 15, 15, wood],
    ];
    case "maps": return [ // a rolled scroll, an ink pot, a compass, a pair of dividers
      [2, 14, 11, 12, 16, 13, {all: "age_paper"}], [12, 14, 2, 15, 15, 5, iron], [13, 15, 3, 14, 16, 4, dark], [3, 14, 3, 7, 15, 7, brass], [4, 15, 4, 6, 16, 6, steel], [9, 14, 8, 13, 15, 9, steel],
    ];
    case "gunsmith": return [ // a vise, a barrel on blocks, a box of cartridges
      [1, 14, 1, 5, 16, 5, iron], [6, 14, 4, 15, 15, 6, steel], [6, 14, 3, 7, 15, 7, dark], [13, 14, 3, 14, 15, 7, dark], [2, 14, 9, 8, 16, 14, {all: "plaster_red"}], [10, 14, 10, 14, 15, 14, iron], [10, 15, 11, 12, 16, 13, brass],
    ];
    default: throw new Error(`toolBoxes: no kind ${kind}`);
  }
}

/**
 * Pure function. A loom with its front on -z: two uprights, a cloth beam across the top, a warp of threads, woven cloth at the bottom and a bench seat in front.
 *
 * @param {string} wood
 * @returns {Array}
 *
 * @example loomBoxes("oak_planks").length // 11
 */
export function loomBoxes(wood) {
  const w = {all: wood}, thread = {all: ROPE};
  return [
    [1, 0, 6, 3, 15, 14, w], [13, 0, 6, 15, 15, 14, w], [1, 13, 6, 15, 15, 8, {all: DARK_WOOD}], [1, 4, 12, 15, 6, 14, w],
    [3, 5, 9, 13, 13, 10, thread], [3, 2, 9, 13, 6, 10, {all: CLOTH}], [3, 14, 7, 13, 15, 8, {all: IRON}],
    [3, 0, 1, 13, 5, 4, w], [3, 0, 1, 5, 5, 2, {all: DARK_WOOD}], [11, 0, 1, 13, 5, 2, {all: DARK_WOOD}], [5, 7, 11, 11, 8, 12, {all: BRASS}],
  ];
}

/**
 * Pure function. A forge with its front on -z: stone base, a lip around a bed of coals (the block's own fire tile on top), a hood and a chimney at the back,
 * and a leather bellows with an iron nozzle on the right.
 *
 * @param {{side: string, top: string}} s - the block's own tiles
 * @returns {Array}
 *
 * @example forgeBoxes({side: "forge_side", top: "forge_top"}).length // 11
 */
export function forgeBoxes({side, top}) {
  const stone = {side, top: STONE, bottom: STONE}, rock = {all: STONE};
  return [
    [0, 0, 0, 16, 7, 16, stone], [2, 7, 2, 12, 9, 14, {side: "age_iron_hot", top, bottom: STONE}],
    [0, 7, 0, 16, 10, 2, rock], [0, 7, 14, 16, 10, 16, rock], [0, 7, 2, 2, 10, 14, rock],
    [4, 10, 9, 14, 13, 16, rock], [6, 13, 11, 12, 16, 15, rock],
    [12, 7, 4, 16, 11, 12, {all: CLOTH}], [12, 9, 4, 16, 10, 12, {all: IRON}], [10, 8, 7, 12, 9, 9, {all: IRON}], [12, 11, 6, 15, 12, 10, {all: DARK_WOOD}],
  ];
}

/** Pure function. A compost bin: four posts, three slats a side with gaps between them, and the heap showing over the top. @example compostBoxes({side: "compost_side", top: "compost_top"}).length // 17 */
export function compostBoxes({side, top}) {
  const slat = {all: side}, post = {all: DARK_WOOD};
  const rows = [1, 5, 9].flatMap(y => [[1, y, 0, 15, y + 3, 2, slat], [1, y, 14, 15, y + 3, 16, slat], [0, y, 1, 2, y + 3, 15, slat], [14, y, 1, 16, y + 3, 15, slat]]);
  return [...[[0, 0], [14, 0], [0, 14], [14, 14]].map(([x, z]) => [x, 0, z, x + 2, 13, z + 2, post]), [2, 0, 2, 14, 13, 14, {side: "humus_side", top, bottom: "dirt"}], ...rows];
}

/** Pure function. A glider rack: two posts, a crossbar and a folded wing of cloth hung on it with its spars. @example gliderRackBoxes().length // 8 */
export function gliderRackBoxes() {
  const post = {all: WOOD}, spar = {all: DARK_WOOD};
  return [
    [1, 0, 6, 3, 13, 10, post], [13, 0, 6, 15, 13, 10, post], [0, 13, 5, 16, 15, 11, spar], [2, 5, 7, 14, 12, 9, {all: CLOTH}], [2, 4, 7, 14, 5, 9, spar], [4, 5, 6, 5, 12, 7, spar], [11, 5, 6, 12, 12, 7, spar], [7, 12, 6, 9, 16, 10, {all: IRON}],
  ];
}

/**
 * Pure function. A gun rack with its front on -z: a back board against the wall, three rifles on pegs (barrel, stock, a bolt one pixel proud) and a top rail.
 *
 * @param {string} wood
 * @returns {Array}
 *
 * @example gunRackBoxes("oak_planks").length // 18
 */
export function gunRackBoxes(wood) {
  const board = {all: wood}, steel = {all: STEEL}, stock = {all: DARK_WOOD}, iron = {all: IRON};
  return [
    [0, 0, 13, 16, 16, 16, board], [0, 14, 11, 16, 16, 13, stock], [0, 0, 11, 16, 2, 13, stock],
    ...[3, 7, 11].flatMap(y => [[1, y, 11, 15, y + 1, 12, steel], [9, y - 1, 10, 15, y + 2, 12, stock], [1, y + 1, 11, 3, y + 2, 12, iron], [3, y - 1, 12, 5, y, 13, iron], [11, y - 1, 12, 13, y, 13, iron]]),
  ];
}

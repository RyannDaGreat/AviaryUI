/**
 * The blocks of a pool table: two halves that stand side by side, the Right Half and the Left Half (as a player sees them from the front of the table), each in
 * four facings. A table is a Right Half with a Left Half of the same facing on its left; leisure/poolsite.js plays on the cloth that the two make (2 blocks
 * long, 1 wide, see pool.js). The cloth, the rails, the pockets and the spots are painted on the top face of each half, so a half has one top tile per facing.
 *
 * Like the bowling blocks these are `late` and `noItem`: `registerPoolBlocks` runs last in blocks.js and no older id moves; the items are made in leisure/items.js.
 */
import {turnBox} from "../sundries/blockdefs.js";
import {planks} from "../textures/wood.js";
import {RAIL, LENGTH, WIDTH, POCKETS, HEAD, FOOT, BALL_R} from "./pool.js";

/** Facing letters in block keys: the root is "pool_right" (north), then `_e`, `_s`, `_w`. */
const FACING_LETTERS = "nesw";
/** Block key stems of the two halves. */
export const HALVES = ["pool_right", "pool_left"];
/** Map colour, and the strength of a half. */
const COLOUR = "#2c7c4c", HARDNESS = 1.5;
/** Tiles: the wood of the cabinet. */
const CABINET = "pool_cabinet";
/** Sixteenths: the top of the table is 14 up, the cabinet under it 9, the legs are 3 wide and 1 in from the corner. */
export const TABLE_TOP_16 = 14, CABINET_TOP_16 = 9;
/** Height of the cloth above the block floor (blocks): where the balls sit. */
export const CLOTH_HEIGHT = TABLE_TOP_16 / 16;

/** Pure function. A box with one tile on all six faces, or the six given. */
const box = (x0, y0, z0, x1, y1, z1, tile) => [x0, y0, z0, x1, y1, z1, Array.isArray(tile) ? tile : Array(6).fill(tile)];

/**
 * Pure function. The key of a half in a facing (0 n, 1 e, 2 s, 3 w).
 *
 * @example poolKey(0, 0) // "pool_right"
 * @example poolKey(1, 3) // "pool_left_w"
 */
export const poolKey = (half, facing) => facing ? `${HALVES[half]}_${FACING_LETTERS[facing]}` : HALVES[half];

/** Pure function. The name of the top tile of a half in a facing. @example topTile(1, 2) // "pool_top_left_2" */
export const topTile = (half, facing) => `pool_top_${half ? "left" : "right"}_${facing}`;

/**
 * Pure function. The boxes of one half with its front toward -z (the long side of the table runs along +x, the right half is the one at the smaller x):
 * the cabinet top with the cloth painted on it and two legs at the end that is not joined to the other half.
 *
 * @param {number} half - 0 right, 1 left @param {number} facing - 0..3
 * @example halfBoxes(0, 0).length // 3
 * @example halfBoxes(1, 0)[1].slice(0, 6) // [12, 0, 1, 15, 9, 4]
 */
export function halfBoxes(half, facing) {
  const legs = half ? [[12, 1], [12, 12]] : [[1, 1], [1, 12]];
  const boxes = [box(0, CABINET_TOP_16, 0, 16, TABLE_TOP_16, 16, [CABINET, CABINET, topTile(half, facing), CABINET, CABINET, CABINET]),
    ...legs.map(([x, z]) => box(x, 0, z, x + 3, CABINET_TOP_16, z + 3, CABINET))];
  return boxes.map(b => turnBox(b, facing));
}

/** Command. Registers the tiles of the boxes (names to tile layers). */
const layered = (boxes, registerTile) => boxes.map(b => [...b.slice(0, 6), b[6].map(n => registerTile(n, COLOUR))]);

/**
 * Command. Registers the pool table blocks (appends to the registry): both halves in four facings.
 *
 * @param {Function} def - blocks.js `def` @param {Function} registerTile - blocks.js `registerTile(name, color)` @param {Record<string, number>} ID - key to id, read when a click places one
 */
export function registerPoolBlocks(def, registerTile, ID) {
  const own = {late: true, noItem: true, shape: "box", opaque: false, lightBlock: 0, hardness: HARDNESS, tool: "axe", sound: "wood", cat: "function", color: COLOUR};
  const names = ["Pool Table Right", "Pool Table Left"], descs = ["Right half of a pool table. Set the left half beside it.", "Left half of a pool table. Right click to play."];
  for (let half = 0; half < 2; half++) for (let f = 0; f < 4; f++) {
    def(poolKey(half, f), names[half], CABINET, {...own, facing: f, item: HALVES[half], pool: half ? "left" : "right", boxes: layered(halfBoxes(half, f), registerTile),
      placeVia: (hit, facing) => ID[poolKey(half, (facing + 2) % 4)], desc: descs[half]});
  }
}

/* ---------------------------------------------------------------- tiles ---------------------------------------------------------------- */

/** Colours: wood of the rails, the cushion edge, the cloth, the pocket, the sights on the rail, the spots. */
const WOOD = [112, 70, 40], WOOD_LIGHT = [128, 82, 48], CUSHION = [30, 92, 60], CLOTH = [42, 134, 80], CLOTH_DARK = [38, 122, 72], POCKET = [12, 12, 14], SIGHT = [226, 214, 176], SPOT = [28, 96, 60];
/** How much of a pocket's reach is painted black (the rest is the lip), the width of the cushion edge in blocks, and the size of a sight on the rail with how many sit along the long and the short rail. */
const POCKET_PAINT = 0.7, EDGE = 1 / 16, SIGHT_R = 0.04, SIGHTS_LONG = 8, SIGHTS_SHORT = 4;

/** Pure function. Whether `x` (0 to `length`) is at one of `count` evenly spaced marks, with the first and last at the ends. @example nearMark(0.5, 2, 4) // true */
const nearMark = (x, length, count) => Math.abs(x - Math.round(x / length * count) * length / count) < SIGHT_R;

/**
 * Pure function. The colour of the table at a table-local point (u along the long side, v across, in blocks, as pool.js has them): a pocket, a rail with its
 * sights, the cushion edge, a spot, or the cloth. `noise` is a number in [0, 1) that picks the shade of the wood and the cloth.
 *
 * @example tableColor(0.8, 0.4, 0.9) // [42, 134, 80]  (cloth)
 * @example tableColor(0.01, 0.01, 0.5) // [12, 12, 14]  (the corner pocket)
 * @example tableColor(0.8, 0.05, 0.5) // [112, 70, 40]  (the long rail between the sights)
 */
export function tableColor(u, v, noise) {
  for (const [pu, pv, reach] of POCKETS) if ((u - pu) ** 2 + (v - pv) ** 2 < (reach * POCKET_PAINT) ** 2) return POCKET;
  const side = v < RAIL || v > WIDTH - RAIL, end = u < RAIL || u > LENGTH - RAIL;
  if (side || end) {
    const across = side ? Math.min(v, WIDTH - v) : Math.min(u, LENGTH - u), along = side ? u : v;
    if (Math.abs(across - RAIL / 2) < SIGHT_R && (side ? nearMark(along, LENGTH, SIGHTS_LONG) : nearMark(along, WIDTH, SIGHTS_SHORT))) return SIGHT;
    return noise < 0.3 ? WOOD_LIGHT : WOOD;
  }
  if (u < RAIL + EDGE || u > LENGTH - RAIL - EDGE || v < RAIL + EDGE || v > WIDTH - RAIL - EDGE) return CUSHION;
  for (const [su, sv] of [HEAD, FOOT]) if ((u - su) ** 2 + (v - sv) ** 2 < BALL_R * BALL_R / 4) return SPOT;
  return noise < 0.2 ? CLOTH_DARK : CLOTH;
}

/**
 * Command. The painter of the top tile of a half in a facing: the 16 by 16 texels are turned the way the block is, so the cloth and the pockets line up
 * across the two halves in every facing. A texel's x is the world x and its y the world z, whatever the facing.
 */
function topPainter(half, facing) {
  const FACING = [[0, -1], [1, 0], [0, 1], [-1, 0]], [ax, az] = FACING[(facing + 1) % 4], vx = -az, vz = ax;
  return (t, c, r) => t.each((px, py) => {
    const dx = (px + 0.5) / 16 - 0.5, dz = (py + 0.5) / 16 - 0.5;
    return tableColor(half + 0.5 + dx * ax + dz * az, 0.5 + dx * vx + dz * vz, r());
  });
}

/** Query. The painters of the table's tiles, for textures/recipes.js. @returns {Record<string, Function>} tile name to painter (tile, colour, rng) */
export function poolTileRecipes() {
  const out = {[CABINET]: (t, c, r) => planks(t, [96, 60, 34], r)};
  for (let half = 0; half < 2; half++) for (let f = 0; f < 4; f++) out[topTile(half, f)] = topPainter(half, f);
  return out;
}

/**
 * The Space Outfitter of the launch yard (review289 idea 8): the city's tier-4 shop kind `spaceoutfit` (shops/kinds.js) as a small building by the
 * yard, where the people who fly buy their gear. It sells and buys what that kind lists (suits, visors, plates, fuel, cells, seats, ship parts), at the
 * one price table (shops/value.js), through the same keeper, trade window and prices as any shop outside a town (a market stall).
 *
 * The building is laid by the yard when the player comes near (launch.js, like the pads and the mast): graded into the ground (structures/grounding.js),
 * then its blocks as ordinary saved edits. Its place is a pure function of the terrain (yard.js `outfitterFor`), so the Places menu and the tests find
 * it without the runtime. The frame is the town shops' own: local u is right, v is depth (the front is v = 0, the body grows toward +v), the floor is
 * the layer dy = 0; `rot` quarter turns put the front toward world facing rot (0 north, 1 east, 2 south, 3 west), as structures/kit.js makeFrame.
 */
import {ID} from "../blocks.js";
import {rotateOffset} from "../structures/kit.js";
import {gradeSite, worldPainter} from "../structures/grounding.js";
import {KIND} from "../shops/kinds.js";

/** The building: half width (the walls stand at u = -HALF and +HALF), depth in blocks (v from 0 to DEPTH - 1), the forecourt under the awning (blocks in front of v = 0), wall height. */
export const PLAN = {half: 3, depth: 6, forecourt: 2, wall: 3};
/** Where the keeper stands: behind the counter (local v), and where the counter and shelves stand. */
const KEEPER_V = 3, COUNTER_V = 2, SHELF_V = 4;
/** The sign stands at the far edge of the forecourt (the graded plot), this far (local u) to the right of the door. */
const SIGN_U = 2, SIGN_V = -PLAN.forecourt;
/** What the sign says, four lines (signals/decor lines). */
export const SIGN_LINES = ["SPACE OUTFITTER", "SUITS AND SEATS", "FUEL AND PLATES", "FOR THE SKY AND UP"];
/** Goods shown on the top shelf, left to right from u = -2: blocks the shop sells (kinds.js `sells`), one per shelf cell. */
const SHELF_GOODS = ["ship_thruster", "hull_console", "pilot_seat", "ship_kit"];

/** The shop's look (awning colours, counter, shelf, floor): the kind's own row, so the city's Space Outfitter and this one dress alike. */
const LOOK = KIND.spaceoutfit.look;

/**
 * Pure function. The blocks of the building in its own frame: [u, dy, v, block key]. Floor of the kind's floor block, walls of hull plates with dark corner
 * posts, a big window and a door gap in the front, windows in the sides and back, a flat roof with lit panels, a striped awning over the forecourt, a counter
 * (with a gap to walk through) and shelves with goods on the back wall. Air cells (door gap, the room) are listed as "air" so that building clears them.
 *
 * @returns {Array<[number, number, number, string]>}
 * @example outfitterCells().length > 200 // true
 * @example outfitterCells().filter(c => c[3] === "ship_kit").length // 1 (one Spaceship Keel on the shelf)
 * @example outfitterCells().find(c => c[0] === 0 && c[1] === 1 && c[2] === 0)[3] // "air" (the door gap)
 */
export function outfitterCells() {
  const {half, depth, forecourt, wall} = PLAN, cells = new Map(), put = (u, dy, v, key) => cells.set(`${u},${dy},${v}`, [u, dy, v, key]); // a later block replaces an earlier one in its cell
  const [awningA, awningB] = LOOK.awning;
  for (let v = 0; v < depth; v++) for (let u = -half; u <= half; u++) {
    const edge = Math.abs(u) === half || v === 0 || v === depth - 1, post = Math.abs(u) === half && (v === 0 || v === depth - 1);
    put(u, 0, v, LOOK.floor);
    for (let dy = 1; dy <= wall; dy++) put(u, dy, v, !edge ? "air" : post ? "hull_dark" : "hull_plate");
    put(u, wall + 1, v, "hull_plate");
  }
  // front: the door gap, glass over it and a window either side of it
  put(0, 1, 0, "air"); put(0, 2, 0, "air"); put(0, wall, 0, "ship_glass");
  for (const u of [-2, -1, 1, 2]) for (const dy of [2, wall]) put(u, dy, 0, "ship_glass");
  // side and back windows
  for (const u of [-half, half]) put(u, 2, KEEPER_V, "ship_glass");
  put(0, 2, depth - 1, "ship_glass");
  // lit roof panels over the room
  for (const [u, v] of [[-2, 1], [2, 1], [-2, 4], [2, 4]]) put(u, wall + 1, v, "hull_lit");
  // the awning over the forecourt: stripes of the kind's two colours, a block high at the top of the front wall
  for (let u = -half; u <= half; u++) for (let v = -forecourt; v < 0; v++) { put(u, wall, v, `fluff_${Math.abs(u) % 2 === 0 ? awningA : awningB}`); }
  // the counter (a gap at u = 0 to walk through), the shelves on the back wall (a gap at u = 0 too), goods on top of the shelves
  for (let u = -half + 1; u <= half - 1; u++) if (u !== 0) {
    put(u, 1, COUNTER_V, LOOK.counter[(u + half) % LOOK.counter.length]);
    put(u, 1, SHELF_V, LOOK.shelf);
  }
  SHELF_GOODS.forEach((key, i) => put(-2 + i + (i > 1 ? 1 : 0), 2, SHELF_V, key)); // u = -2, -1, 1, 2: the gap at 0 stays clear
  return [...cells.values()];
}

/**
 * Pure function. A world cell of the building: the origin (the middle of the front, at floor level) plus a local (u, v) turned by the building's rotation.
 *
 * @param {{x: number, z: number, rot: number}} site @param {number} u @param {number} v
 * @returns {[number, number]} world [x, z]
 * @example worldCell({x: 100, z: 50, rot: 0}, 2, 3) // [102, 53]
 * @example worldCell({x: 100, z: 50, rot: 1}, 0, -1) // [101, 50] (the front faces east: in front of the door is +x)
 */
export const worldCell = (site, u, v) => { const [dx, dz] = rotateOffset(u, v, site.rot); return [site.x + dx, site.z + dz]; };

/**
 * Pure function. The quarter turns (0 north, 1 east, 2 south, 3 west) that put a front toward a point: the axis along which the point is farther (the rule of
 * crew/hut.js doorToward, for a rotation).
 * @example facingToward([0, 0], [10, 2]) // 1 (east)
 * @example facingToward([0, 0], [1, -9]) // 0 (north: -z)
 * @example facingToward([5, 5], [5, 20]) // 2 (south)
 */
export const facingToward = ([x, z], [tx, tz]) => Math.abs(tx - x) >= Math.abs(tz - z) ? (tx > x ? 1 : 3) : (tz > z ? 2 : 0);

/**
 * Pure function. The plot the yard grades for the building: its footprint and its forecourt, as a world rectangle [x0, z0, x1, z1].
 *
 * @param {{x: number, z: number, rot: number}} site
 * @example outfitterRect({x: 0, z: 0, rot: 0}) // [-3, -2, 3, 5]
 * @example outfitterRect({x: 0, z: 0, rot: 2}) // [-3, -5, 3, 2] (turned about: the body grows toward -z)
 */
export function outfitterRect(site) {
  const {half, depth, forecourt} = PLAN, a = worldCell(site, -half, -forecourt), b = worldCell(site, half, depth - 1);
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
}

/**
 * Pure function. The building's blocks in the world: [x, y, z, block key], y from the site's floor level.
 * @param {{x: number, y: number, z: number, rot: number}} site - origin (the middle of the front), the floor's ground level, rotation
 * @example outfitterBlocks({x: 0, y: 50, z: 0, rot: 0}).find(b => b[3] === "ship_kit") // [2, 52, 4, "ship_kit"]
 */
export const outfitterBlocks = site => outfitterCells().map(([u, dy, v, key]) => { const [x, z] = worldCell(site, u, v); return [x, site.y + dy, z, key]; });

/**
 * Pure function. The spawn point of the keeper: behind the counter, on the floor (a standing creature's y is the floor block's top).
 * @param {{x: number, y: number, z: number, rot: number}} site
 * @returns {{kind: string, x: number, y: number, z: number, shop: string}} a mobs.addSpawnPoints row
 * @example outfitterKeeper({x: 0, y: 50, z: 0, rot: 0}) // {kind: "gnome", x: 0, y: 51, z: 3, shop: "spaceoutfit"}
 */
export function outfitterKeeper(site) {
  const [x, z] = worldCell(site, 0, KEEPER_V);
  return {kind: "gnome", x, y: site.y + 1, z, shop: "spaceoutfit"};
}

/**
 * Pure function. The sign: a post in the forecourt, facing the way the door faces (the letter of the facing is the post's face).
 * @param {{x: number, y: number, z: number, rot: number}} site
 * @returns {{x: number, y: number, z: number, face: string, lines: string[]}}
 * @example outfitterSign({x: 0, y: 50, z: 0, rot: 0}) // {x: 2, y: 51, z: -2, face: "n", lines: [...]}
 */
export function outfitterSign(site) {
  const [x, z] = worldCell(site, SIGN_U, SIGN_V);
  return {x, y: site.y + 1, z, face: "nesw"[site.rot & 3], lines: SIGN_LINES};
}

/** Pure function. The cell that tells the building stands (the first lit roof panel): a saved world has it, so the yard builds once. @param {{x: number, y: number, z: number, rot: number}} site */
export function outfitterMarker(site) {
  const [x, z] = worldCell(site, -2, 1);
  return {x, y: site.y + PLAN.wall + 1, z, id: ID.hull_lit};
}

/**
 * Command. Grades the plot into the ground (structures/grounding.js, joining the pads' slopes), then sets the building's blocks. A building already
 * standing (its marker cell) is left alone. Cells whose columns are not loaded yet go into the world's edits (worldPainter).
 *
 * @param {object} world - the World
 * @param {{x: number, y: number, z: number, rot: number}} site
 * @param {Array<{rect: number[], level: number}>} others - the pads (their bases are left alone and the apron joins their slope)
 * @returns {boolean} whether it built
 */
export function buildOutfitter(world, site, others) {
  const m = outfitterMarker(site);
  if (world.getBlock(m.x, m.y, m.z) === m.id) return false;
  const painter = worldPainter(world), rect = outfitterRect(site);
  gradeSite(painter, (x, z) => world.terrain.surfaceY(x, z), {rect, level: site.y, ground: ID.dirt, top: ID.grass, clearTo: site.y + PLAN.wall + 2, others});
  for (const [x, y, z, key] of outfitterBlocks(site)) painter.set(x, y, z, key === "air" ? 0 : ID[key]);
  return true;
}

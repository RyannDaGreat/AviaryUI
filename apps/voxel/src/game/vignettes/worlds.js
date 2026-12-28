/**
 * Small details of the other worlds: a deck chair on the Moon, a postcard rack in the Ages, a sandcastle on the floor of Low Tide, a miner's lunch
 * in the old mines of the deep. They use the same rarity engine (rarity.js) with their own, rarer numbers (rules.js WORLDS) but, as these worlds
 * draw column by column from a pure function of the position, they have no plans: a world asks `detailCell` for a cell and gets the blocks of the
 * detail that stands there, or null. A detail is a "stamp": the cells around its anchor.
 *
 * Because every anchor is at least `inset` blocks inside its lattice cell and a stamp reaches at most STAMP_REACH, a stamp never crosses a cell
 * edge, so only the anchor of the cell itself can cover a cell.
 *
 * Glossary: stamp = the blocks of one detail around its anchor; anchor = the hashed point of a lattice cell (rarity.js); viable = the world says
 * the ground there is fit for it (flat, dry).
 */
import {ID, blocks} from "../blocks.js";
import {CS, LEGACY_H, colIndex} from "../constants.js";
import {WORLDS} from "./rules.js";
import {makeField} from "./rarity.js";
import {levelOf, floorOf, galleryCell, MINE_LEVELS} from "../deep/mine.js";

/** The farthest a stamp reaches from its anchor, in blocks (a sandcastle with its sign). */
const STAMP_REACH = 4;
/** A cube world's faces sit this far apart in the anchor lattice, in cells of the world's lattice, so that no two faces' anchors count as neighbours. */
const FACE_GAP_CELLS = 2;
/** Where the lunch sits in the old mines: the gallery segment's middle (blocks from the segment start), and which side of the rail (+1 or -1 block). */
const GRID = 16, LUNCH_ALONG = 8, LUNCH_SIDE = 1, MINE_LINE = 8;

/**
 * Pure function. A turn of an offset by `f` quarter turns.
 *
 * @example turnCell(1, 0, 1) // [0, 1]
 * @example turnCell(1, 2, 2) // [-1, -2]
 */
export const turnCell = (dx, dz, f) => [[dx, dz], [-dz, dx], [-dx, -dz], [dz, -dx]][f & 3];

/**
 * Pure function. The cells of a sandcastle: a square base, four corner towers, a keep, a flag, and a sign on a post out in front.
 * Each cell is [dx, dy, dz, blockKey, faced] (dy 1 is the first block above the ground).
 *
 * @example castleCells().length > 20 // true
 */
export function castleCells() {
  const cells = [];
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    const corner = Math.abs(dx) === 2 && Math.abs(dz) === 2, edge = Math.max(Math.abs(dx), Math.abs(dz)) === 2;
    cells.push([dx, 1, dz, "sandstone"]);
    if (edge) cells.push([dx, 2, dz, "sandstone_brick"]);
    if (corner) cells.push([dx, 3, dz, "sandstone"]);
  }
  cells.push([0, 2, 0, "sandstone_brick"], [0, 3, 0, "sandstone_brick"], [0, 4, 0, "fence"], [0, 5, 0, "fence"], [1, 5, 0, "fluff_red"]);
  cells.push([0, 1, -3, "fence"], [0, 2, -3, "oak_planks_slab"]);
  return cells;
}

/** The stamps by world: reach, the cells, and (as a function) how a world checks the ground for it. */
export const STAMPS = {
  moon: {cells: [[0, 1, 0, "chair_white", true], [1, 1, 0, "table_side_white"], [1, 2, 0, "goods_mugs"]]},
  age: {cells: [[0, 1, 0, "bookcase_oak", true], [0, 2, 0, "poster_mountain", true]]},
  lowtide: {cells: castleCells()},
};

const FIELDS = {};
/** Query (memoised). The rarity field of a world's rules. */
export const fieldOf = key => FIELDS[key] ??= makeField(WORLDS[key]);

/** Pure function. The block id of a stamp cell turned to a facing (furniture keys are "name@facing"). @example blockOf("chair_white", true, 0) === ID.chair_white // true */
export const blockOf = (key, faced, f) => {
  const id = ID[faced && f ? `${key}@${f}` : key];
  if (id === undefined) throw new Error(`worlds: no block "${key}"`);
  return id;
};

/**
 * Query. The blocks the detail of a world puts at a world cell, or null: [[dy, blockId], ...]. `viable(anchor)` says whether the ground suits it.
 *
 * @param {"moon"|"age"|"lowtide"} kind @param {number} seed @param {number} u @param {number} v - the cell, in the lattice's own plane
 * @param {(a: object) => boolean} viable
 * @returns {Array<[number, number]>|null}
 */
export function detailCell(kind, seed, u, v, viable) {
  const field = fieldOf(kind), [ix, iz] = field.cellOf(u, v), a = field.anchor(seed, ix, iz);
  if (!a.pass || Math.abs(u - a.x) > STAMP_REACH || Math.abs(v - a.z) > STAMP_REACH) return null;
  const f = a.score & 3, out = [];
  for (const [dx, dy, dz, key, faced] of STAMPS[kind].cells) {
    const [tx, tz] = turnCell(dx, dz, f);
    if (a.x + tx === u && a.z + tz === v) out.push([dy, blockOf(key, faced, f)]);
  }
  return out.length && field.kept(seed, ix, iz, viable) ? out : null;
}

/** Pure function. The anchor-lattice plane coordinates of a cube world's face cell. @example planeOf(2, 10, 20, 192, 2048)[0] // 4890 */
export const planeOf = (face, u, v, cell, faceSize) => [face * (faceSize + FACE_GAP_CELLS * cell) + u, v];

/**
 * Pure function. The spot of a miner's lunch for an anchor: a crate beside the rail in the middle of a gallery segment, on a level of the old mine.
 *
 * @param {number} seed @param {{x: number, z: number, score: number}} a - an anchor of the deep field
 * @returns {{x: number, y: number, z: number}|null} the crate cell (the cell above it holds the thermos, the one beside it a lantern), null when that segment has caved in
 *
 * @example lunchSpot(1, {x: 0, z: 0, score: 0}) // {x: 16, y: -36, z: 9} or null
 */
export function lunchSpot(seed, a) {
  const n = a.score % MINE_LEVELS, alongX = ((a.score >>> 3) & 1) === 0, y = floorOf(n);
  const segment = Math.floor(((alongX ? a.x : a.z) - MINE_LINE) / GRID), line = Math.round(((alongX ? a.z : a.x) - MINE_LINE) / GRID) * GRID + MINE_LINE;
  const along = segment * GRID + MINE_LINE + LUNCH_ALONG, side = line + LUNCH_SIDE;
  const spot = alongX ? {x: along, y, z: side} : {x: side, y, z: along}, gallery = alongX ? [along, line] : [line, along];
  return galleryCell(seed, gallery[0], y, gallery[1]) ? spot : null;
}

/**
 * Query. What belongs in an old mine cell of the deep because of a miner's lunch: "crate", "mug" or "lantern", or null. A mine plan stands
 * everywhere under the ground (deep/mine.js), the deep draws only some of it; the lunch is drawn only where the mine is.
 *
 * @param {number} seed @param {number} x @param {number} y @param {number} z - world cell
 * @returns {"crate"|"mug"|"lantern"|null}
 */
export function deepLunch(seed, x, y, z) {
  const n = levelOf(y); // the floor cell and the one above it
  if (n < 0) return null;
  const field = fieldOf("deep"), [ix, iz] = field.cellOf(x, z);
  for (let jz = iz - 1; jz <= iz + 1; jz++) for (let jx = ix - 1; jx <= ix + 1; jx++) {
    const a = field.anchor(seed, jx, jz);
    if (!a.pass || a.score % MINE_LEVELS !== n) continue;
    const spot = lunchSpot(seed, a), alongX = ((a.score >>> 3) & 1) === 0;
    if (!spot) continue;
    const step = alongX ? [1, 0] : [0, 1];
    const kind = spot.x === x && spot.z === z && spot.y === y ? "crate" : spot.x === x && spot.z === z && spot.y + 1 === y ? "mug" : spot.x + step[0] === x && spot.z + step[1] === z && spot.y === y ? "lantern" : null;
    if (kind && field.kept(seed, jx, jz)) return kind;
  }
  return null;
}

/**
 * Pure function. Whether the ground is one height over the square of radius `r` round a point (a stamp needs a flat spot).
 *
 * @param {(x: number, z: number) => number} groundOf
 * @example flatAround((x, z) => 5, 0, 0, 1) // true
 * @example flatAround((x, z) => x, 0, 0, 1) // false
 */
export function flatAround(groundOf, x, z, r) {
  const h = groundOf(x, z);
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (groundOf(x + dx, z + dz) !== h) return false;
  return true;
}

/**
 * Command. Stamps the details of a world into a finished Age column (`{blocks, surf}` of ages/kit.js): on every cell the world's detail covers, the
 * blocks go above the ground of that cell. Raises `surf` where a solid block lands higher.
 *
 * @param {"age"} kind @param {number} seed @param {{blocks: Uint16Array, surf: Int32Array}} col @param {number} cx @param {number} cz - column
 * @param {(x: number, z: number) => number} groundOf @param {(a: object) => boolean} viable
 */
export function stampColumn(kind, seed, col, cx, cz, groundOf, viable) {
  for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
    const x = cx * CS + lx, z = cz * CS + lz, cells = detailCell(kind, seed, x, z, viable);
    if (!cells) continue;
    const ground = groundOf(x, z);
    for (const [dy, id] of cells) {
      const y = ground + dy;
      if (y >= LEGACY_H) continue;
      col.blocks[colIndex(lx, y, lz)] = id;
      if (blocks[id].solid && !blocks[id].leaf) col.surf[lz * CS + lx] = Math.max(col.surf[lz * CS + lx], y);
    }
  }
}

/** Raw columns an Age ground reader keeps (each is 16 x 128 x 16 blocks of 16 bits = 64 KB). A stamp and its neighbours' viability touch a handful. */
const KEPT_COLUMNS = 64;
/** Blocks of wood and leaves: a tree is not ground. */
const isTreeBlock = id => blocks[id].leaf || /_(log|planks|leaves)/.test(blocks[id].key);

/**
 * Query. Reads the ground of an Age from its own raw columns (a few are kept): the top solid block of a cell, whatever sits on it (peat, ice and moss
 * hide the ground the generator's `surfaceY` reports).
 *
 * @param {{column: Function}} gen - the Age's own generator, before any stamping
 * @returns {{top: Function, groundBlock: Function, above: Function}} (x, z) -> `top`: y of the top solid block (-1 when none), `groundBlock`: its id, `above`: the id over it (0 air, water when it is under the sea)
 */
export function ageGround(gen) {
  const kept = new Map();
  const column = (cx, cz) => {
    const key = `${cx},${cz}`;
    if (!kept.has(key)) { if (kept.size >= KEPT_COLUMNS) kept.delete(kept.keys().next().value); kept.set(key, gen.column(cx, cz)); }
    return kept.get(key);
  };
  const topIn = (x, z) => {
    const col = column(Math.floor(x / CS), Math.floor(z / CS)), lx = ((x % CS) + CS) % CS, lz = ((z % CS) + CS) % CS;
    for (let y = LEGACY_H - 1; y >= 0; y--) { const id = col.blocks[colIndex(lx, y, lz)]; if (id > 0 && blocks[id].solid && !blocks[id].liquid && !blocks[id].leaf) return [y, id, y + 1 < LEGACY_H ? col.blocks[colIndex(lx, y + 1, lz)] : 0]; }
    return [-1, 0, 0];
  };
  return {top: (x, z) => topIn(x, z)[0], groundBlock: (x, z) => topIn(x, z)[1], above: (x, z) => topIn(x, z)[2]};
}

/**
 * Query. A viability test for the Ages: the top solid block is one height over a 3 x 3 patch and is not a tree, with air over the anchor (not water).
 *
 * @param {{top: Function, groundBlock: Function, above: Function}} ground - from ageGround @returns {(a: object) => boolean}
 */
export function ageViable(ground) {
  const seen = new Map();
  return a => {
    const key = `${a.x},${a.z}`;
    if (!seen.has(key)) {
      const h = ground.top(a.x, a.z), id = ground.groundBlock(a.x, a.z);
      seen.set(key, h > 0 && h < LEGACY_H - 8 && id > 0 && !isTreeBlock(id) && ground.above(a.x, a.z) === 0 && flatAround(ground.top, a.x, a.z, 1));
    }
    return seen.get(key);
  };
}

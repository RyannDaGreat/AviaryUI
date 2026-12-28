/**
 * Growing crystal formations into a chunk column (terrain.js crystal caves, and the lining of geodes). Floors get spires and clusters
 * of shards, ceilings get hanging spires, walls get shards that point out of the rock at a slight upward tilt. A spire is a stack of
 * prism blocks, thick ones at the base and a pointed block on top (models in biomes2/xtalmodels.js). Every function only writes into
 * air cells inside the column, so a formation never cuts into rock and never reaches into a neighbour column.
 */
import {ID, blocks} from "../blocks.js";
import {CS, colIndex, flatHeight} from "../constants.js";
import {HUES, pickHue, SIDE_NAMES} from "./xtalmodels.js";

const AIR = 0;
/** Blocks of a formation need room around the foot: the satellites reach this far (blocks) from the main spire. */
const SATELLITE_REACH = 3;
/** Pure function. Facing index (n e s w) pointing along dx, dz (the larger axis wins). @example facingOf(3, -1) // 1 */
const facingOf = (dx, dz) => Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 1 : 3) : (dz > 0 ? 2 : 0);
/** Step [dx, dz] of each facing index (n e s w). */
const STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/** Query. The block id of a crystal shape. Throws for a name that is not registered (a typo must not place air). */
function xid(hue, shape) {
  const id = ID[`xtal_${HUES[hue]}_${shape}`];
  if (id === undefined) throw new Error(`no crystal block xtal_${HUES[hue]}_${shape}`);
  return id;
}

/** Pure function. Whether a local cell lies inside the column array (and not on its bottom or top layer). @example inColumn(new Uint16Array(256 * 128), 0, 5, 15) // true */
const inColumn = (out, x, y, z) => x >= 0 && x < CS && z >= 0 && z < CS && y >= 1 && y < flatHeight(out) - 1;
/** Query. Whether a cell inside the column is air. */
const isAir = (out, x, y, z) => inColumn(out, x, y, z) && out[colIndex(x, y, z)] === AIR;
/** Query. Whether a cell inside the column is solid rock (an opaque block). */
const isRock = (out, x, y, z) => inColumn(out, x, y, z) && out[colIndex(x, y, z)] !== AIR && blocks[out[colIndex(x, y, z)]].opaque;
/** Command. Writes `id` into an air cell of the column; returns whether it wrote. */
function put(out, x, y, z, id) {
  if (!isAir(out, x, y, z)) return false;
  out[colIndex(x, y, z)] = id;
  return true;
}

/**
 * Pure function. Prism size of each block of a spire n blocks tall, bottom (or ceiling end) first: thick blocks first, one step thinner about
 * every n / 4 blocks, the last one is the point. `start` 0 begins with L, 1 with N, 2 with M, 3 with S.
 *
 * @example spireSizes(7, 0) // ["L", "L", "N", "N", "M", "M", "S"]
 * @example spireSizes(1, 3) // ["S"]
 */
export function spireSizes(n, start) {
  const order = ["L", "N", "M", "S"];
  return Array.from({length: n}, (_, i) => order[Math.min(order.length - 1, Math.floor(i * order.length / n) + start)]);
}

/** Pure function. Size order a spire of n blocks starts at: tall ones start thick. @example spireStart(7, 0.9) // 0 */
export const spireStart = (n, r) => n >= 5 ? 0 : n >= 3 ? (r < 0.5 ? 0 : 1) : n === 2 ? 1 : (r < 0.5 ? 2 : 3);

/**
 * Command. Grows a spire of n blocks from the cell (x, y, z): rising from a floor (up) or hanging from a ceiling. A blocked cell ends it
 * with a point.
 *
 * @returns {number} how many blocks stand
 */
export function growSpire(out, x, y, z, n, hue, rnd, up = true) {
  const sizes = spireSizes(n, spireStart(n, rnd())), step = up ? 1 : -1;
  const pointOf = size => xid(hue, `${up ? "" : "d"}tip${size}`);
  for (let i = 0; i < n; i++) {
    if (!put(out, x, y + i * step, z, i === n - 1 ? pointOf(sizes[i]) : xid(hue, `shaft${sizes[i]}`))) {
      if (i > 0) out[colIndex(x, y + (i - 1) * step, z)] = pointOf(sizes[i - 1]); // blocked: the block below ends in the point
      return i;
    }
  }
  return n;
}

/** Command. A satellite shard at the cell (x, y, z) beside a spire at (cx, cz): a lean pointing away, a small spire, a two block lean, or a bud. */
function satellite(out, x, y, z, cx, cz, rnd, hues) {
  if (!isAir(out, x, y, z) || !isRock(out, x, y - 1, z)) return;
  const hue = pickHue(hues, rnd()), r = rnd(), side = SIDE_NAMES[facingOf(x - cx, z - cz)];
  if (r < 0.35) put(out, x, y, z, xid(hue, `lean_${side}`));
  else if (r < 0.55) growSpire(out, x, y, z, 1 + Math.floor(rnd() * 2), hue, rnd);
  else if (r < 0.7) { if (isAir(out, x, y + 1, z)) { put(out, x, y, z, xid(hue, `lean2a_${side}`)); put(out, x, y + 1, z, xid(hue, `lean2b_${side}`)); } }
  else put(out, x, y, z, xid(hue, "bud"));
}

/**
 * Command. A formation on a floor. `grade`: "big" is a spire of 3 to 9 blocks with 3 to 6 satellites around it (needs BIG_FORMATION_MARGIN blocks
 * from the column edge), "mid" a spire of 1 to 3 with a few shards, "small" one shard (bud, lean or a short point).
 *
 * @param {Uint16Array} out - column blocks
 * @param {number} x @param {number} y @param {number} z - the air cell above the floor
 * @param {() => number} rnd
 * @param {number[]} hues - zone hue pair (indices)
 * @param {"big"|"mid"|"small"} grade
 */
export function growFloor(out, x, y, z, rnd, hues, grade) {
  const hue = pickHue(hues, rnd());
  if (grade === "small") {
    const r = rnd(), side = SIDE_NAMES[Math.floor(rnd() * 4)];
    if (r < 0.45) put(out, x, y, z, xid(hue, "bud"));
    else if (r < 0.8) put(out, x, y, z, xid(hue, `lean_${side}`));
    else growSpire(out, x, y, z, 1, hue, rnd);
    return;
  }
  const big = grade === "big";
  const n = big ? 3 + Math.floor(rnd() ** 1.3 * 7) : 1 + Math.floor(rnd() * 3);
  growSpire(out, x, y, z, n, hue, rnd);
  const count = big ? 3 + Math.floor(rnd() * 4) : Math.floor(rnd() * 3);
  for (let s = 0; s < count; s++) {
    const a = rnd() * Math.PI * 2, d = 1 + Math.floor(rnd() * (big ? SATELLITE_REACH : 1.99));
    const sx = x + Math.round(Math.cos(a) * d), sz = z + Math.round(Math.sin(a) * d);
    satellite(out, sx, y, sz, x, z, rnd, hues);
  }
}

/** The margin (blocks) a "big" formation needs from every column edge: its satellites reach this far from the main spire. */
export const BIG_FORMATION_MARGIN = SATELLITE_REACH;

/**
 * Command. A formation hanging from a ceiling: a spire of 1 to 4 blocks (now and then 6), with a hanging lean or bud beside it.
 *
 * @param {number} x @param {number} y @param {number} z - the air cell under the ceiling
 */
export function growCeiling(out, x, y, z, rnd, hues) {
  const hue = pickHue(hues, rnd());
  const n = rnd() < 0.1 ? 5 + Math.floor(rnd() * 2) : 1 + Math.floor(rnd() ** 2 * 4);
  growSpire(out, x, y, z, n, hue, rnd, false);
  for (let s = rnd() < 0.5 ? 1 : 0; s > 0; s--) {
    const [dx, dz] = STEP[Math.floor(rnd() * 4)];
    if (!isRock(out, x + dx, y + 1, z + dz)) continue;
    const r = rnd(), side = SIDE_NAMES[Math.floor(rnd() * 4)], h2 = pickHue(hues, rnd());
    put(out, x + dx, y, z + dz, xid(h2, r < 0.5 ? "dbud" : `dlean_${side}`));
  }
}

/** Query. Whether rock stands beside the cell on any of the four sides (the cheap test that comes before any roll). */
export const touchesRock = (out, x, y, z) => STEP.some(([dx, dz]) => isRock(out, x + dx, y, z + dz));

/**
 * Command. A shard pointing out of a wall at the air cell (x, y, z), toward the side away from the rock; does nothing when no side has rock.
 * Now and then a second shard grows above or below it.
 *
 * @returns {boolean} whether one was placed
 */
export function growWall(out, x, y, z, rnd, hues) {
  const first = Math.floor(rnd() * 4);
  for (let k = 0; k < 4; k++) {
    const f = (first + k) % 4, [dx, dz] = STEP[f];
    if (!isRock(out, x - dx, y, z - dz)) continue; // the wall is behind the shard: its base touches it
    const hue = pickHue(hues, rnd());
    put(out, x, y, z, xid(hue, `wall${rnd() < 0.4 ? "M" : "S"}_${SIDE_NAMES[f]}`));
    const dy = rnd() < 0.5 ? 1 : -1;
    if (rnd() < 0.35 && isRock(out, x - dx, y + dy, z - dz)) put(out, x, y + dy, z, xid(pickHue(hues, rnd()), `wallS_${SIDE_NAMES[f]}`));
    return true;
  }
  return false;
}

/**
 * Command. Lines one hollow cell of a geode (or any closed cave) with small crystals when it touches rock: shards on the floor, hanging
 * from the roof, and out of the walls. Returns true when it placed one.
 *
 * @param {number} share - chance in [0, 1) that a cell that touches rock gets a crystal
 */
export function lineCell(out, x, y, z, rnd, hues, share) {
  if (!isAir(out, x, y, z) || rnd() > share) return false;
  if (isRock(out, x, y - 1, z)) { growFloor(out, x, y, z, rnd, hues, rnd() < 0.3 ? "mid" : "small"); return true; }
  if (isRock(out, x, y + 1, z)) { growCeiling(out, x, y, z, rnd, hues); return true; }
  return growWall(out, x, y, z, rnd, hues);
}

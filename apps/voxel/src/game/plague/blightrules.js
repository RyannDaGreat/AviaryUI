/**
 * The blight: where its patches are and how far each may grow. Pure rules, no world access (blight.js plays them).
 *
 * A patch is a Blight Heart in the ground with sick soil spreading out of it. It cannot eat the world, for four reasons that do not depend on how long you play:
 *  1. Where patches are comes from the world seed (`patchAt`): one grid cell in `PATCH_ONE_IN` has one, never near the spawn. There is no way to make a new one.
 *  2. Soil only turns inside `MAX_RADIUS` blocks of its heart, however long it grows. Even a full circle is about 530 columns.
 *  3. Growth is one column per `GROW_EVERY_S` seconds and it slows down as the patch fills toward `CAP_COLUMNS` (`growChance`), so it stops well short of the circle.
 *  4. It only turns plain grass and dirt, and only while the heart stands. Kill the heart (an Antidote on it) and the sick soil withers back to grass; the heart's spot
 *     becomes Cleansed Stone, which never grows again. An Antidote on sick soil clears the ground around it (`CLEANSE_RADIUS`).
 * Nothing is stored for the spread itself: the blocks are the state (they save like any edit), and the limits above are re-derived from the seed each time.
 */
import {hash3, seedToInt} from "../noise.js";

/** Side (blocks) of the grid cell that may hold one patch. */
export const CELL = 224;
/** One cell in this many holds a patch. */
export const PATCH_ONE_IN = 9;
/** No patch within this many blocks of the world origin, so a new world starts clean. */
export const SPAWN_CLEAR = 350;
/** Patches stay this far inside their cell, so two patches never touch (blocks). */
export const CELL_MARGIN = 40;
/** The farthest (blocks, flat distance) sick soil may be from its heart: the hard bound. */
export const MAX_RADIUS = 13;
/** A heart is put on the nearest plain soil within this many blocks of its nominal place (a forest or a rock face may cover the exact spot); none within it means no patch. Patches stay
 *  CELL_MARGIN inside their cell, which is more than HEART_SEARCH plus MAX_RADIUS, so two patches still never touch. */
export const HEART_SEARCH = 12;
/** Radius of the sick core made when a patch wakes (blocks). */
export const CORE_RADIUS = 2;
/** Seconds between two growth steps of one patch, each turning one column. */
export const GROW_EVERY_S = 5;
/** A patch stops growing at this many columns (well under the ~530 of a full circle of MAX_RADIUS). */
export const CAP_COLUMNS = 220;
/** Radius (blocks) an Antidote clears around the sick soil it is used on. */
export const CLEANSE_RADIUS = 3;
/** Columns of a dead patch that wither back to grass per growth step. */
export const WITHER_PER_STEP = 6;
/** Chance per second that a gnome or animal standing on sick soil catches the plague (the same as one wild zombie in contact, plague/rules.js), then it follows the usual decay. */
export const SOIL_INFECT_PER_S = 0.004;
/** Hash salt of the patch table. */
const SALT = 7400;

/**
 * Pure function. The patch of one grid cell, or null: its heart's column and an id.
 *
 * @param {string|number} text - world seed (a text seed is turned into its number first: `hash3` ignores text, so every text-seed world got the same patches)
 * @param {number} cx @param {number} cz - grid cell
 * @returns {{id: string, x: number, z: number}|null}
 * @example patchAt("s", 0, 0) // null: the spawn is clear
 * @example patchAt("penguin", 5, 5) // same as patchAt(seedToInt("penguin"), 5, 5)
 */
export function patchAt(text, cx, cz) {
  const seed = seedToInt(text);
  if (hash3(seed, cx, cz, SALT) % PATCH_ONE_IN !== 0) return null;
  const span = CELL - 2 * CELL_MARGIN;
  const x = cx * CELL + CELL_MARGIN + hash3(seed, cx, cz, SALT + 1) % span, z = cz * CELL + CELL_MARGIN + hash3(seed, cx, cz, SALT + 2) % span;
  return Math.hypot(x, z) < SPAWN_CLEAR ? null : {id: `${cx},${cz}`, x, z};
}

/**
 * Pure function. The patches within `reach` blocks of a point.
 *
 * @param {string|number} seed @param {number} x @param {number} z @param {number} reach
 * @returns {{id: string, x: number, z: number}[]}
 * @example patchesNear("s", 1000, 1000, 300).every(p => Math.hypot(p.x - 1000, p.z - 1000) <= 300) // true
 */
export function patchesNear(seed, x, z, reach) {
  const out = [];
  for (let cz = Math.floor((z - reach) / CELL); cz <= Math.floor((z + reach) / CELL); cz++) {
    for (let cx = Math.floor((x - reach) / CELL); cx <= Math.floor((x + reach) / CELL); cx++) {
      const p = patchAt(seed, cx, cz);
      if (p && Math.hypot(p.x - x, p.z - z) <= reach) out.push(p);
    }
  }
  return out;
}

/**
 * Pure function. Chance that a growth step turns a column, falling to 0 as the patch fills.
 *
 * @param {number} columns - sick columns now
 * @returns {number} 0..1
 * @example growChance(0) // 1
 * @example growChance(110) // 0.5
 * @example growChance(220) // 0
 */
export const growChance = columns => Math.max(0, 1 - columns / CAP_COLUMNS);

/**
 * Pure function. Whether a column may be sick: inside the hard radius of its heart.
 *
 * @param {{x: number, z: number}} patch @param {number} x @param {number} z
 * @example inReach({x: 100, z: 100}, 110, 100) // true
 * @example inReach({x: 100, z: 100}, 114, 100) // false
 */
export const inReach = (patch, x, z) => Math.hypot(x - patch.x, z - patch.z) <= MAX_RADIUS;

/**
 * Pure function. Seconds a patch needs to fill to `fraction` of its cap if it grew every step (the fastest it can go), from the integral of the falling chance.
 *
 * @param {number} fraction - 0..1 of CAP_COLUMNS
 * @returns {number} seconds
 * @example Math.round(timeToFill(0.5) / 60) // 13
 */
export const timeToFill = fraction => -Math.log(1 - fraction) * CAP_COLUMNS * GROW_EVERY_S;

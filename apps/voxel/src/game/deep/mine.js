/**
 * Old mine levels in the mine provinces of the Flooded Deep (the deeper levels of the Brightpick Mine idea in changes2.md): galleries three
 * blocks wide and three tall on a 16 block grid, one level every MINE_STEP blocks, some segments caved in (missing). Oak frames stand every
 * FRAME_STEP blocks where the gallery runs through rock, an iron rail runs down the middle, and a lantern hangs now and then. Levels under the
 * water table are drowned. All of it is a pure function of the position (no plan), so it needs no structure cache and no slab order.
 * Palette (the Brightpick Mine's): dark oak logs and planks, iron rail, amber lantern light, a crate.
 * Styles: a zone of STYLE_ZONE blocks (square, by the seed) is one of four mines. "timber" is the one above; "stone" frames its galleries with stone brick instead of oak; "lit" hangs a
 * lantern every LIT_LANTERN_STEP blocks instead of every LANTERN_STEP; "bandit" is timber with a bandit's strongbox and fire at some crossings (its bandits come from deep/biomes/crews.js).
 */
import {hash3, rand01} from "../noise.js";

/** Floors (y) of the mine levels: the first one, the step down, and how many. */
export const MINE_TOP = -36, MINE_STEP = 24, MINE_LEVELS = 5;
/** Grid of the galleries (blocks), their half width (blocks out from the middle line) and height (blocks of air over the floor). */
const GRID = 16, HALF = 1, HEIGHT = 3;
/** Share of the segments between two crossings that stand (the rest caved in). */
const SEGMENT_CHANCE = 0.62;
/** A frame every FRAME_STEP blocks along a gallery, a lantern every LANTERN_STEP, a crate beside the rail with this chance per frame. */
const FRAME_STEP = 4, LANTERN_STEP = 12, CRATE_CHANCE = 0.12;
const SALT = 5611, STYLE_SALT = 5612, CROSS_SALT = 5613, HOIST_SALT = 5614;
/** Share of the crossings of a level that open a hoist (a 3 x 3 shaft with a ladder) down to the next level, when both crossings stand. */
export const HOIST_CHANCE = 0.12;
/** Side (blocks) of the square zones that each have one style, the chance rolls where a style starts ("timber" below the first, "stone" below the second, "lit" below the third, else "bandit"), and the lantern step of the lit style. */
export const STYLE_ZONE = 192, STYLE_ROLLS = [0.45, 0.65, 0.85], LIT_LANTERN_STEP = 4;
/** Share of the crossings of a bandit mine that hold a strongbox and a fire. */
const BANDIT_CROSS_SHARE = 0.5;
export const MINE_STYLES = ["timber", "stone", "lit", "bandit"];

/** Pure function. Signed offset of v from the nearest gallery line (lines at GRID * n + GRID / 2). @example lineOffset(8) // 0 @example lineOffset(10) // 2 */
export const lineOffset = v => ((((v - GRID / 2) % GRID) + GRID + GRID / 2) % GRID) - GRID / 2;

/**
 * Pure function. The style of the mine at a column.
 *
 * @param {number} seed @param {number} x @param {number} z
 * @returns {"timber"|"stone"|"lit"|"bandit"}
 * @example MINE_STYLES.includes(mineStyle(1, 40, -300)) // true
 * @example mineStyle(7, 10, 10) === mineStyle(7, 11, 12) // true (the same zone)
 */
export function mineStyle(seed, x, z) {
  const roll = rand01(hash3(seed + STYLE_SALT, Math.floor(x / STYLE_ZONE), 0, Math.floor(z / STYLE_ZONE)));
  return MINE_STYLES[STYLE_ROLLS.filter(r => roll >= r).length];
}

/**
 * Pure function. The mine level whose gallery height holds y, or -1.
 *
 * @example levelOf(-36) // 0 @example levelOf(-34) // 0 @example levelOf(-33) // -1 @example levelOf(-60) // 1
 */
export function levelOf(y) {
  const d = MINE_TOP - y, n = Math.floor((d + HEIGHT - 1) / MINE_STEP);
  if (n < 0 || n >= MINE_LEVELS) return -1;
  const floor = MINE_TOP - n * MINE_STEP;
  return y >= floor && y < floor + HEIGHT ? n : -1;
}

/** Pure function. The floor y of a level. @example floorOf(2) // -84 */
export const floorOf = n => MINE_TOP - n * MINE_STEP;

/** Pure function. Whether the segment `i` of the gallery on line `j` (along x when `alongX`) of a level stands. @example typeof segmentStands(1, 0, 0, 0, true) // "boolean" */
export function segmentStands(seed, level, i, j, alongX) {
  return rand01(hash3(seed + SALT, i, level * 2 + (alongX ? 0 : 1), j)) < SEGMENT_CHANCE;
}

/**
 * Pure function. Whether a gallery runs through (x, z) on a level, and along which axis: "x", "z", "cross" (a crossing) or null.
 *
 * @example // galleryAxis(seed, 0, 20, 8) is "x" or null
 */
export function galleryAxis(seed, level, x, z) {
  const ox = lineOffset(x), oz = lineOffset(z), onX = Math.abs(oz) <= HALF, onZ = Math.abs(ox) <= HALF;
  const ix = Math.floor((x - GRID / 2) / GRID), iz = Math.floor((z - GRID / 2) / GRID), jz = Math.round((z - GRID / 2) / GRID), jx = Math.round((x - GRID / 2) / GRID);
  if (onX && onZ) {
    const any = segmentStands(seed, level, jx - 1, jz, true) || segmentStands(seed, level, jx, jz, true) || segmentStands(seed, level, jz - 1, jx, false) || segmentStands(seed, level, jz, jx, false);
    return any ? "cross" : null;
  }
  if (onX && segmentStands(seed, level, ix, jz, true)) return "x";
  if (onZ && segmentStands(seed, level, iz, jx, false)) return "z";
  return null;
}

/**
 * Pure function. Whether the crossing of level `n` nearest to (x, z) has a hoist down to level n + 1: both crossings stand and the crossing's hash says so.
 *
 * @example hoistBelow(1, MINE_LEVELS - 1, 8, 8) // false (nothing under the last level)
 */
export function hoistBelow(seed, n, x, z) {
  if (n + 1 >= MINE_LEVELS) return false;
  const jx = Math.round((x - GRID / 2) / GRID), jz = Math.round((z - GRID / 2) / GRID), cx = jx * GRID + GRID / 2, cz = jz * GRID + GRID / 2;
  return rand01(hash3(seed + HOIST_SALT, jx, n, jz)) < HOIST_CHANCE && galleryAxis(seed, n, cx, cz) === "cross" && galleryAxis(seed, n + 1, cx, cz) === "cross";
}

/** Pure function. Whether a hoist opens in the crossing at (x, z) on level `n`, going down from it or coming up to it (the floor there is a hole or a ladder foot). */
const hoistTouches = (seed, n, x, z) => hoistBelow(seed, n, x, z) || (n > 0 && hoistBelow(seed, n - 1, x, z));

/**
 * Pure function. Whether the cell (x, y, z) is in a hoist: the 3 x 3 column at a crossing from the floor of a level down to the floor of the next.
 *
 * @example hoistCell(1, 8, floorOf(0) + 5, 8) // false or true by the crossing's hash; never true off the 3 x 3 of a crossing
 */
export function hoistCell(seed, x, y, z) {
  if (Math.abs(lineOffset(x)) > HALF || Math.abs(lineOffset(z)) > HALF) return false;
  for (let n = 0; n + 1 < MINE_LEVELS; n++) if (y >= floorOf(n + 1) && y < floorOf(n) + HEIGHT && hoistBelow(seed, n, x, z)) return true;
  return false;
}

/**
 * Pure function. Whether the cell (x, y, z) is gallery air (a gallery, or a hoist between two levels).
 *
 * @example galleryCell(1, 0, -20, 8) // false (between levels)
 */
export function galleryCell(seed, x, y, z) {
  const level = levelOf(y);
  return (level >= 0 && galleryAxis(seed, level, x, z) !== null) || hoistCell(seed, x, y, z);
}

/**
 * Pure function. The timber, rail, lantern or crate that belongs at a cell next to or in a gallery, or null: "post", "beam", "rail_x", "rail_z",
 * "lantern", "crate", "ladder" (the hoist's), and in a bandit mine "strongbox" and "campfire" (at the middle of a crossing and beside it). The caller places it only where it fits (a post or beam into rock, a rail on a floor, a lantern under a beam).
 *
 * @example // mineFitting(seed, x, floorOf(0), z) is "rail_x" in the middle of a gallery along x
 */
export function mineFitting(seed, x, y, z) {
  const style = mineStyle(seed, x, z), lanternStep = style === "lit" ? LIT_LANTERN_STEP : LANTERN_STEP;
  if (lineOffset(x) === 1 && lineOffset(z) === 0 && hoistCell(seed, x, y, z)) return "ladder"; // the ladder of a hoist stands on its east side, against the rock beyond
  for (let n = 0; n < MINE_LEVELS; n++) {
    const f = floorOf(n), dy = y - f;
    if (dy < 0 || dy > HEIGHT) continue;
    const ox = lineOffset(x), oz = lineOffset(z);
    if (style === "bandit" && dy === 0 && Math.abs(oz) === 0 && (ox === 0 || ox === 1) && galleryAxis(seed, n, x - ox, z - oz) === "cross" && !hoistTouches(seed, n, x, z) && rand01(hash3(seed + CROSS_SALT, x - ox, n, z - oz)) < BANDIT_CROSS_SHARE) return ox === 0 ? "strongbox" : "campfire";
    for (const alongX of [true, false]) {
      const across = alongX ? oz : ox, along = alongX ? x : z;
      if (Math.abs(across) > HALF + 1 || Math.abs(alongX ? ox : oz) <= HALF + 1) continue; // not beside this gallery, or at a crossing
      const i = Math.floor((along - GRID / 2) / GRID), j = Math.round(((alongX ? z : x) - GRID / 2) / GRID);
      if (!segmentStands(seed, n, i, j, alongX)) continue;
      const frame = ((along % FRAME_STEP) + FRAME_STEP) % FRAME_STEP === 0;
      if (Math.abs(across) === HALF + 1 && dy < HEIGHT && frame) return "post";
      if (dy === HEIGHT && frame) return "beam";
      if (across === 0 && dy === 0) return alongX ? "rail_x" : "rail_z";
      if (across === 0 && dy === HEIGHT - 1 && ((along % lanternStep) + lanternStep) % lanternStep === 0) return "lantern";
      if (Math.abs(across) === HALF && dy === 0 && frame && rand01(hash3(seed + SALT, x, y, z)) < CRATE_CHANCE) return "crate";
    }
  }
  return null;
}

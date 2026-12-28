/**
 * Keeping the Cinderlands alive: mobs.js `randomSpawn` would put a creature on the roof (it reads `topY`) and wait for darkness that the lava never gives, so under a roof it
 * asks this file for a spot instead. The generator's own spawn points (features.js, keep.js) place the first creatures; this refills the land as you walk.
 */
import {CODE} from "./fields.js";
import {SEA_Y, ARRIVAL} from "./age.js";

/** The creatures of each region (code 0: the plains) as [kind, weight]; a region with no row has none of its own. */
const FAUNA = {
  0: [["cn_crawler", 3], ["cn_wisp", 1]],
  [CODE.EMBER]: [["cn_grazer", 4], ["cn_wisp", 2]],
  [CODE.GORGE]: [["cn_wisp", 3], ["cn_crawler", 2]],
  [CODE.BONE]: [["cn_wretch", 4], ["cn_crawler", 2]],
  [CODE.SPIRES]: [["cn_crawler", 3], ["cn_wisp", 1]],
  [CODE.SHOALS]: [["cn_wisp", 3]],
};
/** How high a flier is put over the ground (blocks); no creature is put this close to the arrival (blocks, so you never arrive into a fight). */
const FLY_HEIGHT = 6, QUIET_RADIUS = ARRIVAL.clear + 20;

/**
 * Pure function of its arguments. One weighted pick from a table of [kind, weight].
 *
 * @param {[string, number][]} table @param {number} roll - a number in [0, 1)
 * @example pickWeighted([["a", 3], ["b", 1]], 0.5) // "a"
 * @example pickWeighted([["a", 3], ["b", 1]], 0.9) // "b"
 */
export function pickWeighted(table, roll) {
  let r = roll * table.reduce((s, [, w]) => s + w, 0);
  for (const [kind, w] of table) { r -= w; if (r < 0) return kind; }
  return table[table.length - 1][0];
}

/**
 * Query (reads the world's fields). Where and what to spawn for a random attempt at (x, z): {kind, x, y, z} or null (lava, too near the arrival, nothing lives there).
 *
 * @param {{fields: object}} gen - the world's generator (terrain.cinder) @param {number} x @param {number} z @param {number} roll - [0, 1)
 * @returns {{kind: string, x: number, y: number, z: number}|null}
 */
export function cinderSpawnAt(gen, x, z, roll) {
  if (Math.hypot(x, z) < QUIET_RADIUS) return null;
  const g = gen.fields.land(x, z), table = FAUNA[g.code];
  if (!table) return null;
  const kind = pickWeighted(table, roll);
  if (g.h <= SEA_Y && kind !== "cn_wisp") return null; // only a flier lives over the lava
  return {kind, x: x + 0.5, y: Math.max(g.h, SEA_Y) + 1 + (kind === "cn_wisp" ? FLY_HEIGHT : 0), z: z + 0.5};
}

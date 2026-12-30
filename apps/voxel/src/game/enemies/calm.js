/**
 * Calm places: where hostile creatures never appear by themselves. Built places that are not about fighting are calm: the test facility, villages,
 * towns, cities, farms, camps, shrines, the Library of Ages, the superstore, the Door Hall, theme parks, the quiet scenes, the works and vaults, and the
 * halls of the big structures (vast/). Wild stay the dungeons made for fighting (Vesper Keep, the Old Mine, the Halcyon Lattice), ruins, and the
 * long or huge kinds that cross open country (roads, rail lines, landmarks, the big outdoor wonders, the lantern-shrine paths). Creatures that a structure places itself (spawn points) are not
 * affected: the keep still has its knights. mobs.js `randomSpawn` asks `calmPlace` before it spawns a hostile kind.
 */
import {planAt, cellsAround} from "../structures.js";
import {NATURAL, forcedPlan} from "../structures/kinds.js";

/** Structure kinds that stay wild (every other structure kind is calm): the fighting dungeons, and open country (roads, rail lines, landmarks, the big outdoor wonders, the lantern-shrine paths). */
export const WILD_KINDS = new Set(["keep", "mine", "lattice", "ruin", "road", "railline", "deepline", "landmark", "landmark_mountain", "wonder", "lshrine"]);
/** Calm kinds whose rooms go deep underground: calm at every depth. The others are calm only from CALM_DEPTH blocks under the ground upward, so the caves under a village stay wild. */
const DEEP_KINDS = new Set(["testlab", "undermere"]);
/** How far (blocks) under the ground a calm surface structure keeps hostiles away; and the margin (blocks) added around a structure's rectangle. */
const CALM_DEPTH = 12, CALM_MARGIN = 4;

/** Forced plans per terrain (demos force structures through the world's `extras`), keyed by the request. */
const forcedMemo = new WeakMap();

/** Pure function. Whether a point lies in a rectangle [x0, z0, x1, z1] grown by a margin. @example inRect([0, 0, 10, 10], 12, 5, 4) // true */
export const inRect = (rect, x, z, margin) => x >= rect[0] - margin && x <= rect[2] + margin && z >= rect[1] - margin && z <= rect[3] + margin;

/**
 * Query. The calm structure kind at a spot (natural or forced by the world's extras), or null when the spot is wild. An Age (its terrain has `age`)
 * has no structures.
 *
 * @param {{terrain: object, extras: object[]}} world
 * @param {number} x @param {number} y @param {number} z - the spawn cell
 * @returns {string|null}
 */
export function calmKindAt(world, x, y, z) {
  const gen = world.terrain;
  if (gen.age) return null;
  const deepEnough = y < gen.surfaceY(x, z) - CALM_DEPTH;
  const calm = (name, plan) => plan && !WILD_KINDS.has(name) && (DEEP_KINDS.has(name) || !deepEnough) && inRect(plan.rect, x, z, CALM_MARGIN);
  const rect = [x - CALM_MARGIN, z - CALM_MARGIN, x + CALM_MARGIN, z + CALM_MARGIN];
  for (const kind of NATURAL) {
    if (WILD_KINDS.has(kind.name)) continue;
    for (const [ix, iz] of cellsAround(kind, rect)) if (calm(kind.name, planAt(gen, kind.name, ix, iz))) return kind.name;
  }
  if (!forcedMemo.has(gen)) forcedMemo.set(gen, new Map());
  const memo = forcedMemo.get(gen);
  for (const req of world.extras) {
    const key = JSON.stringify(req);
    if (!memo.has(key)) memo.set(key, forcedPlan(gen, req));
    if (calm(req.kind, memo.get(key))) return req.kind;
  }
  return null;
}

/**
 * Query. Whether hostile creatures may not appear at a spot by themselves: a calm structure (calmKindAt), or a hall of a big structure (vast/).
 * @param {{terrain: object, extras: object[]}} world
 * @returns {boolean}
 */
export function calmPlace(world, x, y, z) {
  if (!world.terrain.age && world.terrain.vast.sitesAt(x, z, y, world.extras).length) return true;
  return calmKindAt(world, x, y, z) !== null;
}

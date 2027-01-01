/**
 * Calm places: where hostile creatures never appear by themselves. Built places that are not about fighting are calm: the test facility, villages,
 * towns, cities, farms, camps, shrines, the Library of Ages, the superstore, the Door Hall, theme parks, the quiet scenes, the works and vaults, and the
 * halls of the big structures (vast/). Wild stay the dungeons made for fighting (Vesper Keep, the Old Mine, the Halcyon Lattice), ruins, and the
 * long or huge kinds that cross open country (roads, rail lines, landmarks, the big outdoor wonders, the lantern-shrine paths). Creatures that a structure places itself (spawn points) are not
 * affected: the keep still has its knights. mobs.js `randomSpawn` asks `calmPlace` before it spawns a hostile kind.
 */
import {planAt, cellsAround} from "../structures.js";
import {NATURAL, forcedPlan} from "../structures/kinds.js";
import {rectsOverlap, growRect} from "../structures/kit.js";
import {CS} from "../constants.js";

/** Structure kinds that stay wild (every other structure kind is calm): the fighting dungeons, and open country (roads, rail lines, landmarks, the big outdoor wonders, the lantern-shrine paths). */
export const WILD_KINDS = new Set(["keep", "mine", "lattice", "ruin", "road", "railline", "deepline", "landmark", "landmark_mountain", "wonder", "lshrine", "underworld"]); // underworld: the zone of an Underworld coaster is open country (3000 blocks of it, whose course is designed on demand: asking the plan here, on the page's thread, would design it there)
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
  const surface = gen.surfaceY(x, z);
  const calm = (name, plan) => plan && keepsCalm(name, plan.rect, x, y, z, surface);
  const rect = [x - CALM_MARGIN, z - CALM_MARGIN, x + CALM_MARGIN, z + CALM_MARGIN];
  for (const kind of NATURAL) {
    if (WILD_KINDS.has(kind.name)) continue;
    for (const [ix, iz] of cellsAround(kind, rect)) if (calm(kind.name, planAt(gen, kind.name, ix, iz))) return kind.name;
  }
  for (const req of world.extras) if (calm(req.kind, forcedPlanOf(gen, req))) return req.kind;
  return null;
}

/**
 * Query (cached per generator and request). The plan a forced structure request (a demo's) makes.
 * @param {object} gen @param {object} req - a structure request of the world's `extras`
 */
function forcedPlanOf(gen, req) {
  if (!forcedMemo.has(gen)) forcedMemo.set(gen, new Map());
  const memo = forcedMemo.get(gen), key = JSON.stringify(req);
  if (!memo.has(key)) memo.set(key, forcedPlan(gen, req));
  return memo.get(key);
}

/**
 * Pure function. Whether a structure of kind `name` with plan rectangle `rect` keeps hostiles away from the cell (x, y, z): a calm kind, the cell inside its rectangle grown by
 * CALM_MARGIN, and (unless the kind is deep) not CALM_DEPTH under the ground height `surface`.
 *
 * @example keepsCalm("village", [0, 0, 9, 9], 12, 64, 5, 64) // true (3 blocks beside the rectangle, on the ground)
 * @example keepsCalm("village", [0, 0, 9, 9], 5, 40, 5, 64) // false (24 blocks under it: the caves under a village stay wild)
 * @example keepsCalm("keep", [0, 0, 9, 9], 5, 64, 5, 64) // false (a dungeon stays wild)
 */
export const keepsCalm = (name, rect, x, y, z, surface) => !WILD_KINDS.has(name) && (DEEP_KINDS.has(name) || y >= surface - CALM_DEPTH) && inRect(rect, x, z, CALM_MARGIN);

/**
 * Query (plans are cached on the generator; the first ask of a cold cell takes seconds, so this runs in the planner worker: planner.worker.js, planner.js `calmColumn`). What
 * decides whether a spot of one chunk column is calm, as plain data that can be sent between threads: the rectangles of the calm structures (natural and forced) that reach
 * the column (their rectangle grown by CALM_MARGIN meets it) and the boxes of the big structures (vast/) in it. `calmByColumn` and `inVastBox` read it.
 *
 * @param {object} gen - terrain generator @param {object[]} extras - the world's structure requests @param {number} cx @param {number} cz - chunk column
 * @returns {{calm: Array<[string, number[]]>, vast: Array<[string, number[]]>}} calm: [kindName, [x0, z0, x1, z1]]; vast: [kindName, [x0, z0, x1, z1, yLo, yHi]]
 * @example // calmColumn(gen, [], 0, 0) // {calm: [["village", [-20, -12, 31, 40]]], vast: []} (a village stands over the column)
 */
export function calmColumn(gen, extras, cx, cz) {
  const x0 = cx * CS, z0 = cz * CS, column = [x0, z0, x0 + CS - 1, z0 + CS - 1], look = growRect(column, CALM_MARGIN), calm = [];
  const reaches = plan => plan && rectsOverlap(growRect(plan.rect, CALM_MARGIN), column);
  for (const kind of NATURAL) {
    if (WILD_KINDS.has(kind.name)) continue;
    for (const [ix, iz] of cellsAround(kind, look)) { const plan = planAt(gen, kind.name, ix, iz); if (reaches(plan)) calm.push([kind.name, plan.rect]); }
  }
  for (const req of extras) { const plan = forcedPlanOf(gen, req); if (reaches(plan)) calm.push([req.kind, plan.rect]); }
  return {calm, vast: gen.vast.columnBoxes(cx, cz, extras)};
}

/**
 * Pure function. Whether the cell (x, y, z) lies in a box of a big structure listed by `calmColumn` (the halls of the big structures: wild creatures do not live there).
 * @example inVastBox({calm: [], vast: [["silo", [0, 0, 9, 9, -50, 40]]]}, 3, -10, 4) // true
 * @example inVastBox({calm: [], vast: [["silo", [0, 0, 9, 9, -50, 40]]]}, 3, 60, 4) // false (above the box)
 */
export const inVastBox = (info, x, y, z) => info.vast.some(([, b]) => x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && y >= b[4] && y <= b[5]);

/**
 * Pure function. `calmPlace` from the data of the cell's column (`calmColumn`) and the ground height there: the same answer, without planning.
 * @example calmByColumn({calm: [["village", [0, 0, 9, 9]]], vast: []}, 5, 64, 5, 64) // true
 * @example calmByColumn({calm: [["village", [0, 0, 9, 9]]], vast: []}, 50, 64, 5, 64) // false (beside the village's rectangle)
 */
export const calmByColumn = (info, x, y, z, surface) => inVastBox(info, x, y, z) || info.calm.some(([name, rect]) => keepsCalm(name, rect, x, y, z, surface));

/**
 * Query. Whether hostile creatures may not appear at a spot by themselves: a calm structure (calmKindAt), or a hall of a big structure (vast/).
 * @param {{terrain: object, extras: object[]}} world
 * @returns {boolean}
 */
export function calmPlace(world, x, y, z) {
  if (!world.terrain.age && world.terrain.vast.sitesAt(x, z, y, world.extras).length) return true;
  return calmKindAt(world, x, y, z) !== null;
}

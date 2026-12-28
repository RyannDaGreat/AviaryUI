/**
 * The ground half of the Land of Giants, as a natural structure kind (structures/kinds.js): a levelled meadow with the giants' hall, its yard,
 * the pasture and the garden bed of the beanstalk. The other half, the stalk up to the cloud realm, is a big structure (kind.js) at the same site.
 *
 * Request {kind: "giantland", x, z}: a forced land with the hall's middle at (x, z), on the ground there (the same site shape as a natural one).
 */
import {SEA} from "../constants.js";
import {hash3} from "../noise.js";
import {levelTerrain, discTarget, rotateOffset} from "../structures/kit.js";
import {GIANT_GRID, siteOfCell} from "./site.js";
import {makeOps, frame, drawOps} from "./ops.js";
import {drawHall} from "./hall.js";
import {drawYard} from "./yard.js";
import {daysOfHall, worldPlan, GIANT_RADIUS} from "./people.js";

/** The meadow: flat out to `plateau` blocks from the hall's middle, blended into the land over `blend`; trees and plants are cleared `clearAbove` over it (the hall is 44 high). */
export const MEADOW = {plateau: 68, blend: 16, clearAbove: 48};
/** Half the side of the plan's rectangle: the meadow with its blend, and a little more. */
export const REACH = MEADOW.plateau + MEADOW.blend + 4;
/** Where each giant first stands (local [u, v], the lane in front of the armchairs) and the shepherd (by the pasture's gate). */
const HOMES = {reader: [-8, 21], reader2: [2, 21], shepherd: [30, 8]};

const memo = new Map();

/**
 * Query (memoized per site). The drawing list of a land: the hall, the yard, and the spawn points of its giants (with their day plans) and sheep.
 *
 * @param {{x: number, z: number, L: number, rot: number, seed: number}} site
 * @returns {{list: Array, spawns: Array}}
 */
export function giantlandOps(site) {
  const key = `${site.x},${site.z},${site.L},${site.rot},${site.seed}`;
  if (memo.has(key)) return memo.get(key);
  const ops = makeOps(), f = frame(ops, site.x, site.z, site.rot), turn = (du, dv) => rotateOffset(du, dv, site.rot);
  drawHall(f, site);
  drawYard(ops, f, site);
  const days = daysOfHall();
  for (const [kind, who] of [["giant_reader", "reader"], ["giant_reader", "reader2"], ["giant_shepherd", "shepherd"]]) {
    const [u, v] = HOMES[who];
    f.spawn(kind, u, site.L + 1, v, {plan: worldPlan(days[who], f.at, turn, site.L), radius: GIANT_RADIUS});
  }
  memo.set(key, ops);
  return ops;
}

/**
 * Query. The structure plan of a site: first the meadow is levelled, then the hall and yard are drawn.
 *
 * @param {{x: number, z: number, L: number, rot: number, seed: number}} site
 * @returns {{rect: number[], parts: object[], kind: string}}
 */
export function planGiantland(site) {
  const rect = [site.x - REACH, site.z - REACH, site.x + REACH, site.z + REACH], ops = giantlandOps(site);
  return {
    rect, kind: "giantland",
    parts: [
      {rect, draw: b => levelTerrain(b, discTarget(site.x, site.z, site.L, MEADOW.plateau, MEADOW.blend), MEADOW.clearAbove)},
      {rect, draw: b => drawOps(b, ops)},
    ],
  };
}

/** Query. The natural kind: the land of a grid cell, if it has one. */
const planNatural = (gen, ix, iz) => {
  const site = siteOfCell(gen, ix, iz);
  return site ? planGiantland(site) : null;
};

/**
 * Query. The forced land of a request {x, z}: the hall's middle at (x, z) on the ground there (a quarter turn from the seed).
 *
 * @param {object} gen @param {{x: number, z: number}} req
 */
export function forcedSiteOf(gen, req) {
  return {x: req.x, z: req.z, L: Math.max(SEA + 1, gen.surfaceY(req.x, req.z)), rot: req.rot ?? hash3(gen.seed, req.x, req.z, GIANT_GRID.salt + 2) & 3, seed: hash3(gen.seed, req.x, req.z, GIANT_GRID.salt + 1)};
}

/** The kind entry for structures/kinds.js WORLD, and the planner of a forced request. */
export const GIANTLAND_KIND = {name: "giantland", cell: GIANT_GRID.cell, plan: planNatural};
export const forcedGiantland = (gen, req) => planGiantland(forcedSiteOf(gen, req));

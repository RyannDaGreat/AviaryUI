/**
 * The Old Annex: the part of the Larkspur Deep Annex (testlab/) under y 1, as a vast/ KIND. The annex's plan (testlab/plan.js) holds every
 * block write of all five tiers; the structure writer of the surface band (structures/kit.js) stops at y 1, so the rows from y 0 down (the
 * Deep Lift's shaft and the two tiers of the Old Annex) are drawn here, in the surface column's row 0 and in the deep slabs. Natural sites are
 * the testlab natural kind's plans; a demo's request {kind: "testlab", x, z} places one too. Palette: the annex's own (testlab/blockdefs.js).
 */
import {ID} from "../../blocks.js";
import {planAt} from "../../structures.js";
import {forcedPlan} from "../../structures/kinds.js";
import {CELL, KIND, TIER_Y, PIT_DEPTH} from "../../testlab/constants.js";

/** The highest row drawn here: the surface writer draws from y 1 up (structures/kit.js Y_MIN). */
const TOP_ROW = 0;
/** The lowest row the plan writes: the last tier's hull under its pits. */
const BOTTOM_ROW = Math.min(...TIER_Y) - PIT_DEPTH - 2;

/**
 * Pure function. The site of an annex plan (null for none): its origin, its plan and the box of its rows under y 1.
 *
 * @param {object|null} plan - testlab/plan.js planLab result
 * @returns {object|null}
 * @example siteOfPlan(null) // null
 * @example siteOfPlan({rect: [0, 0, 10, 10], lab: {ox: 5, oz: 5}}).box // [0, 0, 10, 10, -241, 0]
 */
export function siteOfPlan(plan) {
  if (!plan) return null;
  const [x0, z0, x1, z1] = plan.rect;
  return {kind: "annex", x: plan.lab.ox, z: plan.lab.oz, plan, box: [x0, z0, x1, z1, BOTTOM_ROW, TOP_ROW]};
}

/**
 * Command. Draws the plan's block writes that reach rows y <= TOP_ROW into the writer (clipped to it).
 *
 * @param {object} site @param {object} w - kit.js columnWriter
 */
export function drawDeepRows(site, w) {
  for (const o of site.plan.lab.ops) {
    if (o.y0 > TOP_ROW || !w.hits([o.x0, o.z0, o.x1, o.z1]) || !w.rows(o.y0, Math.min(o.y1, TOP_ROW))) continue;
    if (o.mb) { w.mb(o.mb.key, o.x0, o.y0, o.z0, o.mb.facing, o.mb.opts); continue; }
    w.fill(o.x0, o.y0, o.z0, o.x1, Math.min(o.y1, TOP_ROW), o.z1, o.key === "air" ? 0 : ID[o.key], o.only);
  }
}

export const ANNEX = {
  name: "annex", cell: CELL, salt: 23130,
  pick: (seed, ix, iz, rnd, gen) => siteOfPlan(planAt(gen, KIND, ix, iz)),
  forcedKind: KIND,
  forced: (gen, req) => siteOfPlan(forcedPlan(gen, req)),
  draw: drawDeepRows,
};

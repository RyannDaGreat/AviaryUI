/**
 * The deep rows of the Sky to Hell and Back coaster (coasters/hell.js), as a vast/ KIND. The coaster's plan (coasters/plan.js) holds every block write of the whole course; the structure writer of the surface
 * band (structures/kit.js) stops at y 1, so the rows from y 0 down (the bore of the plunge, the Glow Grotto, the Emberdeep forge hall and its Return Gate, the posts of the lava cavern, the launch shaft)
 * are drawn here, in the surface column's row 0 and in the deep slabs, by the same functions (coasters/hell_draw.js). Natural sites are the planner's hell plans (a cell's greatcoaster plan of style hell);
 * a demo's request {kind: "greatcoaster", style: "hell", x, z} places one too.
 */
import {MIN_Y} from "../../constants.js";
import {planAt} from "../../structures.js";
import {forcedPlan} from "../../structures/kinds.js";
import {GRID, UNDERWORLD, underworldZoneAt} from "../../coasters/plan.js";
import {sceneOf, DEEP_TOP} from "../../coasters/hell_draw.js";

/**
 * Pure function. The site of a hell plan (null for any other plan or none): its plan and the box of its rows under y 1.
 *
 * @param {object|null} plan - a greatcoaster plan @returns {object|null}
 * @example siteOfPlan(null) // null
 * @example siteOfPlan({coaster: {style: "ridge"}}) // null
 * @example siteOfPlan({coaster: {style: "hell"}, hell: {}, centre: [3, 4], rect: [0, 0, 10, 10]}).box // [0, 0, 10, 10, -1024, 0]
 */
export function siteOfPlan(plan) {
  if (plan?.coaster?.style !== "hell") return null;
  const [x0, z0, x1, z1] = plan.rect;
  return {kind: "hellcoaster", x: plan.centre[0], z: plan.centre[1], plan, box: [x0, z0, x1, z1, MIN_Y, DEEP_TOP]};
}

/**
 * Pure function. A writer that draws only rows up to DEEP_TOP and answers `groundAt` from the terrain: what hell_draw.js's functions ask of a column builder that the vast writer (kit.js columnWriter) lacks.
 *
 * @param {object} w - kit.js columnWriter @param {(x: number, z: number) => number} ground @returns {object}
 */
export function deepWriter(w, ground) {
  const set = (x, y, z, id) => { if (y <= DEEP_TOP) w.set(x, y, z, id); };
  const fill = (xa, ya, za, xb, yb, zb, id, only) => { if (Math.min(ya, yb) <= DEEP_TOP) w.fill(xa, Math.min(ya, yb), za, xb, Math.min(Math.max(ya, yb), DEEP_TOP), zb, id, only); }; // corners come in any order: a box wholly above the band is not drawn (clamping one end alone would flip it)
  return {...w, set, fill, groundAt: ground};
}

/** Command. Draws the rows of the plan's course that are at y <= DEEP_TOP into the writer: every segment whose box touches it. */
export function drawHellRows(site, w, gen) {
  const scene = sceneOf(site.plan);
  if (!scene) throw new Error("hell: a site without its scene (the plan was made without the planner of this page)");
  const b = deepWriter(w, (x, z) => Math.max(gen.surfaceY(x, z), gen.islandAt(x, z)?.top ?? -Infinity));
  site.plan.parts.forEach((part, k) => { if (w.hits(part.rect)) scene.drawSegment(b, k); });
}

export const HELL = {
  name: "hellcoaster", cell: GRID.cell, salt: 8331,
  pick: (seed, ix, iz, rnd, gen) => siteOfPlan(planAt(gen, "greatcoaster", ix, iz)),
  forcedKind: "greatcoaster",
  forced: (gen, req) => req.style === "hell" ? siteOfPlan(forcedPlan(gen, req)) : null,
  draw: drawHellRows,
};

/** The Spiral Hell Coaster of the Underworld grid (coasters/plan.js UNDERWORLD, a world of ERA_UNDERWORLD): its plan lies wholly in its zone (a pure function of the seed), so a column that misses the zone never designs it. */
export const HELL_UNDERWORLD = {...HELL, name: "underworldcoaster", cell: UNDERWORLD.cell, salt: 8332, zone: (gen, ix, iz) => underworldZoneAt(gen, ix, iz)?.rect, pick: (seed, ix, iz, rnd, gen) => siteOfPlan(planAt(gen, "underworld", ix, iz)), forced: () => null, forcedKind: undefined};

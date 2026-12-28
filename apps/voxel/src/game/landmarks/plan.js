/**
 * The natural structure kinds "landmark" (one plan per landmark cell) and "landmark_mountain" (one per mountain cell; the real-size
 * mountain has a grid of its own, see sites.js). The plan of a site is the list of drawing parts that its kind module returns, plus a
 * point of interest record for the map; either way the plan's kind is "landmark". The terrain itself is shaped in the profile, not here.
 */
import {siteOfCell, mountainOfCell, KINDS, LM_CELL, MOUNTAIN_CELL} from "./sites.js";

/** Kind builders: (gen, site) -> {parts, notes?}. Filled in by each kind module. */
export const PLANNERS = {};
/** Kind views: (gen, site) -> a standing place that shows the landmark, {x, y, z, yaw, pitch, exact: true}. Filled in by each kind module. */
export const VIEWS = {};

/** Query. The standing place that shows a site (the Places menu and the /landmark command arrive there). */
export const landmarkView = (gen, site) => VIEWS[site.kind](gen, site);

/** Query. The plan of a landmark cell for the structure list in structures/kinds.js, or null. */
export const planLandmark = (gen, ix, iz) => planSite(gen, siteOfCell(gen.seed, ix, iz));

/** Query. The plan of one site (or null for no site). */
function planSite(gen, site) {
  if (!site || !PLANNERS[site.kind]) return null;
  const made = PLANNERS[site.kind](gen, site);
  const r = site.radius + 24;
  return {kind: "landmark", type: site.kind, name: site.name, site, rect: [site.x - r, site.z - r, site.x + r, site.z + r], centre: [site.x, site.z], notes: made.notes ?? new Map(), parts: made.parts};
}

export const LANDMARK_KIND = {name: "landmark", cell: LM_CELL, plan: (gen, ix, iz) => planLandmark(gen, ix, iz)};
/** The real-size mountains, on their own grid. */
export const MOUNTAIN_LANDMARK_KIND = {name: "landmark_mountain", cell: MOUNTAIN_CELL, plan: (gen, ix, iz) => planSite(gen, mountainOfCell(gen.seed, ix, iz))};
export {KINDS};

/**
 * The field stair and its mall as a big-structure KIND (vast/index.js has the contract): one site per CELL x CELL blocks where the ground
 * allows (flat dry field at the stair head, dry land over the mall), drawn by draw.js in the surface columns and deep slabs it touches.
 * A structure request {kind: "fieldstair", x, z} (a demo) puts the stair head at (x, z) when the ground there allows it.
 */
import {CELL, pickSite, siteAt, M} from "./plan.js";
import {drawMall} from "./draw.js";

/** Most blocks a structure request's stair head may move to find flat ground (search square), and its step. */
const NUDGE = 48, NUDGE_STEP = 8;

/**
 * Query (reads the terrain). The site a structure request places: the stair head at the request's (x, z), or the nearest flat spot within NUDGE.
 */
function forced(gen, req) {
  for (let r = 0; r <= NUDGE; r += NUDGE_STEP) for (let dz = -r; dz <= r; dz += NUDGE_STEP) for (let dx = -r; dx <= r; dx += NUDGE_STEP) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
    const s = siteAt(gen, gen.seed | 0, req.x + dx, req.z + dz);
    if (s) return s;
  }
  return null;
}

/** Query. The highest y the site needs in the surface band of a column: the rails round the stair head. */
const top = (site, x0, z0) => (x0 <= site.hx + 2 && x0 + 15 >= site.hx - 2 && z0 <= site.hz + 4 && z0 + 15 >= site.zS ? site.yg + 2 : 0);

export const FIELD_STAIR = {name: "fieldstair", cell: CELL, salt: 51130, pick: pickSite, draw: drawMall, top, forcedKind: "fieldstair", forced};

export {M};

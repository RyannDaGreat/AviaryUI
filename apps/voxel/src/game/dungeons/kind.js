/**
 * The dungeons as a big-structure KIND (vast/index.js has the contract): at most one site per CELL x CELL blocks, drawn by draw.js in the
 * surface columns and deep slabs it touches. A structure request {kind: "dungeon", x, z, dungeon: kindId} (a demo) puts a dungeon's entrance
 * at the nearest place within NUDGE that can hold it.
 */
import {CELL, KIND_NAME} from "./constants.js";
import {pickSite, siteAt, clearOfStructures} from "./plan.js";
import {kindById} from "./kinds.js";
import {drawDungeon} from "./draw.js";
import {siteTop} from "./surface.js";

/** Salt of the site grid (vast/index.js hashes it with the seed and the cell). */
const SALT = 70411;
/** How far (blocks) a structure request's entrance may move to find ground that holds it, and the search step. */
const NUDGE = 96, NUDGE_STEP = 16;

/**
 * Query (reads the terrain). The site a structure request places: the request's kind with its entrance at (x, z) or the nearest spot within NUDGE.
 */
function forced(gen, req) {
  const want = req.dungeon ? kindById(req.dungeon) : null;
  for (let r = 0; r <= NUDGE; r += NUDGE_STEP) for (let dz = -r; dz <= r; dz += NUDGE_STEP) for (let dx = -r; dx <= r; dx += NUDGE_STEP) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
    const s = siteAt(gen, gen.seed | 0, req.x + dx, req.z + dz, want);
    if (s && clearOfStructures(gen, s)) return s; // a request moves off a town rather than vanish (slow, but only once per world with a request)
  }
  return null;
}

/** Command. Draws a site's part in a column or slab, when its shrine is clear of the surface structures (else the cell holds no dungeon). */
const draw = (site, w, gen) => { if (clearOfStructures(gen, site)) drawDungeon(site, w, gen); };

export const DUNGEON = {name: KIND_NAME, cell: CELL, salt: SALT, pick: pickSite, draw, top: siteTop, forcedKind: KIND_NAME, forced};

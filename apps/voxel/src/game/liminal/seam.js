/**
 * Seams: scraps of the Yellow Rooms lying in the home world's fields, a big-structure KIND (vast/index.js has the contract). A piece of
 * yellow wall stands alone in the grass with a strip of damp carpet and a bit of ceiling in front of it, one light humming under it. The
 * middle of the wall is a seam (lim_seam): walk into it and you slip through into the Yellow Rooms (liminal/overworld.js does the slipping).
 *
 * Rare: at most one per CELL x CELL blocks, on flat dry ground in open grass country (the field stair's biomes, mall/plan.js FIELD_BIOMES).
 * A structure request {kind: "seam", x, z} places one at (x, z).
 */
import {ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {FIELD_BIOMES} from "./mall/plan.js";

/** The site grid (a multiple of 16) and tries per cell. */
const CELL = 1024, TRIES = 20;
/** The scrap: half its width, wall height, depth of the carpet and ceiling in front of the wall (blocks, toward +z). */
const HALF = 2, HIGH = 4, FRONT = 3;
/** Flatness: most height difference over the scrap's footprint, and the margin over the sea. */
const FLAT_RISE = 1, DRY = 2;

/** Query (reads the terrain). The site at (x, z) when the ground there is flat, dry, open grass country, else null. */
function siteAt(gen, x, z) {
  if (!FIELD_BIOMES.includes(gen.profile(x, z).biome)) return null;
  let lo = Infinity, hi = -Infinity;
  for (let dz = 0; dz <= FRONT; dz++) for (let dx = -HALF; dx <= HALF; dx++) {
    const p = gen.profile(x + dx, z + dz);
    if (p.h < SEA + DRY || p.canF > 0 || p.lm) return null;
    const y = gen.surfaceY(x + dx, z + dz); lo = Math.min(lo, y); hi = Math.max(hi, y);
  }
  if (hi - lo > FLAT_RISE) return null;
  return {x, z, yg: hi, box: [x - HALF - 1, z - 1, x + HALF + 1, z + FRONT + 1, lo - 1, hi + HIGH + 2]};
}

/** Query (reads the terrain). The site of a cell. */
function pick(seed, ix, iz, rnd, gen) {
  for (let t = 0; t < TRIES; t++) {
    const s = siteAt(gen, ix * CELL + CELL / 4 + Math.floor(rnd() * CELL / 2), iz * CELL + CELL / 4 + Math.floor(rnd() * CELL / 2));
    if (s) return s;
  }
  return null;
}

/**
 * Command. Draws the scrap in the writer.
 *
 * @param {object} s - site {x, z, yg}
 * @param {object} w - vast/kit.js columnWriter
 */
function draw(s, w) {
  const {x, z, yg} = s;
  w.fill(x - HALF, yg + 1, z, x + HALF, yg + HIGH, z, ID.lim_wallpaper);
  w.set(x - HALF, yg + 1, z, ID.lim_wallpaper_damp); w.set(x + HALF - 1, yg + 1, z, ID.lim_outlet_s);
  w.fill(x, yg + 1, z, x, yg + 2, z, ID.lim_seam);
  w.fill(x - HALF, yg - 1, z, x + HALF, yg, z + FRONT, ID.concrete); // a footing, so the scrap never floats over a dip
  w.fill(x - HALF, yg, z + 1, x + HALF, yg, z + FRONT, ID.lim_carpet_damp);
  w.fill(x - HALF, yg + 1, z + 1, x + HALF, yg + HIGH - 1, z + FRONT, 0);
  w.fill(x - HALF, yg + HIGH, z + 1, x + HALF, yg + HIGH, z + 1, ID.lim_ceiling);
  w.set(x, yg + HIGH, z + 1, ID.lim_fluoro_dim);
}

/** Pure function. Where to stand to see a seam: in front of it, looking at the wall (north). */
export const seamSpot = s => ({x: s.x + 0.5, y: s.yg + 1, z: s.z + FRONT + 3.5, yaw: 0, pitch: 0, exact: true});

/** Pure function. The step back out of a seam: where a player coming home from the Yellow Rooms reappears, facing away from the wall. */
export const seamReturn = s => ({x: s.x + 0.5, y: s.yg + 1, z: s.z + FRONT + 1.5, yaw: Math.PI});

export const SEAM = {name: "seam", cell: CELL, salt: 51140, pick, draw, forcedKind: "seam", forced: (gen, req) => siteAt(gen, req.x, req.z)};

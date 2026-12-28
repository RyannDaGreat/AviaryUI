/**
 * The starship Hesper: a survey ship hanging high over the land, with a beam station on the ground under her saucer. The contract is in
 * vast/index.js; the ship itself is one shared model (model.js) copied into the columns under it, so a column costs a few array reads.
 *
 * PALETTE (PALETTE DISCIPLINE; nothing else is placed on the ship or at its station):
 *   hull        tile_white (light tops and upper deck), hull_plate (slate belly), hull_panel (blue grey rim band), hull_dark (graphite trim, keel, station foundation)
 *   inside      tile_white walls, terrazzo floors in living rooms, hull_floor grating in working rooms and corridors, hull_panel ceilings
 *   glass       glass windows, pane_clear rails in engineering
 *   furniture   white and grey pieces (desks with screens, tables, counters, shelves, beds, sofas, armchair), teal seats and blankets
 *   accent      cyan light, the one bright thing: hull_lit strips, hull_console screens, core_glow (drive core, nacelle intakes), beam pads
 */
import {SEA} from "../../constants.js";
import {BIOME} from "../../biomes.js";
import {shipModel} from "./model.js";
import {drawStation, stationTop, stationRect} from "./station.js";
import {U, V0, V1, NH, NU, SAUCER} from "./layout.js";
import {cellIndex} from "./shapes.js";

/** Height of the ship's lowest cell (its keel): high enough that the land is a map below, low enough to see her from the station (far view 512 reaches her). */
export const KEEL_Y = 300;
/** The land under the ship must stay this far under the keel (a mountain under her would break the view and the beam ride). */
const LAND_CLEARANCE = 120;
/** Sites tried per cell before the cell is left empty. */
const TRIES = 24;
/** The station's ground: at least this far over the sea, and at most this much rise across its footprint (cells). */
const DRY_MARGIN = 3, MAX_RISE = 4;
/** The land under the ship is sampled every LAND_STEP cells (a column's width: terrain.js decides snow per column). */
const LAND_STEP = 16;
/** Biomes and region biomes that terrain.js covers with snow (terrain.js SNOWY_BIOMES and snowyColumn). */
const SNOWY = new Set([BIOME.FROST, BIOME.PEAKS, BIOME.TAIGA, BIOME.NEEDLE]), SNOWY_REGIONS = new Set([BIOME.FROST, BIOME.TAIGA]);
/** Half width of the station footprint sampled for ground (its walls and a cell round them). */
const FOOT = 6;

/**
 * Query (reads the terrain). Whether the ground at (x, z) can carry the station: dry, no canyon, no landmark, no floating island.
 */
function stationGround(gen, x, z) {
  const p = gen.profile(x, z);
  return p.h >= SEA + DRY_MARGIN && p.canF === 0 && !p.lm && !p.isl;
}

/**
 * Query (reads the terrain). The station of a ship whose origin is (ox, oz), or null when the ground under the saucer will not do.
 *
 * @returns {{x: number, z: number, y: number, base: number}|null} y: the station floor (the highest ground of its footprint), base: the lowest
 */
function stationAt(gen, ox, oz) {
  const x = ox, z = oz + SAUCER.cv, spots = [[0, 0], [-FOOT, -FOOT], [FOOT, -FOOT], [-FOOT, FOOT], [FOOT, FOOT], [0, FOOT + 4]];
  if (!spots.every(([dx, dz]) => stationGround(gen, x + dx, z + dz))) return null;
  const ys = spots.map(([dx, dz]) => gen.surfaceY(x + dx, z + dz)), y = Math.max(...ys), base = Math.min(...ys);
  return y - base > MAX_RISE ? null : {x, z, y, base: base - 1};
}

/**
 * Query (reads the terrain). Whether the land under the whole ship stays well under the keel and free of snow. Snow matters because
 * terrain.js lays snow and icicles on whatever is highest in a snowy column after the big structures are drawn: it would bury the crest
 * and the running lights on her back.
 */
function skyClear(gen, ox, oz) {
  for (let v = V0; v <= V1; v += LAND_STEP) for (let u = -U; u <= U; u += LAND_STEP) {
    const p = gen.profile(ox + u, oz + v);
    if (p.h > KEEL_Y - LAND_CLEARANCE || SNOWY.has(p.biome) || SNOWY_REGIONS.has(p.reg.biome)) return false;
  }
  return true;
}

/**
 * Query (memo-free: vast/index.js keeps the answer). The site of a cell: a ship over dry land with its station under the saucer, or null.
 *
 * @param {number} seed @param {number} ix @param {number} iz @param {Function} rnd - random numbers for this cell @param {object} gen - terrain queries
 * @returns {object|null} {x, z, keel, station, box}
 */
function pick(seed, ix, iz, rnd, gen) {
  const cell = SHIP.cell, spanU = cell - 2 * U - 1, spanV = cell - (V1 - V0) - 1;
  for (let k = 0; k < TRIES; k++) {
    const ox = ix * cell + U + Math.floor(rnd() * spanU), oz = iz * cell - V0 + Math.floor(rnd() * spanV);
    const station = stationAt(gen, ox, oz);
    if (!station || !skyClear(gen, ox, oz)) continue;
    return {x: ox, z: oz, keel: KEEL_Y, station, box: [ox - U, oz + V0, ox + U, oz + V1, station.base, KEEL_Y + NH - 1]};
  }
  return null;
}

/**
 * Pure function (reads the shared model). The highest y the ship uses over a world rectangle, or 0 when she is not over it.
 *
 * @param {object} site @param {number[]} rect - [x0, z0, x1, z1] inclusive
 */
function shipTopOver(site, [x0, z0, x1, z1]) {
  const {span} = shipModel();
  let top = 0;
  for (let z = Math.max(z0, site.z + V0); z <= Math.min(z1, site.z + V1); z++) for (let x = Math.max(x0, site.x - U); x <= Math.min(x1, site.x + U); x++) {
    const hi = span[((z - site.z - V0) * NU + x - site.x + U) * 2 + 1];
    if (hi >= 0) top = Math.max(top, site.keel + hi);
  }
  return top;
}

/**
 * Query (reads the shared model). The highest y the site needs in the surface band of the column at (x0, z0), or 0.
 */
function top(site, x0, z0) {
  const rect = [x0, z0, x0 + 15, z0 + 15], [sx0, sz0, sx1, sz1] = stationRect(site.station);
  const station = rect[0] <= sx1 && rect[2] >= sx0 && rect[1] <= sz1 && rect[3] >= sz0 ? stationTop(site.station) : 0;
  return Math.max(station, shipTopOver(site, rect));
}

/**
 * Command. Draws the parts of the site in a column writer: the station on the ground, the ship's cells copied from the model.
 *
 * @param {object} site @param {object} w - vast/kit.js columnWriter
 */
function draw(site, w) {
  if (w.hits(stationRect(site.station))) drawStation(site.station, w);
  if (!w.rows(site.keel, site.keel + NH - 1)) return;
  const {cells, span} = shipModel(), {x: ox, z: oz, keel} = site;
  for (let z = Math.max(w.z0, oz + V0); z <= Math.min(w.z1, oz + V1); z++) for (let x = Math.max(w.x0, ox - U); x <= Math.min(w.x1, ox + U); x++) {
    const u = x - ox, v = z - oz, k = ((v - V0) * NU + u + U) * 2, lo = span[k], hi = span[k + 1];
    if (lo < 0) continue;
    for (let h = lo; h <= hi; h++) { const id = cells[cellIndex(u, h, v)]; if (id) w.set(x, keel + h, z, id); }
  }
}

export const SHIP = {name: "ship", cell: 4096, salt: 23120, pick, draw, top};

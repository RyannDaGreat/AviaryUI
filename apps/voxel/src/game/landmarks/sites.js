/**
 * Landmark sites: where the five great places stand in a world. One grid of big cells; a cell holds at most one landmark, placed
 * from the seed alone (no terrain is read), so the lookup is cheap enough for the terrain profile to ask on every column.
 *
 * Kinds: mountain (a giant mountain with a trail to the summit), canyon (strata, mesas, a river), harbour (a rainy hill city on a bay),
 * house (a tall family house on a sea cliff) and occupied (a dark city quarter with canals and a ghost mining town).
 *
 * Every footprint lies inside its own cell, so a plan never leaks into a neighbour's cell (the structure system needs that).
 *
 * The mountain is real size in the tall world (params.js: its footprint is tens of thousands of blocks wide), so it has a grid of its
 * own (MOUNTAIN_CELL). The landmark grid rolls its kinds exactly as in 2.1 (so every canyon, harbour, house and quarter stays where it
 * was); a roll of "mountain" there now leaves the cell empty, and a site whose footprint would touch a mountain is dropped.
 */
import {hash3, rng} from "../noise.js";
import {touchesFixedSiteIn} from "../universe/fixedboxes.js";
import {placeName} from "../regions.js";
import {MOUNTAIN_RADIUS} from "./params.js";

/** Side of a landmark cell in blocks: one landmark per 1800 x 1800 at most (about 6 minutes on foot between neighbours). */
export const LM_CELL = 1800;
/** Share of cells that hold a landmark. Rare on purpose: about 2 within 2400 blocks of the origin. */
const LM_CHANCE = 0.36;
const SALT = 8800;
/** Extra blocks kept between a footprint and its cell edge. */
const CELL_PAD = 20;
/** The mountain cell is this much wider than the mountain's footprint, so the mountain stands somewhere different in each cell. */
const MOUNTAIN_ROOM = 1.25;
/** Mountain cells are a whole number of these blocks wide (a round size for the cell). */
const MOUNTAIN_CELL_STEP = 1000;
/** Side of a mountain cell in blocks: at most one real-size mountain per cell. */
export const MOUNTAIN_CELL = Math.ceil(2 * (MOUNTAIN_RADIUS + CELL_PAD) * MOUNTAIN_ROOM / MOUNTAIN_CELL_STEP) * MOUNTAIN_CELL_STEP;
/** Share of mountain cells that hold a mountain. */
const MOUNTAIN_CHANCE = 0.5;
const MOUNTAIN_SALT = 8848;

/**
 * Landmark kinds: weight among kinds, and footprint radius in blocks (the terrain changes inside it; towns and finds keep out).
 * The mountain radius comes from the world height (params.js), so a taller world gives a wider mountain.
 */
export const KINDS = {
  mountain: {weight: 1, radius: MOUNTAIN_RADIUS, title: "Peak"},
  canyon: {weight: 1, radius: 420, title: "Canyon"},
  harbour: {weight: 1, radius: 230, title: "Harbour"},
  house: {weight: 1, radius: 120, title: "House"},
  occupied: {weight: 1, radius: 400, title: "Quarter"},
};
export const KIND_LIST = Object.keys(KINDS);
// A footprint must fit inside its own cell (the structure system needs it); the mountain has its own grid.
for (const k of KIND_LIST) if (k !== "mountain" && 2 * (KINDS[k].radius + CELL_PAD) >= LM_CELL) throw new Error(`landmarks: ${k} footprint ${KINDS[k].radius} does not fit in a cell of ${LM_CELL}; raise LM_CELL`);
const TOTAL_WEIGHT = KIND_LIST.reduce((s, k) => s + KINDS[k].weight, 0);

/** Memo per seed: cell key -> site or null (one for each grid). */
const memo = new Map(), mountainMemo = new Map();

/** Query (memoised). The cell map of a seed in a memo. */
const cellsOf = (store, seed) => { let cells = store.get(seed); if (!cells) store.set(seed, cells = new Map()); return cells; };

/**
 * Pure function. The real-size mountain of one mountain cell (or null), a function of the seed and the cell only.
 *
 * @param {number} seed @param {number} ix @param {number} iz - mountain cell
 * @returns {{kind: "mountain", x: number, z: number, radius: number, rot: number, id: number, name: string, ix: number, iz: number, grid: "mountain"}|null}
 * @example mountainOfCell(3, 1, 1) === mountainOfCell(3, 1, 1) // true (memoised)
 */
export function mountainOfCell(seed, ix, iz) {
  const cells = cellsOf(mountainMemo, seed), key = ix * 100003 + iz;
  if (cells.has(key)) return cells.get(key);
  const r = rng(hash3(seed, ix, iz, MOUNTAIN_SALT));
  let site = null;
  if (r() < MOUNTAIN_CHANCE) {
    const radius = MOUNTAIN_RADIUS, span = MOUNTAIN_CELL - 2 * (radius + CELL_PAD);
    const x = Math.round(ix * MOUNTAIN_CELL + radius + CELL_PAD + r() * span), z = Math.round(iz * MOUNTAIN_CELL + radius + CELL_PAD + r() * span);
    const id = hash3(seed, x, z, MOUNTAIN_SALT + 1), rot = Math.floor(r() * 4);
    site = {kind: "mountain", x, z, radius, rot, id, ix, iz, grid: "mountain", name: `${placeName(id)} ${KINDS.mountain.title}`};
  }
  cells.set(key, site);
  return site;
}

/**
 * Pure function. The mountain whose footprint (grown by `margin`) holds (x, z), or null. A footprint lies inside its own cell.
 * @example mountainAt(3, 0, 0, 0) === mountainAt(3, 0, 0, 0) // true
 */
export function mountainAt(seed, x, z, margin = 0) {
  const site = mountainOfCell(seed, Math.floor(x / MOUNTAIN_CELL), Math.floor(z / MOUNTAIN_CELL));
  if (!site) return null;
  const dx = x - site.x, dz = z - site.z, r = site.radius + margin;
  return dx * dx + dz * dz <= r * r ? site : null;
}

/** Pure function. Whether a footprint (centre, radius) touches a mountain footprint: the mountain cells under its box are checked. */
function touchesMountain(seed, x, z, radius) {
  for (const [cx, cz] of [[x - radius, z - radius], [x + radius, z - radius], [x - radius, z + radius], [x + radius, z + radius]]) {
    const m = mountainOfCell(seed, Math.floor(cx / MOUNTAIN_CELL), Math.floor(cz / MOUNTAIN_CELL));
    if (m && Math.hypot(m.x - x, m.z - z) <= m.radius + radius + CELL_PAD) return true;
  }
  return false;
}

/** Pure function. Whether a footprint (centre, radius) touches a fixed site of the universe seed (a carrier berth, a village): a landmark there would stand on it. */
const touchesFixedSites = (seed, x, z, radius) => touchesFixedSiteIn(seed, [x - radius, z - radius, x + radius, z + radius]);

/**
 * Pure function. The landmark of one cell (or null), a function of the seed and the cell only.
 *
 * @param {number} seed - integer seed of the world
 * @param {number} ix @param {number} iz - cell
 * @returns {{kind: string, x: number, z: number, radius: number, rot: number, id: number, name: string, ix: number, iz: number}|null}
 *   rot is a quarter turn count (0..3) of the site's local frame; id a uint32 for variation
 *
 * @example siteOfCell(1, 0, 0) === siteOfCell(1, 0, 0) // true (memoised)
 * @example siteOfCell(5, 2, 3)?.kind !== "mountain" // true (mountains live on their own grid)
 */
export function siteOfCell(seed, ix, iz) {
  const cells = cellsOf(memo, seed), key = ix * 100003 + iz;
  if (cells.has(key)) return cells.get(key);
  const r = rng(hash3(seed, ix, iz, SALT));
  let site = null;
  if (r() < LM_CHANCE) {
    let t = r() * TOTAL_WEIGHT, kind = KIND_LIST[KIND_LIST.length - 1];
    for (const k of KIND_LIST) { t -= KINDS[k].weight; if (t < 0) { kind = k; break; } }
    const radius = KINDS[kind].radius, span = LM_CELL - 2 * (radius + CELL_PAD);
    const x = Math.round(ix * LM_CELL + radius + CELL_PAD + r() * span), z = Math.round(iz * LM_CELL + radius + CELL_PAD + r() * span);
    const id = hash3(seed, x, z, SALT + 1), rot = Math.floor(r() * 4);
    site = kind === "mountain" || touchesMountain(seed, x, z, radius) || touchesFixedSites(seed, x, z, radius) ? null : {kind, x, z, radius, rot, id, ix, iz, name: `${placeName(id)} ${KINDS[kind].title}`};
  }
  cells.set(key, site);
  return site;
}

/**
 * Pure function. The landmark whose footprint holds (x, z), or null. `margin` widens the footprint (for keep-out checks).
 *
 * @example siteAt(1, 0.5, 0.5) // null near the origin: sites keep clear of the cell corners
 */
export function siteAt(seed, x, z, margin = 0) {
  const mountain = mountainAt(seed, x, z, margin);
  if (mountain) return mountain;
  const site = siteOfCell(seed, Math.floor(x / LM_CELL), Math.floor(z / LM_CELL));
  if (!site) return null;
  const dx = x - site.x, dz = z - site.z, r = site.radius + margin;
  return dx * dx + dz * dz <= r * r ? site : null;
}

/**
 * Pure function. Landmarks of a kind (or any kind) in order of distance from a point, searching `rings` cells around it.
 *
 * @param {number} seed
 * @param {number} x @param {number} z
 * @param {string|null} [kind]
 * @param {number} [rings] - how many cells to search in every direction
 * @returns {Array<{site: object, dist: number}>}
 */
export function nearestSites(seed, x, z, kind = null, rings = 4) {
  const out = [];
  for (const grid of [LANDMARK_GRID, MOUNTAIN_GRID]) {
    if (kind && (kind === "mountain") !== (grid === MOUNTAIN_GRID)) continue;
    const cx = Math.floor(x / grid.cell), cz = Math.floor(z / grid.cell), n = grid === MOUNTAIN_GRID ? 1 : rings; // one ring of mountain cells already reaches past a mountain's width
    for (let dz = -n; dz <= n; dz++) for (let dx = -n; dx <= n; dx++) {
      const s = grid.siteOfCell(seed, cx + dx, cz + dz);
      if (s && (!kind || s.kind === kind)) out.push({site: s, dist: Math.hypot(s.x - x, s.z - z)});
    }
  }
  return out.sort((a, b) => a.dist - b.dist);
}

/** The two site grids: cell size and the site of a cell. */
const LANDMARK_GRID = {cell: LM_CELL, siteOfCell}, MOUNTAIN_GRID = {cell: MOUNTAIN_CELL, siteOfCell: mountainOfCell};

/**
 * Pure function. The grid a landmark kind lives on (for searches cell by cell, like the Places menu's).
 * @example gridOf("mountain").cell === MOUNTAIN_CELL // true
 * @example gridOf("canyon").cell // 1800
 */
export const gridOf = kind => kind === "mountain" ? MOUNTAIN_GRID : LANDMARK_GRID;

/**
 * Pure function. A world point from local site coordinates: (u, w) turned by the site's rot quarter turns around its middle.
 * Local +u is "inland/forward", +w is "right"; with rot 0 u runs along +z... see `toLocal` for the inverse.
 *
 * @example toWorld({x: 100, z: 200, rot: 0}, 5, 3) // [103, 205]
 * @example toWorld({x: 100, z: 200, rot: 1}, 5, 3) // [95, 203]
 */
export function toWorld(site, u, w) {
  switch (site.rot & 3) {
    case 0: return [site.x + w, site.z + u];
    case 1: return [site.x - u, site.z + w];
    case 2: return [site.x - w, site.z - u];
    default: return [site.x + u, site.z - w];
  }
}

/**
 * Pure function. Local site coordinates [u, w] of a world point (inverse of `toWorld`).
 *
 * @example toLocal({x: 100, z: 200, rot: 1}, 95, 203) // [5, 3]
 */
export function toLocal(site, x, z) {
  const dx = x - site.x, dz = z - site.z;
  switch (site.rot & 3) {
    case 0: return [dz, dx];
    case 1: return [-dx, dz];
    case 2: return [-dz, -dx];
    default: return [dx, -dz];
  }
}

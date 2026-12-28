/**
 * Where dungeons stand (agents/plans/dungeons.md section 7): at most one per CELL x CELL blocks, outside the Old Lands, under ground that suits
 * a kind (its biomes, its least height), away from the other big structures and the surface towns. A site carries its whole layout
 * (layout.js), so the generator and the trap works read the same rooms.
 */
import {SEA} from "../constants.js";
import {plansOverlapping} from "../structures.js";
import {KINDS as VAST} from "../vast/index.js";
import {cellsOver} from "../vast/kit.js";
import {KINDS, kindById} from "./kinds.js";
import {hashInts} from "./geometry.js";
import {CELL, CHANCE, TRIES, OLD_LANDS, CELL_MARGIN, GRID, LEVEL_CELLS, FIRST_DEPTH, LEVEL_STRIDE, PIT_DEPTH, KIND_NAME} from "./constants.js";
import {layoutSite} from "./layout.js";
import {kindIsBuilt} from "./rooms/index.js";

/** Half the width of a site: the level grid plus the exit ring one cell outside it. */
export const HALF = (LEVEL_CELLS * GRID) / 2 + GRID;
/** Height of the entrance shrine over its ground (the column top it needs), and of the exit hatch. */
export const SHRINE_H = 14, HATCH_H = 6;
/** Half width of the entrance shrine's platform. */
export const SHRINE_HALF = 7;
/** The cut path out from the shrine's door: this many blocks past the platform's edge, where a visit stands, and 3 wide. */
export const SHRINE_STAND = 4, APPROACH_HALF = 1;
/** The entrance ground must be this far over the sea. */
const DRY = 3;
/** Ground samples over a site's footprint are this far apart (blocks). */
const SAMPLE = GRID;
/**
 * Most blocks the ground may fall under the entrance anywhere in the box. Reason: level 1 lies under the box's lowest ground, and the entrance
 * stair goes one block down per step, so a deeper drop is a stair of more than a minute's walk down and back up (a playtest calls that the
 * boring part); such a spot is skipped and the cell tries its next one.
 */
const MAX_DROP = 48;
/** Surface structures an entrance keeps clear of (structures/kinds.js NATURAL names). */
const SURFACE_KINDS = ["village", "tower", "ruin", "shrine", "city", "town", "camp", "farm", "homestead", "library", "lshrine"];
/** Underground structures (structures/kinds.js NATURAL names) a dungeon's whole box keeps clear of: their halls lie at the same depths, and
 * their creatures (a lattice's sentinels) would spawn in the dungeon's rooms. */
const UNDER_KINDS = ["keep", "mine", "lattice"];
/** The other big structures (vast/index.js KINDS) a dungeon keeps clear of. */
const VAST_KINDS = ["undermere", "silo", "ship", "annex", "fieldstair", "seam"];

/**
 * Pure function. The kind that suits a place, or null: its biome in the kind's list (or the kind lists none) and the ground high enough. Of
 * several, the one that needs the highest ground (the summit's kind before the slope's).
 *
 * @param {number} biome - biomes.js id
 * @param {number} ground - surface height
 * @param {object[]} kinds - candidate kinds (kinds.js entries)
 * @returns {object|null}
 * @example kindFor(6, 50, KINDS).id // "sand" (dunes)
 * @example kindFor(9, 50, KINDS) // null (peaks, but too low for the anvil vault)
 * @example kindFor(9, 70, KINDS).id // "anvil" (peaks, high)
 * @example kindFor(9, 90, KINDS).id // "wind" (peaks, a summit)
 */
export function kindFor(biome, ground, kinds) {
  let best = null;
  for (const k of kinds) if ((!k.biomes.length || k.biomes.includes(biome)) && ground >= k.minGround && (!best || k.minGround > best.minGround)) best = k;
  return best;
}

/**
 * Query. Whether a box [x0, z0, x1, z1] meets a site of another big structure: only the grid cells under the box can hold one (a site keeps
 * inside its cell), so this asks one to four cells of each kind instead of a nearest-site search.
 */
function clashesWithVast(gen, box, names = VAST_KINDS) {
  for (const k of VAST.filter(k => names.includes(k.name))) for (const [ix, iz] of cellsOver(k.cell, 0, box)) {
    const s = gen.vast.site(k.name, ix, iz);
    if (s && s.box[0] <= box[2] && box[0] <= s.box[2] && s.box[1] <= box[3] && box[1] <= s.box[3]) return true;
  }
  return false;
}

/** Per site object: whether it keeps clear of the other structures (clearOfStructures). */
const clearMemo = new WeakMap();

/**
 * Query (memoized per site). Whether a site keeps clear of the other big structures and the underground ones (its box) and of the surface
 * structures (its shrine); a
 * site that fails is not built. This runs other kinds' site pickers and the structure planners, which take up to a second for a cell nobody
 * asked before (a camp about 0.3 s; the test annex's picker plans structures too), so only these ask it: drawing (kind.js,
 * in the world workers, once per site) and Places at the end of a search. The main thread tells a built site by its shrine instead
 * (surface.js shrineStands): a site question stays cheap for the game's per-frame and per-spawn callers (vast sitesAt).
 *
 * @param {object} gen - terrain queries
 * @param {object} site - siteAt(...)
 * @returns {boolean}
 * @example // clearOfStructures(gen, siteAt(gen, seed, 1014, 310)) // true: no village under the Sand Tomb demo's shrine
 */
export function clearOfStructures(gen, site) {
  const steps = clearSteps(gen, site);
  let r;
  while (!(r = steps.next()).done);
  return r.value;
}

/**
 * Query (memoized per site). clearOfStructures as a generator that yields between the structure kinds it asks, so a caller that runs a
 * step per frame (Places) spreads the planners over frames.
 *
 * @example // const it = clearSteps(gen, site); while (!(r = it.next()).done); r.value // true or false
 */
export function* clearSteps(gen, site) {
  if (clearMemo.has(site)) return clearMemo.get(site);
  const {x, z} = site, shrine = [x - SHRINE_HALF - 2, z - SHRINE_HALF - 2, x + SHRINE_HALF + 2, z + SHRINE_HALF + 2];
  let clear = true;
  for (const name of gen.vast ? VAST_KINDS : []) { if (!clear) break; yield; clear = !clashesWithVast(gen, site.box, [name]); }
  for (const name of UNDER_KINDS) { if (!clear) break; yield; clear = !plansOverlapping(gen, name, site.box.slice(0, 4)).length; }
  for (const name of SURFACE_KINDS) { if (!clear) break; yield; clear = !plansOverlapping(gen, name, shrine).length; }
  clearMemo.set(site, clear);
  return clear;
}

/**
 * Query (reads the terrain). The site with its entrance at (x, z) for a kind (or the kind the place suits), or null. It is built only when
 * it keeps clear of the other structures too (clearOfStructures, asked apart because it is slow).
 *
 * @param {object} gen - terrain queries (profile, surfaceY, vast, seed)
 * @param {number} seed - world seed
 * @param {number} x @param {number} z - entrance (the middle of the level grid)
 * @param {object|null} want - a kind to force, or null
 * @returns {object|null} {x, z, kind, seed, yg, floor0, levels, box, layout}
 */
export function siteAt(gen, seed, x, z, want = null) {
  const p = gen.profile(x, z);
  if (p.h < SEA + DRY || p.canF > 0 || p.lm || p.isl) return null;
  const yg = gen.surfaceY(x, z);
  const kind = want ?? kindFor(p.biome, yg, KINDS.filter(kindIsBuilt));
  if (!kind) return null;
  let low = yg, high = yg;
  for (let dz = -HALF; dz <= HALF; dz += SAMPLE) for (let dx = -HALF; dx <= HALF; dx += SAMPLE) {
    const y = gen.surfaceY(x + dx, z + dz);
    low = Math.min(low, y); high = Math.max(high, y);
  }
  if (yg - low > MAX_DROP) return null;
  const box = [x - HALF, z - HALF, x + HALF - 1, z + HALF - 1];
  const s = hashInts(seed, x, z, 4711);
  const levels = kind.levels[0] + (s % (kind.levels[1] - kind.levels[0] + 1));
  const floor0 = low - FIRST_DEPTH;
  const site = {x, z, kind: kind.id, seed: s, yg, floor0, levels, high};
  const layout = layoutSite({...site, kind});
  if (!layout) return null;
  const yLo = floor0 - (levels - 1) * LEVEL_STRIDE - PIT_DEPTH - 2;
  return {...site, layout, box: [...box, yLo, high + SHRINE_H]};
}

/**
 * Query (reads the terrain). The site of a grid cell (vast/index.js pick): with chance CHANCE, the first of TRIES spots in the cell that is a site.
 */
export function pickSite(seed, ix, iz, rnd, gen) {
  if (rnd() > CHANCE) return null;
  const span = CELL - 2 * (HALF + CELL_MARGIN);
  for (let t = 0; t < TRIES; t++) {
    const x = ix * CELL + HALF + CELL_MARGIN + Math.floor(rnd() * span), z = iz * CELL + HALF + CELL_MARGIN + Math.floor(rnd() * span);
    if (Math.hypot(x, z) < OLD_LANDS) continue;
    const s = siteAt(gen, seed, x, z);
    if (s) return s;
  }
  return null;
}

/**
 * Query (reads the terrain). The nearest dungeon of a kind to (x, z), searching rings of cells outward (each ring a full square of cells), or
 * null when none lies within `rings` rings.
 *
 * @param {object} gen - terrain queries with vast
 * @param {string|null} kindId - kinds.js id, or null for any
 */
export function nearestOfKind(gen, kindId, x, z, rings) {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  for (let r = 0; r <= rings; r++) {
    let best = null, bestD = Infinity;
    for (let iz = cz - r; iz <= cz + r; iz++) for (let ix = cx - r; ix <= cx + r; ix++) {
      if (Math.max(Math.abs(ix - cx), Math.abs(iz - cz)) !== r) continue;
      const s = gen.vast.site(KIND_NAME, ix, iz);
      if (!s || (kindId && s.kind !== kindId) || !clearOfStructures(gen, s)) continue;
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < bestD) { best = s; bestD = d; }
    }
    if (best) return best;
  }
  return null;
}

export {kindById};

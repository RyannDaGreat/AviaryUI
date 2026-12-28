/**
 * Where the super islands are. A super island is a rare, huge floating farmland (radius 96 to 128 blocks, four times the radius of a town island) held down by a dozen
 * giant chains and one climbable chain. Like every site it is a pure function of the terrain seed (and only exists in worlds of ERA_SUPER or later), so every player and
 * every save sees the same one and the anchors can be stamped into the ground when a chunk generates.
 *
 * It uses its own big cell grid (SUPER_CELL) so its footprint never has to share a cell with the small islands of layout.js; those keep clear of it (`clearOfSuper`).
 * The site has the same shape as a small island's (`key`, `seed`, `big`, `radius`, `pos`, `chains`), plus `super: true`; a chain has `giant: true` unless it is the climbable one.
 */
import {hash3, rng} from "../../noise.js";
import {SEA} from "../../constants.js";
import {ERA_SUPER, atLeast} from "../../world/era.js";
import {findAnchor} from "../layout.js";

/** Cell of the super site grid (blocks): one island at most per cell, so at most one per 5.8 million square blocks, and few cells pass the land test. */
export const SUPER_CELL = 2400;
/** Chance a cell holds a site, and the radius range (blocks). The radius is what makes it "super": the biggest town island is 32. */
const SUPER_CHANCE = 0.05, SUPER_RADIUS = [96, 128];
/** The largest radius a super island has. */
export const SUPER_RADIUS_MAX = SUPER_RADIUS[1];
/** The island's top surface lies this far (blocks) above the highest ground under it, and never lower than MIN_TOP. The underside hangs at most CLEARANCE_SPARE less than that, so the rock never touches the ground. */
const SUPER_CLEARANCE = 46, MIN_TOP = 76, CLEARANCE_SPARE = 8;
/** Highest ground allowed under the footprint (a mountain would not leave room for the chains), and the margin around the island that is tested too (blocks). */
const GROUND_MAX = 72, FOOTPRINT_MARGIN = 24;
/** Footprint test: rings of [share of the radius + margin, points]. A natural floating island in any point rejects the place; at least LAND_SHARE of the points must be dry land (an island may hang over a bay). */
const FOOTPRINT_RINGS = [[0, 1], [0.35, 8], [0.7, 16], [1, 24]], LAND_SHARE = 0.6;
/** Giant chains: how many are wanted (range), where each leaves the rock (share of the radius, local y), the slope it runs down at (rise over run), and the farthest anchor (blocks from the centre). */
const GIANT_CHAINS = [8, 14], GIANT_ATTACH = 0.86, GIANT_ATTACH_Y = -5, GIANT_SLOPE = 1.1;
/** The climbable chain (links of the ordinary size): where it leaves the island (just past the rim, level with the top), its slope, and the farthest anchor. */
const CLIMB_ATTACH = 1.02, CLIMB_ATTACH_Y = 0.8, CLIMB_SLOPE = 0.36, ANCHOR_MAX = 420;
/** Angles (radians) tried around the wanted direction of a chain until its anchor lands, and the least distance between two anchors (blocks). */
const ANGLE_TRIES = [0, 0.06, -0.06, 0.12, -0.12, 0.2, -0.2, 0.3, -0.3], ANCHOR_APART = 10;
/** Positions tried for one site before the cell is left empty. */
const SITE_TRIES = 8;
/** A small island keeps this far (blocks) from a super island's rim. */
const SMALL_ISLAND_APART = 60;

/** Terrains seen, each with its sites by cell (sites are pure, so the cache only saves work). */
const cache = new WeakMap();

/**
 * Query. Highest ground and land test over the footprint rings: null when a natural island is in the way, too little land, or the ground too high.
 * @returns {number|null} the highest surface y of the land under the footprint
 */
function groundUnder(terrain, cx, cz, radius) {
  const reach = radius + FOOTPRINT_MARGIN;
  let top = -Infinity, land = 0, total = 0;
  for (const [share, count] of FOOTPRINT_RINGS) for (let k = 0; k < count; k++) {
    const a = k / count * Math.PI * 2, x = Math.round(cx + Math.cos(a) * reach * share), z = Math.round(cz + Math.sin(a) * reach * share);
    if (terrain.islandAt(x, z)) return null;
    total++;
    if (terrain.profile(x, z).h < SEA + 3) continue;
    land++;
    top = Math.max(top, terrain.surfaceY(x, z));
  }
  return land / total >= LAND_SHARE && top <= GROUND_MAX ? top : null;
}

/**
 * Query. The chains of a site: the climbable one first, then the giants spread round the rim. Null when the climbable chain or fewer than the least giants find ground.
 */
function chainsOf(terrain, centre, radius, r) {
  const first = r() * Math.PI * 2, wanted = GIANT_CHAINS[0] + Math.floor(r() * (GIANT_CHAINS[1] - GIANT_CHAINS[0] + 1)), chains = [];
  const place = (base, attachRadius, attachY, slope, climb) => {
    for (const jitter of ANGLE_TRIES) {
      const angle = base + jitter, anchor = findAnchor(terrain, centre, angle, attachRadius, attachY, slope, ANCHOR_MAX);
      if (!anchor || chains.some(c => Math.hypot(c.anchor.x - anchor.x, c.anchor.z - anchor.z) < ANCHOR_APART)) continue;
      chains.push({angle, climb, giant: !climb, attach: [Math.cos(angle) * attachRadius, attachY, Math.sin(angle) * attachRadius], anchor});
      return true;
    }
    return false;
  };
  if (!place(first, radius * CLIMB_ATTACH, CLIMB_ATTACH_Y, CLIMB_SLOPE, true)) return null;
  for (let i = 0; i < wanted; i++) place(first + (i + 0.5) * Math.PI * 2 / wanted, radius * GIANT_ATTACH, GIANT_ATTACH_Y, GIANT_SLOPE, false);
  return chains.length - 1 >= GIANT_CHAINS[0] ? chains : null;
}

/**
 * Query. The super site of a cell, or null (also null in a world older than ERA_SUPER).
 *
 * @param {object} terrain - the world's terrain (era, profile, surfaceY, islandAt, seed)
 * @param {number} ix @param {number} iz - cell of SUPER_CELL
 * @returns {null|{key: string, seed: number, big: true, super: true, radius: number, pos: number[], clearance: number, chains: Array<{angle: number, climb: boolean, giant: boolean, attach: number[], anchor: {x: number, y: number, z: number}}>}}
 *   `clearance`: blocks between the top surface and the highest ground under the island (the rock hangs at most this less CLEARANCE_SPARE)
 */
export function superSiteOfCell(terrain, ix, iz) {
  if (!atLeast(terrain, ERA_SUPER)) return null;
  const sites = cache.get(terrain) ?? cache.set(terrain, new Map()).get(terrain), key = `S${ix},${iz}`;
  if (!sites.has(key)) sites.set(key, computeSite(terrain, ix, iz, key));
  return sites.get(key);
}

/** Query. One site, computed (see superSiteOfCell). */
function computeSite(terrain, ix, iz, key) {
  const seed = hash3(terrain.seed, ix, iz, 9102), r = rng(seed);
  if (r() >= SUPER_CHANCE) return null;
  const radius = Math.round(SUPER_RADIUS[0] + r() * (SUPER_RADIUS[1] - SUPER_RADIUS[0]));
  for (let attempt = 0; attempt < SITE_TRIES; attempt++) {
    const cx = ix * SUPER_CELL + SUPER_CELL * (0.25 + 0.5 * r()), cz = iz * SUPER_CELL + SUPER_CELL * (0.25 + 0.5 * r());
    const ground = groundUnder(terrain, cx, cz, radius);
    if (ground === null) continue;
    const top = Math.max(MIN_TOP, ground + SUPER_CLEARANCE), centre = [Math.round(cx), top, Math.round(cz)];
    const chains = chainsOf(terrain, centre, radius, r);
    if (chains) return {key, seed, big: true, super: true, radius, pos: centre, clearance: top - ground, spare: CLEARANCE_SPARE, chains};
  }
  return null;
}

/**
 * Query. Whether a small island (a centre and a radius) keeps clear of every super island near it.
 *
 * @param {object} terrain @param {number} cx @param {number} cz @param {number} radius
 * @returns {boolean} false when it would lie within SMALL_ISLAND_APART of a super island's rim
 */
export function clearOfSuper(terrain, cx, cz, radius) {
  const ix = Math.floor(cx / SUPER_CELL), iz = Math.floor(cz / SUPER_CELL);
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const s = superSiteOfCell(terrain, ix + dx, iz + dz);
    if (s && Math.hypot(s.pos[0] - cx, s.pos[2] - cz) < s.radius + radius + SMALL_ISLAND_APART) return false;
  }
  return true;
}

/**
 * Query. The super sites whose island or anchors could lie within `reach` blocks of a point.
 * @example // sitesNearPoint(terrain, 0, 0, 500) // the super islands (usually none) around the origin
 */
export function superSitesNear(terrain, x, z, reach) {
  const out = [], x0 = Math.floor((x - reach) / SUPER_CELL), x1 = Math.floor((x + reach) / SUPER_CELL), z0 = Math.floor((z - reach) / SUPER_CELL), z1 = Math.floor((z + reach) / SUPER_CELL);
  for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) { const s = superSiteOfCell(terrain, ix, iz); if (s) out.push(s); }
  return out;
}

/** The farthest (blocks) an anchor of a super island lies from its centre: columns that generate within it look for anchors. */
export const SUPER_ANCHOR_REACH = ANCHOR_MAX;

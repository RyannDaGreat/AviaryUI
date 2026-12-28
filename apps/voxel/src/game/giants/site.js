/**
 * Where a Land of Giants stands. One site per grid cell at most, a pure function of the seed and the terrain; both halves of the place
 * (the ground: structures/kinds.js `giantland`, and the beanstalk to the cloud realm: giants/kind.js, a big structure of vast/) ask this
 * module, so they always agree. The cell next to the spawn always holds one, found on flat green ground a few hundred blocks out.
 */
import {SEA} from "../constants.js";
import {BIOME} from "../biomes.js";
import {hash3, rng} from "../noise.js";
import {survey, groundPoints} from "../structures/finds/common.js";
import {plansOverlapping} from "../structures.js"; // (a cycle: structures.js reads this file; the function is only called later, never while the modules load)

/**
 * The grid. `cell`: blocks on a side (a site and its realm stay inside it: margin >= reach of the plateau and the stalk). `chance`: share of
 * other cells with a land. `tries`: anchors tried per cell (more in the home cell, so it always finds ground). `away`: least distance from the spawn.
 */
export const GIANT_GRID = {cell: 1600, margin: 160, chance: 0.3, tries: 60, homeTries: 800, away: 320, salt: 7710};
/** Rings of ground samples (blocks from the middle) that must be dry, green and flat, the most the ground may differ over them, and the least height over the sea. */
export const SITE_RINGS = [20, 44, 60], SITE_SPREAD = 14, SITE_DRY = 3;
/** Biomes with grass that a meadow of giants can stand in. */
const MEADOW = new Set([BIOME.FLATS, BIOME.WOODS, BIOME.WEALD, BIOME.GLADE, BIOME.BLOOM, BIOME.DELL, BIOME.NEEDLE, BIOME.SAVANNA]);
/** Where the beanstalk grows, in the hall's frame: beyond the back wall, in a garden (blocks). */
export const STALK_AT = [0, 46];

const memo = new Map();

/**
 * Pure function. The median of a list of numbers.
 *
 * @example medianOf([5, 1, 3]) // 3
 * @example medianOf([4, 2, 8, 6]) // 5
 */
export const medianOf = list => { const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length & 1 ? s[m] : (s[m - 1] + s[m]) / 2; };

/**
 * Query. Whether the ground at an anchor suits the land: every sample dry, green, no canyon, island or landmark, and flat enough. Rings are looked at
 * from the middle outward and the first bad one ends the look (most anchors fail early, and the answer is wanted for every column near a cell).
 *
 * @returns {number|null} the ground level (median height), or null
 */
function groundLevel(gen, x, z) {
  const ys = [], biomes = new Set();
  for (let k = 0; k <= SITE_RINGS.length; k++) {
    const part = survey(gen, k === 0 ? [{x, z}] : groundPoints(x, z, [SITE_RINGS[k - 1]]).slice(1));
    ys.push(...part.ys); part.biomes.forEach(b => biomes.add(b));
    if (part.bad || part.wet > 0 || Math.min(...ys) < SEA + SITE_DRY || Math.max(...ys) - Math.min(...ys) > SITE_SPREAD || ![...biomes].every(b => MEADOW.has(b))) return null;
  }
  return Math.round(medianOf(ys));
}

/**
 * Query. The anchors of a cell to try, in order: `count` random points of its inner area (margin from its edge) with a quarter turn each.
 *
 * @returns {Array<[number, number, number]>} [x, z, rot]
 */
function anchorsOf(gen, ix, iz, count) {
  const g = GIANT_GRID, rnd = rng(hash3(gen.seed, ix, iz, g.salt)), span = g.cell - 2 * g.margin;
  rnd(); // the first number of a cell's stream is its chance roll (siteOfCell)
  return Array.from({length: count}, () => [ix * g.cell + g.margin + Math.floor(rnd() * (span + 1)), iz * g.cell + g.margin + Math.floor(rnd() * (span + 1)), Math.floor(rnd() * 4)]);
}

/** Kinds of settlement a Land of Giants keeps clear of (its meadow and hall would be drawn over their streets), and the half size (blocks) of the area it keeps clear: the meadow plus its blend, as giants/plan.js REACH. */
const SETTLEMENTS = ["city", "town", "village"], MEADOW_REACH = 88;

/** Query. Whether no settlement plan has a part inside the Land at (x, z). */
function clearOfSettlements(gen, x, z) {
  const rect = [x - MEADOW_REACH, z - MEADOW_REACH, x + MEADOW_REACH, z + MEADOW_REACH];
  return !SETTLEMENTS.some(kind => plansOverlapping(gen, kind, rect).some(plan => (plan.parts ?? [plan]).some(part => part.rect[0] <= rect[2] && rect[0] <= part.rect[2] && part.rect[1] <= rect[3] && rect[1] <= part.rect[3])));
}

/** Query. The first anchor of a list (a Land fits there, and it is not within `away` of the spawn) as a site, or null. */
function firstFit(gen, anchors) {
  for (const [x, z, rot] of anchors) {
    if (Math.hypot(x, z) < GIANT_GRID.away) continue;
    const L = groundLevel(gen, x, z);
    if (L !== null && clearOfSettlements(gen, x, z)) return {x, z, L, rot, seed: hash3(gen.seed, x, z, GIANT_GRID.salt + 1)};
  }
  return null;
}

/** The four cells that touch the spawn: the nearest fitting anchor of all four is the world's first land (so it is close to the spawn, whichever side it is on). */
const HOME_CELLS = [[-1, -1], [0, -1], [-1, 0], [0, 0]];

/**
 * Query (memoized). The first land of the world: the fitting anchor nearest to the spawn among the cells next to it, or null.
 *
 * @returns {{x: number, z: number, L: number, rot: number, seed: number}|null}
 */
function homeSite(gen) {
  const key = `${gen.seed}:home`;
  if (!memo.has(key)) {
    const sites = HOME_CELLS.map(([ix, iz]) => firstFit(gen, anchorsOf(gen, ix, iz, GIANT_GRID.homeTries).sort((p, q) => Math.hypot(p[0], p[1]) - Math.hypot(q[0], q[1])))).filter(Boolean);
    memo.set(key, sites.sort((p, q) => Math.hypot(p.x, p.z) - Math.hypot(q.x, q.z))[0] ?? null);
  }
  return memo.get(key);
}

/**
 * Query (memoized). The land of a grid cell, or null: {x, z, L, rot, seed} where (x, z) is the middle of the hall, L the ground level (the floor of the hall
 * is the block at L), rot the quarter turns of the hall's frame (its door faces world facing rot). The nearest cells to the spawn hold the world's first land
 * (homeSite); every cell holds one by chance.
 *
 * @param {object} gen - terrain queries: profile, surfaceY, seed
 * @param {number} ix @param {number} iz - grid cell
 */
export function siteOfCell(gen, ix, iz) {
  const key = `${gen.seed}:${ix},${iz}`;
  if (memo.has(key)) return memo.get(key);
  const g = GIANT_GRID, home = homeSite(gen), cellOf = v => Math.floor(v / g.cell);
  let site = null;
  if (home && cellOf(home.x) === ix && cellOf(home.z) === iz) site = home;
  else if (!HOME_CELLS.some(([hx, hz]) => hx === ix && hz === iz) && rng(hash3(gen.seed, ix, iz, g.salt))() < g.chance) site = firstFit(gen, anchorsOf(gen, ix, iz, g.tries));
  memo.set(key, site);
  return site;
}

/**
 * Pure function. The world cell of a point in the hall's frame (u east, v south, turned by the site's rot).
 *
 * @example localToWorld({x: 100, z: 200, rot: 0}, 3, 4) // [103, 204]
 * @example localToWorld({x: 100, z: 200, rot: 1}, 0, -5) // [105, 200]
 */
export function localToWorld(site, u, v) {
  const [du, dv] = [[u, v], [-v, u], [-u, -v], [v, -u]][site.rot & 3];
  return [site.x + du, site.z + dv];
}

/**
 * Query. The site that holds a world point within `reach` blocks of its middle, in the cell of the point or the cells next to it, or null.
 *
 * @param {object} gen @param {number} x @param {number} z @param {number} reach
 */
export function siteNear(gen, x, z, reach) {
  const g = GIANT_GRID, cx = Math.floor(x / g.cell), cz = Math.floor(z / g.cell);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const s = siteOfCell(gen, cx + dx, cz + dz);
    if (s && Math.hypot(s.x - x, s.z - z) <= reach) return s;
  }
  return null;
}

/**
 * Where Lucky Mile stands (a natural structure kind, "luckymile", new worlds only: ERA_LUCKY_MILE): rare, on dry level ground in the desert biomes (dunes, mesas), clear of every
 * earlier structure and of roads, with the nearest road joined by a link road (spur.js). The ground is levelled and feathered into the land by the plan (levelTerrain), and the
 * site is chosen where that takes little: the heights over the whole footprint may differ by only SPREAD_PLATEAU blocks and over its feathered rim by SPREAD_RIM.
 */
import {SEA} from "../constants.js";
import {BIOME} from "../biomes.js";
import {atLeast, ERA_LUCKY_MILE} from "../world/era.js";
import {boxAround, insideCell, siteRng, medianOf, spread, touchesParts} from "../structures/finds/common.js";
import {touchesGymSite} from "../structures/gymsites.js";
import {touchesFixedSiteIn} from "../universe/fixedboxes.js";
import {nearestRoadPoint} from "../structures/roads.js";
import {growRect} from "../structures/kit.js";
import {PLATEAU, BLEND, worldRect} from "./layout.js";
import {planLuckyMile} from "./plan.js";

/**
 * The grid of the kind: one cell is this many blocks wide and holds at most one district. A middle lies at least `margin` blocks inside its cell, so two districts are always
 * at least 2 x margin blocks apart (no cell has to look at its neighbours). The middle is searched on a grid of `scan` blocks (desert points only, in an order set by the cell's seed) and
 * at most `tries` of them get the full site check (it asks for the plans of many kinds: that cost is the limit). Its own salt keeps every other plan where it was.
 */
export const LUCKY_GRID = {cell: 1600, margin: 300, tries: 80, scan: 40, salt: 7960};
/** Biomes it stands in: the middle of the Strip lies in one of these. */
export const LUCKY_BIOMES = [BIOME.DUNES, BIOME.MESA];
/** Dry ground that may border a desert and share a plateau with it (nothing wet, wooded or frozen may), and the share of the plateau samples that must be dunes or mesa (measured: desert patches are not larger than the district, no sample point was 100% dunes or mesa). */
const DRY_EDGE = [BIOME.SAVANNA, BIOME.FLATS, BIOME.OASIS], DESERT_SHARE = 0.5;
/**
 * Kinds it keeps clear of: the settlements and the Land of Giants. It ranks right after the towns (structures/claims.js CLAIM_RANK_AFTER), so every other kind (towers, ruins, bridges,
 * airports, finds, farms, camps, scenes, wild places) gives way to it where they touch, and it may only ask for kinds of a better rank (else two plans would ask each other: a loop).
 * Measured: with the old list of 30 kinds 1922 of 1922 desert tries were blocked. The kinds that never give way to a claim and are planned after it ask for it themselves: the region lantern
 * shrines (lanternshrine.js), the mines (biomes2/natural.js SURFACE_KINDS) and the parks and coasters (structures/kinds.js blockers).
 */
const AVOID = ["village", "city", "town", "giantland"];
/** Desert ground is hilly (measured: no 432 x 340 block patch in dunes or mesa is flatter than about 25 blocks, most are 60 or more), so a district is cut into a slope or a bowl. Heights may differ by this much over the levelled plateau and by this much over its feathered rim (the plateau takes the median; the rim blends back over BLEND blocks). */
const SPREAD_PLATEAU = 56, SPREAD_RIM = 90;
/** Distance between ground samples, and the farthest road point (blocks) a link is drawn to. */
const SAMPLE = 32, LINK_REACH = 700;

/** Pure function. Whether enough of the plateau biomes are dunes or mesa. @example fitsDesert([6, 6, 6, 10]) // true @example fitsDesert([6, 10, 10, 10]) // false */
export const fitsDesert = biomes => biomes.filter(b => LUCKY_BIOMES.includes(b)).length >= DESERT_SHARE * biomes.length;

/**
 * Query. The ground survey of a site: heights on a grid over the plateau and over the rim, or null when a plateau sample is wet, in a canyon, on an island, in a landmark or in a biome that is neither desert nor dry edge, or too few plateau samples are desert (rim samples only count toward the spread).
 *
 * @returns {{plateau: number[], rim: number[]}|null}
 */
export function surveySite(gen, x, z) {
  const inner = worldRect(x, z, PLATEAU), outer = growRect(inner, BLEND), plateau = [], rim = [], biomes = [];
  for (let sz = outer[1]; sz <= outer[3]; sz += SAMPLE) for (let sx = outer[0]; sx <= outer[2]; sx += SAMPLE) {
    const p = gen.profile(sx, sz), y = gen.surfaceY(sx, sz), onPlateau = sx >= inner[0] && sx <= inner[2] && sz >= inner[1] && sz <= inner[3];
    if (onPlateau && (p.canF > 0 || p.isl || p.lm || y < SEA + 2 || ![...LUCKY_BIOMES, ...DRY_EDGE].includes(p.biome))) return null; // the rim may be anything: it is only blended
    if (onPlateau) biomes.push(p.biome);
    (onPlateau ? plateau : rim).push(y);
  }
  return fitsDesert(biomes) ? {plateau, rim} : null;
}

/** Pure function. Whether a survey is flat enough, and the ground level it gives (the median of the plateau samples), or null. @example siteLevel({plateau: [50, 52, 51], rim: [50, 55]}) // 51 */
export function siteLevel({plateau, rim}) {
  const L = medianOf(plateau);
  return spread(plateau) <= SPREAD_PLATEAU && spread([...plateau, ...rim]) <= SPREAD_RIM ? L : null;
}

/** Query. Whether a rectangle holds a Buddy gym, a fixed site of the universe seed or a plan of an AVOID kind (roads are tested separately). */
const blockedFor = (near, rect, seed) => touchesGymSite(rect) || touchesFixedSiteIn(seed, rect) || AVOID.some(kind => near(kind, rect).some(plan => touchesParts(plan, rect)));

/** Query. The nearest road point within LINK_REACH of (x, z), or null. */
function linkFor(near, x, z) {
  const road = nearestRoadPoint(near("road", boxAround(x, z, LINK_REACH)), x, z);
  return road && road.dist <= LINK_REACH ? {x: Math.round(road.x), z: Math.round(road.z)} : null;
}

/** Query. The points of a cell's search grid (inside its margin) whose biome is one of LUCKY_BIOMES: [{x, z}]. */
function desertPoints(gen, ix, iz) {
  const g = LUCKY_GRID, found = [];
  for (let z = iz * g.cell + g.margin; z <= (iz + 1) * g.cell - g.margin; z += g.scan) for (let x = ix * g.cell + g.margin; x <= (ix + 1) * g.cell - g.margin; x += g.scan) {
    if (LUCKY_BIOMES.includes(gen.profile(x, z).biome)) found.push({x, z});
  }
  return found;
}

/** Near-pure function (advances the random generator). A shuffled copy of a list. @example shuffled([1, 2, 3], () => 0).length // 3 */
function shuffled(list, rnd) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/**
 * Query. The natural plan of one cell of the grid, or null (also null in every world older than ERA_LUCKY_MILE).
 *
 * @param {object} gen @param {number} ix @param {number} iz - cell @param {Function} near - plans of earlier kinds touching a rectangle
 */
function planCell(gen, ix, iz, near) {
  if (!atLeast(gen, ERA_LUCKY_MILE)) return null;
  const g = LUCKY_GRID, rnd = siteRng(gen.seed, ix, iz, g.salt);
  for (const {x, z} of shuffled(desertPoints(gen, ix, iz), rnd).slice(0, g.tries)) {
    const rect = worldRect(x, z, PLATEAU), full = growRect(rect, BLEND);
    if (!insideCell(full, ix, iz, g.cell) || blockedFor(near, full, gen.seed)) continue;
    if (near("road", full).some(plan => touchesParts(plan, full))) continue; // no road is cut by the plateau
    const survey = surveySite(gen, x, z), L = survey && siteLevel(survey);
    if (L === null || L === undefined) continue;
    return planLuckyMile(gen, {x, z, L, link: linkFor(near, x, z)});
  }
  return null;
}

/** The natural kind for structures/kinds.js (after every earlier kind, so it can keep clear of them and no older plan moves). */
export const LUCKY_KIND = {name: "luckymile", cell: LUCKY_GRID.cell, tall: true, plan: planCell};

/**
 * Query. A district forced at a spot (demos, the Places menu, tests): `{x, z}` is the middle of the Strip. The ground level is the median of the plateau samples.
 *
 * @param {object} gen @param {{x: number, z: number, link?: {x: number, z: number}}} req @param {number} L - ground level at (x, z), used when no survey is possible
 */
export function forcedLuckyMile(gen, req, L) {
  const survey = surveySite(gen, req.x, req.z);
  return planLuckyMile(gen, {x: req.x, z: req.z, L: survey ? medianOf(survey.plateau) : L, link: req.link ?? null});
}

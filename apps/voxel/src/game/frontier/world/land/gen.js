/**
 * Offline maker of the varied Frontier's map data (tests/frontier_land.mjs --write runs it): town sites, rivers and road paths, all read off the natural ground of
 * land.js. The game never runs this file; it loads the data it wrote (data.js, plan.js). Every number here is invented and not approved by owner.
 */
import {SEA} from "../../../constants.js";
import {createLand, TOWN_Y} from "./land.js";
import {routeOver, splitEvenly, nearestLine, meander, chaikin} from "./geometry.js";
import {footprintDistance} from "./footprint.js";

/** Side of the map in blocks (the sim's WORLD_SIZE 2400 sim units times MAP_SCALE 0.4) and the margin towns keep from its edge. */
export const MAP_BLOCKS = 960, MAP_MARGIN = 80;
/** Towns the maker places: the sim's own count, 5 starting towns and as many free sites for towns founded later. */
export const SITE_COUNT = 10, START_TOWNS = 5;
/** Candidate grid step (blocks), the farthest a site's height may be from the town level, the steepest slope allowed within SITE_FLAT_R blocks, and that radius. */
const CAND_STEP = 20, SITE_DH = 8, SITE_MAX_SLOPE = 0.5, SITE_FLAT_R = 30;
/** A site must lie on ground whose dry surroundings (at these radii, in this many directions) stay within SITE_RING_DH blocks of its height (a flatter surrounding scores higher), so most towns stand nearly on their own level and their pad barely shows. Not approved by owner. */
const SITE_RING_RADII = [30, 50, 70], SITE_RING_DIRECTIONS = 12, SITE_RING_DH = 24;
/** The share of the ground within SITE_BUILD_R blocks of a site (sampled every SITE_BUILD_STEP) that the town plan may not build on (water, cliffs): above SITE_MAX_BLOCKED the streets find no room. Not approved by owner. */
const SITE_BUILD_R = 60, SITE_BUILD_STEP = 10, SITE_MAX_BLOCKED = 0.05;
/** Towns keep this far apart (blocks): a town and its wall reach about 100 blocks, and travel.js throws when a road lies wholly inside the reach of its two towns, so two towns need more than their reaches and gates between them. Not approved by owner. And the radius of land that names a site's biome and richness. */
const MIN_GAP = 230, SITE_R = 60;
/** A coast site wants open water between this many blocks away (a shore to fish from, not a pad in the water) and its far limit. */
const COAST_NEAR = 64, COAST_FAR = 110;
/** Spread bonus: score per block of distance to the nearest chosen site, up to SPREAD_CAP blocks. */
const SPREAD_GAIN = 0.002, SPREAD_CAP = 300;
/** Labels wanted among the starting towns, in order (the sim's tornado and pirate stories want plains and coast). */
const WANT = ["coast", "plains", "hills", "forest", "desert", "snow"];
/** Food floor: the sim gives every biome a food site of at least this richness, so a town can feed itself while small (v3 world.js BIOME_SITE). */
const FOOD_FLOOR = 0.65;
/** Rivers: count, grid step of the router, spacing between sources, the uphill band a source may lie in, and the cost per block of height over the sea (rivers follow low ground). */
const RIVER_COUNT = 6, RIVER_STEP = 8, SOURCE_GAP = 120, SOURCE_UP = [1, 80], SOURCE_H = [44, 140], RIVER_LOW_COST = 0.08;
/** River half width in blocks: HALF_BASE plus length / HALF_PER_BLOCK, at most HALF_MAX. */
const HALF_BASE = 1.5, HALF_PER_BLOCK = 150;
/** Spacing (blocks) of the points a river is wound between. */
const MEANDER_STEP = 8;
/** Meander: how far (blocks) a river winds to each side, the wavelength of its windings, and the passes of corner cutting. Not approved by owner. */
const MEANDER_AMP = 18, MEANDER_WAVE = 44, RIVER_SMOOTH_PASSES = 2;
/** A second, finer winding (so no stretch of a river stays straight), and the valley pull: the radius and number of directions it looks to, the share of the way a point moves, the passes. Not approved by owner. */
const MEANDER_AMP_MID = 12, MEANDER_WAVE_MID = 32; // a winding between the two (the flat last stretch of a river was still straight over 60 blocks)
const MEANDER_AMP_FINE = 8, MEANDER_WAVE_FINE = 20, VALLEY_R = 10, VALLEY_DIRECTIONS = 8, VALLEY_PULL = 0.5, VALLEY_PASSES = 4;
export const HALF_MAX = 4;
/** Road router grid step (blocks) and how many times a road is smoothed. */
const ROAD_STEP = 4, SMOOTH_PASSES = 2;

/** Pure function. Rounds to one decimal. @example r1(3.14159) // 3.1 */
const r1 = v => Math.round(v * 10) / 10;

/**
 * Query. The best site of a label near the grid, by a score of flatness, closeness to the town level and what the label wants.
 */
function scoreCandidate(land, x, z, label) {
  const h = land.heightAt(x, z);
  let maxSlope = 0;
  for (let a = 0; a < 8; a++) for (const rr of [SITE_FLAT_R / 2, SITE_FLAT_R]) maxSlope = Math.max(maxSlope, land.groundSlope(Math.round(x + Math.cos(a * Math.PI / 4) * rr), Math.round(z + Math.sin(a * Math.PI / 4) * rr)));
  let rise = 0; // the most the dry ground round the site differs from its height: the flat pad under the town then barely shows
  for (let a = 0; a < SITE_RING_DIRECTIONS; a++) for (const rr of SITE_RING_RADII) { const px = Math.round(x + Math.cos(a * 2 * Math.PI / SITE_RING_DIRECTIONS) * rr), pz = Math.round(z + Math.sin(a * 2 * Math.PI / SITE_RING_DIRECTIONS) * rr); if (!land.isWater(px, pz)) rise = Math.max(rise, Math.abs(land.heightAt(px, pz) - h)); }
  let blockedCells = 0, cells = 0;
  for (let dz = -SITE_BUILD_R; dz <= SITE_BUILD_R; dz += SITE_BUILD_STEP) for (let dx = -SITE_BUILD_R; dx <= SITE_BUILD_R; dx += SITE_BUILD_STEP) if (dx * dx + dz * dz <= SITE_BUILD_R * SITE_BUILD_R) { cells++; if (land.blocked(x + dx, z + dz)) blockedCells++; }
  if (blockedCells / cells > SITE_MAX_BLOCKED) return null;
  if (maxSlope > SITE_MAX_SLOPE * 2 || Math.abs(h - TOWN_Y) > SITE_DH || rise > SITE_RING_DH || land.isWater(x, z) || land.up(x, z) > 10) return null;
  const res = land.resourcesAround(x, z, SITE_R), base = 1 - Math.abs(h - TOWN_Y) / SITE_DH * 0.3 - maxSlope * 0.4 - rise / SITE_RING_DH * 0.5;
  const bonus = {coast: res.fish, plains: res.fertile, hills: res.ore + res.stone, forest: res.forest, desert: 0.3, snow: 0.3}[label] ?? 0;
  return {x, z, y: h, res, score: base + bonus};
}

/**
 * Query. Picks the town sites: the first START_TOWNS get distinct sim biomes where the land has them, then free sites for later foundings.
 *
 * @param {object} land - createLand() (natural ground, with rivers if any)
 * @returns {Array<{id: number, x: number, z: number, y: number, biome: string, res: object}>} x, z in blocks
 */
export function pickSites(land) {
  const cands = [];
  for (let z = MAP_MARGIN; z <= MAP_BLOCKS - MAP_MARGIN; z += CAND_STEP) for (let x = MAP_MARGIN; x <= MAP_BLOCKS - MAP_MARGIN; x += CAND_STEP) {
    const label = land.simBiomeOver(x, z, SITE_R);
    if (label === "coast") { // coast: the water must be near but not under the town
      let wet = false; for (let a = 0; a < 16 && !wet; a++) for (const d of [COAST_NEAR, (COAST_NEAR + COAST_FAR) / 2, COAST_FAR]) if (land.isWater(Math.round(x + Math.cos(a * Math.PI / 8) * d), Math.round(z + Math.sin(a * Math.PI / 8) * d))) { wet = true; break; }
      if (!wet || land.padOut(x, z) < 0) continue;
      let near = false; for (let a = 0; a < 16 && !near; a++) if (land.isWater(Math.round(x + Math.cos(a * Math.PI / 8) * (COAST_NEAR - 8)), Math.round(z + Math.sin(a * Math.PI / 8) * (COAST_NEAR - 8)))) near = true;
      if (near) continue;
    }
    const c = scoreCandidate(land, x, z, label);
    if (c) cands.push({...c, biome: label});
  }
  const chosen = [], free = c => chosen.every(s => Math.hypot(s.x - c.x, s.z - c.z) >= MIN_GAP);
  const spread = c => Math.min(SPREAD_CAP, chosen.reduce((m, s) => Math.min(m, Math.hypot(s.x - c.x, s.z - c.z)), SPREAD_CAP)) * SPREAD_GAIN;
  const take = c => { chosen.push({id: chosen.length, x: c.x, z: c.z, y: c.y, biome: c.biome, res: c.res}); };
  const best = pool => pool.filter(free).sort((a, b) => b.score + spread(b) - (a.score + spread(a)))[0];
  for (const label of WANT) { if (chosen.length >= START_TOWNS) break; const c = best(cands.filter(k => k.biome === label)); if (c) take(c); }
  while (chosen.length < START_TOWNS) { const c = best(cands); if (!c) throw new Error("frontier land: only " + chosen.length + " town sites"); take(c); }
  while (chosen.length < SITE_COUNT) { const c = best(cands); if (!c) break; take(c); }
  return chosen;
}

/**
 * Query. Pulls the inner points of a river path toward the lowest ground round them (the valley floor), a few passes, so the river follows the slope instead of the router's grid.
 * Reads the land's heights; never moves a point into `blocked` ground; the ends stay.
 *
 * @param {object} land - natural createLand() @param {(x: number, z: number) => boolean} blocked @param {number[][]} path - [x, z] points
 * @returns {number[][]} same count of points
 */
function pullToValley(land, blocked, path) {
  const low = ([x, z]) => land.heightAt(Math.round(x), Math.round(z));
  for (let pass = 0; pass < VALLEY_PASSES; pass++) {
    path = path.map((p, i) => {
      if (i === 0 || i === path.length - 1) return p;
      let best = p, bestH = low(p);
      for (let a = 0; a < VALLEY_DIRECTIONS; a++) {
        const q = [p[0] + Math.cos(a * 2 * Math.PI / VALLEY_DIRECTIONS) * VALLEY_R, p[1] + Math.sin(a * 2 * Math.PI / VALLEY_DIRECTIONS) * VALLEY_R];
        if (blocked(q[0], q[1]) || q[0] < 0 || q[1] < 0 || q[0] > MAP_BLOCKS || q[1] > MAP_BLOCKS) continue;
        const h = low(q);
        if (h < bestH) { best = q; bestH = h; }
      }
      return [p[0] + (best[0] - p[0]) * VALLEY_PULL, p[1] + (best[1] - p[1]) * VALLEY_PULL];
    });
  }
  return path;
}

/**
 * Query. Rivers from the uplands down to the sea or a lake: each follows low ground (a router with a cost on height over the sea), keeps SITE_RESERVE blocks from every site,
 * and carries a water level that only ever falls (a river never runs uphill), at least a block under the ground beside it.
 *
 * @param {object} land - natural createLand() @param {(x: number, z: number) => boolean} blocked - true inside a town's footprint (see footprintOf): rivers keep out of it
 * @returns {Array<{pts: number[][], half: number}>} pts = [x, z, water level]
 */
export function makeRivers(land, blocked) {
  const sources = [], G = 16;
  for (let z = MAP_MARGIN / 2; z <= MAP_BLOCKS - MAP_MARGIN / 2; z += G) for (let x = MAP_MARGIN / 2; x <= MAP_BLOCKS - MAP_MARGIN / 2; x += G) {
    const h = land.heightAt(x, z), u = land.up(x, z);
    if (!land.isWater(x, z) && u >= SOURCE_UP[0] && u <= SOURCE_UP[1] && h >= SOURCE_H[0] && h <= SOURCE_H[1] && !blocked(x, z)) sources.push([x, z, h]);
  }
  sources.sort((a, b) => b[2] - a[2] || a[0] - b[0] || a[1] - b[1]);
  const picked = [];
  for (const s of sources) if (picked.length < RIVER_COUNT && picked.every(p => Math.hypot(p[0] - s[0], p[1] - s[1]) >= SOURCE_GAP)) picked.push(s);
  const box = {x0: 0, z0: 0, x1: MAP_BLOCKS, z1: MAP_BLOCKS, step: RIVER_STEP};
  const rivers = [];
  for (const [sx, sz] of picked) {
    const salt = rivers.length + 1, joinTo = rivers.length ? nearestLine(rivers, RIVER_STEP) : () => null;
    const cost = (x, z) => {
      if (blocked(x, z)) return Infinity;
      const h = land.heightAt(Math.round(x), Math.round(z));
      return (land.isWater(Math.round(x), Math.round(z)) ? 1 : 1 + Math.max(0, h - SEA) * RIVER_LOW_COST + land.groundSlope(Math.round(x), Math.round(z)));
    };
    // to the nearest water a river can reach, or to a river already made (a tributary joins it)
    let path = routeOver([sx, sz], (x, z) => (land.isWater(Math.round(x), Math.round(z)) && !blocked(x, z)) || !!joinTo(x, z), cost, box);
    if (!path || path.length < 3) continue; // no route, or the source already touches water or a river: nothing to make
    const end = path[path.length - 1], joined = joinTo(end[0], end[1]);
    path = splitEvenly(path, Math.max(2, Math.round((path.length - 1) * RIVER_STEP / MEANDER_STEP)));
    path = pullToValley(land, blocked, path);
    path = meander(meander(meander(path, MEANDER_AMP, MEANDER_WAVE, salt), MEANDER_AMP_MID, MEANDER_WAVE_MID, salt + 20), MEANDER_AMP_FINE, MEANDER_WAVE_FINE, salt + 40);
    for (let pass = 0; pass < RIVER_SMOOTH_PASSES; pass++) path = chaikin(path); // cut the corners
    let level = Infinity, length = 0;
    const pts = [];
    for (let i = 0; i < path.length; i++) {
      const [x, z] = path[i], px = Math.round(x), pz = Math.round(z);
      if (i > 0) length += Math.hypot(x - path[i - 1][0], z - path[i - 1][1]);
      if (land.isWater(px, pz)) { pts.push([r1(x), r1(z), SEA]); break; } // the mouth: the sea or lake level
      if (i === path.length - 1 && joined) { pts.push([r1(x), r1(z), Math.min(level, joined.at[2])]); break; } // the mouth in another river
      let low = Infinity; for (let a = 0; a < 8; a++) low = Math.min(low, land.heightAt(Math.round(px + Math.cos(a * Math.PI / 4) * 6), Math.round(pz + Math.sin(a * Math.PI / 4) * 6)));
      level = Math.max(SEA, Math.min(level, Math.min(land.heightAt(px, pz), low) - 1));
      pts.push([r1(x), r1(z), level]);
    }
    if (pts.length > 3) rivers.push({pts, half: Math.min(HALF_MAX, HALF_BASE + length / HALF_PER_BLOCK)});
  }
  return rivers;
}

/**
 * Query. Road paths between towns: for each edge the cheapest path over the land (valleys, passes, fords), smoothed and cut into the edge's own number of sim segments.
 *
 * @param {object} land - createLand({rivers}) (pads off: the roads stop at the towns anyway)
 * @param {Array<{a: number, b: number, segments: any[]}>} edges - snapshot edges @param {Array<{id: number, cx: number, cz: number}>} towns - plan towns
 * @returns {Object<string, number[][]>} "a-b" -> segments + 1 points [x, z]
 */
export function routeRoads(land, edges, towns) {
  const byId = Object.fromEntries(towns.map(t => [t.id, t])), box = {x0: 0, z0: 0, x1: MAP_BLOCKS, z1: MAP_BLOCKS, step: ROAD_STEP}, out = {};
  for (const e of edges) {
    const A = byId[e.a], B = byId[e.b];
    if (!A || !B) continue;
    let path = routeOver([A.cx, A.cz], [B.cx, B.cz], (x, z) => land.roadCost(Math.round(x), Math.round(z)), box);
    if (!path) throw new Error(`frontier land: no road from town ${e.a} to ${e.b}`);
    path = [[A.cx, A.cz], ...path.slice(1, -1), [B.cx, B.cz]];
    for (let pass = 0; pass < SMOOTH_PASSES; pass++) path = path.map((p, i) => (i === 0 || i === path.length - 1 ? p : [(path[i - 1][0] + p[0] * 2 + path[i + 1][0]) / 4, (path[i - 1][1] + p[1] * 2 + path[i + 1][1]) / 4]));
    out[`${e.a}-${e.b}`] = splitEvenly(path, e.segments.length).map(p => [r1(p[0]), r1(p[1])]);
  }
  return out;
}

/**
 * Pure function. A test for "inside a town's footprint" over the plan towns (footprint.js: lots, square and wall ring, the gaps between lots filled), grown by `margin` blocks.
 *
 * @param {object[]} towns - plan towns @param {number} margin - blocks
 * @returns {(x: number, z: number) => boolean}
 * @example footprintOf([{cx: 0, cz: 0, square: [-9, -9, 6, 6], lots: [], wall: 0}], 2)(8, 0) // true
 * @example footprintOf([{cx: 0, cz: 0, square: [-9, -9, 6, 6], lots: [], wall: 0}], 2)(60, 0) // false
 */
export function footprintOf(towns, margin) {
  const fields = towns.map(t => footprintDistance(t, margin + 1));
  return (x, z) => fields.some(f => f(x, z) <= margin);
}

/** Query. The natural land for the maker: no pads, no rivers. */
export const naturalLand = () => createLand();

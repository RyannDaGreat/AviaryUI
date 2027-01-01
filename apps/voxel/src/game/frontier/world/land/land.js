/**
 * The land of the varied Frontier: the game's normal generator (terrain.js, one fixed seed and era) reshaped in two ways only: flat pads under the planned towns
 * (graded into the natural ground) and rivers (channels cut into the ground, water laid in them). Everything else is the ordinary world: coasts, lakes, forests of
 * every biome, hills, massifs with passes, snow lines. This file is also the QUERY INTERFACE the sim's site picker, the road router and the painters ask
 * (agents/.scratchpad/terrain2/interface.txt). Runs in the world workers and on the main thread: no DOM, no three.js.
 *
 * Glossary: pad = the flat ground at TOWN_Y under a town's market square (lots, lanes and walls stand at their own levels: paint.js levelLots), graded into the natural ground over 24 to PAD_FADE_MAX blocks (wider where the ground differs more, with a wobbling edge); natural = the land without pads (rivers included);
 * sim biome = one of plains, forest, hills, coast, desert, snow (the sim's and paint.js's labels); res = the sim's site richness {fertile, fish, forest, stone, ore}, 0..1.
 * Every number here is invented and not approved by owner.
 */
import {createShapedTerrain} from "../../../terrain.js";
import {BIOME} from "../../../biomes.js";
import {SEA} from "../../../constants.js";
import {ERA_TOKYO} from "../../../world/era.js";
import {smoothstep, clamp, lerp} from "../../../noise.js";
import {TREE_DENSITY} from "../../../nature/species.js";
import {nearestLine, valueNoise} from "./geometry.js";
import {footprintDistance} from "./footprint.js";

/** The world seed and era of the varied Frontier. The era is pinned (not CURRENT_ERA) so a later era never moves the towns' ground. */
export const LAND = {seed: "frontierland55", era: ERA_TOKYO};
/** y of the top block of a town pad (= paint.js GROUND_Y). */
export const TOWN_Y = 40;
/** Pad height in the profile: half a block above the top block, because a column is solid up to the highest y under the profile height (terrain.js solidTerrain). */
const PAD_PROFILE_H = TOWN_Y + 0.5;
/**
 * Grading of a pad into the natural ground: the least width (blocks), the extra width per block the natural ground is above or below the pad (so a 20 block rise is
 * eased over 64 blocks, not 24), the most width (the pad's distance field is built to this reach: its memory is a grid of this many blocks round each town), and the
 * range of the noise that scales the width (so the edge of the grading wobbles instead of following the town's straight lines). Not approved by owner.
 */
export const PAD_FADE = 24, FADE_PER_RISE = 2, PAD_FADE_MAX = 56, WOBBLE = [0.75, 1.25], WOBBLE_WAVE = 40;
/** The farthest a pad reaches from a town's footprint: the widest grading with the widest wobble. Beyond it the ground is natural. */
export const PAD_REACH = PAD_FADE_MAX * WOBBLE[1];
/** Salt of the grading noise. */
const WOBBLE_SALT = 7;
/** Blocks of ground kept clear of trees past a town's flat ground (the painters' TREE_CLEAR). */
export const TREE_CLEAR_OUT = 6;
/** Ground steeper than this (blocks per block over GROUND_SPAN, 1 = 45 degrees) is too steep for a building: the town plan's streets bend round it. Not approved by owner. */
export const BUILD_SLOPE = 1;
/** A parcel whose ground rises and falls more than this (blocks, highest minus lowest over the parcel) is not given to a building: the lot would be cut and filled into a terrace with earth walls round the house (the town plan's site.steep hook). Not approved by owner. */
export const BUILD_RELIEF = 5;
/** River: depth of the channel under the water surface, blocks the bank takes to rise to the natural ground, and the half width of the water at the mouth. */
export const RIVER = {depth: 2, bank: 5};
/** Sim biome labels in the order the sim knows them. */
export const SIM_BIOMES = ["plains", "forest", "hills", "coast", "desert", "snow"];
/** Game biomes with soil a field can use, and those that count as snowy, dry or wooded land. */
const SOIL_BIOMES = new Set([BIOME.FLATS, BIOME.WOODS, BIOME.SAVANNA, BIOME.BLOOM, BIOME.WEALD, BIOME.DELL, BIOME.GLADE, BIOME.TAIGA, BIOME.NEEDLE]);
const SNOW_BIOMES = new Set([BIOME.FROST, BIOME.TAIGA, BIOME.PEAKS]), DRY_BIOMES = new Set([BIOME.DUNES, BIOME.MESA, BIOME.OASIS, BIOME.SAVANNA]), WOOD_BIOMES = new Set([BIOME.WOODS, BIOME.WEALD, BIOME.NEEDLE, BIOME.BOG, BIOME.TAIGA, BIOME.DELL]);
/** Disc samples: grid step (blocks) of a resource average, and the radius of the "near" lookups (rock, water, trees). */
const SAMPLE_STEP = 6, NEAR = 8, WATER_NEAR = 12, TREE_NEAR = 6;
/** Slope (blocks per block) above which ground is rock-like, and below which it is a field. */
const ROCK_SLOPE = 0.7, FIELD_SLOPE = 0.35, GROUND_SPAN = 3;
/** Mountain uplift (blocks, terrain profile rel.up) that counts as hills (HILLS_UP), as mountain root (ORE_UP) and the road cost scale. */
const HILLS_UP = 6, ORE_UP = 10;
/** Share of a disc that must be one kind of land to name the site's sim biome. */
const MAJORITY = 0.4;
/** Road cost per block: plain ground, per unit of slope, and a river ford (a bridge); water of the sea or a lake is impassable. */
const ROAD = {base: 1, slope: 10, ford: 12};

/**
 * Pure function. The pad's effect on one column: the height after grading and how strongly it was reshaped.
 *
 * @param {number} natural - natural profile height @param {number} out - blocks outside the pad's flat ground (negative inside)
 * @param {number} [wobble] - scale of the grading width, 1 = as is
 * @returns {{h: number, w: number}}
 * @example padHeight(55, -3) // {h: 40.5, w: 1}
 * @example padHeight(41, PAD_REACH).h // 41
 * @example padHeight(60.5, 20).h > 50 // true: a 20 block rise is eased over more than 20 blocks
 */
export function padHeight(natural, out, wobble = 1) {
  const width = Math.min(PAD_FADE_MAX, PAD_FADE + FADE_PER_RISE * Math.abs(natural - PAD_PROFILE_H)) * wobble;
  const w = 1 - smoothstep(0, width, out);
  return {h: lerp(natural, PAD_PROFILE_H, w), w};
}

/** How far (blocks) from a town site the ground is checked for the town plan: no bound. The bound (160 before) only saved the cost of the slope and water tests far from every town, and a grown town outran it (a lot 179 blocks out was never judged: 12 houses and shops on slopes steeper than BUILD_RELIEF). Not approved by owner. */
export const BLOCK_RANGE = Infinity;

/**
 * Pure function. The town plan's `site.blocked` hook from a land's blocked test: ground is only blocked within BLOCK_RANGE of a town site.
 *
 * @param {(x: number, z: number) => boolean} blocked - land.blocked @param {Array<{x: number, z: number}>} sites - town sites, blocks
 * @returns {(x: number, z: number) => boolean}
 * @example siteBlocked(() => true, [{x: 0, z: 0}])(10, 10) // true
 * @example siteBlocked(() => true, [{x: 0, z: 0}])(500, 0) // false
 */
export const siteBlocked = (blocked, sites) => (x, z) => sites.some(s => Math.hypot(s.x - x, s.z - z) < BLOCK_RANGE) && blocked(x, z);

/**
 * Pure function. The town plan's `site.steep` hook from a land's relief test: a rectangle is steep only within BLOCK_RANGE of a town site (its middle decides).
 *
 * @param {(x0: number, z0: number, x1: number, z1: number) => boolean} steep - land.steepIn @param {Array<{x: number, z: number}>} sites - town sites, blocks
 * @returns {(rect: number[]) => boolean} rect = [x0, z0, x1, z1]
 * @example siteSteep(() => true, [{x: 0, z: 0}])([5, 5, 9, 9]) // true
 * @example siteSteep(() => true, [{x: 0, z: 0}])([500, 5, 509, 9]) // false
 */
export const siteSteep = (steep, sites) => ([x0, z0, x1, z1]) => sites.some(s => Math.hypot(s.x - (x0 + x1) / 2, s.z - (z0 + z1) / 2) < BLOCK_RANGE) && steep(x0, z0, x1, z1);

/**
 * Pure function. The height of a column next to a river and how strongly the river reshaped it.
 *
 * @param {number} natural - natural profile height @param {number} d - distance to the river's middle line @param {number} level - y of the water surface @param {number} half - half width of the water
 * @returns {{h: number, w: number}}
 * @example riverHeight(45, 0, 40, 3) // {h: 38.5, w: 1}  (channel floor: level - depth + 0.5)
 * @example riverHeight(45, 40, 40, 3) // {h: 45, w: 0}
 */
export function riverHeight(natural, d, level, half) {
  const t = smoothstep(half, half + RIVER.bank, d), bed = level - RIVER.depth + 0.5;
  return {h: Math.min(natural, lerp(bed, Math.max(natural, bed), t)), w: 1 - t};
}

/**
 * Query. Creates the land: the generator and the queries of the interface.
 *
 * @param {{rivers?: Array<{pts: number[][], half: number}>, towns?: Array<{cx: number, cz: number, reach: number, wall: number}>, pads?: boolean}} [options] -
 *   rivers: polylines of [x, z, water level] (half = half width of the water); towns: the pads' places; pads: false leaves the natural ground under towns (the town planner cuts its own terraces)
 * @returns {object} land: terrain (the generator), the queries of interface.txt, TOWN_Y, PAD_FADE
 */
export function createLand({rivers = [], towns = [], pads = true} = {}) {
  const near = rivers.length ? nearestLine(rivers, 64) : () => null, riverHalf = rivers.map(r => r.half);
  const fields = towns.map(t => footprintDistance(t, PAD_REACH)); // each town's flat ground: its market square (footprint.js)
  /** Query. Blocks outside the nearest town's footprint (0 inside it, Infinity beyond a pad's reach). */
  const padOut = (x, z) => { let m = Infinity; for (const f of fields) m = Math.min(m, f(x, z)); return m; };
  const riverAt = (x, z) => { const n = near(x, z); return n && !(pads && padOut(x, z) < PAD_REACH) && n.d <= riverHalf[n.line] + RIVER.bank ? {...n, half: riverHalf[n.line], level: n.at[2]} : null; };
  const pad = (x, z, h) => {
    let out = {h, w: 0};
    const r = riverAt(x, z);
    if (r) out = riverHeight(h, r.d, r.level, r.half);
    // a lake or sea bed (natural ground under SEA) is never raised: a pad stops at the water instead of filling it with straight edges
    if (pads && out.h >= SEA) { const o = padOut(x, z); if (o < PAD_REACH) { const p = padHeight(out.h, o, WOBBLE[0] + (WOBBLE[1] - WOBBLE[0]) * valueNoise(x, z, WOBBLE_WAVE, WOBBLE_SALT)); out = {h: p.h, w: Math.max(out.w, p.w)}; } }
    return out.w > 0 ? out : null;
  };
  const terrain = createShapedTerrain(LAND.seed, LAND.era, {pad, bare: true, calm: true});
  const surface = new Map(), surfaceKey = (x, z) => x * 262144 + z;

  const profileAt = (x, z) => terrain.profile(x, z);
  const heightAt = (x, z) => { const k = surfaceKey(x, z); let v = surface.get(k); if (v === undefined) { v = terrain.surfaceY(x, z); surface.set(k, v); } return v; };
  const waterAt = (x, z) => {
    const p = profileAt(x, z), r = riverAt(x, z), top = heightAt(x, z);
    if (r && top < r.level) return {surface: r.level, depth: r.level - top, kind: "river"};
    if (p.h < SEA - 0.5) return {surface: SEA, depth: SEA - top, kind: top < SEA - 12 ? "sea" : "lake"};
    return null;
  };
  /** Query. Steepest step of the walking surface to the four neighbours, blocks per block (1 = 45 degrees): what a walker meets (includes the small overhang ripples of the surface). */
  const slopeAt = (x, z) => { const h = heightAt(x, z); return Math.max(Math.abs(heightAt(x + 1, z) - h), Math.abs(heightAt(x - 1, z) - h), Math.abs(heightAt(x, z + 1) - h), Math.abs(heightAt(x, z - 1) - h)); };
  /** Query. Slope of the ground itself (the profile height, without the surface's ripples) over GROUND_SPAN blocks, blocks per block: what sites, fields and rock are judged by. */
  const groundSlope = (x, z) => { const h = profileAt(x, z).h; return Math.max(Math.abs(profileAt(x + GROUND_SPAN, z).h - h), Math.abs(profileAt(x - GROUND_SPAN, z).h - h), Math.abs(profileAt(x, z + GROUND_SPAN).h - h), Math.abs(profileAt(x, z - GROUND_SPAN).h - h)) / GROUND_SPAN; };
  /** Query. Whether a building may not stand here: water, or ground steeper than BUILD_SLOPE (the site.blocked hook of layout.js townPlan). Ask a land made without town pads: the plan is what the pads are made from. */
  const blocked = (x, z) => isWater(x, z) || groundSlope(x, z) > BUILD_SLOPE;
  /** Query. `blocked`, and also the shore blocks the generator fills with sea (paint.js waterAt: the surface under SEA, flat ground a block or two over the sea level included): what a town plan must keep its lots off. Picking town sites keeps using `blocked` (this one drops two of the eight sites). */
  const buildBlocked = (x, z) => blocked(x, z) || heightAt(x, z) < SEA;
  /** Query. Whether this cell is under water as paint.js waterAt judges it (water, or the shore blocks the generator fills with sea): where no lane may run. */
  const wetAt = (x, z) => isWater(x, z) || heightAt(x, z) < SEA;
  /** Query. Whether the ground over the rectangle [x0..x1] x [z0..z1] rises and falls more than BUILD_RELIEF blocks (highest minus lowest): the site.steep hook of layout.js. */
  const steepIn = (x0, z0, x1, z1) => { let lo = Infinity, hi = -Infinity; for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const h = heightAt(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h); } return hi - lo > BUILD_RELIEF; };
  const rawBiomeAt = (x, z) => profileAt(x, z).biome;
  /** Query. Mean of fn over the grid points of a disc. */
  const discMean = (x, z, r, step, fn) => { let sum = 0, n = 0; for (let dz = -r; dz <= r; dz += step) for (let dx = -r; dx <= r; dx += step) if (dx * dx + dz * dz <= r * r) { sum += fn(Math.round(x + dx), Math.round(z + dz)); n++; } return n ? sum / n : 0; };
  const up = (x, z) => profileAt(x, z).rel?.up ?? 0;
  const isWater = (x, z) => waterAt(x, z) !== null;
  const treeCover = (x, z) => clamp(discMean(x, z, TREE_NEAR, 3, (a, b) => (TREE_DENSITY[rawBiomeAt(a, b)] ?? 0) / TREE_DENSITY[BIOME.WOODS]), 0, 1);
  const stoneAt = (x, z) => discMean(x, z, NEAR, 4, (a, b) => (!isWater(a, b) && (groundSlope(a, b) > ROCK_SLOPE || up(a, b) > ORE_UP || rawBiomeAt(a, b) === BIOME.PEAKS || rawBiomeAt(a, b) === BIOME.MESA) ? 1 : 0));
  const oreAt = (x, z) => clamp(discMean(x, z, NEAR * 2, 4, (a, b) => (isWater(a, b) ? 0 : clamp(up(a, b) / (ORE_UP * 4), 0, 1))) * 2, 0, 1);
  const fertileAt = (x, z) => discMean(x, z, NEAR, 4, (a, b) => (!isWater(a, b) && SOIL_BIOMES.has(rawBiomeAt(a, b)) && groundSlope(a, b) < FIELD_SLOPE ? 1 : 0));
  const fishAt = (x, z) => clamp(discMean(x, z, WATER_NEAR, 3, (a, b) => (isWater(a, b) ? 1 : 0)) * 4, 0, 1);
  const walkable = (x, z) => !isWater(x, z) && slopeAt(x, z) <= 1;
  const roadCost = (x, z) => {
    const w = waterAt(x, z);
    if (w) return w.kind === "river" ? ROAD.base + ROAD.ford : Infinity;
    return ROAD.base + ROAD.slope * slopeAt(x, z);
  };
  /** Query. The sim's site richness around a point: each of fertile, fish, forest, stone, ore as the mean over a disc, 0..1. */
  const resourcesAround = (x, z, r) => ({
    fertile: clamp(discMean(x, z, r, SAMPLE_STEP, (a, b) => (!isWater(a, b) && SOIL_BIOMES.has(rawBiomeAt(a, b)) && groundSlope(a, b) < FIELD_SLOPE ? 1 : 0)) / 0.7, 0, 1),
    fish: clamp(discMean(x, z, r, SAMPLE_STEP, (a, b) => (isWater(a, b) ? 1 : 0)) * 5, 0, 1),
    forest: clamp(discMean(x, z, r, SAMPLE_STEP, (a, b) => (TREE_DENSITY[rawBiomeAt(a, b)] ?? 0) / TREE_DENSITY[BIOME.WOODS]) * 1.2, 0, 1),
    stone: clamp(discMean(x, z, r, SAMPLE_STEP, (a, b) => (!isWater(a, b) && (groundSlope(a, b) > ROCK_SLOPE || up(a, b) > ORE_UP) ? 1 : 0)) * 3, 0, 1),
    ore: clamp(discMean(x, z, r, SAMPLE_STEP, (a, b) => (isWater(a, b) ? 0 : clamp(up(a, b) / (ORE_UP * 4), 0, 1))) * 2.5, 0, 1),
  });
  /** Pure function. The sim biome label of one column from its game biome (the label the painters use for the ground blocks of a road). */
  const simBiomeOfColumn = (biome, water) => (water ? "coast" : SNOW_BIOMES.has(biome) ? "snow" : DRY_BIOMES.has(biome) ? "desert" : WOOD_BIOMES.has(biome) ? "forest" : "plains");
  /** Query. The sim biome label of a point, from the land within r blocks: coast (water near), hills (uplift), snow, desert, forest, else plains. */
  const simBiomeOver = (x, z, r) => {
    const share = fn => discMean(x, z, r, SAMPLE_STEP, (a, b) => (fn(a, b) ? 1 : 0));
    if (share(isWater) > 0.1) return "coast";
    if (share((a, b) => up(a, b) > HILLS_UP) > MAJORITY) return "hills";
    if (share((a, b) => SNOW_BIOMES.has(rawBiomeAt(a, b))) > MAJORITY) return "snow";
    if (share((a, b) => DRY_BIOMES.has(rawBiomeAt(a, b))) > MAJORITY) return "desert";
    if (share((a, b) => WOOD_BIOMES.has(rawBiomeAt(a, b))) > MAJORITY) return "forest";
    return "plains";
  };
  return {
    terrain, TOWN_Y, PAD_FADE, PAD_REACH, rivers, towns, padsOn: pads,
    heightAt, waterAt, slopeAt, groundSlope, blocked, buildBlocked, wetAt, steepIn, rawBiomeAt, treeCover, stoneAt, oreAt, fertileAt, fishAt, walkable, roadCost, resourcesAround, simBiomeOver,
    biomeAt: (x, z) => simBiomeOfColumn(rawBiomeAt(x, z), isWater(x, z)),
    riverAt, padOut,
    profile: profileAt, isWater, up,
  };
}

/**
 * The world generator. A world is a pure function of its seed: terrain with overhangs and arches, canyons, floating islands,
 * caverns with lakes, lava and glowing regions, ores, flora, trees and structures. `createTerrain(seed)` returns the
 * generator; the same object type runs in the workers (whole columns) and on the main thread (biome and height queries).
 */
import {parseAgeSeed} from "./ages/catalog.js";
import {createAgeTerrain} from "./ages/terrainAge.js";
import {ID, blocks} from "./blocks.js";
import {CS, SEA, MIN_Y, MAX_Y, GEN_MIN_H, NO_GROUND, colIndex} from "./constants.js";
import {createDeep} from "./deep/index.js";
import {createVast} from "./vast/index.js";
import {BIOME} from "./biomes.js";
import {makeNoise, fbm2, hash3, rand01, rng, smoothstep, seedToInt, clamp} from "./noise.js";
import {ERA_OLD, ERA_TERRAIN, ERA_QUIET, ERA_GEOLOGY, atLeast} from "./world/era.js";
import {quietSpawns} from "./world/crowd.js";
import {createMassifs, weathered} from "./relief/massifs.js";
import {rockBlock, slopeTop, isSoft, volcanoTop} from "./relief/rock.js";
import {buildTree} from "./trees.js";
import {placeStructures, structureTop} from "./structures.js";
import {afterPassRange} from "./structures/afterpass.js";
import {createRegions} from "./regions.js";
import {regionSeason, snowShare, snowLift, autumnOf, leafTint, seasonBloom, SNOW_BIOMES_WINTER, ALPINE_SNOW_FROM} from "./seasons.js";
import {landmarkShape, landmarkBlock} from "./landmarks/index.js";
import {TREE_DENSITY, COPSE_GAIN, SHORE_HEIGHT, speciesFor, isOpenBiome, baseWood} from "./nature/species.js";
import {treeReach} from "./nature/trees.js";
import {isGrassGround, turfFor, coverFor, bloomGain, seabedCover} from "./nature/flora.js";
import {coverSnow} from "./nature/snow.js";
import {columnContext, growCluster, growCurtain, lakeNear} from "./formations/gen.js";
import {frostFringe} from "./formations/frost.js";
import {SHORE, classifyShore, shoreGround, FETCH_RAYS, RISE_RAY, hasTidePools, TIDE_POOL_CHANCE} from "./nature/shore.js";
import {understory} from "./nature/understory.js";
import {terrainOf as frontTerrainOf} from "./front/site.js";
import {withInteriors} from "./tardis/sites.js";
import {TARDIS_ID} from "./tardis/catalog.js";
import {fillAt, FILL_WATER, FILL_LAVA, FILL_NONE, settleColumnLiquids} from "./fluidgen.js";
import {moonCover, mushroomTree, moonTreeKind, MOON_TREE_DENSITY, MOON_REACH, caveSurface2, decorateCaveCell, decorateLakeBed, decorateCrystalCell, decorateCrystalWall, roomForBig, placeGeode, zoneHues, HUE_ZONE, REGION, LUSH_Y, ICE_Y} from "./biomes2/worldgen.js";

/** Island cells are this wide; at most one island per cell, always fully inside it. */
const ISLAND_CELL = 160;
/**
 * Archipelago field: low-frequency noise over island cells (one feature about 1 / ISLAND_ARCH_SCALE cells = 1300 blocks wide). Where it is under ISLAND_ARCH_FROM the sky is open (no
 * islands), above ISLAND_ARCH_TO a cell holds an island with probability ISLAND_CHANCE, in between the chance rises smoothly (variety295: a region of sky is either empty or an archipelago,
 * where it used to be an island in two cells of five everywhere).
 */
const ISLAND_ARCH_SCALE = 0.12, ISLAND_ARCH_FROM = 0.05, ISLAND_ARCH_TO = 0.5, ISLAND_CHANCE = 0.45;
/**
 * Altitude: each region of sky floats at its own height. The centre height of an island is ISLAND_Y_MIN + ISLAND_Y_SPAN * band ^ ISLAND_Y_CURVE (band 0..1 from a second low-frequency noise
 * field with the same scale as the archipelago field, a different offset) plus a scatter of -ISLAND_Y_SCATTER_LOW .. +ISLAND_Y_SCATTER_HIGH between neighbours. The curve keeps most regions
 * low enough to reach (a coaster hops from island to island) and leaves a few regions far above the clouds. The column generator grows a column to its tallest island, so there is no height cap.
 */
const ISLAND_Y_MIN = 92, ISLAND_Y_SPAN = 150, ISLAND_Y_CURVE = 2, ISLAND_Y_SCATTER_LOW = 8, ISLAND_Y_SCATTER_HIGH = 22, ISLAND_ALT_OFFSET = [311, -97];
/** Radius: ISLAND_R_MIN + ISLAND_R_SPAN * u ^ ISLAND_R_CURVE for u in 0..1: many small islands, a few broad ones (a cell is 160 wide, so a radius over 70 would not fit). */
const ISLAND_R_MIN = 9, ISLAND_R_SPAN = 46, ISLAND_R_CURVE = 2.2;
/** Rock under the middle: ISLAND_THICK_MIN + ISLAND_THICK_SPAN * u + ISLAND_THICK_PER_R * radius (broad islands are deeper, as real ones taper like a cone). */
const ISLAND_THICK_MIN = 5, ISLAND_THICK_SPAN = 12, ISLAND_THICK_PER_R = 0.22;
/** Lava fills caves at and below this y (varies a little with noise). */
const LAVA_Y = 9;
/**
 * Cave lakes (see caveLevels): where the lake field is on, cave water reaches LAKE_LOW .. LAKE_LOW + LAKE_SPAN; at the edge of a lake
 * region the level sinks to the lava over LAKE_EDGE of the field's range, so neighbouring columns differ by about one block and the
 * steps between them become low rims (rimstone) instead of walls of standing water.
 */
const LAKE_FROM = -0.15, LAKE_EDGE = 0.3, LAKE_LOW = 15, LAKE_SPAN = 10;
/** Caves under coastal ground flood to the sea; the level sinks this many blocks per block the ground rises above the sea (see caveLevels). */
const COAST_SINK = 3;
/** An open cell under open sky deeper than this under its column's ground is a hole, not sea (seaUnderSky): the deepest the ground's ripples reach (solidTerrain opens cells down to 14 under the profile height); anything deeper is a cave opening. */
const SKY_HOLE_DEPTH = 14;
/** Cave floors below this y belong to the ember region. */
const EMBER_Y = 13;
/**
 * Era 5 ground (relief/). Slope is the steepest change of the profile height between a column and its four neighbours, blocks per block (1 is 45 degrees).
 * Soil does not lie on ground steeper than SOIL_SLOPE (bare rock); above the tree line loose rock (scree) lies from SCREE_SLOPE up.
 */
const SOIL_SLOPE = 1, SCREE_SLOPE = 0.6;
/** Share of the steep walls outside massifs (sinkholes, craters) that is mossy stone. */
const MOSSY_WALL = 0.35;
/** Era 5: the soft beds of a massif wear back into rock shelters: the overhang noise is this much stronger in them. */
const SHELTER_GAIN = 2, SHELTER_FROM_W = 0.15;
/**
 * Era 5: the hills are 170 blocks wide with 2 octaves (eras 1 to 4: 80 blocks, 4 octaves). Same height (6 to 13 blocks), but every octave of noise adds the same
 * slope as the one before, so the old hills were a hummock field: mean slope 22 degrees and one column in five steeper than 30 where it was humid (agents/reports/terrain295.md).
 */
const HILL_SCALE = 170, HILL_OCTAVES = 2;
/** Era 5: canyons are not cut where a massif has risen more than this many blocks (they would cut across its beds). */
const MASSIF_NO_CANYON = 12;
/** Era 5: a gentle swell under all land: amplitude in blocks and scale in blocks (rounded hills between the mountains). */
const SWELL_AMP = 9, SWELL_SCALE = 330;
/** Era 5: a boulder rests on a scree slope with this chance per column; boulders stay inside their column, so no chunk edge cuts one. */
const BOULDER_CHANCE = 0.012;
/** Names of the noise fields (each seeded separately). */
const NOISE_NAMES = ["cont", "temp", "humid", "ridge", "mmask", "hills", "amp", "over", "canm", "canw", "cand", "cana", "isl", "islt", "c1", "c2", "sa", "sb", "lava", "lake", "lakem", "rc", "rf", "rd", "strata", "flora", "tint", "patch", "copse", "giant", "drift", "rx"];
/** How many neighbours (columns) away trees may reach into this column. */
const TREE_NEIGHBOURS = 1;
/** Tree attempts per column. A tree attempt plants with the biome's density (nature/species.js). */
const TREE_ATTEMPTS = 24;
/** Share of tree attempts that actually plant a tree on a floating island. Islands are small, so a forest hides the ground and the view. */
const ISLAND_TREE_CHANCE = 0.23; // was 0.4 with 14 attempts per column: the same trees per island now that a column makes 24 attempts
const UINT32_RANGE = 4294967296;
/** The most a tree may reach into a neighbour column (see TREE_REACH in nature/trees.js), used to drop far attempts before looking up the ground. */
const TREE_REACH_MAX = 12;
/** A fallen log needs ground that varies by at most this many blocks over 4 blocks either way. */
const LOG_SLOPE = 2;
/** Open land far from any copse keeps this share of its biome density (see treeDensity). */
const COPSE_FLOOR = 0.25;
/** Shore cells are 2^SHORE_CELL_SHIFT blocks wide; the cache is cleared at this many cells (memory only: any cell is measured again on demand). Water lies below SEA minus SEA_EDGE (the bay rule of pickBiome). */
const SHORE_CELL_SHIFT = 3, SHORE_CELL = 8, SHORE_CACHE_MAX = 20000, SEA_EDGE = 0.5;
/** The eight compass directions as unit steps, used to measure fetch and rise. */
const RAY_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071]];
/** Taiga water freezes where the ice field (scale in blocks) is above this value. */
const TAIGA_ICE_SCALE = 40, TAIGA_ICE_FROM = 0.45;
/** Savanna ground is bare dirt where the flora noise is above this (patches of dry ground between grass). */
const SAVANNA_BARE_ABOVE = 0.05;
/** Oasis ground is sand inside this share of the radius; sinkhole walls start here; crater rim lies between the two crater numbers. */
const OASIS_SAND_SHARE = 0.6, SINKHOLE_WALL_FROM = 0.5, CRATER_RIM_FROM = 0.65, CRATER_RIM_TO = 0.92;
/** Depth in blocks of a sinkhole or oasis pond. */
const POND_DEPTH = 2;
/** A glade grows no trees inside this share of its radius. */
const GLADE_OPEN_TO = 0.9;
/** Scale in blocks of the drift noise and of the taiga snow patches (where snow lies and how deep: seasons.js snowShare). */
const DRIFT_SCALE = 12, TAIGA_SNOW_SCALE = 50;
/** The four corner cells of a column, as offsets from its first cell: where a column's seasons are looked up. */
const COLUMN_CORNERS = [[0, 0], [CS - 1, 0], [0, CS - 1], [CS - 1, CS - 1]];
/** A cave ceiling of dirt or grass within this many blocks of the surface grows hanging roots with this chance per cell. */
const ROOT_DEPTH = 8, ROOT_CHANCE = 0.18;
/** Scale in blocks of the patches kelp forests and lily pad fields grow in. */
const SEABED_PATCH_SCALE = 10;
/** Seabed cells this shallow (or less) can hold lily pads, so only they need the freshwater check. Equals SHALLOW_LILY_DEPTH in nature/flora.js. */
const FRESH_CHECK_DEPTH = 4;

const AIR = 0;
/** Caves and cave regions stop at this height (the 2.1 world height): land above it is rock with overhangs near the surface, so a tall mountain costs no 3D cave noise. */
const CAVE_TOP = GEN_MIN_H;
/** Room left over the highest land of a column for trees (the tallest grow about 40 blocks) and what structures build on high ground. A structure that builds higher must raise it. */
const GEN_HEADROOM = 64;
/** Cells this far under the lowest profile height of a column, and above CAVE_TOP, are plain stone (no overhang, cave, strata or soil reaches them): whole layers are filled at once, so a mountain thousands of blocks tall costs little more than a hill. */
const INTERIOR_DEPTH = 80;

/**
 * Query. Creates a terrain generator for a seed.
 *
 * @param {number|string} seedValue
 * @param {number} [era] - the world era (world/era.js): which generation of placement rules the world runs; worlds saved before eras are ERA_OLD
 * @returns {object} generator: era, profile(x,z), biomeAt(x,z), seasonAt(x,z), surfaceY(x,z), generateColumn(cx,cz)
 */
export function createTerrain(seedValue, era = ERA_OLD) {
  const terrain = makeTerrain(seedValue, era);
  return parseAgeSeed(seedValue)?.[0] === TARDIS_ID ? terrain : withInteriors(terrain); // the insides of the Tardises lie in a far region of every world (tardis/sites.js); the old pocket world of saves made before is its own
}

/**
 * Query. A terrain generator whose ground is reshaped by the caller (the varied Frontier, frontier/world/land/): the same generator as an ordinary world of that era, plus
 * `shaping.pad(x, z, h)`, which may return {h, w} (the final profile height, and how strongly it was reshaped, 0..1; overhangs and canyons fade out with w), `shaping.calm` (the calm massif field: broad walkable mountains, relief/massifs.js) and `shaping.bare`,
 * which leaves out the structures (villages, ruins, dungeons) so the caller's own towns stand alone. No interiors (tardis) wrapper.
 *
 * @param {number|string} seedValue
 * @param {number} era
 * @param {{pad?: (x: number, z: number, h: number) => ({h: number, w: number}|null), bare?: boolean, calm?: boolean}} shaping
 * @returns {object} generator, as createTerrain
 */
export const createShapedTerrain = (seedValue, era, shaping) => makeTerrain(seedValue, era, shaping);

/** Query. The terrain of a world without the interiors (see createTerrain). */
function makeTerrain(seedValue, era, shaping = null) {
  if (parseAgeSeed(seedValue)) return createAgeTerrain(seedValue, era); // a linked world (ages/): its own generator
  const seed = seedToInt(seedValue);
  const N = Object.fromEntries(NOISE_NAMES.map(k => [k, makeNoise(seed, k)]));
  const profiles = new Map();
  const islands = new Map();
  const hashAt = (x, y, z, salt) => hash3(seed + salt, x, y, z);
  /** Smooth climate fields (the regions pick biomes whose climate is near theirs). */
  const climateAt = (x, z) => ({temp: fbm2(N.temp.n2, x / 700, z / 700, 2), humid: fbm2(N.humid.n2, x / 650, z / 650, 2)});
  const regions = createRegions(seed, climateAt, regionSeason);
  /** Era 5 and later: the massif field (relief/massifs.js) replaces the ridge fins of eras 1 to 4. Older eras have none, so their profile code runs as it always did. */
  const relief = era >= ERA_TERRAIN ? createMassifs(seed, climateAt, N.mmask.n2, era >= ERA_GEOLOGY, !!shaping?.calm) : null;
  /** Query. The season of the region at a point (seasons.js). */
  const seasonAt = (x, z) => regions.regionAt(x, z).region.season;
  /** Pure function of the field. Noise of a named field mapped to 0..1 with a wider spread than raw simplex noise (which rarely leaves +-0.6). */
  const field01 = (name, x, z, scale) => clamp(0.5 + 0.62 * N[name].n2(x / scale, z / scale), 0, 1);
  /** Scales in blocks of the grass tint, flower patch, copse, giant and autumn fields. */
  const TINT_SCALE = 55, PATCH_SCALE = 8, COPSE_SCALE = 70, GIANT_SCALE = 160, AUTUMN_SCALE = 180;
  /** Query. How far a grove has turned to autumn colours, 0..1: the patch noise on a large scale, turned only in fall regions (seasons.js autumnOf). */
  const autumnAt = (x, z, season) => autumnOf(season, field01("patch", x + 4000, z, AUTUMN_SCALE));

  /** Shore classes by 8-block cell (the class is measured once at the cell's middle, so it never depends on which column asks first). */
  const shoreCache = new Map();
  /** Query (cached). The shore class (see nature/shore.js) of the 8-block cell holding (x, z): open sea fetch, rise of the land behind and climate measured from the cell's middle. */
  function shoreClassAt(x, z) {
    const cx = x >> SHORE_CELL_SHIFT, cz = z >> SHORE_CELL_SHIFT, key = cx * 262144 + cz;
    const hit = shoreCache.get(key);
    if (hit) return hit;
    const mx = (cx << SHORE_CELL_SHIFT) + SHORE_CELL / 2, mz = (cz << SHORE_CELL_SHIFT) + SHORE_CELL / 2;
    const mid = profile(mx, mz);
    let open = 0, rise = 0, land = 0;
    for (const [dx, dz] of RAY_DIRS) {
      if (FETCH_RAYS.every(d => profile(mx + dx * d, mz + dz * d).h < SEA - SEA_EDGE)) open++;
      const inland = profile(mx + dx * RISE_RAY, mz + dz * RISE_RAY).h;
      if (inland >= SEA - SEA_EDGE) { land++; rise += Math.max(0, inland - mid.h); }
    }
    const shore = classifyShore({fetch: open / RAY_DIRS.length, rise: land ? rise / land : 0, temp: mid.temp, humid: mid.humid, biome: mid.reg.biome});
    if (shoreCache.size > SHORE_CACHE_MAX) shoreCache.clear();
    shoreCache.set(key, shore);
    return shore;
  }

  /** Open-water fetch by 8-block cell (a number 0..1 per cell). */
  const fetchCache = new Map();
  /**
   * Query (cached). How open the water at (x, z) is, 0..1: the share of the 8 compass rays that run over water for FETCH_RAYS blocks (the fetch of shoreClassAt, measured
   * from the middle of the 8-block cell). Near 0 a lake or a pond with land close on every side, from OPEN_FETCH (nature/shore.js) the open sea. Water kinds (waters/kinds.js) use it to tell a lake from the sea.
   */
  function openFetchAt(x, z) {
    const cx = x >> SHORE_CELL_SHIFT, cz = z >> SHORE_CELL_SHIFT, key = cx * 262144 + cz;
    const hit = fetchCache.get(key);
    if (hit !== undefined) return hit;
    const mx = (cx << SHORE_CELL_SHIFT) + SHORE_CELL / 2, mz = (cz << SHORE_CELL_SHIFT) + SHORE_CELL / 2;
    let open = 0;
    for (const [dx, dz] of RAY_DIRS) if (FETCH_RAYS.every(d => profile(mx + dx * d, mz + dz * d).h < SEA - SEA_EDGE)) open++;
    const fetch = open / RAY_DIRS.length;
    if (fetchCache.size > SHORE_CACHE_MAX) fetchCache.clear();
    fetchCache.set(key, fetch);
    return fetch;
  }

  /* ---------- floating islands ---------- */
  /**
   * Query (cached). Island parameters of an island cell, or null when the cell has none.
   * @param {number} ix - island cell x
   * @param {number} iz - island cell z
   */
  function islandCell(ix, iz) {
    const key = ix * 100003 + iz;
    if (islands.has(key)) return islands.get(key);
    const r = rng(hash3(seed, ix, iz, 7001));
    let isl = null;
    const arch = smoothstep(ISLAND_ARCH_FROM, ISLAND_ARCH_TO, N.isl.n2(ix * ISLAND_ARCH_SCALE, iz * ISLAND_ARCH_SCALE));
    if (r() < ISLAND_CHANCE * arch) {
      const R = ISLAND_R_MIN + ISLAND_R_SPAN * r() ** ISLAND_R_CURVE;
      const cx = ix * ISLAND_CELL + R + 4 + r() * (ISLAND_CELL - 2 * R - 8);
      const cz = iz * ISLAND_CELL + R + 4 + r() * (ISLAND_CELL - 2 * R - 8);
      const band = 0.5 + 0.5 * N.isl.n2(ix * ISLAND_ARCH_SCALE + ISLAND_ALT_OFFSET[0], iz * ISLAND_ARCH_SCALE + ISLAND_ALT_OFFSET[1]);
      const yc = ISLAND_Y_MIN + ISLAND_Y_SPAN * clamp(band, 0, 1) ** ISLAND_Y_CURVE - ISLAND_Y_SCATTER_LOW + r() * (ISLAND_Y_SCATTER_LOW + ISLAND_Y_SCATTER_HIGH);
      const rolled = r() < 0.65 ? "meadow" : r() < 0.5 ? "frost" : "bloom";
      const kind = seasonAt(cx, cz) === "winter" ? "frost" : rolled === "frost" ? "meadow" : rolled; // snowy islands float over winter regions only
      const rim = r() * Math.PI * 2;
      isl = {cx, cz, R, yc, kind, thick: ISLAND_THICK_MIN + r() * ISLAND_THICK_SPAN + ISLAND_THICK_PER_R * R, id: hash3(seed, ix, iz, 7002), waterfall: r() < 0.6, rim,
        fx: Math.round(cx + Math.cos(rim) * (R - 1.5)), fz: Math.round(cz + Math.sin(rim) * (R - 1.5))};
    }
    islands.set(key, isl);
    return isl;
  }

  /**
   * Query. Island cross-section at a column: its solid range, or null.
   * @returns {{bot: number, top: number, r: number, isl: object}|null}
   */
  function islandAt(x, z) {
    const isl = islandCell(Math.floor(x / ISLAND_CELL), Math.floor(z / ISLAND_CELL));
    if (!isl) return null;
    const d = Math.hypot(x - isl.cx, z - isl.cz);
    if (d > isl.R) return null;
    const r = d / isl.R;
    const top = Math.floor(isl.yc + 2.5 * (1 - r * r) + 1.4 * N.islt.n2(x / 9, z / 9));
    const bot = Math.ceil(isl.yc - isl.thick * Math.pow(1 - r, 1.25) - 2.5 * N.islt.n2(x / 6 + 50, z / 6));
    return {bot, top, r, isl};
  }

  /**
   * Query. The floating islands that stand inside a box: every island whose middle is in [x0, z0, x1, z1] and that the world really builds (an island inside a
   * mountain is dropped, see profile). `top` is the highest solid block at its middle.
   *
   * @param {number[]} box - [x0, z0, x1, z1]
   * @returns {{x: number, z: number, R: number, top: number, bottom: number, thick: number, kind: string, id: number}[]} x, z: the middle; R: radius; thick: the rock under the middle
   */
  function islandsIn([x0, z0, x1, z1]) {
    const found = [];
    for (let iz = Math.floor((z0 - 40) / ISLAND_CELL); iz <= Math.floor((z1 + 40) / ISLAND_CELL); iz++) for (let ix = Math.floor((x0 - 40) / ISLAND_CELL); ix <= Math.floor((x1 + 40) / ISLAND_CELL); ix++) {
      const isl = islandCell(ix, iz);
      if (!isl || isl.cx < x0 || isl.cx > x1 || isl.cz < z0 || isl.cz > z1) continue;
      const at = islandAt(Math.round(isl.cx), Math.round(isl.cz));
      if (!at || profile(Math.round(isl.cx), Math.round(isl.cz)).isl === null) continue;
      found.push({x: isl.cx, z: isl.cz, R: isl.R, top: at.top, bottom: at.bot, thick: at.top - at.bot + 1, kind: isl.kind, id: isl.id});
    }
    return found;
  }

  /* ---------- 2D profile of a column of the world ---------- */
  /** Pure function of the inputs. The surface biome: the region's biome, except open sea and mountain tops which the height decides. */
  function pickBiome(h, regionBiome, mount, treeLine = 88) {
    if (h < SEA - 0.5) return BIOME.BAY;
    if (mount > 16 || h > treeLine) return BIOME.PEAKS;
    return regionBiome;
  }

  /**
   * Query (cached). Everything the generator knows about one (x, z): base height, biome, overhang strength, canyon, island.
   * @returns {{h: number, biome: number, season: string, temp: number, humid: number, amp: number, canF: number, canFloor: number, isl: object|null, cold: boolean}}
   */
  function profile(x, z) {
    const key = x * 262144 + z;
    const hit = profiles.get(key);
    if (hit) return hit;
    progress?.(); // the structure and coaster planners (columnTop, structureTop) call this for every new cell they test, and the first column of a planning cell spends 20 to 40 s there (agents/.scratchpad/coaster10/gentime.mjs, loaded 64-core machine): without a sign of life the page's watchdog (health.js stallMs, 30 s) restarts the worker, and again, and the tab dies of V8 OOM
    const cont = fbm2(N.cont.n2, x / 900, z / 900, 3);
    const {temp, humid} = climateAt(x, z);
    let mount = 0; // eras 1 to 4: a ridged noise through a narrow window (the fins); era 5: 0, the massifs do it
    if (!relief) {
      const ridge = 1 - Math.abs(fbm2(N.ridge.n2, x / 380, z / 380, 3));
      const mmask = smoothstep(-0.1, 0.3, fbm2(N.mmask.n2, x / 900, z / 900, 2));
      mount = smoothstep(0.86, 0.985, ridge) * mmask * 58;
    }
    const hills = (relief ? fbm2(N.hills.n2, x / HILL_SCALE, z / HILL_SCALE, HILL_OCTAVES) : fbm2(N.hills.n2, x / 80, z / 80, 4)) * (6 + 7 * smoothstep(-0.2, 0.5, humid));
    const reg = regions.regionAt(x, z), shape = regions.shapeAt(x, z);
    let h = 45 + cont * 30 + hills + mount + (shape ? shape.dh : 0);
    let rel = null;
    if (relief) { // era 5: a swell under all land, a massif on top where there is one, and the weathering of its beds
      const ground = h + SWELL_AMP * fbm2(N.hills.n2, x / SWELL_SCALE + 71, z / SWELL_SCALE, 2);
      rel = relief.at(x, z, ground);
      h = rel ? weathered(ground + rel.up, rel) : ground;
    }
    const lm = landmarkShape(seed, x, z, h); // a great place (landmarks/) may reshape the ground here
    if (lm) h = lm.h;
    const pad = shaping?.pad ? shaping.pad(x, z, h) : null; // the caller's flat ground (town pads), rivers and their grading
    if (pad) h = pad.h;
    const biome = lm?.biome !== undefined && h >= SEA - 0.5 ? lm.biome : pickBiome(h, reg.biome, mount, rel ? rel.tree : relief ? Infinity : undefined);
    if (biome === BIOME.MESA && !lm && !pad) { const t = h / 6, f = Math.floor(t); h = (f + smoothstep(0.65, 1, t - f)) * 6 + 5; }
    const amp = (lm?.amp ?? 0.25 + 0.85 * smoothstep(-0.2, 0.6, fbm2(N.amp.n2, x / 260, z / 260, 2)) + mount / 90 + (rel ? 0.3 * rel.w : 0)) * (pad ? 1 - pad.w : 1);
    // canyons: a narrow band around the zero line of a warped noise, only where the canyon mask is on
    let canF = 0, canFloor = MAX_Y;
    if (h > SEA + 4 && biome !== BIOME.PEAKS && !lm && !pad && !(rel && rel.up > MASSIF_NO_CANYON)) {
      const mask = biome === BIOME.MESA ? 1 : smoothstep(0.05, 0.4, fbm2(N.canm.n2, x / 800, z / 800, 2));
      if (mask > 0) {
        const wx = x + 40 * N.canw.n2(x / 120, z / 120), wz = z + 40 * N.canw.n2(z / 120 + 99, x / 120);
        const v = Math.abs(fbm2(N.cand.n2, wx / 200, wz / 200, 2));
        const width = (0.032 + 0.02 * (N.cana.n2(x / 300, z / 300) * 0.5 + 0.5)) * mask;
        if (v < width) {
          canF = 1 - v / width;
          const depth = Math.min(h - 6, 20 + 24 * (N.cana.n2(x / 170 + 40, z / 170) * 0.5 + 0.5));
          canFloor = Math.floor(h - depth * Math.min(1, canF * 3));
        }
      }
    }
    let isl = islandAt(x, z);
    if (isl && h > isl.isl.yc - 14) isl = null; // no islands inside mountains
    const p = {lm, rel, h, biome, temp, humid, amp, canF, canFloor, isl, cold: biome === BIOME.FROST, mount, reg, season: reg.region.season, pool: !!shape?.pool, shape};
    if (profiles.size > 40000) profiles.clear();
    profiles.set(key, p);
    return p;
  }

  /* ---------- underground ---------- */
  /** Pure function of the field values. True when (x, y, z) is carved out by a cavern or tunnel, given depth below the surface. */
  function carved(x, y, z, depth) {
    if (depth > 6) {
      const band = 0.34 - 0.08 * smoothstep(8, 28, y) + 0.12 * smoothstep(55, 90, y);
      const c1 = N.c1.n3(x / 64, y / 38, z / 64);
      if (c1 > band - 0.3) {
        const c = c1 * 0.7 + N.c2.n3(x / 30, y / 20, z / 30) * 0.3;
        if (c > band) return true;
      }
    }
    const a = N.sa.n3(x / 40, y / 28, z / 40);
    if (a * a < 0.012) { const b = N.sb.n3(x / 40, y / 28, z / 40); if (a * a + b * b < 0.012) return true; }
    return false;
  }

  /** Pure function of the field values. Region flags of the underground at a point: 1 crystal, 2 fungus, 4 drip, 8 ember. */
  function region(x, y, z) {
    let f = 0;
    if (N.rc.n3(x / 70, y / 45, z / 70) > 0.34) f |= 1;
    else if (y > 14 && y < 60 && N.rf.n3(x / 80, y / 50, z / 80) > 0.28) f |= 2;
    else if (N.rd.n3(x / 75, y / 45, z / 75) > 0.3) f |= 4;
    if (!(f & 7) && y > LUSH_Y[0]) { // lush caves (warm, mid depth) and ice caves (high up): one extra field, only where no older flag matched
      const v = N.rx.n3(x / 80, y / 50, z / 80);
      if (v > 0.32 && y < LUSH_Y[1]) f |= REGION.LUSH; else if (v < -0.34 && y > ICE_Y) f |= REGION.ICE;
    }
    if (y < EMBER_Y) f |= 8;
    return f;
  }

  /** Query. True if the terrain is solid at (x, y, z): density with overhangs, canyons and caves cut out. Islands are not included. */
  function solidTerrain(x, y, z, p) {
    if (y <= 0) return true;
    const dy = p.h - y;
    if (dy < -9) return false;
    if (dy <= 14 && dy / 9 + N.over.n3(x / 26, y / 20, z / 26) * (p.rel && p.rel.w > SHELTER_FROM_W && isSoft(p.rel.m, y, p.rel.o, p.rel.w) ? p.amp * SHELTER_GAIN : p.amp) <= 0) return false;
    if (p.canF > 0 && y >= p.canFloor) return false;
    if (y > 3 && y < CAVE_TOP && dy >= 2 && carved(x, y, z, dy)) return false;
    return true;
  }

  /** Pure function of the inputs. Whether the water surface at (x, z) is frozen: the whole frost region (even where the water makes the cell a bay), and patches of the taiga region (partly frozen ponds and bays). */
  const frozenAt = (p, x, z) => p.cold || p.reg.biome === BIOME.FROST || (p.reg.biome === BIOME.TAIGA && field01("patch", x + 9000, z, TAIGA_ICE_SCALE) > TAIGA_ICE_FROM);

  /** Query. y of the highest terrain block (islands ignored) at a world (x, z): the ground a tree or house stands on. */
  function surfaceY(x, z) {
    const p = profile(x, z);
    for (let y = Math.ceil(p.h + 10); y > 0; y--) if (solidTerrain(x, y, z, p)) return y;
    return 0;
  }

  /* ---------- surface materials ---------- */
  const STRATA = [ID.rustrock, ID.mesa_orange, ID.mesa_cream, ID.mesa_brown, ID.mesa_orange, ID.rustrock, ID.mesa_cream];
  /** Pure function of the inputs. The block of a mesa band at height y. @example mesaBand(40, 0) // a mesa block id */
  const mesaBand = (y, wob) => STRATA[((Math.floor(y * 0.55 + wob) % STRATA.length) + STRATA.length) % STRATA.length];

  /** Pure function of its inputs. Top and filler block of a biome at a point. */
  function surfaceBlocks(p, x, y, z, underwater) {
    const r = rand01(hashAt(x, 0, z, 31));
    if (underwater) return p.h < SEA - 7 ? [r < 0.5 ? ID.clay : ID.gravel, ID.gravel] : [r < 0.8 ? ID.sand : ID.gravel, ID.sand];
    const turf = turfFor(p.biome, field01("tint", x, z, TINT_SCALE), p.humid);
    if (p.h < SEA + 2.5 && p.biome !== BIOME.MESA) return shoreGround(shoreClassAt(x, z), r, turf);
    switch (p.biome) {
      case BIOME.FLATS: case BIOME.WOODS: return [turf, ID.dirt];
      case BIOME.NEEDLE: return [r < 0.12 ? ID.mossstone : r < 0.2 ? ID.gravel : turf, ID.dirt];
      case BIOME.FROST: return [r < 0.1 ? ID.packedsnow : ID.snowdirt, ID.dirt];
      case BIOME.MESA: return [r < 0.35 ? ID.redsand : mesaBand(y, 0), mesaBand(y, 0)];
      case BIOME.DUNES: return [r < 0.04 ? ID.salt : ID.sand, ID.sand];
      case BIOME.BOG: return [r < 0.5 ? ID.mud : r < 0.8 ? ID.peat : turf, ID.mud];
      case BIOME.HOLLOW: return [ID.sporeturf, ID.dirt];
      case BIOME.MOONSPORE: return [ID.moonturf, ID.dirt];
      case BIOME.PEAKS: return [y > 90 + snowLift(p.season) ? (r < 0.8 ? ID.snow : ID.packedsnow) : r < 0.3 ? ID.gravel : ID.stone, ID.stone];
      case BIOME.SAVANNA: return [N.flora.n2(x / 30, z / 30) > SAVANNA_BARE_ABOVE ? ID.dirt : turf, ID.dirt];
      case BIOME.TAIGA: return [r < 0.28 ? ID.peat : r < 0.4 ? ID.mossstone : turf, ID.dirt];
      case BIOME.BLOOM: case BIOME.WEALD: case BIOME.DELL: case BIOME.GLADE: return [turf, ID.dirt];
      case BIOME.OASIS: return [(p.shape?.d ?? 1) < OASIS_SAND_SHARE || r < 0.12 ? ID.sand : turf, ID.sand];
      case BIOME.SINKHOLE: return [(p.shape?.d ?? 0) > SINKHOLE_WALL_FROM && r < 0.55 ? ID.mossstone : turf, ID.dirt];
      case BIOME.CRATER: { const d = p.shape?.d ?? 0; return [d > CRATER_RIM_FROM && d < CRATER_RIM_TO && r < 0.4 ? ID.gravel : turf, ID.dirt]; }
      default: return [ID.stone, ID.stone];
    }
  }

  /** Query. Stone variant for a deep or exposed solid cell: strata, deepstone and basalt by region. */
  function stoneAt(x, y, z, flags, depthBelowSurface) {
    if (flags & 8) { const r = rand01(hashAt(x, y, z, 5)); return r < 0.035 ? ID.slagrock : r < 0.75 ? ID.basalt : ID.deepstone; }
    if (y < 24 && y < 24 - 3 * rand01(hashAt(x, 0, z, 6))) return ID.deepstone;
    if (flags & 4) return ID.chalk;
    if (depthBelowSurface < 70) {
      const s = N.strata.n3(x / 90, y / 3.6, z / 90);
      if (s > 0.62) return ID.slate; if (s < -0.7) return ID.chalk; if (s > 0.5 && s < 0.53) return ID.rustrock;
    }
    return ID.stone;
  }

  /** Pure function of the world seed. Hash of the 24 block zone (x, z) that shares one crystal colour scheme. */
  const zoneHash = (wx, wz) => hashAt(Math.floor(wx / HUE_ZONE), 0, Math.floor(wz / HUE_ZONE), 13);

  /** Share of the exposed rock of a crystal cave that is agate. */
  const AGATE_WALL = 0.12;

  /** Pure function of its inputs. Material of an exposed cave wall, floor or ceiling cell in a region. */
  function caveSurface(id, rf, wx, y, wz, floorOpen) {
    const r = rand01(hashAt(wx, y, wz, 12));
    if (rf & 2) return floorOpen ? (r < 0.15 ? ID.glowturf : ID.moonturf) : id;
    if (rf & 1) return r < AGATE_WALL ? ID.geode_shell : id; // crystal caves: bands of agate in the rock; the crystals themselves grow in decorateCaves
    if (rf & (REGION.LUSH | REGION.ICE)) return caveSurface2(id, rf, r, floorOpen);
    if (rf & 8) return r < 0.01 ? ID.hive : caveSurface2(id, rf, r, floorOpen);
    if (y < 38 && r < 0.08 && id === ID.stone) return ID.mossstone;
    return id;
  }

  /* ---------- era 5 ground: slopes, rock faces, boulders (relief/) ---------- */
  /**
   * Query (profile lookups, cached). How steep the ground is at a column: the steepest step of the profile height to the four neighbours
   * (blocks per block, 1 is 45 degrees) and the lowest of the four neighbour heights (a cell higher than that has open air beside it: a rock face).
   *
   * @returns {{slope: number, low: number}}
   */
  function neighbours(x, z, p) {
    const a = profile(x + 1, z).h, b = profile(x - 1, z).h, c = profile(x, z + 1).h, d = profile(x, z - 1).h;
    return {slope: Math.max(Math.abs(a - p.h), Math.abs(b - p.h), Math.abs(c - p.h), Math.abs(d - p.h)), low: Math.min(a, b, c, d, p.h)};
  }

  /**
   * Pure function of its inputs (era 5). The block of a soil layer cell of a massif or steep ground: soil does not lie on steep slopes, so they are bare rock
   * of the local bed; above the tree line loose rock (scree) covers the less steep slopes; a volcano's bare ground is ash, cinders and lava rock.
   * Snow stays where the snow rule above put it.
   *
   * @example reliefSurface({rel: null, biome: BIOME.WOODS}, 5, 60, 5, 0, ID.grass, 0.2) // ID.grass (a gentle slope keeps its soil)
   * @example reliefSurface({rel: null, biome: BIOME.WOODS}, 5, 60, 5, 0, ID.grass, 1.5) // ID.stone or ID.mossstone (no soil on a slope steeper than 45 degrees)
   */
  function reliefSurface(p, wx, y, wz, layer, id, slope) {
    if (id === ID.snow || id === ID.packedsnow || id === ID.ice) return id;
    const rel = p.rel, r = rand01(hashAt(wx, y, wz, 41));
    if (rel && rel.m.kind === "volcano" && p.biome === BIOME.PEAKS) { const dx = wx - rel.m.cx, dz = wz - rel.m.cz; return volcanoTop(rel.m, Math.hypot(dx, dz) / rel.m.R, Math.atan2(dz, dx), r); }
    if (slope >= SOIL_SLOPE) return rel ? slopeTop(rel.m, wx, y, wz, rel.o, rel.w, r) : r < MOSSY_WALL ? ID.mossstone : ID.stone; // a sinkhole or crater wall: mostly bare, some moss
    if (p.biome === BIOME.PEAKS && slope >= SCREE_SLOPE && layer === 0) return r < 0.5 ? ID.gravel : rel ? rockBlock(rel.m, wx, y, wz, rel.o, rel.w) : ID.stone;
    return id;
  }

  /** Command (era 5). Rests single boulders (two to four blocks of the local rock) on the loose slopes of massifs. Each stays inside its own column, so no chunk edge cuts one. */
  function scatterBoulders(out, surf, x0, z0) {
    const BOULDER_SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let z = 1; z < CS - 1; z++) for (let x = 1; x < CS - 1; x++) {
      const wx = x0 + x, wz = z0 + z;
      if (rand01(hashAt(wx, 0, wz, 43)) >= BOULDER_CHANCE) continue;
      const p = profile(wx, wz), y = surf[z * CS + x];
      if (!p.rel || p.rel.w < 0.1 || y === NO_GROUND || y <= SEA || y + 3 >= colH) continue;
      const {slope} = neighbours(wx, wz, p);
      if (slope < 0.25 || slope >= SOIL_SLOPE) continue; // on a loose slope, not on a bare cliff
      const id = rockBlock(p.rel.m, wx, y, wz, p.rel.o, p.rel.w), free = i => out[i] === AIR || (blocks[out[i]].replaceable && blocks[out[i]].liquid === null);
      if (!free(colIndex(x, y + 1, z)) || !free(colIndex(x, y + 2, z))) continue;
      out[colIndex(x, y + 1, z)] = id; out[colIndex(x, y + 2, z)] = id;
      for (const [dx, dz] of BOULDER_SIDES) if (free(colIndex(x + dx, y + 1, z + dz)) && rand01(hashAt(wx + dx, y, wz + dz, 44)) < 0.6) out[colIndex(x + dx, y + 1, z + dz)] = id;
    }
  }

  /* ---------- column generation ---------- */
  /** Height (blocks from y = 0) of the column being generated; the helpers below write only inside it. */
  let colH = GEN_MIN_H;

  /** The callback of the column being generated (generateColumn's `onProgress`), called once per cell of its main loops; null when none was given. The worker uses it to show it is alive. */
  let progress = null;

  /**
   * Query. Height of the flat array a column is generated in: its highest land or island top plus GEN_HEADROOM, in whole
   * sections, never below GEN_MIN_H (so every 2.1 structure still fits).
   * @returns {number} a multiple of CS
   */
  function columnHeight(x0, z0, extras) {
    let top = 0;
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      progress?.();
      const p = profile(x0 + x, z0 + z);
      top = Math.max(top, Math.ceil(p.h + 10), p.isl ? p.isl.top : 0);
    }
    top = Math.max(top, vastOf().columnTop(x0, z0) - GEN_HEADROOM); // a big structure (vast/) that builds high, like the starship
    top = Math.max(top, structureTop(api, x0, z0, extras) - GEN_HEADROOM); // a coaster crest (coasters/)
    return Math.max(GEN_MIN_H, Math.ceil((top + GEN_HEADROOM + 1) / CS) * CS);
  }

  /**
   * Command. Generates one chunk column.
   *
   * @param {number} cx - column x
   * @param {number} cz - column z
   * @param {Array<object>} [extras] - extra structure requests stamped into the world (see structures.js)
   * @param {(() => void)|null} [onProgress] - called many times while the column is generated (once per cell of its main loops), so a caller can tell a busy generator from a stuck one; must be cheap
   * @returns {{blocks: Uint16Array, surf: Uint8Array, biomes: Uint8Array, spawns: Array<object>}}
   *   blocks: CS * colH * CS ids from y = 0 (colH: the column's own height, a multiple of CS, at least GEN_MIN_H); surf: top ground y per (x,z)
   *   [CS*CS, index z*CS+x] (NO_GROUND = none); biomes: biome per (x,z); spawns: creature spawn points
   */
  function generateColumn(cx, cz, extras = [], onProgress = null) {
    progress = onProgress;
    const x0 = cx * CS, z0 = cz * CS;
    colH = columnHeight(x0, z0, extras);
    const out = new Uint16Array(CS * colH * CS);
    const surf = new Int32Array(CS * CS).fill(NO_GROUND), biomes = new Uint8Array(CS * CS);
    const kind = new Uint8Array(colH); // 0 air, 1 terrain solid, 2 island solid
    // coarse region flags at 2-block resolution, shared by the column (caves and their regions stop at CAVE_TOP)
    const RX = CS / 2, RY = Math.min(colH, CAVE_TOP) / 2;
    const regionGrid = new Uint8Array(RX * RY * RX);
    let regionReady = false;
    const regionAt = (x, y, z) => {
      if (!regionReady) {
        for (let ry = 0; ry < RY; ry++) for (let rz = 0; rz < RX; rz++) for (let rx = 0; rx < RX; rx++)
          regionGrid[(ry * RX + rz) * RX + rx] = region(x0 + rx * 2, ry * 2, z0 + rz * 2);
        regionReady = true;
      }
      return y >= CAVE_TOP ? 0 : regionGrid[((y >> 1) * RX + (z >> 1)) * RX + (x >> 1)];
    };
    // the plain stone interior under tall land: whole layers at once, skipped by the per-cell loops below
    let hMin = Infinity;
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) hMin = Math.min(hMin, profile(x0 + x, z0 + z).h);
    const fillLo = CAVE_TOP, fillHi = Math.floor(hMin) - INTERIOR_DEPTH; // fill y in fillLo..fillHi when the range is not empty
    if (fillHi >= fillLo) out.fill(ID.stone, colIndex(0, fillLo, 0), colIndex(0, fillHi + 1, 0));
    const inFill = y => y >= fillLo && y <= fillHi;
    // liquid levels of this column and a ring of cells around it (liquidFill compares a cell with its neighbours)
    const LW = CS + 2, lavaL = new Int16Array(LW * LW), waterL = new Int16Array(LW * LW);
    for (let z = -1; z <= CS; z++) for (let x = -1; x <= CS; x++) { const [lv, wv] = caveLevels(x0 + x, z0 + z); lavaL[(z + 1) * LW + x + 1] = lv; waterL[(z + 1) * LW + x + 1] = wv; }
    const LEVEL_STEPS = [1, -1, LW, -LW];
    // the highest solid terrain cell of each cell of the ring (open sky above it), measured on demand by seaAcrossEdge
    const ringSky = new Map();
    /** Query. Whether a cell at the column's edge has open sea beside it across the edge (the neighbour holds sea water: seaUnderSky). */
    const seaAcrossEdge = (x, y, z) => {
      if (x > 0 && x < CS - 1 && z > 0 && z < CS - 1) return false;
      for (const [nx, nz] of [[x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]]) {
        if (nx >= 0 && nx < CS && nz >= 0 && nz < CS) continue;
        const key = (nz + 1) * LW + nx + 1, wx = x0 + nx, wz = z0 + nz;
        if (!ringSky.has(key)) ringSky.set(key, skyFloor(wx, wz));
        if (y > ringSky.get(key) && seaUnderSky(profile(wx, wz), y)) return true;
      }
      return false;
    };
    /**
     * Query. What an open cell of the terrain holds. Under open sky: the sea (seaUnderSky), frozen at its surface where frozenAt says.
     * Under the ground: lava or water up to its column's levels (caveLevels), and where a neighbour's levels leave that neighbour's cell
     * dry or holding the other liquid, a barrier instead, so no level step leaks: basalt at the edge of lava (lava cooled by water or air),
     * the local rock at the edge of water (a rim); it goes in whether or not the neighbour is open (where it is not, it only thickens a
     * wall). Lava under water hardens to basalt. A cell at the column's edge next to open sea in the neighbouring column (a sea cave
     * crossing the edge) closes it: rock where it would be dry, basalt where it would be lava (never more water: water there could leak on
     * into a third column that cannot see the sea). Pure functions of the levels and the terrain, so two columns agree along their edge;
     * openings left inside the column (under an overhang beside the sea) are plugged by settleColumnLiquids.
     */
    const liquidFill = (x, y, z, wx, wz, p, below, sky) => {
      if (sky) return !seaUnderSky(p, y) ? AIR : y === SEA && frozenAt(p, wx, wz) ? ID.ice : ID.water_8;
      const g = (z + 1) * LW + x + 1, fill = fillAt(lavaL[g], waterL[g], y);
      if (fill !== FILL_WATER && y <= SEA && seaAcrossEdge(x, y, z)) return fill === FILL_LAVA ? ID.basalt : stoneAt(wx, y, wz, regionAt(x, y, z) & 8, below);
      if (fill === FILL_NONE) return AIR;
      for (const step of LEVEL_STEPS) {
        const n = g + step, nf = fillAt(lavaL[n], waterL[n], y);
        if (nf === fill || (fill === FILL_WATER && nf === FILL_LAVA)) continue; // same fill, or the lava side hardens
        return fill === FILL_LAVA ? ID.basalt : stoneAt(wx, y, wz, regionAt(x, y, z) & 8, below);
      }
      if (fill === FILL_LAVA && y + 1 < colH && blocks[out[colIndex(x, y + 1, z)]].liquid === "water") return ID.basalt;
      return fill === FILL_LAVA ? ID.lava_8 : ID.water_8;
    };
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      progress?.();
      const wx = x0 + x, wz = z0 + z;
      const p = profile(wx, wz);
      biomes[z * CS + x] = p.biome;
      const nb = relief && !p.isl ? neighbours(wx, wz, p) : null; // era 5: the slope and the lowest neighbour decide soil or rock
      const isl = p.isl;
      const top = Math.min(colH - 1, Math.max(Math.ceil(p.h + 10), isl ? isl.top : 0));
      kind.fill(0);
      for (let y = top; y >= 0; y--) {
        if (inFill(y)) { kind.fill(1, fillLo, y + 1); y = fillLo; continue; } // the loop steps to fillLo - 1 next
        if (isl && y >= isl.bot && y <= isl.top) kind[y] = 2;
        else if (solidTerrain(wx, y, wz, p)) kind[y] = 1;
      }
      let sky = true, surfaceSet = false, layer = -1;
      for (let y = top; y >= 0; y--) {
        if (inFill(y) && !sky && layer > 3) { layer += y - fillLo + 1; y = fillLo; continue; } // already stone (filled above); the loop steps to fillLo - 1 next
        const k = kind[y];
        const i = colIndex(x, y, z);
        if (k === 0) {
          if (surfaceSet) layer = -1;
          out[i] = liquidFill(x, y, z, wx, wz, p, surf[z * CS + x] === NO_GROUND ? 0 : surf[z * CS + x] - y, sky);
          continue;
        }
        if (k === 2) { // island
          const depth = isl.top - y;
          if (depth === 0) out[i] = isl.isl.kind === "frost" ? ID.snowdirt : ID.grass;
          else if (depth <= 3) out[i] = ID.dirt;
          else if (y - isl.bot < 3) out[i] = rand01(hashAt(wx, y, wz, 9)) < 0.5 ? ID.chalk : ID.stone;
          else out[i] = rand01(hashAt(wx, y, wz, 10)) < 0.15 ? ID.chalk : ID.stone;
          continue;
        }
        // terrain solid
        if (sky) { sky = false; surfaceSet = true; layer = 0; surf[z * CS + x] = y; }
        else if (layer >= 0) layer++;
        const aboveBlock = y + 1 < colH ? out[colIndex(x, y + 1, z)] : AIR;
        const wet = aboveBlock !== AIR && blocks[aboveBlock].liquid === "water";
        const exposed = (y + 1 < colH && kind[y + 1] === 0) || (y > 0 && kind[y - 1] === 0);
        const rf = exposed || y < EMBER_Y ? regionAt(x, y, z) : 0;
        const below = surf[z * CS + x] === NO_GROUND ? 0 : surf[z * CS + x] - y;
        let id;
        if (layer >= 0 && layer <= 3) {
          const [topB, fillB] = surfaceBlocks(p, wx, y, wz, wet);
          id = layer === 0 ? topB : fillB;
          if (p.biome === BIOME.PEAKS && y > 96 + snowLift(p.season) && layer === 0) id = ID.snow;
          if (p.biome === BIOME.MESA && !wet) id = layer === 0 && topB === ID.redsand ? ID.redsand : mesaBand(y, N.flora.n2(wx / 40, wz / 40) * 2);
          if (p.biome === BIOME.MESA && wet) id = ID.clay;
          if (nb && !wet && p.biome !== BIOME.MESA && (nb.slope >= SCREE_SLOPE || (p.rel && p.rel.m.kind === "volcano"))) id = reliefSurface(p, wx, y, wz, layer, id, nb.slope);
        } else if (p.biome === BIOME.MESA && y > p.h - 45 && y > EMBER_Y + 12) {
          id = mesaBand(y, N.flora.n2(wx / 40, wz / 40) * 2);
        } else {
          id = stoneAt(wx, y, wz, exposed ? rf : rf & 8, below);
          if (exposed && layer < 0 && y > 3) id = caveSurface(id, rf, wx, y, wz, aboveBlock === AIR);
        }
        if (nb && p.rel && !wet && p.biome !== BIOME.MESA && ((layer >= 1 && y >= nb.low - 1) || (layer > 3 && exposed && (rf & 15) === 0))) id = rockBlock(p.rel.m, wx, y, wz, p.rel.o, p.rel.w); // a rock face or an overhang shows the bed it cuts
        if (p.lm?.strata) id = landmarkBlock(p.lm, wx, y, wz, layer, id, wet); // landmark rock and soil
        out[i] = id;
      }
      // no bedrock here any more: the deep band (deep/) continues under y = 0 down to the world floor
      // island waterfall and ground cover
      if (p.pool && surfaceSet) carvePond(out, surf, x, z);
      if (isl) decorateIsland(out, x, z, wx, wz, isl);
      if (!surfaceSet) surf[z * CS + x] = NO_GROUND;
      const fall = waterfallTop(wx, wz);
      if (fall > 0) pourWaterfall(out, x, z, fall);
    }
    scatterOres(out, cx, cz);
    decorateSurface(out, surf, biomes, x0, z0);
    if (relief) scatterBoulders(out, surf, x0, z0);
    decorateCaves(out, surf, x0, z0, regionAt);
    hideGeode(out, surf, cx, cz);
    deep.carveClassic(out, cx, cz, colH); // ways down into the deep band
    growTrees(out, surf, cx, cz);
    const spawns = [];
    const structCtx = {gen: api, cx, cz, seed, extras, spawns, top: colH - 1, set: (x, y, z, id) => setInColumn(out, x0, z0, x, y, z, id), get: (x, y, z) => getInColumn(out, x0, z0, x, y, z)};
    if (!shaping?.bare) placeStructures(structCtx);
    const spawnsBeforeVast = spawns.length;
    const vastRange = vastOf().surface(out, cx, cz, colH, extras, {surf, biomes, spawns}); // the big structures' parts in the surface band (vast/); the Front also sets the column's ground, biomes and posts
    if (vastRange) afterPassRange(structCtx, vastRange[0], vastRange[1], spawnsBeforeVast); // what the big sites' carving left hanging (cave formations, lanterns)
    if (snowyColumn(biomes, surf, x0, z0)) { coverSnow(out, surf, biomes, x0, z0, snowField); frostFringe(out, surf, biomes, x0, z0, snowField); }
    settleColumnLiquids(out, colH); // last: ponds, structures and decorations above may have left a liquid beside air
    return {blocks: out, surf, biomes, spawns: era >= ERA_QUIET ? quietSpawns(seed, spawns) : spawns}; // era 6: the plain gnomes of villages come in patches (world/crowd.js)
  }

  /**
   * Query. Whether a column can hold snow at all, so most columns skip the snow pass: frost or taiga in a cell or as the region at its
   * middle (frozen bays), a winter biome where a corner of the column is in a winter region, or peaks reaching the alpine line.
   */
  function snowyColumn(biomes, surf, x0, z0) {
    if (biomes.some(b => b === BIOME.FROST || b === BIOME.TAIGA)) return true;
    const regionBiome = profile(x0 + CS / 2, z0 + CS / 2).reg.biome;
    if (regionBiome === BIOME.FROST || regionBiome === BIOME.TAIGA) return true;
    if (!biomes.some(b => SNOW_BIOMES_WINTER.has(b))) return false;
    if (COLUMN_CORNERS.some(([dx, dz]) => profile(x0 + dx, z0 + dz).reg.region.season === "winter")) return true;
    if (!biomes.includes(BIOME.PEAKS)) return false;
    for (let i = 0; i < surf.length; i++) if (surf[i] >= ALPINE_SNOW_FROM) return true;
    return false;
  }

  /** The fields seasons.js snowShare asks for, at the place `at` names (one object reused, so the per-cell snow pass allocates nothing). */
  const snowAsk = {
    wx: 0, wz: 0, p: null,
    drift() { return field01("drift", this.wx + 55, this.wz, TAIGA_SNOW_SCALE); },
    frozen() { return frozenAt(this.p, this.wx, this.wz); },
    at(wx, wz, p) { this.wx = wx; this.wz = wz; this.p = p; return this; },
  };

  /** The world fields snow cover reads (see nature/snow.js). */
  const snowField = {
    /** Query. Share 0..1 of full snow depth at a place, by its biome and its region's season (seasons.js snowShare). */
    snowiness(wx, wz, y, biome) {
      if (!SNOW_BIOMES_WINTER.has(biome) && biome !== BIOME.BAY) return 0;
      const p = profile(wx, wz);
      return snowShare(p.reg.region.season, biome, y, snowAsk.at(wx, wz, p));
    },
    noise: (wx, wz) => N.drift.n2(wx / DRIFT_SCALE, wz / DRIFT_SCALE),
    heightAt: (wx, wz) => profile(wx, wz).h,
    roll: (wx, wz, salt) => rand01(hashAt(wx, 0, wz, salt)),
  };

  /** Command. Writes a block if the world position is inside the column; returns whether it did. */
  function setInColumn(arr, x0, z0, x, y, z, id) {
    const lx = x - x0, lz = z - z0;
    if (lx < 0 || lx >= CS || lz < 0 || lz >= CS || y < 0 || y >= colH) return false;
    arr[colIndex(lx, y, lz)] = id;
    return true;
  }
  /** Query. Block at a world position inside the column, or -1 outside it. */
  function getInColumn(arr, x0, z0, x, y, z) {
    const lx = x - x0, lz = z - z0;
    if (lx < 0 || lx >= CS || lz < 0 || lz >= CS || y < 0 || y >= colH) return -1;
    return arr[colIndex(lx, y, lz)];
  }

  /** Command. A pond in a sinkhole or oasis: the two top ground blocks become water over a sand bed. Lowers the recorded surface by two. */
  function carvePond(out, surf, x, z) {
    const y = surf[z * CS + x];
    if (y === NO_GROUND || y < POND_DEPTH + 1) return;
    for (let k = 0; k < POND_DEPTH; k++) out[colIndex(x, y - k, z)] = ID.water_8;
    out[colIndex(x, y - POND_DEPTH, z)] = ID.sand;
    surf[z * CS + x] = y - POND_DEPTH;
  }

  /** Command. The spring on an island rim (a water source replacing the top block), only where its waterfall can pour out beside it. */
  function decorateIsland(out, x, z, wx, wz, isl) {
    const info = isl.isl;
    if (waterfallOut(info) && wx === info.fx && wz === info.fz) out[colIndex(x, isl.top, z)] = ID.water_8;
  }

  /**
   * Pure function of the seed. The cave levels of a column: lava fills cave air up to `lava`, water above it up to `water` (below the
   * lava level or 0: no water). Water comes from the lake field (LAKE_* above) and from the sea: where the ground (groundOf) lies at sea
   * level or lower, caves and hollows under it are flooded to the sea; the level sinks COAST_SINK blocks per block the ground rises above
   * the sea, so a sea cave meets the sea at the same height.
   * @example caveLevels(46, -63) // [7, 26] on the sample seed: lava up to y 7, then water up to y 26 (coastal ground at 34.5: the sea level 32 less 3 * 2)
   */
  function caveLevels(wx, wz) {
    const lava = LAVA_Y + Math.floor(N.lava.n2(wx / 70, wz / 70) * 3);
    const t = clamp((N.lakem.n2(wx / 220, wz / 220) - LAKE_FROM) / LAKE_EDGE, 0, 1);
    const lake = t > 0 ? Math.floor(lava + t * (LAKE_LOW + (N.lake.n2(wx / 90, wz / 90) * 0.5 + 0.5) * LAKE_SPAN - lava)) : 0;
    const coast = Math.min(SEA, SEA - COAST_SINK * (Math.floor(groundOf(profile(wx, wz))) - SEA));
    return [lava, Math.max(lake, coast)];
  }

  /** Pure function of the profile. The ground height of a column: a canyon's floor where one cuts through, else the profile height. */
  const groundOf = p => p.canF > 0 ? Math.min(p.h, p.canFloor) : p.h;

  /**
   * Pure function of the profile. Whether an open cell under open sky holds sea water: at or below the sea level, unless it lies deeper
   * than SKY_HOLE_DEPTH under its column's ground. Shores, bays, inlets the ground's ripples open and canyons (their floor is the ground)
   * fill with the sea as they always did; a deep hole far inland, a cave's skylight or a shaft, does not hold a column of sea water
   * standing in the cave below.
   * @example seaUnderSky({h: 20, canF: 0}, 30) // true (the sea over a sea floor at 20)
   * @example seaUnderSky({h: 60, canF: 0}, 30) // false (the bottom of a cave's skylight 30 blocks into the land)
   */
  function seaUnderSky(p, y) { return y <= SEA && groundOf(p) - y <= SKY_HOLE_DEPTH; }

  /** Query. The highest cell of solid terrain at (wx, wz) (islands not counted, as the sea fill does not count them), 0 when there is none. */
  function skyFloor(wx, wz) {
    const p = profile(wx, wz);
    for (let y = Math.ceil(p.h + 10); y > 0; y--) if (solidTerrain(wx, y, wz, p)) return y;
    return 0;
  }

  /**
   * Command. The falling water of an island waterfall: flowing water from `top` down through the air to whatever it meets. On ground it
   * sinks one block into it (a plunge hole holding a source), so the stream ends in water rather than standing on the grass.
   */
  function pourWaterfall(out, x, z, top) {
    let y = top;
    while (y > 1 && out[colIndex(x, y, z)] === AIR) out[colIndex(x, y--, z)] = ID.water_7;
    if (y < top && y > 1 && blocks[out[colIndex(x, y, z)]].solid) out[colIndex(x, y, z)] = ID.water_8;
  }

  /** Query. If (wx, wz) is the falling-water column of an island's waterfall, the y it starts at, else -1. */
  function waterfallTop(wx, wz) {
    const isl = islandCell(Math.floor(wx / ISLAND_CELL), Math.floor(wz / ISLAND_CELL));
    const o = isl && waterfallOut(isl);
    if (!o || wx !== o[0] || wz !== o[1]) return -1;
    const rim = islandAt(isl.fx, isl.fz);
    return rim ? rim.top : -1;
  }

  /** Query. The column beside an island's spring that its waterfall falls down, or null when the island has none or that column is still island (no way out: no spring either). */
  function waterfallOut(isl) {
    if (!isl.waterfall) return null;
    const horizontal = Math.abs(Math.cos(isl.rim)) > Math.abs(Math.sin(isl.rim));
    const ox = isl.fx + (horizontal ? Math.sign(Math.cos(isl.rim)) : 0), oz = isl.fz + (horizontal ? 0 : Math.sign(Math.sin(isl.rim)));
    return islandAt(ox, oz) ? null : [ox, oz];
  }

  /** Query. Whether a water block lies within 2 blocks along x or z of a column cell, level with it or one block lower (cells outside the column count as dry). */
  function waterNear(out, x, y, z) {
    for (let d = 1; d <= 2; d++) for (const [dx, dz] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nx >= CS || nz < 0 || nz >= CS) continue;
      for (let dy = 0; dy >= -1; dy--) { // water level with the ground, or one block below it
        const id = out[colIndex(nx, y + dy, nz)];
        if (id !== AIR && blocks[id].liquid === "water") return true;
      }
    }
    return false;
  }

  /** Command. Grass, flowers, bushes, reeds, shells and seabed plants on the exposed ground of a column. */
  function decorateSurface(out, surf, biomes, x0, z0) {
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const y = surf[z * CS + x];
      if (y === NO_GROUND || y >= colH - 2) continue;
      const wx = x0 + x, wz = z0 + z;
      const here = out[colIndex(x, y, z)], over = out[colIndex(x, y + 1, z)];
      const r = rand01(hashAt(wx, y, wz, 21)), r2 = rand01(hashAt(wx, y, wz, 22)), r3 = rand01(hashAt(wx, y, wz, 23));
      const b = biomes[z * CS + x];
      if (over !== AIR) {
        if (blocks[over].liquid === "water" && y < SEA) decorateSeabed(out, x, y, z, wx, wz, {r, r2, b, bedSand: here === ID.sand});
        continue;
      }
      const patch = field01("patch", wx, wz, PATCH_SCALE), season = profile(wx, wz).reg.region.season;
      const shore = y <= SEA + 2 && b !== BIOME.MESA && profile(wx, wz).h < SEA + 2.5 ? shoreClassAt(wx, wz) : null;
      const tide = shore !== null && y <= SEA + 1 && waterNear(out, x, y, z);
      if (tide && hasTidePools(shore) && r3 < TIDE_POOL_CHANCE && carveTidePool(out, x, y, z, r2)) continue;
      const plant = b === BIOME.MOONSPORE && here === ID.moonturf ? moonCover(r, r2) : coverFor(here, b, {
        r, r2, r3, patch, autumn: autumnAt(wx, wz, season), bloomGain: seasonBloom(season, bloomGain(field01("copse", wx + 700, wz, COPSE_SCALE))), shore, tide,
      });
      if (plant) out[colIndex(x, y + 1, z)] = plant;
    }
  }

  /** Command. A tide pool: the top rock cell becomes water over an anemone or a coral fan, if the cell below is solid. Returns whether it did. */
  function carveTidePool(out, x, y, z, u) {
    if (y < 3 || out[colIndex(x, y - 1, z)] === AIR || out[colIndex(x, y - 2, z)] === AIR) return false;
    out[colIndex(x, y, z)] = ID.water_8;
    out[colIndex(x, y - 1, z)] = u < 0.55 ? ID.anemone : u < 0.8 ? ID.coral_fan_orange : ID.coral_fan_pink;
    return true;
  }

  /** Command. Seaweed, kelp, coral and lily pads above one seabed cell (see seabedCover for the choices). */
  function decorateSeabed(out, x, y, z, wx, wz, c) {
    const p = profile(wx, wz), depth = SEA - y;
    // lily pads float on still fresh water only: ponds, lakes and mangrove creeks, never the salt sea
    const shore = depth <= FRESH_CHECK_DEPTH ? shoreClassAt(wx, wz) : null;
    const cover = seabedCover(depth, c.b, {r: c.r, r2: c.r2, patch: field01("patch", wx + 300, wz, SEABED_PATCH_SCALE), temp: p.temp, bedSand: c.bedSand, fresh: shore === SHORE.LAKE || shore === SHORE.MANGROVE});
    for (const [dy, id] of cover) {
      const yy = y + 1 + dy;
      if (yy >= colH - 1) continue;
      const i = colIndex(x, yy, z), now = out[i];
      // a plant goes into water, a lily pad onto the water top (air above water)
      if (id === ID.lily_pad ? now === AIR && out[colIndex(x, yy - 1, z)] === ID.water_8 : now === ID.water_8) out[i] = id;
    }
  }

  /** Cave formations: chance multiplier near water (kept only when water is within FORMATION_WATER_RADIUS cells sideways and FORMATION_WATER_DEPTH below), longest
   * lengths in blocks (plain caves, drip regions, extra near water), how strongly short ones dominate (power on a 0..1 roll), the chance a wall-side ceiling cell in a wet cave
   * grows a flowstone curtain, and the shortest hem of one. */
  const FORMATION_WET_BOOST = 1.8, FORMATION_WATER_RADIUS = 4, FORMATION_WATER_DEPTH = 10;
  const FORMATION_LENGTH_PLAIN = 5, FORMATION_LENGTH_DRIP = 7, FORMATION_LENGTH_WET = 2, FORMATION_LENGTH_BIAS = 1.8;
  const CURTAIN_CHANCE = 0.3, FORMATION_CURTAIN_MIN = 4;
  /** Steps to the four neighbours in (x, z). */
  const WALL_STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  /** Command. Stalactites, stalagmites, crystals, glow plants, danglers and giant mushrooms inside caves. */
  function decorateCaves(out, surf, x0, z0, regionAt) {
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const wx = x0 + x, wz = z0 + z;
      const sy = surf[z * CS + x] === NO_GROUND ? colH : surf[z * CS + x];
      const yMax = Math.min(sy - 3, colH - 3);
      const cc = {roll: y => rand01(hashAt(wx, y, wz, 49)), rnd: y => rng(hashAt(wx, y, wz, 47)), hues: () => zoneHues(zoneHash(wx, wz)), inner: roomForBig(x, z)}; // crystal formations (biomes2/xtalgen.js)
      for (let y = 4; y <= yMax; y++) {
        if (out[colIndex(x, y, z)] === ID.water_8) { // a cave lake: plants and crystals on its bed
          const bed = out[colIndex(x, y - 1, z)];
          if (bed !== AIR && blocks[bed].opaque) decorateLakeBed(out, x, y, z, regionAt(x, y, z), rand01(hashAt(wx, y, wz, 48)));
          continue;
        }
        if (out[colIndex(x, y, z)] !== AIR) continue;
        const below = out[colIndex(x, y - 1, z)], above = out[colIndex(x, y + 1, z)];
        const floor = below !== AIR && blocks[below].opaque, ceil = above !== AIR && blocks[above].opaque;
        if (!floor && !ceil) { decorateCrystalWall(out, x, y, z, regionAt, cc); continue; }
        const rf = regionAt(x, y, z);
        const r = rand01(hashAt(wx, y, wz, 41));
        if ((rf & 1) && decorateCrystalCell(out, x, y, z, floor, ceil, r, cc)) continue;
        if ((rf & (REGION.LUSH | REGION.ICE)) && decorateCaveCell(out, x, y, z, rf, floor, ceil, r, rand01(hashAt(wx, y, wz, 46)))) continue;
        if (ceil && y > sy - ROOT_DEPTH && above !== AIR && blocks[above].grassy !== true && (above === ID.dirt || isGrassGround(above)) && r < ROOT_CHANCE) { out[colIndex(x, y, z)] = ID.hanging_roots; continue; }
        if (ceil) {
          const hangChance = (rf & 4) ? 0.2 : (rf & 2) ? 0.02 : 0.05;
          if (r < hangChance * FORMATION_WET_BOOST) growCaveFormation(out, x, y, z, wx, wz, rf, r < hangChance ? 0 : 1, true);
          else if ((rf & 2) && r < 0.15) {
            const len = 1 + Math.floor(rand01(hashAt(wx, y, wz, 43)) * 6);
            for (let k = 0; k < len && out[colIndex(x, y - k, z)] === AIR; k++) out[colIndex(x, y - k, z)] = ID.dangler;
          }
          if (out[colIndex(x, y, z)] !== AIR) continue;
        }
        if (floor) {
          const r2 = rand01(hashAt(wx, y, wz, 44));
          const kindBelow = below;
          if ((rf & 2) && kindBelow !== ID.water_8) {
            if (r < 0.14) out[colIndex(x, y, z)] = ID.sporegrass;
            else if (r < 0.18) out[colIndex(x, y, z)] = ID.lumbell;
            else if (r < 0.2) out[colIndex(x, y, z)] = ID.glowcap;
            else if (r < 0.215) out[colIndex(x, y, z)] = ID.toadcap;
            else if (r < 0.22 && x >= 5 && x <= 10 && z >= 5 && z <= 10) placeCaveMushroom(out, x, y, z, hashAt(wx, y, wz, 45));
          } else if ((rf & 8) && r < 0.025) out[colIndex(x, y, z)] = ID.flower_emberlily;
          else if (r < ((rf & 4) ? 0.16 : 0.05) * FORMATION_WET_BOOST) growCaveFormation(out, x, y, z, wx, wz, rf, r < ((rf & 4) ? 0.16 : 0.05) ? 0 : 1, false);
          else if (r < 0.06 && y < 30 && !(rf & 8)) out[colIndex(x, y, z)] = ID.glowcap;
        }
      }
    }
  }

  /**
   * Command. A cave formation at (x, y, z) (local): a cluster of stalactites hanging from the ceiling above it (`down`) or stalagmites rising from the floor below,
   * of ice in frozen caves. Lengths run from 1 to FORMATION_LENGTH_MAX blocks, longer in drip regions and near water; `boost` 1 means the chance was only
   * reached by the wet bonus, so the formation is kept only when water lies close. Next to a wall on the ceiling a wet cave may grow a flowstone curtain instead.
   */
  function growCaveFormation(out, x, y, z, wx, wz, rf, boost, down) {
    const ctx = columnContext(out, colIndex, CS, colH), rnd = rng(hashAt(wx, y, wz, 51));
    const wet = lakeNear(ctx, x, y, z, FORMATION_WATER_RADIUS, FORMATION_WATER_DEPTH);
    if (boost && !wet) return;
    const material = rf & REGION.ICE ? "ice" : "stone";
    const reach = (rf & 4 ? FORMATION_LENGTH_DRIP : FORMATION_LENGTH_PLAIN) + (wet ? FORMATION_LENGTH_WET : 0);
    const length = 1 + Math.floor(Math.pow(rnd(), FORMATION_LENGTH_BIAS) * reach);
    const wall = down && (wet || rf & 4) && rnd() < CURTAIN_CHANCE ? WALL_STEPS.find(([dx, dz]) => ctx.get(x + dx, y, z + dz) > AIR && blocks[ctx.get(x + dx, y, z + dz)].opaque) : null;
    if (wall) { growCurtain(ctx, x, y, z, [-wall[1], wall[0]], {material, length: Math.max(length, FORMATION_CURTAIN_MIN), rnd}); return; }
    growCluster(ctx, x, y, z, {material, down, length, rnd, wet});
  }

  /** Command. Maybe hides a geode in the rock of this column (see biomes2/worldgen.js): only in crystal regions, never breaking into a cave. */
  function hideGeode(out, surf, cx, cz) {
    const x0 = cx * CS, z0 = cz * CS;
    let low = colH;
    for (let i = 0; i < surf.length; i++) if (surf[i] !== NO_GROUND && surf[i] < low) low = surf[i];
    placeGeode(out, rng(hash3(seed, cx, cz, 1800)), (x, y, z) => region(x0 + x, y, z0 + z), zoneHues(zoneHash(x0 + CS / 2, z0 + CS / 2)), low - 3);
  }

  /** Command. A giant glowing mushroom in a cave, kept inside the column. */
  function placeCaveMushroom(out, x, y, z, h) {
    const rnd = rng(h);
    const cells = mushroomTree(rnd() < 0.5 ? "moon_bulb" : "moon_tall", rnd);
    for (const [dx, dy, dz, id] of cells) {
      const lx = x + dx, ly = y + dy, lz = z + dz;
      if (lx < 0 || lx >= CS || lz < 0 || lz >= CS || ly >= colH - 2) continue;
      const here = out[colIndex(lx, ly, lz)];
      if (here === AIR || !blocks[here].opaque) out[colIndex(lx, ly, lz)] = id;
    }
  }

  /** Command. Ore veins: short random walks per column, replacing stone-like blocks only. */
  function scatterOres(out, cx, cz) {
    const ORES = [
      {id: ID.coal_ore, veins: 16, size: 7, lo: 8, hi: 100},
      {id: ID.copper_ore, veins: 9, size: 6, lo: 6, hi: 70},
      {id: ID.iron_ore, veins: 7, size: 5, lo: 5, hi: 52},
      {id: ID.sunstone_ore, veins: 2, size: 4, lo: 3, hi: 20},
      {id: ID.frostgem_ore, veins: 2, size: 4, lo: 4, hi: 44},
    ];
    const hosts = new Set([ID.stone, ID.deepstone, ID.basalt, ID.slate, ID.chalk, ID.rustrock]);
    ORES.forEach((ore, oi) => {
      const rnd = rng(hash3(seed, cx, cz, 900 + oi));
      for (let v = 0; v < ore.veins; v++) {
        let x = Math.floor(rnd() * CS), z = Math.floor(rnd() * CS), y = ore.lo + Math.floor(rnd() * (ore.hi - ore.lo));
        const size = 2 + Math.floor(rnd() * ore.size);
        for (let s = 0; s < size; s++) {
          if (x >= 0 && x < CS && z >= 0 && z < CS && y > 1 && y < colH) {
            const i = colIndex(x, y, z);
            if (hosts.has(out[i])) out[i] = ore.id;
          }
          const d = Math.floor(rnd() * 6);
          if (d === 0) x++; else if (d === 1) x--; else if (d === 2) z++; else if (d === 3) z--; else if (d === 4) y++; else y--;
        }
      }
    });
  }

  /** Query. Share of tree attempts that plant at (wx, wz): the biome density, thickened inside copses on open land (copse noise squared, so groves are distinct). */
  function treeDensity(p, wx, wz) {
    const density = TREE_DENSITY[p.biome] ?? 0, gain = COPSE_GAIN[p.biome];
    if (!gain || density === 0) return density;
    const copse = field01("copse", wx, wz, COPSE_SCALE);
    return density * (COPSE_FLOOR + (gain - COPSE_FLOOR) * copse * copse);
  }

  /** Query. The tree kind and grove values for an attempt at (wx, wz), or null. Reads noise fields and profiles; no writes. */
  function treeSite(p, wx, wz, pick, y) {
    const giant = N.giant.n2(wx / GIANT_SCALE, wz / GIANT_SCALE) * 1.6;
    const [topB] = surfaceBlocks(p, wx, y, wz, false);
    const sand = topB === ID.sand || topB === ID.redsand;
    const nearSea = p.h < SEA + SHORE_HEIGHT;
    const kind = speciesFor(p.biome, pick, {giant, humid: p.humid, temp: p.temp, shore: nearSea, sand, swamp: nearSea && shoreClassAt(wx, wz) === SHORE.MANGROVE, y});
    if (!kind) return null;
    if (kind === "cactus" ? !sand : topB === ID.stone || topB === ID.snow || topB === ID.gravel || topB === ID.salt) return null;
    if (p.biome === BIOME.MESA && !sand && !(topB === ID.redsand) && kind !== "boulder" && kind !== "snag") return null;
    const season = p.reg.region.season;
    const ctx = {tint: leafTint(season, field01("tint", wx, wz, TINT_SCALE)), autumn: autumnAt(wx, wz, season), open: isOpenBiome(p.biome), base: baseWood(p.biome, giant)};
    return {kind, ctx};
  }

  /** Query. Whether the ground around (wx, wz) is level enough for a fallen log (profile heights 4 blocks either side differ by at most 2). */
  function levelGround(wx, wz) {
    const h = profile(wx, wz).h;
    return [[4, 0], [-4, 0], [0, 4], [0, -4]].every(([dx, dz]) => Math.abs(profile(wx + dx, wz + dz).h - h) <= LOG_SLOPE);
  }

  /**
   * Command. Trees of this column and of its neighbours' canopies that reach in. Cheap checks come first: the biome roll, then the reach
   * (a tree whose widest cell cannot touch this column is skipped before anything is built), and only then the ground height.
   */
  function growTrees(out, surf, cx, cz) {
    const x0 = cx * CS, z0 = cz * CS;
    for (let ncx = cx - TREE_NEIGHBOURS; ncx <= cx + TREE_NEIGHBOURS; ncx++) for (let ncz = cz - TREE_NEIGHBOURS; ncz <= cz + TREE_NEIGHBOURS; ncz++) {
      const rnd = rng(hash3(seed, ncx, ncz, 1200));
      for (let a = 0; a < TREE_ATTEMPTS; a++) {
        const wx = ncx * CS + Math.floor(rnd() * CS), wz = ncz * CS + Math.floor(rnd() * CS);
        const roll = rnd(), pick = rnd(), treeSeed = Math.floor(rnd() * UINT32_RANGE);
        const p = profile(wx, wz);
        if (p.biome === BIOME.MOONSPORE && !p.lm?.noTrees) { growMoonTree(out, p, wx, wz, roll, pick, treeSeed, cx, cz); continue; }
        if (p.lm?.noTrees || roll >= treeDensity(p, wx, wz)) { growIslandTree(out, p, wx, wz, treeSeed, roll, cx, cz); continue; }
        if (wx < x0 - TREE_REACH_MAX || wx >= x0 + CS + TREE_REACH_MAX || wz < z0 - TREE_REACH_MAX || wz >= z0 + CS + TREE_REACH_MAX) continue;
        if (relief && p.rel && neighbours(wx, wz, p).slope >= SOIL_SLOPE) continue; // no soil on a steep slope, so no tree
        const y = surfaceY(wx, wz);
        if (y <= SEA || y >= colH - 14 || p.pool) continue;
        const site = treeSite(p, wx, wz, pick, y);
        if (!site) continue;
        const reach = treeReach(site.kind);
        if (wx < x0 - reach || wx >= x0 + CS + reach || wz < z0 - reach || wz >= z0 + CS + reach) continue;
        if (p.shape?.blob.biome === BIOME.GLADE && p.shape.d < GLADE_OPEN_TO) continue; // a glade is an open clearing
        if (p.biome === BIOME.PEAKS && y > 82) continue;
        if (site.kind === "fallen" && !levelGround(wx, wz)) continue;
        stamp(out, buildTree(site.kind, rng(treeSeed), site.ctx), wx, y + 1, wz, cx, cz);
        understory(out, surf, x0, z0, wx, wz, site.kind, site.ctx, (rx, rz, salt) => rand01(hashAt(rx, 0, rz, salt)));
      }
    }
  }

  /** Command. A giant glowing mushroom of the Moonspore Fen at (wx, wz) if the roll says so and the ground is dry land. */
  function growMoonTree(out, p, wx, wz, roll, pick, treeSeed, cx, cz) {
    const x0 = cx * CS, z0 = cz * CS;
    if (roll >= MOON_TREE_DENSITY || p.pool || p.h < SEA + 3) return;
    if (wx < x0 - MOON_REACH || wx >= x0 + CS + MOON_REACH || wz < z0 - MOON_REACH || wz >= z0 + CS + MOON_REACH) return;
    const y = surfaceY(wx, wz);
    if (y <= SEA || y >= colH - 24) return;
    stamp(out, mushroomTree(moonTreeKind(pick), rng(treeSeed)), wx, y + 1, wz, cx, cz);
  }

  /** Command. A tree on a floating island at (wx, wz) if the island there has room and the roll says so. */
  function growIslandTree(out, p, wx, wz, treeSeed, roll, cx, cz) {
    const isl = p.isl;
    if (!isl || isl.r > 0.8 || treeSeed / UINT32_RANGE >= ISLAND_TREE_CHANCE) return;
    const kind = isl.isl.kind === "bloom" ? "blossom" : isl.isl.kind === "frost" ? "pine" : roll < 0.3 ? "cloud" : "oak";
    stamp(out, buildTree(kind, rng(treeSeed)), wx, isl.top + 1, wz, cx, cz);
  }

  /** Command. Places tree cells (world offsets from the base) into the column; leaves only replace air and plants. */
  function stamp(out, cells, bx, by, bz, cx, cz) {
    const x0 = cx * CS, z0 = cz * CS;
    for (const [dx, dy, dz, id, leaf] of cells) {
      const lx = bx + dx - x0, lz = bz + dz - z0, y = by + dy;
      if (lx < 0 || lx >= CS || lz < 0 || lz >= CS || y < 1 || y >= colH) continue;
      const i = colIndex(lx, y, lz), here = out[i];
      if (leaf ? (here === AIR || blocks[here].replaceable && blocks[here].liquid === null) : (here === AIR || blocks[here].replaceable || blocks[here].leaf)) out[i] = id;
    }
  }

  /**
   * Pure function of its inputs (era 5, far terrain: no neighbour lookups). The surface block of a massif seen from far: rock where the bed is a cliff or the ground is above the tree line, else the soil.
   *
   * @example reliefLod({rel: {m: {kind: "hills", P: 12, id: 1, rock: "granite", dikeX: 1, dikeZ: 0, dikeGap: 1000}, w: 0, o: 0}, biome: BIOME.WOODS}, 5, 60, 5, ID.grass) // ID.grass (w = 0: no stair shows)
   */
  function reliefLod(p, x, h, z, id) {
    const rel = p.rel, m = rel.m;
    if (m.kind === "volcano" && p.biome === BIOME.PEAKS) { const dx = x - m.cx, dz = z - m.cz; return volcanoTop(m, Math.hypot(dx, dz) / m.R, Math.atan2(dz, dx), rand01(hashAt(x, h, z, 41))); }
    return rel.w > 0.3 && (p.biome === BIOME.PEAKS || !isSoft(m, h, rel.o, rel.w)) ? rockBlock(m, x, h, z, rel.o, rel.w) : id;
  }

  /**
   * Query. A cheap sample of the land at (x, z) for far terrain (lod/): no 3D noise, so overhangs, caves, islands, trees and
   * structures are not in it. The height is the profile height (the middle of the overhang band, which is where the real
   * surface lies on average); canyons cut to their floor; open water reports its surface.
   *
   * @param {number} x @param {number} z - integer world position
   * @returns {{h: number, id: number, water: number|null, frozen: boolean, biome: number}} h: y of the top ground block; id: that block;
   *   water: y of the water surface above it, null on dry land; frozen: that water is ice; biome: surface biome id
   */
  function lodSample(x, z) {
    const p = profile(x, z);
    const h = p.canF > 0 ? Math.min(Math.floor(p.h), p.canFloor - 1) : Math.floor(p.h);
    const underwater = h < SEA;
    let [id] = surfaceBlocks(p, x, h, z, underwater);
    if (p.biome === BIOME.PEAKS && h > 96 + snowLift(p.season)) id = ID.snow;
    if (p.biome === BIOME.MESA && !underwater) id = mesaBand(h, N.flora.n2(x / 40, z / 40) * 2);
    if (p.lm?.strata) id = landmarkBlock(p.lm, x, h, z, 0, id, underwater);
    if (p.rel && !underwater && p.biome !== BIOME.MESA && id !== ID.snow) id = reliefLod(p, x, h, z, id);
    const water = underwater ? SEA : null;
    return {h, id, water, frozen: water !== null && frozenAt(p, x, z), biome: p.biome};
  }

  const deep = createDeep(seed, {era, profile, surfaceY, biomeAt: (x, z) => profile(x, z).biome});
  let vast = null; // the big structures (vast/): made on first use, because they read the whole generator (structure plans, surface queries)
  const vastOf = () => vast ??= createVast(seed, api);
  /**
   * Command (fills a new array). Generates the deep band of a column for y0 <= y < y1 (see deep/index.js).
   * @param {Array<object>} [extras] - structure requests (a forced test facility reaches into the deep band)
   * @returns {{blocks: Uint16Array, spawns: object[]}} blocks: index ((y - y0) * CS + z) * CS + x
   */
  function generateDeep(cx, cz, y0, y1, extras = []) {
    const out = new Uint16Array(CS * CS * (y1 - y0));
    const {spawns} = deep.generate(cx, cz, y0, y1, out);
    vastOf().deep(out, cx, cz, y0, y1, extras); // the big structures under y 0 (vast/)
    return {blocks: out, spawns};
  }

  const front = frontTerrainOf(seed); // the Front's site (front/site.js): inside its box the ground, biome and far land are the Front's
  const api = {seed, era, minY: MIN_Y, climateAt, profile, shoreClassAt, openFetchAt, regions, regionAt: regions.regionAt, seasonAt, regionName: regions.name, islandAt, islandsIn, surfaceY: (x, z) => front.inBox(x, z) ? front.surfaceY(x, z) : surfaceY(x, z), solidTerrain, generateColumn, generateDeep, lodSample: (x, z) => front.inBox(x, z) ? front.lodSample(x, z) : lodSample(x, z), frontMission: front.mission, get vast() { return vastOf(); }, canyonAt: (x, z) => { const p = profile(x, z); return {f: p.canF, floor: p.canFloor}; }, biomeAt: (x, z) => front.inBox(x, z) ? front.biomeAt(x) : profile(x, z).biome, hashAt, N, region};
  return api;
}

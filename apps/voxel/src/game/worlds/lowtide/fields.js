/**
 * The land of Low Tide as pure fields of (x, z): ground height and biome of the drained sea floor, the former islands, the Hadal Stair.
 * Shared by the column generator (gen.js), the far land (lodPoint), the runtime (vents, where creatures walk) and the demos.
 *
 * Shape of the floor, from coarse to fine:
 * - plains: a slow swell round PLAINS_BASE;
 * - ridges: lines where a ridged noise peaks, up to RIDGE_RISE above the plain;
 * - trenches: long cuts where another ridged noise peaks, down to TRENCH_FLOOR, with steep walls (they drain last, on day 5);
 * - the Shelf: shallow ground round every island and round the start, flattened to SHELF_TOP with sand ripples;
 * - former islands: mountains on a jittered grid (ISLAND_CELL), none within ISLAND_CLEAR of the start, flat tops at ISLAND_TOP;
 * - the Hadal Stair: one trench cut into square steps of STAIR.rise every STAIR.step blocks, from the plain down to HADAL_FLOOR.
 * Biomes away from trenches, shelf and islands come from a slow "kind" field: Kelp Graves, the Bleach, Wreckfields, Brine Flats.
 */
import {makeNoise, fbm2, hash3, rand01, smoothstep, lerp} from "../../noise.js";
import {PLAINS_BASE, PLAINS_AMP, RIDGE_RISE, SHELF_TOP, TRENCH_FLOOR, HADAL_FLOOR, ISLAND_TOP, ISLAND_CELL, ISLAND_CLEAR, FIRST_ISLAND, STAIR, LT_BIOME} from "./age.js";

/** Noise scales (blocks per noise unit) of the plain swell, the ridges, the trenches and the biome kinds. */
const PLAIN_SCALE = 520, RIDGE_SCALE = 430, TRENCH_SCALE = 1150, KIND_SCALE = 1100, SMOKE_SCALE = 700;
/** Ridged noise bands: a ridge rises where 1 - |n| passes RIDGE_FROM (full at RIDGE_TO); a trench cuts where it passes TRENCH_FROM (floor at TRENCH_TO). */
const RIDGE_FROM = 0.76, RIDGE_TO = 0.97, TRENCH_FROM = 0.9, TRENCH_TO = 0.955;
/** Shelf reach: how far past an island's radius the shallow shelf runs out (blocks), and the radius of the shelf round the start. */
const SHELF_REACH = 110, SHELF_FADE = 90, START_SHELF = 160, START_FADE = 90;
/** Island sizes (radius in blocks) and the share of the radius that is the flat top; chance that a grid cell has an island. */
const ISLAND_R = [125, 175], FLAT_SHARE = 0.24, ISLAND_CHANCE = 0.5;
/** Terraces on island slopes: the slope is cut into steps this tall where the terrace noise is high (cliffs to climb round). */
const TERRACE = 4;
/** Brine Flats lie at this height, mirror flat. */
export const BRINE_LEVEL = 26;
/** Ripples of the Shelf sand: height of a ripple (blocks) and its spacing. */
const RIPPLE_H = 1, RIPPLE_SPACING = 9;
/** A ripple crest is the part of each wave above this (of -1..1): narrow crests, wide troughs. */
const RIPPLE_CREST = 0.7;
/** Salts of the hashes. */
const SALT_ISLAND = 701;

/** Pure function. Rotation of a point into the Stair's frame: u along the cut from its mouth, v across it. @example stairFrame(-380, 240).u // 0 */
export function stairFrame(x, z) {
  const dx = x - STAIR.x, dz = z - STAIR.z, c = Math.cos(STAIR.angle), s = Math.sin(STAIR.angle);
  return {u: dx * c + dz * s, v: -dx * s + dz * c};
}

/**
 * Pure function. Floor height of the Hadal Stair at a distance along it: square steps down from the plain to HADAL_FLOOR.
 * @param {number} u - blocks from the mouth
 * @returns {number}
 * @example stairFloor(0) // 29
 * @example stairFloor(6) // 26
 * @example stairFloor(1000) // 3
 */
export const stairFloor = u => Math.max(HADAL_FLOOR, PLAINS_BASE - 2 - Math.floor(Math.max(0, u) / STAIR.step) * STAIR.rise);

/**
 * Near-pure function (allocates noise tables once). The fields of one Low Tide world.
 *
 * @param {number} seed - uint32
 * @returns {{land: Function, islandsNear: Function, islandOf: Function}}
 */
export function createFields(seed) {
  const nPlain = makeNoise(seed, "lt_plain"), nRidge = makeNoise(seed, "lt_ridge"), nTrench = makeNoise(seed, "lt_trench");
  const nKind = makeNoise(seed, "lt_kind"), nSmoke = makeNoise(seed, "lt_smoke"), nTerr = makeNoise(seed, "lt_terrace");
  const islandCache = new Map();

  /** Query (cached). The island of a grid cell, or null: centre, radius, top. The first island is fixed; none near the start. */
  function islandOf(ix, iz) {
    const key = `${ix},${iz}`;
    if (islandCache.has(key)) return islandCache.get(key);
    let isl = null;
    const first = Math.floor(FIRST_ISLAND.x / ISLAND_CELL) === ix && Math.floor(FIRST_ISLAND.z / ISLAND_CELL) === iz;
    if (first) isl = {x: FIRST_ISLAND.x, z: FIRST_ISLAND.z, r: ISLAND_R[0], top: ISLAND_TOP, id: 0};
    else if (rand01(hash3(seed, ix, iz, SALT_ISLAND)) < ISLAND_CHANCE) {
      const x = (ix + 0.2 + 0.6 * rand01(hash3(seed, ix, iz, SALT_ISLAND + 1))) * ISLAND_CELL, z = (iz + 0.2 + 0.6 * rand01(hash3(seed, ix, iz, SALT_ISLAND + 2))) * ISLAND_CELL;
      const r = lerp(ISLAND_R[0], ISLAND_R[1], rand01(hash3(seed, ix, iz, SALT_ISLAND + 3)));
      if (Math.hypot(x, z) - r > ISLAND_CLEAR) isl = {x, z, r, top: ISLAND_TOP - Math.floor(rand01(hash3(seed, ix, iz, SALT_ISLAND + 4)) * 6), id: hash3(seed, ix, iz, SALT_ISLAND + 5)};
    }
    islandCache.set(key, isl);
    return isl;
  }

  /** Query. The islands whose shelf can reach (x, z): the 3 x 3 grid cells round it. */
  function islandsNear(x, z) {
    const ix = Math.floor(x / ISLAND_CELL), iz = Math.floor(z / ISLAND_CELL), out = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const isl = islandOf(ix + dx, iz + dz); if (isl) out.push(isl); }
    return out;
  }

  const out = {h: 0, biome: 0, island: null, shelf: 0, trench: 0, stair: false};
  /**
   * Query. Ground height and biome at a cell. Returns a shared object (copy what you keep).
   * @param {number} x @param {number} z
   * @returns {{h: number, biome: number, island: object|null, shelf: number, trench: number, stair: boolean}}
   */
  function land(x, z) {
    let h = PLAINS_BASE + PLAINS_AMP * fbm2(nPlain.n2, x / PLAIN_SCALE, z / PLAIN_SCALE, 4);
    const ridge = 1 - Math.abs(fbm2(nRidge.n2, x / RIDGE_SCALE, z / RIDGE_SCALE, 3));
    h += RIDGE_RISE * smoothstep(RIDGE_FROM, RIDGE_TO, ridge) * (0.6 + 0.4 * nPlain.n2(x / 90, z / 90));
    // islands and shelves
    let shelf = smoothstep(START_SHELF + START_FADE, START_SHELF, Math.hypot(x, z)), island = null, mountain = -1;
    for (const isl of islandsNear(x, z)) {
      const d = Math.hypot(x - isl.x, z - isl.z);
      shelf = Math.max(shelf, smoothstep(isl.r + SHELF_REACH + SHELF_FADE, isl.r + SHELF_REACH, d));
      if (d < isl.r) {
        const t = 1 - d / isl.r, flat = 1 - FLAT_SHARE;
        let m = t >= flat ? isl.top : lerp(SHELF_TOP, isl.top, Math.pow(smoothstep(0, flat, t), 0.85));
        if (t < flat && nTerr.n2(x / 60, z / 60) > 0.25) m = Math.floor(m / TERRACE) * TERRACE; // cliffs in bands
        if (m > mountain) { mountain = m; island = isl; }
      }
    }
    const ripple = RIPPLE_H * (Math.sin((x + 0.6 * z) * 2 * Math.PI / RIPPLE_SPACING + nPlain.n2(x / 40, z / 40) * 2) > RIPPLE_CREST ? 1 : 0);
    h = lerp(h, SHELF_TOP + ripple, shelf);
    // trenches (none on the shelf)
    const trenchN = 1 - Math.abs(fbm2(nTrench.n2, x / TRENCH_SCALE, z / TRENCH_SCALE, 2));
    const trench = smoothstep(TRENCH_FROM, TRENCH_TO, trenchN) * (1 - shelf);
    h = lerp(h, TRENCH_FLOOR + 2 * nTrench.n2(x / 70, z / 70), trench);
    // the biome kind of the open floor
    const kind = 0.5 + 0.6 * fbm2(nKind.n2, x / KIND_SCALE, z / KIND_SCALE, 2);
    let biome = kind < 0.32 ? LT_BIOME.KELP : kind < 0.5 ? LT_BIOME.BLEACH : kind < 0.72 ? LT_BIOME.WRECKS : LT_BIOME.BRINE;
    if (biome === LT_BIOME.BRINE) h = lerp(h, BRINE_LEVEL, (1 - trench) * (1 - shelf) * 0.9);
    if (trench > 0.5) biome = nSmoke.n2(x / SMOKE_SCALE, z / SMOKE_SCALE) > 0.3 ? LT_BIOME.SMOKERS : LT_BIOME.TRENCH;
    if (shelf > 0.5) biome = LT_BIOME.SHELF;
    if (mountain >= 0) { h = Math.max(h, mountain); if (mountain > SHELF_TOP + 6) biome = LT_BIOME.HIGHDRY; }
    // the Hadal Stair
    let stair = false;
    const {u, v} = stairFrame(x, z);
    if (u > -2 && u < STAIR.length && Math.abs(v) < STAIR.width / 2) { h = Math.min(h, stairFloor(u)); stair = true; biome = LT_BIOME.STAIR; }
    out.h = Math.round(h); out.biome = biome; out.island = island; out.shelf = shelf; out.trench = trench; out.stair = stair;
    return out;
  }

  return {land, islandsNear, islandOf};
}

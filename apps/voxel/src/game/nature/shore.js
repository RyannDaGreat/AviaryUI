/**
 * Shores. A beach is not one thing: the same coast has sheltered coves, open surf beaches, rocky headlands, steep pebble beaches, swamp
 * edges, cold northern shores and lake banks, and each holds what would really wash up or live there. The class comes from three facts of the
 * terrain: how open the water in front is (fetch), how steeply the land rises behind (rise) and the climate (temp, humid, biome).
 *
 *   cove      sheltered sandy bay: shells and starfish along the tideline, crab burrows and bird tracks above it
 *   surf      open sandy beach: storms leave driftwood and kelp wrack; few whole shells
 *   rocky     bare rock and boulders: tide pools with anemones, seabird nests
 *   pebble    steep beach of rounded stones: pebbles and the odd piece of sea glass
 *   mangrove  warm muddy edge of a swamp: reeds, cattails, crab burrows, bird tracks
 *   cold      northern shore of gravel: driftwood, pebbles and wrack; no shells
 *   lake      bank of a small water body: reeds, cattails, lily pads; never shells (a lake has no tide)
 */
import {ID} from "../blocks.js";
import {BIOME} from "../biomes.js";

/** Shore class names. */
export const SHORE = {COVE: "cove", SURF: "surf", ROCKY: "rocky", PEBBLE: "pebble", MANGROVE: "mangrove", COLD: "cold", LAKE: "lake"};

/** Share of the 8 compass rays that reach open sea (water at 30 and 60 blocks). A straight open coast sends 3 of 8 rays over water, so: below LAKE_FETCH the water is a lake, from OPEN_FETCH an open coast, between them a sheltered bay. */
const LAKE_FETCH = 0.12, OPEN_FETCH = 0.35;
/** Average rise in blocks of the land over 10 blocks behind the beach: a cliff-like coast is rocky, a steep one pebbly. */
const ROCKY_RISE = 5, PEBBLE_RISE = 2.5;
/** Climate: below this temperature a shore is cold; above WARM with humidity above MUGGY a sheltered shore is a mangrove edge. Same -1..1 scale as the terrain. */
const COLD_BELOW = -0.2, WARM = 0.1, MUGGY = 0.15;
/** Pebble beaches need some surf to sort the stones: fetch at least this. */
const PEBBLE_FETCH = 0.25;
/** Distances in blocks of the rays that measure fetch (the far two) and rise (the near one). */
export const FETCH_RAYS = [30, 60], RISE_RAY = 10;

/**
 * Pure function. The shore class from the measured facts.
 *
 * @param {{fetch: number, rise: number, temp: number, humid: number, biome: number}} s - fetch 0..1 (share of rays with open sea), rise in blocks, climate in -1..1, region biome id
 * @returns {string} a SHORE value
 *
 * @example classifyShore({fetch: 0.8, rise: 0, temp: 0.3, humid: 0, biome: BIOME.FLATS}) // "surf"
 * @example classifyShore({fetch: 0.3, rise: 0, temp: 0.3, humid: 0, biome: BIOME.FLATS}) // "cove"
 * @example classifyShore({fetch: 0.9, rise: 7, temp: 0, humid: 0, biome: BIOME.FLATS}) // "rocky"
 * @example classifyShore({fetch: 0.05, rise: 0, temp: 0, humid: 0, biome: BIOME.WOODS}) // "lake"
 * @example classifyShore({fetch: 0.3, rise: 0, temp: 0.4, humid: 0.5, biome: BIOME.SINKHOLE}) // "mangrove"
 * @example classifyShore({fetch: 0.9, rise: 0, temp: -0.5, humid: 0, biome: BIOME.TAIGA}) // "cold"
 */
export function classifyShore({fetch, rise, temp, humid, biome}) {
  if (rise >= ROCKY_RISE) return SHORE.ROCKY;
  if (temp < COLD_BELOW || biome === BIOME.FROST || biome === BIOME.TAIGA) return SHORE.COLD;
  if (fetch < LAKE_FETCH) return SHORE.LAKE;
  if (fetch < OPEN_FETCH && (biome === BIOME.BOG || (temp > WARM && humid > MUGGY))) return SHORE.MANGROVE;
  if (rise >= PEBBLE_RISE && fetch >= PEBBLE_FETCH) return SHORE.PEBBLE;
  return fetch >= OPEN_FETCH ? SHORE.SURF : SHORE.COVE;
}

/**
 * Pure function. Top and filler ground block of a shore cell.
 *
 * @param {string} shore - a SHORE value
 * @param {number} r - roll in [0, 1)
 * @param {number} turf - the grass block of the place (used on lake banks)
 * @returns {[number, number]} [top, filler] block ids
 *
 * @example shoreGround("cove", 0.5, ID.grass) // [ID.sand, ID.sand]
 * @example shoreGround("pebble", 0.5, ID.grass) // [ID.gravel, ID.gravel]
 */
export function shoreGround(shore, r, turf) {
  switch (shore) {
    case SHORE.ROCKY: return [r < 0.12 ? ID.mossstone : r < 0.3 ? ID.gravel : ID.stone, ID.stone];
    case SHORE.PEBBLE: return [ID.gravel, ID.gravel];
    case SHORE.COLD: return [r < 0.7 ? ID.gravel : ID.sand, ID.gravel];
    case SHORE.MANGROVE: return [r < 0.75 ? ID.mud : ID.peat, ID.mud];
    case SHORE.LAKE: return [r < 0.3 ? ID.dirt : r < 0.45 ? ID.mud : turf, ID.dirt];
    default: return [ID.sand, ID.sand];
  }
}

/**
 * What lies on a shore, as [token or block id, chance] lists for the tide zone (ground level with the water and next to it) and the dry upper shore.
 * Tokens are resolved by flora.js (`rock` is a small rock). Chances are per ground cell.
 */
export const SHORE_COVER = {
  [SHORE.COVE]: {
    tide: [[ID.starfish, 0.035], [ID.beach_shells, 0.07], [ID.kelp_wrack, 0.012], [ID.bird_tracks, 0.03], [ID.sea_glass, 0.003]],
    dry: [[ID.beach_shells, 0.03], [ID.crab_burrow, 0.014], [ID.bird_tracks, 0.012], [ID.sea_glass, 0.002], [ID.grass_dry, 0.025]],
  },
  [SHORE.SURF]: {
    tide: [[ID.kelp_wrack, 0.06], [ID.driftwood, 0.012], [ID.beach_shells, 0.006], [ID.bird_tracks, 0.02], [ID.sea_glass, 0.002]],
    dry: [[ID.driftwood, 0.025], [ID.kelp_wrack, 0.02], [ID.pebbles, 0.01], [ID.grass_dry, 0.03]],
  },
  [SHORE.ROCKY]: {
    tide: [[ID.kelp_wrack, 0.03], ["rock", 0.05], [ID.pebbles, 0.03]],
    dry: [["rock", 0.05], [ID.pebbles, 0.025], [ID.seabird_nest, 0.012], [ID.moss_patch, 0.04]],
  },
  [SHORE.PEBBLE]: {
    tide: [[ID.pebbles, 0.1], [ID.kelp_wrack, 0.02], [ID.sea_glass, 0.008]],
    dry: [[ID.pebbles, 0.06], ["rock", 0.01], [ID.driftwood, 0.008], [ID.sea_glass, 0.004]],
  },
  [SHORE.MANGROVE]: {
    tide: [[ID.reed, 0.12], [ID.cattail, 0.06], [ID.crab_burrow, 0.05], [ID.bird_tracks, 0.03]],
    dry: [[ID.reed, 0.08], [ID.crab_burrow, 0.03], [ID.moss_patch, 0.04], [ID.driftwood, 0.01]],
  },
  [SHORE.COLD]: {
    tide: [[ID.kelp_wrack, 0.03], [ID.pebbles, 0.05], [ID.driftwood, 0.015], [ID.bird_tracks, 0.01]],
    dry: [[ID.pebbles, 0.04], ["rock", 0.015], [ID.driftwood, 0.012], [ID.grass_frost, 0.03]],
  },
  [SHORE.LAKE]: {
    tide: [[ID.cattail, 0.1], [ID.reed, 0.1], [ID.bird_tracks, 0.02], [ID.pebbles, 0.012]],
    dry: [["tuft", 0.1], [ID.reed, 0.03], [ID.pebbles, 0.01]],
  },
};

/** Chance per tide-zone rock cell of a shore class that a tide pool is carved (rocky shores only). */
export const TIDE_POOL_CHANCE = 0.05;
/** Pure function. Whether a shore class has tide pools. @example hasTidePools("rocky") // true */
export const hasTidePools = shore => shore === SHORE.ROCKY;

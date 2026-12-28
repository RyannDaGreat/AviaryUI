/**
 * Which tree grows where. A biome has a density (the share of tree attempts that plant something) and a mix of species;
 * the place adds more: a copse value thickens open land into groves, a giant value raises redwoods in wet temperate forest,
 * the shore gets willows and palms. Pure tables and functions, used by terrain.js.
 */
import {BIOME} from "../biomes.js";

/** Share of tree attempts that plant a tree, per biome. Attempts per column are TREE_ATTEMPTS in terrain.js. */
export const TREE_DENSITY = {
  [BIOME.FLATS]: 0.06, [BIOME.WOODS]: 0.6, [BIOME.NEEDLE]: 0.3, [BIOME.FROST]: 0.16, [BIOME.MESA]: 0.08, [BIOME.DUNES]: 0.03, [BIOME.BOG]: 0.3, [BIOME.HOLLOW]: 0.25,
  [BIOME.PEAKS]: 0.06, [BIOME.BAY]: 0, [BIOME.SAVANNA]: 0.05, [BIOME.TAIGA]: 0.45, [BIOME.BLOOM]: 0.025, [BIOME.WEALD]: 0.55, [BIOME.DELL]: 0.3, [BIOME.OASIS]: 0.22,
  [BIOME.SINKHOLE]: 0.22, [BIOME.CRATER]: 0.015, [BIOME.GLADE]: 0.02,
};
/** Open land grows this many times thicker inside a copse (copse value 1). Plains, meadows and savanna only. */
export const COPSE_GAIN = {[BIOME.FLATS]: 7, [BIOME.BLOOM]: 12, [BIOME.SAVANNA]: 6, [BIOME.DELL]: 1.4};
/** Ground within this many blocks above the sea counts as shore (willows, palms, cypress). */
export const SHORE_HEIGHT = 3;
/** Biomes whose ground is open to the sky: crowns grow wider and lower there. */
const OPEN_BIOMES = new Set([BIOME.FLATS, BIOME.SAVANNA, BIOME.BLOOM, BIOME.DELL, BIOME.OASIS, BIOME.CRATER, BIOME.GLADE]);
/** Biomes where a willow may stand at the water. */
const WILLOW_BIOMES = new Set([BIOME.FLATS, BIOME.WOODS, BIOME.WEALD, BIOME.BLOOM, BIOME.SINKHOLE, BIOME.GLADE, BIOME.DELL]);
/** Chance a shore tree in those biomes is a willow. */
const WILLOW_SHORE_SHARE = 0.25;
/** On a mangrove (swamp) shore this share of the trees are cypress, a third of that willow. */
const SWAMP_SHARE = 0.6;
/** Warmth above which a sandy shore grows palms. */
const PALM_WARMTH = 0.05;
/** Chance a warm sandy shore tree is a palm. */
const PALM_SHORE_SHARE = 0.7;
/** Giant value above which wet temperate forest raises redwoods, and the share of trees there that are. */
const GIANT_FROM = 0.62, GIANT_SHARE = 0.55;
/** Humidity above which woods and weald can hold bamboo among warm trees. */
const BAMBOO_HUMID = 0.25;
/** Mountain trees above this height are dwarfed (krummholz). */
const TIMBERLINE_Y = 70;

/**
 * Pure function. Picks from [[kind, share], ...] with u in [0, 1); shares need not add up to 1 (the rest returns the last kind).
 *
 * @example pickKind([["oak", 0.5], ["cloud", 0.5]], 0.7) // "cloud"
 */
const pickKind = (mix, u) => {
  let left = u;
  for (const [kind, share] of mix) { left -= share; if (left < 0) return kind; }
  return mix[mix.length - 1][0];
};

/** Species mixes by biome: [kind, share]. Shares add up to 1. */
const MIX = {
  [BIOME.FLATS]: [["oak", 0.5], ["cloud", 0.18], ["maple", 0.08], ["orchard", 0.04], ["juniper", 0.04], ["stump", 0.03], ["fallen", 0.04], ["boulder", 0.05], ["snag", 0.04]],
  [BIOME.WOODS]: [["oak", 0.38], ["cloud", 0.16], ["maple", 0.14], ["ember", 0.06], ["fallen", 0.07], ["snag", 0.05], ["stump", 0.05], ["boulder", 0.03], ["orchard", 0.03], ["juniper", 0.03]],
  [BIOME.NEEDLE]: [["pine", 0.4], ["spruce", 0.24], ["juniper", 0.07], ["krummholz", 0.06], ["fallen", 0.07], ["snag", 0.05], ["stump", 0.04], ["boulder", 0.04], ["cloud", 0.03]],
  [BIOME.FROST]: [["pine", 0.45], ["spruce", 0.3], ["krummholz", 0.1], ["snag", 0.05], ["boulder", 0.05], ["fallen", 0.05]],
  [BIOME.PEAKS]: [["krummholz", 0.55], ["pine", 0.2], ["boulder", 0.15], ["snag", 0.1]],
  [BIOME.TAIGA]: [["spruce", 0.42], ["pine", 0.28], ["juniper", 0.05], ["cloud", 0.06], ["fallen", 0.07], ["snag", 0.05], ["stump", 0.04], ["boulder", 0.03]],
  [BIOME.MESA]: [["cactus", 0.82], ["boulder", 0.1], ["snag", 0.08]],
  [BIOME.DUNES]: [["cactus", 0.86], ["snag", 0.08], ["boulder", 0.06]],
  [BIOME.BOG]: [["bog", 0.34], ["cypress", 0.3], ["willow", 0.1], ["snag", 0.1], ["fallen", 0.08], ["stump", 0.05], ["cloud", 0.03]],
  [BIOME.HOLLOW]: [["capred", 0.4], ["capglow", 0.28], ["capbrown", 0.22], ["fallen", 0.05], ["stump", 0.05]],
  [BIOME.SAVANNA]: [["acacia", 0.62], ["baobab", 0.07], ["boulder", 0.07], ["snag", 0.08], ["fallen", 0.05], ["stump", 0.03], ["oak", 0.08]],
  [BIOME.BLOOM]: [["blossom", 0.34], ["oak", 0.28], ["cloud", 0.2], ["orchard", 0.18]],
  [BIOME.WEALD]: [["cloud", 0.52], ["oak", 0.2], ["maple", 0.1], ["blossom", 0.04], ["fallen", 0.06], ["stump", 0.04], ["snag", 0.04]],
  [BIOME.DELL]: [["blossom", 0.5], ["orchard", 0.3], ["oak", 0.1], ["cloud", 0.1]],
  [BIOME.OASIS]: [["palm", 0.9], ["boulder", 0.1]],
  [BIOME.SINKHOLE]: [["cloud", 0.34], ["oak", 0.3], ["willow", 0.14], ["bamboo", 0.1], ["fallen", 0.07], ["maple", 0.05]],
  [BIOME.CRATER]: [["oak", 0.7], ["maple", 0.2], ["fallen", 0.1]],
  [BIOME.GLADE]: [["oak", 0.7], ["maple", 0.2], ["fallen", 0.1]],
};

/** Wood a stump or fallen log is made of, by biome. */
const BASE_WOOD = {
  [BIOME.NEEDLE]: "pine", [BIOME.FROST]: "pine", [BIOME.TAIGA]: "pine", [BIOME.PEAKS]: "pine", [BIOME.WEALD]: "cloud", [BIOME.BOG]: "bog",
  [BIOME.MESA]: "snag", [BIOME.DUNES]: "snag", [BIOME.SAVANNA]: "snag",
};

/**
 * Pure function. The species for one tree attempt, or null.
 *
 * @param {number} biome - BIOME id
 * @param {number} pick - roll in [0, 1)
 * @param {{giant: number, humid: number, temp: number, shore: boolean, sand: boolean, swamp: boolean, y: number}} c - what the place is like: giant noise in -1..1, climate in -1..1, whether it lies within SHORE_HEIGHT of the sea, whether the ground is sand, whether the shore is a mangrove edge, ground height
 * @returns {string|null} a kind of nature/trees.js
 *
 * @example speciesFor(BIOME.BAY, 0.5, {giant: 0, humid: 0, temp: 0, shore: false, sand: false, y: 40}) // null
 * @example speciesFor(BIOME.WOODS, 0.1, {giant: 0.9, humid: 0.5, temp: 0, shore: false, sand: false, y: 50}) // "redwood"
 * @example speciesFor(BIOME.BLOOM, 0.5, {giant: 0, humid: 0, temp: 0.4, shore: true, sand: true, y: 34}) // "palm" for pick under 0.7 on warm sand
 */
export function speciesFor(biome, pick, c) {
  const mix = MIX[biome];
  if (!mix) return null;
  if (c.sand && c.shore && c.temp > PALM_WARMTH && biome !== BIOME.MESA && biome !== BIOME.DUNES && pick < PALM_SHORE_SHARE) return "palm";
  if (c.swamp && c.shore && pick < SWAMP_SHARE) return pick < SWAMP_SHARE / 3 ? "willow" : "cypress";
  if (c.shore && WILLOW_BIOMES.has(biome) && pick < WILLOW_SHORE_SHARE) return "willow";
  if ((biome === BIOME.WOODS || biome === BIOME.WEALD || biome === BIOME.NEEDLE) && c.humid > 0 && c.giant > GIANT_FROM && pick < GIANT_SHARE) return "redwood";
  if ((biome === BIOME.WOODS || biome === BIOME.WEALD) && c.humid > BAMBOO_HUMID && c.temp > 0 && c.giant < -GIANT_FROM && pick < GIANT_SHARE) return "bamboo";
  const kind = pickKind(mix, pick);
  if (kind === "krummholz" && c.y < TIMBERLINE_Y && biome === BIOME.NEEDLE) return "pine";
  return kind;
}

/** Pure function. Whether crowns in this biome grow wide and low. @example isOpenBiome(BIOME.FLATS) // true */
export const isOpenBiome = biome => OPEN_BIOMES.has(biome);

/** Pure function. The wood a stump or fallen log is made of in a biome ("oak" by default; redwood in a giant grove). @example baseWood(BIOME.TAIGA, 0) // "pine" */
export const baseWood = (biome, giant) => (giant > GIANT_FROM && biome === BIOME.WOODS ? "redwood" : BASE_WOOD[biome] ?? "oak");

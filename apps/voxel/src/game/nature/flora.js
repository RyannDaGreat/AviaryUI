/**
 * Ground cover: which plant (if any) stands on a given ground block. Tables per biome list [token, chance]; a token is a block id or
 * a name resolved from the place ("tuft" is a grass tuft that matches the grass colour, "flower" a flower whose colour follows a patch
 * of meadow, "bush", "fern", "mush", "rock"). Seabeds get seaweed, kelp, coral and lily pads. Pure functions, used by terrain.js.
 */
import {ID} from "../blocks.js";
import {BIOME} from "../biomes.js";
import {SHORE_COVER} from "./shore.js";

/**
 * Flower colours by biome: a small harmonious set of three or four (a few main hues and an accent), never every colour at once. A meadow
 * patch (noise) picks one colour of its biome's set, so a colour fills a blob and the blobs next to it differ.
 */
const FLOWER_PALETTE = {
  [BIOME.FLATS]: [ID.flower_sunpoppy, ID.flower_bluebell, ID.flower_daisy],
  [BIOME.WOODS]: [ID.flower_violet, ID.flower_bluebell, ID.flower_foxglove],
  [BIOME.NEEDLE]: [ID.flower_lavender, ID.flower_violet, ID.flower_allium],
  [BIOME.TAIGA]: [ID.flower_lavender, ID.flower_violet, ID.flower_allium],
  [BIOME.BLOOM]: [ID.flower_pinkwhorl, ID.flower_tulip, ID.flower_poppy, ID.flower_marigold],
  [BIOME.WEALD]: [ID.flower_daisy, ID.flower_bluebell, ID.flower_violet],
  [BIOME.DELL]: [ID.flower_pinkwhorl, ID.flower_tulip, ID.flower_allium],
  [BIOME.SAVANNA]: [ID.flower_marigold, ID.flower_poppy, ID.flower_sunpoppy],
  [BIOME.GLADE]: [ID.flower_bluebell, ID.flower_daisy, ID.flower_sunpoppy],
  [BIOME.CRATER]: [ID.flower_sunpoppy, ID.flower_marigold, ID.flower_poppy],
  [BIOME.SINKHOLE]: [ID.flower_violet, ID.flower_foxglove, ID.flower_allium],
  [BIOME.OASIS]: [ID.flower_pinkwhorl, ID.flower_daisy],
};
/** Palette of a biome without its own: daisies. */
const FLOWER_DEFAULT = [ID.flower_daisy];
/** Where the palette has daisies, this share of the flowers are daisies whatever the patch (the white accent that goes with everything). */
const DAISY_SHARE = 0.18;
/** Grass tuft matching the colour of the turf under it, with this chance (else a mixed-height tuft). */
const TUFT_MATCH_SHARE = 0.6;
/** Thresholds splitting a roll into short, medium and tall tufts. */
const SHORT_TUFT_BELOW = 0.3, MEDIUM_TUFT_BELOW = 0.7;
/** Autumn value above which bushes and ferns show autumn colours. */
const AUTUMN_FROM = 0.5;
/** Bush mix: share of berry bushes, of blueberry bushes, of flowering bushes (the rest are plain). */
const BERRY_SHARE = 0.15, BLUEBERRY_SHARE = 0.3, BLOOM_BUSH_SHARE = 0.55;
/** Flowers are rare outside a bloom patch: bloomGain is this at its lowest and grows with the patch value. */
const BLOOM_GAIN_MIN = 0.12, BLOOM_GAIN_SPAN = 2.4;

/** Turf variant by ground block: the tuft colour that goes with it. */
const TUFT_BY_GROUND = {[ID.turf_lush]: ID.grass_lush, [ID.turf_cool]: ID.grass_cool, [ID.turf_dry]: ID.grass_dry};

/** Tables of [token, chance] for grass-like ground, by biome. */
const GRASS_COVER = {
  [BIOME.FLATS]: [["flower", 0.07], ["tuft", 0.22], ["bush", 0.01], [ID.clover, 0.05], ["rock", 0.004], ["mush", 0.003]],
  [BIOME.WOODS]: [["fern", 0.1], ["tuft", 0.12], ["bush", 0.015], ["mush", 0.03], ["flower", 0.01], ["rock", 0.006], [ID.clover, 0.03]],
  [BIOME.NEEDLE]: [["fern", 0.06], ["tuft", 0.04], ["mush", 0.014], ["rock", 0.012], [ID.bracken, 0.03]],
  [BIOME.BOG]: [["tuft", 0.1], [ID.reed, 0.1], [ID.bogbulb, 0.03], ["mush", 0.02], [ID.moss_patch, 0.05]],
  [BIOME.SAVANNA]: [[ID.dry_brush, 0.12], [ID.grass_dry, 0.16], [ID.grass_tall, 0.05], ["flower", 0.006], ["rock", 0.008], [ID.agave, 0.002]],
  [BIOME.TAIGA]: [["fern", 0.12], ["tuft", 0.05], ["bush", 0.012], ["mush", 0.02], ["rock", 0.012], [ID.moss_patch, 0.03]],
  [BIOME.BLOOM]: [["flower", 0.5], ["tuft", 0.15], ["bush", 0.012], [ID.clover, 0.05], [ID.petals_pink, 0.01]],
  [BIOME.WEALD]: [["fern", 0.08], ["tuft", 0.2], ["flower", 0.03], ["mush", 0.02], ["bush", 0.008], [ID.clover, 0.04]],
  [BIOME.DELL]: [["flower", 0.22], ["tuft", 0.15], ["bush", 0.015], [ID.petals_pink, 0.03], [ID.clover, 0.03]],
  [BIOME.GLADE]: [["flower", 0.18], ["tuft", 0.26], ["bush", 0.006], [ID.clover, 0.04]],
  [BIOME.CRATER]: [[ID.crop_sunflower, 0.12], ["flower", 0.4], ["tuft", 0.05]],
  [BIOME.SINKHOLE]: [["fern", 0.3], [ID.glowcap, 0.08], ["tuft", 0.12], ["mush", 0.05], ["flower", 0.06], [ID.moss_patch, 0.05]],
  [BIOME.OASIS]: [["tuft", 0.07], ["flower", 0.03]],
};
/** Fallback table for grass in a biome without one above. */
const GRASS_DEFAULT = [["tuft", 0.05]];

/** Tables by ground block for ground that is not grass-like. */
const GROUND_COVER = {
  [ID.snowdirt]: [[ID.flower_frostbloom, 0.012], [ID.grass_frost, 0.06], [ID.dry_brush, 0.03], [ID.snow_bush, 0.004], ["rock", 0.005]],
  [ID.mud]: [[ID.reed, 0.1], ["tuft", 0.05], [ID.bogbulb, 0.03], ["mush", 0.02], [ID.moss_patch, 0.04]],
  [ID.peat]: [[ID.reed, 0.1], ["tuft", 0.05], [ID.bogbulb, 0.03], ["mush", 0.02], [ID.moss_patch, 0.05]],
  [ID.sporeturf]: [[ID.glowcap, 0.1], [ID.toadcap, 0.06], [ID.fern, 0.04]],
  [ID.redsand]: [[ID.dry_brush, 0.02], [ID.flower_emberlily, 0.005], [ID.agave, 0.006], [ID.cactus_barrel, 0.004], [ID.cactus_flower, 0.003], ["rock", 0.006]],
  [ID.mesa_cream]: [[ID.dry_brush, 0.02], [ID.flower_emberlily, 0.005], [ID.agave, 0.004], ["rock", 0.006]],
  [ID.gravel]: [[ID.pebbles, 0.08], ["rock", 0.02], [ID.grass_dry, 0.01]],
  [ID.mossstone]: [[ID.fern, 0.05], [ID.moss_patch, 0.12], ["mush", 0.01]],
  [ID.dirt]: [[ID.dry_brush, 0.04], [ID.grass_dry, 0.05], ["rock", 0.01]],
};
/** Sand tables: desert dunes and the oasis rim. Beaches are in shore.js. */
const DUNES_COVER = [[ID.dry_brush, 0.03], [ID.agave, 0.004], [ID.prickly_pear, 0.004], ["rock", 0.004]];
const OASIS_SAND_COVER = [[ID.reed, 0.14], ["tuft", 0.03]];

/** Pure function. Whether a block is a grass-like ground (a grass block or a variant). @example isGrassGround(ID.turf_lush) // true */
export const isGrassGround = id => id === ID.grass || id === ID.turf_lush || id === ID.turf_dry || id === ID.turf_cool;

/**
 * Pure function. Turf block for a grass biome from the tint noise: lush green or plain, straw in dry places, and cool blue-green only in the cold needle forest and taiga (a place keeps to its own palette).
 *
 * @param {number} biome - BIOME id
 * @param {number} tint - 0..1 patch value
 * @param {number} humid - climate humidity, -1..1
 * @returns {number} block id
 *
 * @example turfFor(BIOME.WOODS, 0.9, 0) === ID.turf_lush // true
 * @example turfFor(BIOME.WOODS, 0.1, 0) === ID.grass // true (no blue-green in temperate woods)
 * @example turfFor(BIOME.TAIGA, 0.2, 0) === ID.turf_cool // true
 * @example turfFor(BIOME.SAVANNA, 0.5, -0.4) === ID.turf_dry // true
 */
export function turfFor(biome, tint, humid) {
  if (biome === BIOME.SAVANNA) return tint < 0.85 ? ID.turf_dry : ID.grass;
  if (biome === BIOME.NEEDLE || biome === BIOME.TAIGA) return tint < 0.55 ? ID.turf_cool : ID.grass;
  if (humid < -0.25 && tint > 0.35) return ID.turf_dry;
  return tint > 0.68 ? ID.turf_lush : ID.grass;
}

/**
 * Pure function. Resolves a cover token to a block id.
 *
 * @param {string|number} token - block id or a name: tuft, flower, bush, fern, mush, rock
 * @param {{here: number, biome: number, r2: number, r3: number, patch: number, autumn: number}} c - ground block, biome, two more rolls in [0, 1), flower patch value in [0, 1), autumn in [0, 1]
 * @returns {number} block id
 *
 * @example resolveCover("rock", {here: ID.grass, biome: 1, r2: 0, r3: 0, patch: 0, autumn: 0}) === ID.rock_small // true
 * @example resolveCover("flower", {here: ID.grass, biome: BIOME.WOODS, r2: 0, r3: 0.9, patch: 0.99, autumn: 0}) === ID.flower_foxglove // true
 */
export function resolveCover(token, c) {
  if (typeof token === "number") return token;
  switch (token) {
    case "tuft": {
      const match = TUFT_BY_GROUND[c.here];
      if (match && c.r2 < TUFT_MATCH_SHARE) return match;
      return c.r2 < SHORT_TUFT_BELOW ? ID.grass_short : c.r2 < MEDIUM_TUFT_BELOW ? ID.tallgrass : ID.grass_tall;
    }
    case "flower": {
      const palette = FLOWER_PALETTE[c.biome] ?? FLOWER_DEFAULT;
      return c.r3 < DAISY_SHARE && palette.includes(ID.flower_daisy) ? ID.flower_daisy : palette[Math.min(palette.length - 1, Math.floor(c.patch * palette.length))];
    }
    case "bush":
      if (c.autumn > AUTUMN_FROM) return ID.bush_autumn;
      return c.r2 < BERRY_SHARE ? ID.berry_bush : c.r2 < BLUEBERRY_SHARE ? ID.blueberry_bush : c.r2 < BLOOM_BUSH_SHARE ? ID.bush_bloom : ID.bush;
    case "fern": return c.autumn > AUTUMN_FROM ? ID.bracken : c.r2 < 0.5 ? ID.fern_big : ID.fern;
    case "mush": return c.r2 < 0.45 ? ID.toadcap : c.r2 < 0.85 ? ID.mushroom_brown : ID.puffball;
    case "rock": return ID.rock_small;
    default: throw new Error(`unknown cover token ${token}`);
  }
}

/** Pure function. The cover table for a ground block in a biome, or null when nothing grows. */
export function coverTable(here, biome) {
  if (isGrassGround(here)) return GRASS_COVER[biome] ?? GRASS_DEFAULT;
  if (here === ID.sand) return biome === BIOME.DUNES ? DUNES_COVER : biome === BIOME.OASIS ? OASIS_SAND_COVER : null;
  return GROUND_COVER[here] ?? null;
}

/**
 * Near-pure function (sets `c.here` and `c.biome` on its argument). The plant for one ground cell, or 0.
 *
 * @param {number} here - ground block id
 * @param {number} biome - BIOME id
 * @param {{r: number, r2: number, r3: number, patch: number, autumn: number, bloomGain: number, shore: string|null, tide: boolean}} c - rolls in [0, 1), the patch values, the shore class of a beach cell (or null) and whether the cell is in the tide zone (level with the water and next to it); the caller builds a fresh object per cell
 * @returns {number} block id of the plant, 0 for none
 *
 * @example coverFor(ID.sand, BIOME.FLATS, {r: 0.5, r2: 0, r3: 0, patch: 0, autumn: 0, bloomGain: 1, shore: null, tide: false}) // 0 (bare inland sand)
 * @example coverFor(ID.sand, BIOME.FLATS, {r: 0.01, r2: 0, r3: 0, patch: 0, autumn: 0, bloomGain: 1, shore: "cove", tide: true}) // ID.starfish
 * @example coverFor(ID.grass, BIOME.FLATS, {r: 0.01, r2: 0, r3: 0, patch: 0, autumn: 0, bloomGain: 1, shore: null, tide: false}) // a flower id
 */
export function coverFor(here, biome, c) {
  c.here = here; c.biome = biome;
  const table = c.shore ? SHORE_COVER[c.shore][c.tide ? "tide" : "dry"] : coverTable(here, biome);
  if (!table) return 0;
  let u = c.r;
  for (const [token, chance] of table) {
    const w = token === "flower" ? chance * c.bloomGain : chance;
    if (u < w) return resolveCover(token, c);
    u -= w;
  }
  return 0;
}

/** Pure function. Flower gain for a bloom value in [0, 1]: little outside a patch, a lot inside. @example bloomGain(1) // 2.52 */
export const bloomGain = bloom => BLOOM_GAIN_MIN + BLOOM_GAIN_SPAN * bloom * bloom;

/** Seabed plants: depth in blocks of water above the bed, coral allowed when warm. */
const SEAWEED_MAX_DEPTH = 4, KELP_MIN_DEPTH = 5, KELP_MAX_HEIGHT = 9, CORAL_MIN_DEPTH = 2, CORAL_WARMTH = 0.12, SHALLOW_LILY_DEPTH = 4;
/** Chances per seabed cell. */
const SEAWEED_CHANCE = 0.07, KELP_CHANCE = 0.12, CORAL_CHANCE = 0.06, CORAL_CLUSTER_CHANCE = 0.025, LILY_CHANCE = 0.2, LILY_PATCH_FROM = 0.45;
/** Biomes with still, green water where lily pads float. */
const LILY_BIOMES = new Set([BIOME.BOG, BIOME.WOODS, BIOME.FLATS, BIOME.WEALD, BIOME.BLOOM, BIOME.SINKHOLE, BIOME.GLADE, BIOME.DELL, BIOME.TAIGA]);
const CORAL_FANS = [ID.coral_fan_pink, ID.coral_fan_blue, ID.coral_fan_orange];
const CORAL_BLOCKS = [ID.coral_pink, ID.coral_blue, ID.coral_orange];

/**
 * Pure function. What stands in the water above one seabed cell: a list of [dy, block id] relative to the first water cell above the bed
 * (dy 0 is the cell just above the bed), or an empty list. A lily pad is dy = depth (the cell above the sea surface).
 *
 * @param {number} depth - water cells above the bed (sea level minus bed y)
 * @param {number} biome - BIOME id
 * @param {{r: number, r2: number, patch: number, temp: number, bedSand: boolean, fresh: boolean}} c - rolls and the patch noise in [0, 1], climate warmth, sand or not, still fresh water or not (lily pads need it)
 * @returns {Array<[number, number]>}
 *
 * @example seabedCover(8, BIOME.BAY, {r: 0.05, r2: 0, patch: 0.9, temp: 0, bedSand: true}).length > 1 // true (a kelp strand)
 * @example seabedCover(1, BIOME.BOG, {r: 0.01, r2: 0, patch: 0.9, temp: 0, bedSand: false, fresh: true}) // [[1, ID.lily_pad]]
 */
export function seabedCover(depth, biome, c) {
  if (c.fresh && depth >= 1 && depth <= SHALLOW_LILY_DEPTH && LILY_BIOMES.has(biome) && c.patch > LILY_PATCH_FROM && c.r < LILY_CHANCE) return [[depth, ID.lily_pad]];
  if (depth >= KELP_MIN_DEPTH && c.patch > 0.4 && c.r < KELP_CHANCE) {
    const height = Math.min(depth - 1, 2 + Math.floor(c.r2 * KELP_MAX_HEIGHT));
    return Array.from({length: height}, (_, dy) => [dy, ID.kelp]);
  }
  if (c.temp > CORAL_WARMTH && depth >= CORAL_MIN_DEPTH && c.bedSand) {
    const pick = Math.floor(c.r2 * 3);
    if (c.r < CORAL_CLUSTER_CHANCE) return c.r2 < 0.5 ? [[0, CORAL_BLOCKS[pick]], [1, CORAL_FANS[pick]]] : [[0, CORAL_BLOCKS[pick]]];
    if (c.r < CORAL_CHANCE) return [[0, CORAL_FANS[pick]]];
  }
  if (depth <= SEAWEED_MAX_DEPTH && c.r < SEAWEED_CHANCE) return [[0, ID.seaweed]];
  return [];
}

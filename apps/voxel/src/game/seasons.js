/**
 * Seasons by region (owner msg 156, plan B7: "why is every single part of the world winter? Other sides of the cube should probably be
 * different seasons: summer, desert, winter, fall, spring").
 *
 * Why the world looked like winter everywhere: biomes change every 170 to 900 blocks (regions.js), and Frostbite Shelf, snowy Knuckle
 * Peaks and Hushpine Taiga were in that mix, so snow showed in every view; the spawn itself stood on Frostbite Shelf.
 *
 * Now every region has one season, and the season decides which biomes the region may have, where snow lies, how cold the weather is
 * (snow falls only where it is cold), and the leaf colours:
 * - the Old Lands round the spawn (the classic demos) are summer;
 * - past them the home world's top face is split on its diagonals: north (z < 0) winter, south desert, east fall, west spring
 *   (the face themes of agents/plans/world_atlas.md, so the other cube faces can take them over when plan C5 lands);
 * - a universe/regions.js row with `season` sets the season inside its disc (it wins over the sectors).
 * A region's season is read at its anchor (regions.js), so season borders follow the ragged region borders and cost nothing per column.
 *
 * Snow lies only in winter regions. Elsewhere only peaks above the alpine line hold snow (ALPINE_LIFT), a height only the Great Mountain reaches.
 */
import {BIOME} from "./biomes.js";
import {smoothstep} from "./noise.js";
import {REGIONS, radiusOf} from "./universe/regions.js";

/** The seasons: display name and a short line for the inspect text and the atlas. */
export const SEASONS = {
  summer: {name: "Summer", blurb: "green and warm, the classic lands"},
  spring: {name: "Spring", blurb: "fresh lime leaves, blossom and flowers"},
  fall: {name: "Fall", blurb: "red, amber and gold woods"},
  winter: {name: "Winter", blurb: "snow, frozen bays and pine forests"},
  desert: {name: "Desert", blurb: "sand, mesas and dry grassland"},
};

const B = BIOME;
/**
 * The biome a region of each season gets instead of the one the climate picked (biomes not listed stay).
 * Summer only drops the snowy biomes; the others turn the land toward their look.
 */
const REMAP = {
  summer: {[B.FROST]: B.FLATS, [B.TAIGA]: B.WOODS},
  spring: {[B.FROST]: B.BLOOM, [B.TAIGA]: B.WEALD, [B.DUNES]: B.FLATS, [B.MESA]: B.DELL, [B.SAVANNA]: B.BLOOM, [B.OASIS]: B.GLADE},
  fall: {[B.FROST]: B.WOODS, [B.TAIGA]: B.NEEDLE, [B.DUNES]: B.SAVANNA, [B.BLOOM]: B.WOODS, [B.DELL]: B.WEALD, [B.OASIS]: B.GLADE, [B.CRATER]: B.GLADE},
  winter: {
    [B.FLATS]: B.FROST, [B.WOODS]: B.TAIGA, [B.SAVANNA]: B.FROST, [B.BLOOM]: B.FROST, [B.DELL]: B.WEALD, [B.DUNES]: B.FROST, [B.MESA]: B.NEEDLE,
    [B.BOG]: B.TAIGA, [B.HOLLOW]: B.NEEDLE, [B.MOONSPORE]: B.TAIGA, [B.OASIS]: B.FROST, [B.CRATER]: B.FROST, [B.GLADE]: B.FROST, [B.SINKHOLE]: B.NEEDLE,
  },
  desert: {
    [B.FLATS]: B.SAVANNA, [B.WOODS]: B.SAVANNA, [B.NEEDLE]: B.MESA, [B.FROST]: B.DUNES, [B.TAIGA]: B.MESA, [B.BOG]: B.SAVANNA, [B.HOLLOW]: B.MESA,
    [B.BLOOM]: B.SAVANNA, [B.WEALD]: B.SAVANNA, [B.DELL]: B.DUNES, [B.MOONSPORE]: B.DUNES, [B.GLADE]: B.OASIS, [B.SINKHOLE]: B.OASIS, [B.CRATER]: B.DUNES,
  },
};

/** The Old Lands region of the atlas (universe/regions.js): summer round the spawn. */
const OLD_LANDS = REGIONS.find(r => r.id === "old_lands");
/** A mega region (regions.js, 900-block cells, warped 110) reaches about 700 blocks from its anchor, so anchors this much past the Old Lands' rim still count as summer and the Old Lands stay summer to their edge. */
const CORE_MARGIN = 700;
const CORE_RADIUS = radiusOf(OLD_LANDS) + CORE_MARGIN;
/** Atlas rows that set their own season, smallest disc first (a nested region wins over the one round it). */
const SEASON_ROWS = REGIONS.filter(r => r.season && r.body === "home" && r.face === "top" && r.band === "surface").sort((a, b) => radiusOf(a) - radiusOf(b));
for (const r of SEASON_ROWS) if (!SEASONS[r.season]) throw new Error(`seasons: region ${r.id} has unknown season "${r.season}"`);

/**
 * Pure function. The season of a region anchored at (x, z) on the home world's top face: an atlas row's season, the Old Lands' summer, else the
 * sector (north winter, south desert, east fall, west spring; borders on the diagonals).
 *
 * @param {number} x @param {number} z - block coordinates (z grows to the south)
 * @returns {string} a key of SEASONS
 *
 * @example regionSeason(0, 0) // "summer"
 * @example regionSeason(0, -8000) // "winter"
 * @example regionSeason(8000, 1000) // "fall"
 * @example regionSeason(-500, 9000) // "desert"
 */
export function regionSeason(x, z) {
  for (const r of SEASON_ROWS) if (Math.hypot(x - r.at[0], z - r.at[1]) <= radiusOf(r)) return r.season;
  if (Math.hypot(x, z) < CORE_RADIUS) return "summer";
  if (Math.abs(z) >= Math.abs(x)) return z < 0 ? "winter" : "desert";
  return x > 0 ? "fall" : "spring";
}

/**
 * Pure function. The biome a region of `season` has where the climate picked `biome`.
 *
 * @example seasonalBiome("summer", BIOME.FROST) === BIOME.FLATS // true
 * @example seasonalBiome("winter", BIOME.FLATS) === BIOME.FROST // true
 * @example seasonalBiome("desert", BIOME.WOODS) === BIOME.SAVANNA // true
 * @example seasonalBiome("fall", BIOME.MESA) === BIOME.MESA // true (mesas stay: rust red fits the fall)
 */
export const seasonalBiome = (season, biome) => REMAP[season][biome] ?? biome;

/** Snow lines (blocks) of winter peaks: from LOW (a dusting) to HIGH (full snow). */
const SNOWLINE_LOW = 70, SNOWLINE_HIGH = 90;
/** Outside winter every peak snow line is this much higher: the alpine line (150 and up), which only the Great Mountain reaches (ordinary land tops out near 146). */
const ALPINE_LIFT = 80;

/**
 * Pure function. How many blocks a season raises the peaks' snow lines (terrain.js snow tops, snowShare, coldShare).
 *
 * @example snowLift("winter") // 0
 * @example snowLift("summer") // 80
 */
export const snowLift = season => (season === "winter" ? 0 : ALPINE_LIFT);
/** Share of full snow depth: needle forest, whitebark weald and taiga in winter (taiga in patches), frozen bays. */
const NEEDLE_SNOW_SHARE = 0.6, WEALD_SNOW_SHARE = 0.45, TAIGA_SNOW_SHARE = 0.55, BAY_SNOW_SHARE = 0.5;

/**
 * Pure function. Share 0..1 of full snow depth the generator lays at a place (terrain.js snow cover and the far land, lod/sample.js).
 *
 * @param {string} season - the region's season
 * @param {number} biome
 * @param {number} y - ground height
 * @param {{drift: () => number, frozen: () => boolean}} fields - the taiga patch value 0..1 and whether the sea there is frozen, asked only when needed
 * @returns {number}
 *
 * @example const f = {drift: () => 0.9, frozen: () => true};
 * @example snowShare("summer", BIOME.PEAKS, 95, f) // 0 (below the alpine line)
 * @example snowShare("winter", BIOME.PEAKS, 95, f) // 1
 * @example snowShare("winter", BIOME.NEEDLE, 50, f) // 0.6
 * @example snowShare("spring", BIOME.WEALD, 50, f) // 0
 */
export function snowShare(season, biome, y, fields) {
  const winter = season === "winter";
  switch (biome) {
    case B.FROST: return 1;
    case B.TAIGA: return TAIGA_SNOW_SHARE * smoothstep(0.4, 0.6, fields.drift());
    case B.PEAKS: return smoothstep(SNOWLINE_LOW + snowLift(season), SNOWLINE_HIGH + snowLift(season), y);
    case B.NEEDLE: return winter ? NEEDLE_SNOW_SHARE : 0;
    case B.WEALD: return winter ? WEALD_SNOW_SHARE : 0;
    case B.BAY: return fields.frozen() ? BAY_SNOW_SHARE : 0;
    default: return 0;
  }
}

/** Biomes that hold snow in a winter region. */
export const SNOW_BIOMES_WINTER = new Set([B.FROST, B.TAIGA, B.PEAKS, B.NEEDLE, B.WEALD]);
/** Lowest ground (blocks) where a peak outside winter can hold snow: a column lower than this everywhere needs no snow pass. */
export const ALPINE_SNOW_FROM = SNOWLINE_LOW + ALPINE_LIFT;

/** Cold share for the weather and the snow build-up: peaks from the snow line (winter) or the alpine line; taiga, needle forest and weald in winter. */
const PEAK_SNOW_Y = 70, TAIGA_COLD = 0.8, NEEDLE_COLD = 0.6, WEALD_COLD = 0.5;

/**
 * Pure function. How cold a place is, 0..1: how much of its rain falls as snow (weather/model.js) and where snow builds up (nature/runtime.js).
 *
 * @param {number} biome @param {number} y - height in blocks
 * @param {string|undefined} season - the region's season (terrain profile `season`); worlds without seasons (Ages, cube worlds) have none, which is not winter
 * @returns {number}
 *
 * @example coldShare(BIOME.FROST, 40, "winter") // 1
 * @example coldShare(BIOME.FLATS, 40, "summer") // 0
 * @example coldShare(BIOME.PEAKS, 100, "summer") // 0 (below the alpine line)
 * @example coldShare(BIOME.PEAKS, 100, "winter") // 1
 */
export function coldShare(biome, y, season) {
  const winter = season === "winter";
  switch (biome) {
    case B.FROST: return 1;
    case B.TAIGA: return TAIGA_COLD;
    case B.PEAKS: return y >= PEAK_SNOW_Y + snowLift(season) ? 1 : 0;
    case B.NEEDLE: return winter ? NEEDLE_COLD : 0;
    case B.WEALD: return winter ? WEALD_COLD : 0;
    default: return 0;
  }
}

/** The fall's autumn ramp over the grove field (0..1): most groves have turned, a few stay green. */
const FALL_FROM = 0.2, FALL_TO = 0.42;

/**
 * Pure function. How far a grove has turned to autumn colours, 0..1 (nature/trees.js turns oak, birch and maple above 0.5): only in the fall.
 *
 * @param {string} season @param {number} field - the grove's autumn field value 0..1
 * @example autumnOf("fall", 0.5) // 1
 * @example autumnOf("fall", 0.1) // 0
 * @example autumnOf("summer", 0.9) // 0
 */
export const autumnOf = (season, field) => (season === "fall" ? smoothstep(FALL_FROM, FALL_TO, field) : 0);

/** Spring squeezes the leaf tint toward lime (nature/trees.js: tint below 0.28 gives lime oak leaves, more pink blossom). */
const SPRING_TINT = 0.55;

/**
 * Pure function. The leaf tint 0..1 a tree gets from the tint field: spring leans to the fresh lime shades.
 *
 * @example leafTint("spring", 0.5) // 0.275
 * @example leafTint("summer", 0.5) // 0.5
 */
export const leafTint = (season, field) => (season === "spring" ? field * SPRING_TINT : field);

/** Humidity added to a place's climate for the weather (the humid field runs about -0.5..0.6): spring showers, a wet fall, a dry desert. */
const SEASON_HUMID = {spring: 0.15, fall: 0.1, desert: -0.3, summer: 0, winter: 0};

/**
 * Pure function. The humidity a season adds for the weather (weather/model.js siteOf); 0 in a world without seasons.
 *
 * @param {string|undefined} season
 * @example seasonHumid("spring") // 0.15
 * @example seasonHumid(undefined) // 0
 */
export const seasonHumid = season => (season ? SEASON_HUMID[season] : 0);

/** Flower patch gain: spring has more flowers, the fall fewer. */
const SPRING_BLOOM = 1.6, FALL_BLOOM = 0.6;

/**
 * Pure function. The flower gain (nature/flora.js bloomGain) of a season.
 *
 * @example seasonBloom("spring", 1) // 1.6
 * @example seasonBloom("winter", 1) // 1
 */
export const seasonBloom = (season, gain) => gain * (season === "spring" ? SPRING_BLOOM : season === "fall" ? FALL_BLOOM : 1);

/* ---------------- the season clock (review289 idea 1) ----------------
 * The regions above are the place: each one has a season baked into its terrain. The clock is the time: a year of YEAR_DAYS world days turns the
 * temperate regions (summer, spring and fall ones) through spring, summer, fall and winter. It changes what the terrain does not bake: the colour and the
 * thinning of deciduous leaves (shaders/chunk.js, `uSeasonLook`), where it snows and how deep it lies, snow melting again, and how fast crops grow.
 * Winter regions stay winter and desert regions stay desert. Worlds without seasons (the Moon, the Ages, the cube worlds) have no `season`, so no clock.
 * Not changed: the far land (lod), shadows of leaves and the baked biomes and leaf blocks: a summer meadow is still a meadow in winter, it has snow on it.
 */

/** Days (sunrise to sunrise, `sundries.days`) in one year. One season is a quarter of it. No hard reason for 16: with the 12 minute day a season lasts about 48 minutes of play. */
export const YEAR_DAYS = 16;
/** Where in the year a new world starts: the first morning of summer (the classic lands and every demo look as they always did). */
export const START_PHASE = 0.25;
/** The quarters of the year in order: a phase 0..1 is spring from 0, summer from 0.25, fall from 0.5, winter from 0.75. */
export const YEAR_SEASONS = ["spring", "summer", "fall", "winter"];
/** The values of the "Season clock" setting: the year turns, or it stays at one season. */
export const CLOCK_SETTINGS = ["turn", ...YEAR_SEASONS];

/**
 * Pure function. How far through the year it is, 0..1. A frozen clock stays in the middle of its season.
 *
 * @param {number} days - whole days passed (`sundries.days`) @param {number} tod - time of day 0..1 @param {string} [freeze] - "turn" or a season
 * @returns {number}
 * @throws {Error} for a setting that is not in CLOCK_SETTINGS
 *
 * @example yearPhase(0, 0) // 0.25 (the first morning of summer)
 * @example yearPhase(YEAR_DAYS, 0) // 0.25 (a year later)
 * @example yearPhase(5, 0.5, "winter") // 0.875
 */
export function yearPhase(days, tod, freeze = "turn") {
  if (freeze !== "turn") {
    const i = YEAR_SEASONS.indexOf(freeze);
    if (i < 0) throw new Error(`seasons: unknown season clock setting "${freeze}"`);
    return (i + 0.5) / YEAR_SEASONS.length;
  }
  const phase = (START_PHASE + (days + tod) / YEAR_DAYS) % 1;
  return phase < 0 ? phase + 1 : phase;
}

/** Pure function. The season a year phase is in. @example clockSeason(0.3) // "summer" @example clockSeason(0.99) // "winter" */
export const clockSeason = phase => YEAR_SEASONS[Math.min(YEAR_SEASONS.length - 1, Math.floor(phase * YEAR_SEASONS.length))];

/** Pure function. Whether a region of this base season goes round with the clock (winter and desert regions do not). @example followsClock("fall") // true @example followsClock("desert") // false */
export const followsClock = base => base === "spring" || base === "summer" || base === "fall";

/**
 * Pure function. The season a place has now: the clock's for a region that follows it, else its own.
 *
 * @param {string|undefined} base - the region's season (terrain profile `season`) @param {number} phase - yearPhase
 * @example seasonNow("summer", 0.8) // "winter"
 * @example seasonNow("desert", 0.8) // "desert"
 * @example seasonNow(undefined, 0.8) // undefined
 */
export const seasonNow = (base, phase) => (followsClock(base) ? clockSeason(phase) : base);

/** Biomes a clock winter does not cover with snow on the flat land: the hot ones. */
const WARM_BIOMES = new Set([B.DUNES, B.MESA, B.SAVANNA, B.OASIS]);
/** Cold share of ordinary lowland in a clock winter (snow falls and builds up there, a little slower than on frost and taiga). */
const CLOCK_WINTER_COLD = 0.7;

/**
 * Pure function. coldShare with the clock: in a clock winter every region that follows it is cold, the hot biomes aside.
 *
 * @param {number} biome @param {number} y @param {string|undefined} base - the region's season @param {number} phase - yearPhase
 * @example coldNow(BIOME.FLATS, 40, "summer", 0.8) // 0.7
 * @example coldNow(BIOME.FLATS, 40, "summer", 0.4) // 0
 * @example coldNow(BIOME.DUNES, 40, "summer", 0.8) // 0
 * @example coldNow(BIOME.FLATS, 40, "desert", 0.8) // 0
 */
export function coldNow(biome, y, base, phase) {
  const now = seasonNow(base, phase), cold = coldShare(biome, y, now);
  return followsClock(base) && now === "winter" && !WARM_BIOMES.has(biome) ? Math.max(cold, CLOCK_WINTER_COLD) : cold;
}

/** Crop growth speed through the year (sim.js seasonSpeed): fast in spring, normal in summer, slow in fall, very slow in winter (never zero: a crop still ripens). */
const GROWTH = [1.3, 1, 0.6, 0.25];

/** Pure function. Index of the season whose middle is just before `phase`, and how far (0..1) `phase` is on to the next middle. @example centreOf(0.375) // [1, 0] */
function centreOf(phase) {
  const x = phase * YEAR_SEASONS.length - 0.5, i = Math.floor(x);
  return [((i % 4) + 4) % 4, x - i];
}

/**
 * Pure function. A number that has one value in each season's middle, blended smoothly between them round the year.
 *
 * @param {number[]} values - four values: spring, summer, fall, winter @param {number} phase - yearPhase
 * @example seasonBlend([0, 10, 20, 30], 0.375) // 10 (the middle of summer)
 * @example seasonBlend([0, 10, 20, 30], 0.5) // 15 (the turn from summer to fall)
 * @example seasonBlend([0, 10, 20, 30], 0.0) // 15 (the turn from winter to spring)
 */
export function seasonBlend(values, phase) {
  const [i, f] = centreOf(phase), u = smoothstep(0, 1, f);
  return values[i] + (values[(i + 1) % 4] - values[i]) * u;
}

/** Pure function. The crop growth speed multiplier now (sim.seasonSpeed): 1 for a region that does not follow the clock. @example cropSpeed("summer", 0.375) // 1 @example cropSpeed("summer", 0.875) // 0.25 @example cropSpeed("winter", 0.375) // 1 */
export const cropSpeed = (base, phase) => (followsClock(base) ? seasonBlend(GROWTH, phase) : 1);

/**
 * What the green of a deciduous leaf is multiplied by in each season's middle (r, g, b; the pixel only changes as far as it is green), and how many leaf
 * pixels have fallen (0..1, the leaf drop of shaders/chunk.js).
 */
const LEAF_LOOK = {
  r: [1.15, 1, 2.2, 1.5],
  g: [1.2, 1, 0.95, 0.75],
  b: [0.8, 1, 0.3, 0.6],
  fallen: [0, 0, 0.12, 0.65],
};
/** The look of a region that is not in the clock: leaves as they are. */
export const NEUTRAL_LOOK = Object.freeze([1, 1, 1, 0]);

/**
 * Near-pure function (writes the scratch array `out`). The leaf look of a year phase.
 *
 * @param {number[]|Float32Array} out - 4 values, written: (r, g, b multipliers, fallen share) @param {number} phase - yearPhase
 * @returns {number[]|Float32Array} out
 * @example leafLook([0, 0, 0, 0], 0.375) // [1, 1, 1, 0] (summer: leaves as they are)
 * @example leafLook([0, 0, 0, 0], 0.625)[3] // 0.12 (fall: the first leaves have dropped)
 * @example leafLook([0, 0, 0, 0], 0.875)[3] // 0.65 (winter: a thin crown)
 */
export function leafLook(out, phase) {
  out[0] = seasonBlend(LEAF_LOOK.r, phase); out[1] = seasonBlend(LEAF_LOOK.g, phase); out[2] = seasonBlend(LEAF_LOOK.b, phase); out[3] = seasonBlend(LEAF_LOOK.fallen, phase);
  return out;
}

/**
 * Pure function. Whether snow melts where it is not cold: only in the spring and summer of a region that follows the clock (a winter region's snow and the
 * snow a player lays in the fall stay).
 *
 * @example thaws("summer", 0.15) // true (spring)
 * @example thaws("summer", 0.6) // false (fall)
 * @example thaws("winter", 0.15) // false
 */
export const thaws = (base, phase) => followsClock(base) && (clockSeason(phase) === "spring" || clockSeason(phase) === "summer");

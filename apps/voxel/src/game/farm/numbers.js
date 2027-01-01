/**
 * The numbers of farming and animal keeping, in ONE table per rule set (farm1, 2026-12-30). Every value is invented and NOT approved by the owner;
 * each has a reason. Times are in GAME DAYS (one day is 720 s at the usual speed; the Frontier's year is 12 days, the game's own is 16), so the
 * rules hold at any clock speed and across a sleep.
 *
 * Two rule sets: "classic" (today's game: animals need nothing, hens lay on a timer) and "real" (seasons, hunger, sexes, fertile eggs, frost).
 * WORLD_RULES says which world uses which; extending the real rules to every world is that one line.
 */

/** Which rule set each world (universe/profiles.js worldIdOf) uses. A world not listed uses "classic". Owner decision pending: the Frontier only, for now. */
export const WORLD_RULES = {frontier: "real"};

/** The seasons in the order of the year (seasons.js YEAR_SEASONS) as the husbandry tables index them. */
export const SEASON_ORDER = ["spring", "summer", "fall", "winter"];

/** Seconds in a game day (game.js DAY_SECONDS; not imported here, game.js reaches this file through the farm). */
export const DAY_SECONDS = 720;

/**
 * Pure function. The rule set key of a world.
 *
 * @param {string} worldId
 * @returns {"classic"|"real"}
 * @example rulesKeyOf("frontier") // "real"
 * @example rulesKeyOf("home") // "classic"
 */
export const rulesKeyOf = worldId => WORLD_RULES[worldId] ?? "classic";

/**
 * Hens and roosters, "real" rules. One bird is one animal with a sex, an age, a hunger bar (0 empty .. 1 full) and health.
 * Reasons are in the comments; a real hen was the model, scaled from a 365 day year to the 12 day Frontier year where it helped.
 */
export const CHICKEN = {
  /** Share of hatched chicks that are hens (biology: about half; not approved by owner). */
  henShare: 0.5,
  /** Eggs a fed hen lays per game day by season: spring, summer, fall, winter. Real hens lay almost daily in long light and stop in the dark months; 0.7 is a hen at a middling layer (not approved by owner). */
  eggsPerDay: {spring: 0.7, summer: 0.7, fall: 0.35, winter: 0},
  /** A hen lays only while her hunger bar is at least this (an underfed hen stops laying, not approved by owner). */
  layMinHunger: 0.4,
  /** A rooster within this many blocks of the hen when the egg is laid makes it fertile (the old BREED_RANGE of the farm, not approved by owner). */
  fertileRange: 8,
  /** Game days a hen sits on fertile eggs before they hatch: 21 real days x 12/365 (not approved by owner). */
  hatchDays: 0.7,
  /** Blocks within which a fertile egg lying on the ground counts as under the hen (the first version has no nest block; not approved by owner). */
  nestRange: 1.2,
  /** Game days from chick to grown bird: 20 real weeks x 12/365 x 7 (about 4.6; not approved by owner). */
  adultDays: 4.6,
  /** The hunger bar drains this much per game day (0.125: from full to empty in 8 days; at wheat 0.25 per grain that is half a wheat a day; not approved by owner). */
  drainPerDay: 0.125,
  /** What one item of feed fills of the bar. Grain is the real feed; a seed is a small mouthful (not approved by owner). */
  feed: {wheat: 0.25, wheat_seeds: 0.1},
  /** A bird on grass in the open pecks up this much of the bar per game day (insects, seeds, greens: about 40 percent of its need; not approved by owner). */
  foragePerDay: 0.05,
  /** Health lost per game day while the bar is empty; a bird has 4 health, so it dies 4 days after the bar ran out (not approved by owner). */
  starveHealthPerDay: 1,
  /** Health gained per game day while the bar is above this (a fed bird recovers; not approved by owner). */
  healAbove: 0.5, healPerDay: 1,
  /** Blocks within which a hungry bird eats feed lying on the ground. */
  peckRange: 1.5,
  /** Meat per bird: raw chicken for a hen and for a rooster (a rooster is bigger; not approved by owner). */
  meat: {hen: 1, rooster: 2},
  /** Feathers per bird [least, most]. */
  feathers: [1, 2],
};

/**
 * Wild deer, "real" rules (hunt5 R1, main's ruling, not approved by the owner). Deer are not refilled from nothing: each has a sex, a doe near a buck carries a fawn, the fawn grows.
 * Real deer scaled from a 365 day year to the 12 day Frontier year; the cap is the game's own (animals.js ANIMAL_CAP.deer, 8 within mobs.js DENSITY_RADIUS) and is not repeated here.
 * Every value here is invented, not approved by the owner.
 */
export const DEER = {
  /** Share of fawns that are does (biology: about half). */
  doeShare: 0.5,
  /** Blocks within which a buck makes a doe conceive (the herd's own scatter is 14 blocks, animals.js herd radius). */
  mateRange: 16,
  /** Game days of pregnancy: about 200 real days x 12/365. */
  gestationDays: 6.6,
  /** Game days from fawn to a deer that mates: about 6 real months x 12/365 (does can breed at 6 months in good land). */
  adultDays: 6,
  /** Fawns per birth (real does bear one or two). */
  fawnsPerBirth: 1,
};

/** Hunger points (20 = full bar) of a roast chicken (a whole bird's meat, a little under the 9 of a grilled chop; not approved by owner). */
export const ROAST_CHICKEN_HUNGER = 8;

/**
 * How a villager practises (theory1 spec 7.4, invented, not approved by owner): skill of a kind of act = 100 x (1 - (1 + acts / U) ^ -alpha) (actor/skilltime.js skillOfUnits). The TIME an act takes
 * is the actor's own law (actor/skilltime.js `skillLaw`: off and 1x until the owner says; the measuring runs set M = 6, m = 1.5 times an effort factor 1 or 5).
 */
export const PRACTICE = {U: 20, alpha: 0.4};

/** Keeping a flock as a villager does (not approved by owner): a bird is fed when its bar is below this (the card says "Well fed" from 0.7), and one rooster stands for this many hens (the rooster's fertile range covers a small yard); more roosters are killed for meat. */
/** hensWanted: the hens a household keeps for eggs before it eats the fertile eggs too (below it, fertile eggs are left for the hens to hatch); not approved by owner. */
export const FLOCK_CARE = {feedBelow: 0.7, hensPerRooster: 10, hensWanted: 4};

/**
 * Crops, "real" rules: a crop grows by the world's clock, not by the player's seconds, and frost kills what is not ripe. The seasonal speed itself is the game's
 * (seasons.js cropSpeed: spring 1.3, summer 1, fall 0.6), unchanged.
 */
export const CROP = {
  /** Game days an unwatered crop takes from seed to ripe at growth speed 1 (watered soil halves it, as the game's rule does). A sprout in a 3-day season ripens in the season (not approved by owner). */
  daysToRipeDry: 3,
  /** The Frontier's winter: the frost comes at the start of the season of that name (seasons.js YEAR_SEASONS). */
  frostSeason: "winter",
  /** The player is told this many game days before the frost, if crops that are not ripe stand (not approved by owner). */
  warnDays: 1,
  /** A killed crop stays as dry brush this many game days before it is cleared away (long enough to be seen; not approved by owner). */
  deadDays: 0.5,
  /** Timed stages from seed to ripe (sprout, young, ripe: two waits; gaps/larder/blockdefs.js). */
  stages: 2,
};

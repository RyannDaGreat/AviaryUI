/**
 * Fields under the "real" rules (numbers.js CROP): crops grow by the world's clock and frost kills what is not ripe. The block simulation (sim.js) counts
 * crop time in real seconds; in the Frontier the world's clock runs at the speed the player picks (x1 to x1000, or stopped), so this file tells the sim how
 * fast a stage runs (`cropClockRate`, `Sim.retime`), starts the frost on the first day of winter, warns before it, and clears the dead crops.
 */
import {CROP_STAGE_SECONDS} from "../gaps/larder/rules.js";
import {blocks, ID} from "../blocks.js";
import {clockSeason, cropSpeed} from "../seasons.js";
import {CROP} from "./numbers.js";
import {realRules, worldDays} from "./flock.js";

/** Seconds a crop's stages take on dry soil at speed 1, on average (a stage is the least time plus up to the spread). */
const DRY_STAGES_SECONDS = CROP.stages * (CROP_STAGE_SECONDS[0] + CROP_STAGE_SECONDS[1] / 2);
/** The year phase at which winter starts (seasons.js YEAR_SEASONS has four seasons of a quarter each; winter is the fourth). */
const WINTER_PHASE = 0.75;
/** The warning shown before the frost. */
const FROST_WARNING = "Frost is coming. Crops that are not ripe will die: harvest what is ripe.";

/**
 * Pure function. The crop growth speed the sim needs so that a dry crop takes `CROP.daysToRipeDry` game days.
 *
 * @param {number} growth - the season's growth speed (seasons.js cropSpeed: 1 in summer, 0.6 in fall)
 * @param {number} clockSpeed - game days the clock runs per day-length of real time: 1 normal, 100 at x100, 0 stopped
 * @param {number} daySeconds - real seconds of one game day at clock speed 1 (game.js ages.daySeconds, 720)
 * @returns {number} the sim's seasonSpeed (0 when the clock is stopped)
 *
 * @example cropClockRate(1, 1, 720) // 0.0416 (a 90 s crop takes 3 days of 720 s)
 * @example cropClockRate(1, 100, 720) // 4.17 (a hundred times faster)
 * @example cropClockRate(0.6, 1, 720) // 0.025 (fall)
 * @example cropClockRate(1, 0, 720) // 0 (the clock is stopped)
 */
export const cropClockRate = (growth, clockSpeed, daySeconds) => growth * clockSpeed * DRY_STAGES_SECONDS / (CROP.daysToRipeDry * daySeconds);

/**
 * Pure function. Game days until the next winter starts.
 *
 * @param {number} phase - year phase 0..1 (seasons.js yearPhase; winter is the last quarter)
 * @param {number} daysPerYear - game days in the year (the Frontier's is 12)
 * @returns {number} 0 or more
 *
 * @example daysToFrost(0.5, 12) // 3
 * @example daysToFrost(0.9, 12) // 10.2 (a winter has just passed its start: the next is far)
 * @example daysToFrost(0.74, 12) // 0.12
 */
export const daysToFrost = (phase, daysPerYear) => ((WINTER_PHASE - phase + 1) % 1) * daysPerYear;

/** Days of one step of the sum in growthBeforeFrost (the season's growth speed changes slowly over a day: a tenth of a day is fine; not approved by owner). */
const GROWTH_STEP_DAYS = 0.1;
/** The base season of a region that follows the clock, for cropSpeed (the Frontier's ground). */
const FOLLOWS_CLOCK = "summer";
/** Days of frost left at which a sprout still lives (the first stage takes more growth than the winter gives in that time): measured by the plot clock, 2 days left 10 of 10 and 1 day left 10 of 10 lived, 3 days left 7-8 of 10; not approved by owner. */
const WINTER_SOWING_DAYS = 2;

/**
 * Pure function. Days of crop growth (counted at the speed of summer, 1: a crop needs `CROP.daysToRipeDry` of them) that the weather gives a crop sown now before the frost kills it: the season's growth
 * speed (seasons.js cropSpeed: spring 1.3, summer 1, fall 0.6) added up over the days to the next winter. In winter the frost kills what is sown, except at the very end of it: a sprout that has fewer than
 * `WINTER_SOWING_DAYS` days of frost left does not grow its first stage before the thaw (winter speed is a quarter), so it lives and ripens early in spring (the plot clock, agents/.scratchpad/farm3/plotclock.mjs:
 * sown with 2 and with 1 day of frost left 20 of 20 ripened; with 3 days left 15 of 20). A farmer sows a cell only when this is more than a crop needs.
 *
 * @param {number} phase - year phase 0..1 (winter is the last quarter)
 * @param {number} daysPerYear - game days in the year (the Frontier's is 12)
 * @returns {number} 0 or more
 *
 * @example growthBeforeFrost(0.8, 12) // 0 (winter, 2.4 days of frost left: too early to sow)
 * @example growthBeforeFrost(0.74, 12) < 0.2 // true (a day before the frost: nothing can ripen)
 * @example growthBeforeFrost(0.05, 12) > 2 * CROP.daysToRipeDry // true (early spring: two crops of growth to come)
 * @example growthBeforeFrost(11 / 12, 12) > 2 * CROP.daysToRipeDry // true (the last day of winter: a sowing now lives)
 */
export function growthBeforeFrost(phase, daysPerYear) {
  const days = daysToFrost(phase, daysPerYear);
  if (phase >= WINTER_PHASE && (1 - phase) * daysPerYear > WINTER_SOWING_DAYS) return 0;
  let sum = 0;
  for (let t = GROWTH_STEP_DAYS / 2; t < days; t += GROWTH_STEP_DAYS) sum += cropSpeed(FOLLOWS_CLOCK, (phase + t / daysPerYear) % 1) * GROWTH_STEP_DAYS;
  return sum;
}

/**
 * Pure function. Game days from `phase` until a crop has had `growth` days of growth (counted at the speed of summer, 1: a crop needs `CROP.daysToRipeDry`) at the season's growth speed
 * (seasons.js cropSpeed, which changes through the year). Does not look at the frost: see `daysToRipe`.
 *
 * @param {number} phase - year phase 0..1 to start from
 * @param {number} daysPerYear - game days in the year (the Frontier's is 12)
 * @param {number} growth - growth days needed (0 or more)
 * @returns {number} game days, 0 when no growth is needed
 *
 * @example daysToGrow(0.3, 12, 3) // 3.4 (early summer: the speed falls toward fall)
 * @example daysToGrow(0.7, 12, 3) // 5.1 (fall and winter: slow)
 * @example daysToGrow(0.3, 12, 0) // 0
 */
export function daysToGrow(phase, daysPerYear, growth) {
  let sum = 0, t = 0;
  while (sum < growth) { sum += cropSpeed(FOLLOWS_CLOCK, (phase + (t + GROWTH_STEP_DAYS / 2) / daysPerYear) % 1) * GROWTH_STEP_DAYS; t += GROWTH_STEP_DAYS; }
  return t;
}

/**
 * Pure function. Game days from now until the earliest crop of a household is ripe (the days its meals must come from the larder and not from its own field): a crop that stands needs `growthLeft` more growth days,
 * none standing needs the crop of a seed sown now (`CROP.daysToRipeDry`; the walk to the field is not counted). When the growth left before the frost is less than the crop needs (it would die), the wait runs to
 * the thaw and then the ripening of next year's first sowing at the speed of spring. Not approved by the owner: the sowing of next year starts at the first day of the year (year phase 0).
 *
 * @param {number} phase - year phase 0..1
 * @param {number} daysPerYear - game days in the year (the Frontier's is 12)
 * @param {number|null} growthLeft - growth days the earliest standing crop still needs (0 ripe); null when no crop stands
 * @returns {number} game days, 0 or more
 *
 * @example daysToRipe(0.3, 12, null) // 3.4 (early summer: a seed sown now ripens in 3.4 days)
 * @example daysToRipe(0.3, 12, 1.5) // 1.5 (a young crop)
 * @example daysToRipe(0.3, 12, 0) // 0 (ripe)
 * @example daysToRipe(0.4, 12, null) // 9.8 (late summer: 2.9 growth days before the frost, not 3: the wait runs over the winter to a spring crop)
 * @example daysToRipe(0.7, 12, null) // 6.2 (late fall: 3.6 days to the thaw, then 2.6 of spring growth)
 * @example daysToRipe(0.9, 12, null) // 3.3 (winter: 1.2 days to the thaw and a spring crop)
 */
export function daysToRipe(phase, daysPerYear, growthLeft) {
  const need = growthLeft ?? CROP.daysToRipeDry;
  if (growthBeforeFrost(phase, daysPerYear) >= need) return daysToGrow(phase, daysPerYear, need);
  return (1 - phase) * daysPerYear + daysToGrow(0, daysPerYear, CROP.daysToRipeDry);
}

/**
 * Command. Each frame (the season clock calls it, seasonclock.js): sets the sim's crop speed from the world's clock and season, starts the frost on the first
 * frame of winter (every crop not ripe dies) and ends it with winter. Does nothing for a world without the real rules.
 *
 * @param {object} g - the game
 * @param {number} growth - the season's growth speed here (seasons.js cropSpeed)
 * @param {number} phase - year phase 0..1
 * @returns {boolean} whether the real rules ran (when false the caller sets the speed as before)
 */
export function retimeCrops(g, growth, phase) {
  if (!realRules(g)) return false;
  const sim = g.sim, speed = cropClockRate(growth, g.ages.run?.speed ?? 0, g.ages.daySeconds), frost = clockSeason(phase) === CROP.frostSeason;
  sim.retime(speed);
  if (frost !== sim.frost) { sim.frost = frost; if (frost) sim.frostSweep(); }
  return true;
}

/** Command. Whether crops that are not ripe stand in the loaded world (a growth job is waiting on a crop). @param {object} sim */
const unripeStand = sim => { for (const jobs of sim.buckets.values()) for (const j of jobs.values()) if (j.kind === "grow" && sim.world.getBlock(j.x, j.y, j.z) > 0 && blocks[sim.world.getBlock(j.x, j.y, j.z)].key.startsWith("crop_")) return true; return false; };

/**
 * Command. Once a second (the farm's tick, care.js): warns once a year before the frost if crops that are not ripe stand, and clears the dry brush of crops frost
 * killed after `CROP.deadDays`. Reads and writes `farm.dead` (a Map "x,y,z" to the world day to clear it, not saved: after a reload the brush stays until someone breaks it).
 *
 * @param {object} farm - the Farm runtime
 * @returns {void}
 */
export function tickFields(farm) {
  const g = farm.g, sim = g.sim, phase = g.seasons.phase;
  if (!realRules(g) || phase === undefined) return;
  const day = worldDays(g), snap = g.ages.run?.state?.snap, dead = farm.dead ??= new Map();
  for (const [x, y, z] of sim.frozen.splice(0)) dead.set(`${x},${y},${z}`, day + CROP.deadDays);
  for (const [key, until] of dead) {
    if (day < until) continue;
    const [x, y, z] = key.split(",").map(Number);
    if (g.world.getBlock(x, y, z) === ID.dry_brush) sim.set(x, y, z, 0);
    dead.delete(key);
  }
  const year = snap ? Math.floor(day / snap.daysPerYear) : 0, soon = snap && daysToFrost(phase, snap.daysPerYear) <= CROP.warnDays;
  if (soon && farm.warnedYear !== year && unripeStand(sim)) { farm.warnedYear = year; g.say(FROST_WARNING); }
}

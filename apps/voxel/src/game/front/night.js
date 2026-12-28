/**
 * The night of the last mission: dusk falls as you cross into the Redoubt's stretch and the sky stays dark there. Pure functions of the player's x along the road; the Front Age's
 * runtime (runtime.js) hands them to the Age manager (ages/manager.js asks the machine for `timeOfDay` and `skyLook`). In the shared home world the clock is the world's own: the
 * part (part.js) sets the clock while you stand in the night's stretch and gives it back after (`freeClock` keeps the world's own time running underneath).
 */
import {smoothstep, lerp} from "../noise.js";
import {DAY_SECONDS} from "../weather/model.js";
import {A4} from "./act4.js";
import {END_X} from "./age.js";

/** A clock that moved by the game's own step (dt / DAY_SECONDS) to within this much (of a day) was moved by the game; any other move was made by someone else (a net clock, a bed, a command). */
const CLOCK_TOLERANCE = 1e-9;

/** Dusk starts at `from` and is full night at `to` (x along the road); dawn starts at `dawnFrom` (the Redoubt's end) and the day is back at `dawnTo`; the sky's time of day then is `time` (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight). */
export const NIGHT = {from: 3560, to: 3640, time: 0.75, dawnFrom: 3800, dawnTo: 3880};
/** The night sky of the Age look (ages/sky.js): the zenith and horizon colours, the colour of the light, and how strongly they replace the sky of the hour. */
const NIGHT_LOOK = {zenith: [0.04, 0.06, 0.14], horizon: [0.16, 0.2, 0.34], light: [0.65, 0.75, 1], mix: 0.95};

/** The second night, over Operation Blackout (Act IV): dusk falls over the last stretch of Kestrel Field, and it is night until the end of the Front (the dawn lies past it). The sky's time is the same as the Redoubt's. */
export const RAID_NIGHT = {from: A4.blackout - 80, to: A4.blackout, dawnFrom: END_X, dawnTo: END_X + 80};
/** Every night of the Front, in the order of the road. */
export const NIGHTS = [NIGHT, RAID_NIGHT];

/**
 * Pure function. How dark it is at x: 0 by day, 1 at full night, eased in between (the darkest of the Front's nights).
 * @example nightAt(3000) // 0
 * @example nightAt(3600) // 0.5
 * @example nightAt(3700) // 1
 * @example nightAt(3900) // 0 (the Act III convoy sets out at dawn)
 * @example nightAt(7500) // 1 (the night raid of Act IV)
 */
export const nightAt = x => Math.max(...NIGHTS.map(n => smoothstep(n.from, n.to, x) * (1 - smoothstep(n.dawnFrom, n.dawnTo, x))));

/**
 * Pure function. The time of day (0..1) for a darkness: the Age's day time swept toward midnight (through sunset, so dusk is seen).
 * @example nightTime(0.34, 0) // 0.34
 * @example nightTime(0.34, 1) // 0.75
 */
export const nightTime = (dayTime, night) => lerp(dayTime, NIGHT.time, night);

/**
 * Pure function. The world's own time of day (0..1) while the night overrides the clock: it runs on by the game's step, and when something else set the clock (it moved by other than dt / DAY_SECONDS since we set it) that new value is the world's.
 * @param {number} free - the world's own time at the last frame @param {number} lastSet - the clock value we wrote at the last frame @param {number} now - the clock now @param {number} dt - seconds since the last frame
 * @example freeClock(0.3, 0.75, (0.75 + 1 / 720) % 1, 1) // 0.30138888888888887 (the game ran on: free time follows)
 * @example freeClock(0.3, 0.75, 0.75, 1) // 0.3 (the clock stood still: a menu was open)
 * @example freeClock(0.3, 0.75, 0.9, 1) // 0.9 (a bed or the net set the clock: take it)
 */
export const freeClock = (free, lastSet, now, dt) => {
  const moved = ((now - lastSet) % 1 + 1) % 1;
  if (moved < CLOCK_TOLERANCE) return free;
  return Math.abs(moved - dt / DAY_SECONDS) < CLOCK_TOLERANCE ? (free + moved) % 1 : now;
};

/**
 * Pure function. The Age look with its sky darkened by `night` (0 returns the look itself).
 * @param {{zenith: number[], horizon: number[], light: number[], mix: number}} look - rgb 0..1 triples (r, g, b) and the mix share
 * @param {number} night - 0..1
 * @example nightLook({zenith: [1, 1, 1], horizon: [1, 1, 1], light: [1, 1, 1], mix: 0.5}, 1).mix // 0.95
 */
export function nightLook(look, night) {
  if (night <= 0) return look;
  const toward = (from, to) => from.map((v, i) => lerp(v, to[i], night));
  return {...look, zenith: toward(look.zenith, NIGHT_LOOK.zenith), horizon: toward(look.horizon, NIGHT_LOOK.horizon), light: toward(look.light, NIGHT_LOOK.light), mix: lerp(look.mix, NIGHT_LOOK.mix, night)};
}

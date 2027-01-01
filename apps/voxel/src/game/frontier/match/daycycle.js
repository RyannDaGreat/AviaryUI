/**
 * The game's own daylight for a head town (a rig with no renderer): the headless world has full light all day, so nobody ever hits the dark. game.js sets `mobs.skyScale = 0.15 + 0.85 * skyState(tod).day` every frame;
 * this does the same for the stand-in mobs of makeHeadTown, so bodies.js lightLevel (the brighter of block light and sky light times this) falls at dusk exactly as in the game.
 */
import {skyState} from "../../render.js";

/** The floor of the game's daylight scale at night and its range (game.js: `0.15 + 0.85 * day`). */
const NIGHT_SCALE = 0.15, DAY_RANGE = 0.85;

/**
 * Pure function. The game's daylight scale at a time of day.
 * @param {number} tod - share of the day (game.js timeOfDay: 0 sunrise, 0.25 noon, 0.5 sunset)
 * @returns {number} 0.15 (night) .. 1 (day)
 * @example skyScaleAt(0.25) // 1
 * @example skyScaleAt(0.75) // 0.15
 */
export const skyScaleAt = tod => NIGHT_SCALE + DAY_RANGE * skyState(tod).day;

/** Command. Sets the daylight of a head town's stand-in mobs for the time of day now. Mutates `head.rt.g.mobs.skyScale`. @param {{rt: {g: {mobs: object}, timeOfDay: Function}}} head */
export function setDaylight(head) { head.rt.g.mobs.skyScale = skyScaleAt(head.rt.timeOfDay()); }

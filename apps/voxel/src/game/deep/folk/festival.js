/**
 * Lantern Night: once in FESTIVAL_EVERY days, after dark, a camp of the cave folk lights every lantern it has. The rules are here (pure); runtime.js shows the sparks and rings
 * the festival bell, and the trader marks the stall down and counts every trade twice.
 *
 *  - When: a camp's own day of the week (a hash of its site), from dusk to dawn of the sky above (talk.js isNight). Camps do not all feast on one night.
 *  - What: the trader asks FESTIVAL_ASK times its price and pays FESTIVAL_PAY times, a trade earns FESTIVAL_POINTS times its standing points, the folk talk about the night (talk.js FESTIVAL_LINES),
 *    lantern sparks of the camp's colour (camps.js glow) rise over the post, and the bell rings a chord instead of a note.
 */
import {hashString} from "../../shops/standing.js";
import {isNight} from "./talk.js";

/** Days between two Lantern Nights of one camp. */
export const FESTIVAL_EVERY = 7;
/** The stall asks this share of its price and pays this many times its price (15 percent either way: cheap goods keep their one-coin price, but what it buys from you pays more), and a trade counts this many times for standing. */
export const FESTIVAL_ASK = 0.85, FESTIVAL_PAY = 1.15, FESTIVAL_POINTS = 2;
/** Blocks round the post within which you see the sparks and are told of the night. */
export const FESTIVAL_RANGE = 40;
/** Semitones above the camp's bell note that the festival chord rings (a major triad), and seconds between its notes. */
export const FESTIVAL_CHORD = [0, 4, 7], CHORD_GAP = 0.35;

/**
 * Pure function. The day of the week (0 to FESTIVAL_EVERY - 1) on which a camp holds Lantern Night.
 *
 * @param {string} id - the camp's site id
 * @returns {number}
 * @example festivalDay("folk:10,-300,4") // 0 to 6, always the same for this camp
 */
export const festivalDay = id => hashString(`${id}|festival`) % FESTIVAL_EVERY;

/**
 * Pure function. Whether it is Lantern Night at a camp: its day of the week, after dark.
 *
 * @param {string} id - the camp's site id @param {number} day - whole days since the world began @param {number} timeOfDay - 0..1 (0.25 noon, 0.75 midnight)
 * @returns {boolean}
 * @example isFestival("folk:10,-300,4", festivalDay("folk:10,-300,4"), 0.75) // true (its day, at midnight)
 * @example isFestival("folk:10,-300,4", festivalDay("folk:10,-300,4"), 0.25) // false (its day, at noon)
 * @example isFestival("folk:10,-300,4", festivalDay("folk:10,-300,4") + 1, 0.75) // false (the day after)
 */
export const isFestival = (id, day, timeOfDay) => day % FESTIVAL_EVERY === festivalDay(id) && isNight(timeOfDay);

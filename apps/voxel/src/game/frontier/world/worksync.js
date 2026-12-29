/**
 * How the watched work keeps in step with the sim. The sim says how much a town made (cumulative units); the world shows that much cut, dug or felled. A day's output is acted out
 * through the next day's working hours (the sim's answer for a day arrives when the day is over), and only where somebody watches: elsewhere the picture simply is what the amounts say.
 * Pure functions, no DOM, no three.js. Every constant here is invented and not approved by owner.
 *
 * Glossary: share of the day's work = how much of the working hours of a day have gone (0 at dawn, 1 after the afternoon stretch); shown amount = the cumulative amount the world draws now;
 * target strokes = whole strokes the shown amount calls for; done strokes = strokes actually struck so far; behind = done is less than the target (a worker has something to strike).
 */
import {LEGS} from "./schedule.js";

/** Seconds a town's workers must be unseen before what they have cut snaps to what the sim says (nobody can tell, and the strokes would only run for nobody). */
export const WATCH_GRACE = 3;
/** Most strokes a watched worker is behind before the cut snaps to the sim instead of the worker striking them all one by one (after a jump in time, the strokes of a whole year are not replayed). */
export const CATCHUP_STROKES = 24;

/**
 * Pure function. How far through a day's working hours the time of day is.
 *
 * @param {number} tod - time of day 0..1 (schedule.js LEGS) @param {Array<{name: string, from: number, to: number}>} [legs]
 * @returns {number} 0..1: 0 before the first work stretch, 1 after the last
 * @example workShare(0.01) // 0
 * @example workShare(0.2) // 0.5714285714285714 (the morning stretch of 0.12 of the day's 0.21 of work is done)
 * @example workShare(0.3) // 0.5714285714285714 (the market is not work)
 * @example workShare(0.9) // 1
 */
export function workShare(tod, legs = LEGS) {
  const work = legs.filter(l => l.name === "work"), total = work.reduce((a, l) => a + l.to - l.from, 0);
  return work.reduce((a, l) => a + Math.min(1, Math.max(0, (tod - l.from) / (l.to - l.from))) * (l.to - l.from), 0) / total;
}

/**
 * Pure function. The cumulative amount to draw: yesterday's total up to today's, by the share of today's work done. Equal to `cum` when there is no day to act out (`prev` = `cum`).
 *
 * @param {number} prev - cumulative amount at the end of the day before @param {number} cum - at the end of the day the sim last answered @param {number} share - workShare
 * @returns {number}
 * @example shownAmount(10, 16, 0.5) // 13
 * @example shownAmount(16, 16, 0.5) // 16
 */
export const shownAmount = (prev, cum, share) => prev + (cum - prev) * share;

/**
 * Pure function. The strokes done after a moment: what a watcher sees keeps its own count (a stroke counts only when a blow lands), everything else follows the sim.
 *
 * @param {number} done - strokes struck so far @param {number} target - strokes the shown amount calls for @param {boolean} watched - a worker of the town is in sight
 * @param {number} [maxBehind] - see CATCHUP_STROKES
 * @returns {number} done now
 * @example settleDone(3, 10, true) // 3 (the watcher's workers strike the other 7 themselves)
 * @example settleDone(3, 10, false) // 10 (nobody sees: it is as the sim says)
 * @example settleDone(3, 300, true) // 300 (a jump: no replay)
 * @example settleDone(12, 10, true) // 10 (never ahead of the sim)
 */
export const settleDone = (done, target, watched, maxBehind = CATCHUP_STROKES) => (!watched || target - done > maxBehind || done > target ? target : done);

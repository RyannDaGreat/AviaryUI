/**
 * Hand tools, the numbers and rules, pure (no game state): the Hoe, the Clock, the Depth Meter, the Spyglass, the Magic Mirror and Flint and
 * Steel. The runtime (handtools/runtime.js) applies them in the game.
 */
import {SEA} from "../../constants.js";

/** Seconds the Magic Mirror glows before it takes you home, and how far (blocks) you may drift in that time before the glow fades. */
export const RECALL_SECONDS = 1.5, RECALL_MOVE_LIMIT = 1.5;
/** View-field multiplier at full spyglass zoom (4 times closer), and how fast the zoom closes (share per second). */
export const SPY_ZOOM = 0.25, SPY_RATE = 6;
/** The Depth Meter says "At the surface" within this many blocks of the ground. */
export const SURFACE_BAND = 2;
/** Block keys a hoe tills, and what they become. */
export const TILLABLE = {grass: "tilled", dirt: "tilled", path: "tilled", snowdirt: "tilled"};
/** Hours in a day, and the hour at time of day 0 (sunrise): the clock reads 06:00 at sunrise, 12:00 at noon (time 0.25), 24:00 at midnight (0.75). */
const DAY_HOURS = 24, SUNRISE_HOUR = 6, MINUTES = 60;

/**
 * Pure function. The block key a hoe turns a block into, or null when it tills nothing there.
 *
 * @param {string} key - the aimed block's key
 * @param {boolean} clearAbove - whether the cell above it is air (nothing grows in a covered patch)
 * @returns {string|null}
 *
 * @example tillsTo("grass", true) // "tilled"
 * @example tillsTo("grass", false) // null
 * @example tillsTo("stone", true) // null
 */
export const tillsTo = (key, clearAbove) => clearAbove ? TILLABLE[key] ?? null : null;

/**
 * Pure function. The clock face for a time of day.
 *
 * @param {number} t - time of day, 0..1 (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight)
 * @returns {string} "HH:MM", 24 hour
 *
 * @example clockText(0) // "06:00"
 * @example clockText(0.25) // "12:00"
 * @example clockText(0.75) // "00:00"
 * @example clockText(0.3333) // "14:00"
 */
export function clockText(t) {
  const total = Math.round(((SUNRISE_HOUR + DAY_HOURS * t) % DAY_HOURS) * MINUTES) % (DAY_HOURS * MINUTES);
  const pad = n => String(n).padStart(2, "0");
  return `${pad(Math.floor(total / MINUTES))}:${pad(total % MINUTES)}`;
}

/**
 * Pure function. What the Depth Meter reads: the position against the natural ground there, and against sea level.
 *
 * @param {number} y - height of the player's feet
 * @param {number} groundY - natural ground height at the same spot
 * @param {number} [sea] - sea level height
 * @returns {{text: string, note: string}}
 *
 * @example depthLine(60, 60, 32) // {text: "At the surface", note: "28 above sea level"}
 * @example depthLine(40, 60, 32) // {text: "20 below the surface", note: "8 above sea level"}
 * @example depthLine(95, 60, 32).text // "35 above the surface"
 * @example depthLine(32, 32, 32).note // "at sea level"
 */
export function depthLine(y, groundY, sea = SEA) {
  const down = Math.round(groundY - y), s = Math.round(y - sea);
  const text = Math.abs(down) <= SURFACE_BAND ? "At the surface" : down > 0 ? `${down} below the surface` : `${-down} above the surface`;
  const note = s === 0 ? "at sea level" : s > 0 ? `${s} above sea level` : `${-s} below sea level`;
  return {text, note};
}

/**
 * Pure function. The view-field multiplier of the spyglass: 1 (no zoom) to SPY_ZOOM, from how far the zoom has closed.
 *
 * @param {number} closed - 0 (open view) to 1 (fully zoomed)
 * @returns {number}
 *
 * @example spyFov(0) // 1
 * @example spyFov(1) // 0.25
 * @example spyFov(0.5) // 0.625
 */
export const spyFov = closed => 1 - closed * (1 - SPY_ZOOM);

/**
 * Pure function. One step of the spyglass zoom toward its target (1 while the use button is held with the spyglass in hand, else 0).
 *
 * @param {number} closed - current zoom, 0..1
 * @param {boolean} looking - whether the spyglass is up
 * @param {number} dt - seconds
 * @returns {number} the new zoom, 0..1
 *
 * @example spyStep(0, true, 0.05) // 0.3
 * @example spyStep(0.9, true, 0.5) // 1
 * @example spyStep(0.2, false, 0.05) // 0
 */
export const spyStep = (closed, looking, dt) => Math.min(1, Math.max(0, closed + (looking ? 1 : -1) * SPY_RATE * dt));

/**
 * Pure function. Whether the Magic Mirror's glow is still good: you have drifted less than RECALL_MOVE_LIMIT blocks from where you started it.
 *
 * @param {number[]} from - [x, y, z] where it started
 * @param {number[]} now - [x, y, z] now
 * @returns {boolean}
 *
 * @example recallHolds([0, 5, 0], [0.5, 5, 0.5]) // true
 * @example recallHolds([0, 5, 0], [4, 5, 0]) // false
 */
export const recallHolds = (from, now) => Math.hypot(now[0] - from[0], now[1] - from[1], now[2] - from[2]) <= RECALL_MOVE_LIMIT;

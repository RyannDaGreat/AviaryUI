/**
 * The pace of a ride on the clock. game.js clamps one frame to MAX_CATCH_UP seconds of game time, so a frame that really took longer (the main thread was busy meshing land) used to run the whole
 * game in slow motion, rides included. A ride now takes the real seconds the frame lost, so it lasts as long on a slow machine as on a fast one: the game drops frames, the ride does not slow.
 * (Kept apart from rails/stream.js and the cart so game.js can import it without loading the rail code, which is loaded on demand.)
 */

/**
 * The most real time (seconds) one frame may hand a ride. A longer gap is the page having been suspended (a hidden tab, a laptop asleep), not a slow machine: the ride is not fast-forwarded through it.
 * It bounds the cart's physics cost too: Cart.step takes at most RIDE_CATCH_UP * 120 substeps of 1/120 s (about 1200, a few milliseconds), so a long frame cannot make the next one longer. Not approved by owner.
 */
export const RIDE_CATCH_UP = 10;

/**
 * Blocks of loaded rail the catch-up leaves ahead of the cart. The rails of the course load in pieces a few frames apart; a cart that took a 5 s frame's seconds in one step at 50 blocks a second
 * would run 250 blocks, past the last loaded piece, hit the end and derail (seen in the browser: the Spiral Hell demo ended 40 s into the ride). Not approved by owner.
 */
export const RAIL_MARGIN = 30;

/**
 * Pure function. The catch-up seconds a cart may take without running past the loaded rail: the rest is dropped (the ride falls behind the clock for a moment instead of ending).
 *
 * @param {number} extra - seconds wanted (rideExtraSeconds) @param {number} dt - seconds of the frame's own step @param {number} room - blocks of loaded rail ahead of the cart (Infinity: no end)
 * @param {number} fastest - the most speed (blocks per second) the cart can reach
 * @returns {number}
 * @example limitCatchUp(9.5, 0.5, 1000, 64) // 9.5 (plenty of rail)
 * @example limitCatchUp(9.5, 0.5, 330, 50) // 5.5 (300 blocks of rail after the margin: 6 s at 50 blocks a second, 0.5 s of it the frame's own)
 * @example limitCatchUp(9.5, 0.5, 20, 50) // 0 (the rail ends within the margin)
 */
export const limitCatchUp = (extra, dt, room, fastest) => Math.max(0, Math.min(extra, (room - RAIL_MARGIN) / fastest - dt));

/**
 * Pure function. Seconds a ride's physics runs beyond what the frame's clamped game time gives it.
 * Zero with the setting "Slow rides while the world loads" on (the old behaviour: a long frame runs in slow motion).
 *
 * @param {number} real - seconds the frame really took @param {number} clamped - seconds of game time the frame runs (game.js MAX_CATCH_UP at most) @param {boolean} slow - settings.slowRides
 * @returns {number}
 * @example rideExtraSeconds(3, 0.5, false) // 2.5 (a 3 s frame: the game runs 0.5 s, the ride the other 2.5 s)
 * @example rideExtraSeconds(0.016, 0.016, false) // 0
 * @example rideExtraSeconds(3, 0.5, true) // 0
 * @example rideExtraSeconds(600, 0.5, false) // 9.5 (a suspended page: RIDE_CATCH_UP seconds in all)
 */
export const rideExtraSeconds = (real, clamped, slow) => slow ? 0 : Math.max(0, Math.min(RIDE_CATCH_UP, real) - clamped);

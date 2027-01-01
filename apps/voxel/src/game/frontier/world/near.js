/**
 * What "near" means for a town: the one rule for the game (life.js select: whose residents get a body) and for the work views (workview.js: a near town's pits, groves, shops and fish are WATCHED, so the bodies' own strokes are the work and the sim's amounts are not settled over them).
 * Glossary: near town = the player is within the town's reach plus TOWN_REACH_PLUS of its centre.
 */

export const TOWN_REACH_PLUS = 140; // blocks past the town's own reach in which its people are bodies (moved here from life.js, same value; not approved by owner)

/**
 * Pure function. Whether a point is near a town.
 * @param {number} x @param {number} z - the player's position (blocks) @param {{cx: number, cz: number, reach: number}} town
 * @returns {boolean}
 * @example townIsNear(0, 0, {cx: 100, cz: 0, reach: 50}) // true (100 < 190)
 * @example townIsNear(0, 0, {cx: 500, cz: 0, reach: 50}) // false
 */
export const townIsNear = (x, z, town) => Math.hypot(x - town.cx, z - town.cz) <= TOWN_REACH_PLUS + town.reach;

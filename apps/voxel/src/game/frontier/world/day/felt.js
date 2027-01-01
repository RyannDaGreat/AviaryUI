/**
 * The hour a villager knows (main's ruling 12-30, not approved by the owner): a body that SEES THE SKY (the world's sky light reaches his cell) knows the hour from the sun; a body under a roof (a roofed tunnel, a house) cannot see the sun and
 * has only the hour he last saw the sky plus the seconds he has felt pass since; he corrects it the next time he sees the sky. The day's rules about the dusk (day/tasks.js needStop) read THIS hour, never the world clock, so a body that cannot see
 * the sky does not know the world clock. One general rule for every villager; the seconds felt pass at the true rate (no invented drift): the felt hour differs from the world's only when something breaks the feeling, e.g. a day that
 * starts from a stale run or a person who is handed over and comes back (the test sets it behind by hand).
 * Glossary: felt hour = seconds since the routine day's midnight, in the same unit as run.now (run.js); sees the sky = world.getLight(...).sky > 0 at the cell of his middle (0 under a roof; the sky light does not depend on the time of day: the dark of night is the sky scale, bodies.js lightLevel).
 */

/**
 * Pure function. Whether a body sees the sky: the sky light reaches its cell.
 * @param {{sky: number, block: number}|null} light - world.getLight at the body's middle; null for a body with no cell in the world (indoors, no creature) @returns {boolean}
 * @example seesSky({sky: 15, block: 0}) // true (open ground)
 * @example seesSky({sky: 0, block: 12}) // false (a torch-lit gallery under a roof)
 * @example seesSky(null) // false
 */
export const seesSky = light => !!light && light.sky > 0;

/**
 * Pure function. The hour a body knows after one frame: the true hour when it sees the sky (it learns it), else the hour it knew plus the seconds that passed.
 * @param {number} felt - the hour it knew before the frame @param {boolean} sees - seesSky now @param {number} now - the true hour (run.now) @param {number} dt - game seconds of the frame
 * @returns {number}
 * @example feltHour(100, true, 130, 1) // 130 (at the shaft mouth: he learns the true hour)
 * @example feltHour(100, false, 130, 1) // 101 (underground: one more second felt)
 */
export const feltHour = (felt, sees, now, dt) => (sees ? now : felt + dt);

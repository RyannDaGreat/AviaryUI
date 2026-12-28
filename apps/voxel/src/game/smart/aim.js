/**
 * Fair aim for smart enemies. The enemy aims at where it last SAW the player, moved on by the velocity it has watched, at its skill. The spread is never
 * tighter than the old brain's (the gun's own, the enemy extra and the moving-target term of bestiary/outlaws.js fireGun): it grows when the shooter runs
 * or has just stopped, and when its skill is low. So a smart enemy is harder to dodge past, never deadlier per second than the old one.
 */

/** Chest height over the player's feet (as bestiary/outlaws.js CHEST). */
export const CHEST = 1.1;
/** Spread grows by this share (at a full run) while the shooter itself moves; a shooter that just stopped is wider by SETTLE_EXTRA, tightening over SETTLE_SECONDS. */
export const SELF_MOVE_GROWTH = 0.8, SETTLE_EXTRA = 0.5, SETTLE_SECONDS = 1.2;
/** Extra spread share at skill 0 (a poor shot): `UNSKILLED_GROWTH * (1 - skill)`. */
export const UNSKILLED_GROWTH = 0.6;
/** A full run, blocks per second (the share of `SELF_MOVE_GROWTH` is speed / RUN_SPEED, at most 1). */
export const RUN_SPEED = 4;

/**
 * Pure function. The spread (degrees) of a shot.
 *
 * @param {number} baseDeg - the old brain's spread for this shot (gun + enemy + moving target)
 * @param {number} selfSpeed - the shooter's own speed, blocks per second
 * @param {number} stillFor - seconds the shooter has stood still
 * @param {number} skill - 0..1 (tiers.js)
 * @returns {number} degrees, never below `baseDeg`
 * @example spreadDegrees(5, 0, 5, 1) // 5 (settled and skilled: exactly the old spread)
 * @example spreadDegrees(5, 4, 0, 1) // 11.5 (running and just stopped: wide)
 * @example spreadDegrees(5, 0, 5, 0.5) // 6.5 (a middling shot)
 */
export function spreadDegrees(baseDeg, selfSpeed, stillFor, skill) {
  const move = SELF_MOVE_GROWTH * Math.min(1, selfSpeed / RUN_SPEED), settle = SETTLE_EXTRA * Math.max(0, 1 - stillFor / SETTLE_SECONDS);
  return baseDeg * (1 + move + settle) * (1 + UNSKILLED_GROWTH * (1 - skill));
}

/**
 * Pure function. The point an enemy aims at: the last seen chest, moved on by the watched velocity over the age of the sighting plus the bullet's flight time, scaled by skill
 * (a hitscan shot has no flight time: only the age of the sighting is made up). Writes into `out` (no allocation).
 *
 * @param {number[]} lkp - [x, y (feet), z] of the last sign
 * @param {number[]} vel - [vx, vz] watched velocity
 * @param {number} age - seconds since the sighting
 * @param {number} skill - 0..1
 * @param {number} flight - seconds the shot takes to arrive (0 for hitscan)
 * @param {number[]} out - [x, y, z] filled
 * @returns {number[]} out
 * @example aimPoint([0, 0, 0], [2, 0], 0.2, 1, 0.3, [0, 0, 0])[0] // 1 (a runner is led by (0.2 + 0.3) * 2)
 * @example aimPoint([0, 0, 0], [2, 0], 0.2, 0, 0.3, [0, 0, 0])[0] // 0 (no skill: shoots where it saw you)
 */
export function aimPoint(lkp, vel, age, skill, flight, out) {
  const t = (age + flight) * skill;
  out[0] = lkp[0] + vel[0] * t; out[1] = lkp[1] + CHEST; out[2] = lkp[2] + vel[1] * t;
  return out;
}

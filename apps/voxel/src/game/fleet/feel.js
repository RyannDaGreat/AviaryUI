/**
 * What the pilot's view does: it banks into a turn (the plane itself stays level, so the camera leans for it) and the field of view widens with speed.
 */

/** The view leans this many radians per radian per second of turn (the fighter turns at 1.5), at most BANK_MAX; it widens by up to FLIGHT_FOV degrees at top speed. */
export const FEEL = {bankPerTurn: 0.3, bankMax: 0.45, fov: 12};

/**
 * Pure function. The camera roll and the extra field of view of a flight.
 *
 * @param {number} turnRate - yaw change in radians per second (positive turns left) @param {number} speedShare - speed over the top speed, 0..1 or more (a dive)
 * @returns {{bank: number, fov: number}} bank: radians, the sign of the turn; fov: degrees to add
 * @example flightFeel(2, 1) // {bank: 0.45, fov: 12} (clamped)
 * @example flightFeel(-0.5, 0.5).fov // 6
 * @example flightFeel(0, 0) // {bank: 0, fov: 0}
 */
export function flightFeel(turnRate, speedShare) {
  const bank = Math.max(-FEEL.bankMax, Math.min(FEEL.bankMax, turnRate * FEEL.bankPerTurn));
  return {bank: bank === 0 ? 0 : bank, fov: FEEL.fov * Math.max(0, Math.min(1, speedShare))};
}

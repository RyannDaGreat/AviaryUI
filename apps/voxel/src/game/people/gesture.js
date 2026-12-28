/**
 * The right arm of a village gnome while it greets or strikes. One convention for every angle (radians, the gnome faces -z): a positive x angle swings an arm FORWARD
 * (people/ and occupations/poses.js say the same), so the greeting wave lifts the hand up in front of the face, and the spear thrust reaches ahead. Both were negative once,
 * which swung the arm up and BEHIND the head: a gnome waving looked as if it scratched its back.
 */

/** The wave: the arm is raised this far (2.6 is nearly overhead, a little forward of straight up) and sways sideways by WAVE_SWAY radians, WAVE_RATE times per second (times 2 pi). */
export const WAVE_RAISE = 2.6, WAVE_SWAY = 0.4, WAVE_RATE = 8;
/** The spear thrust: the arm goes level, straight ahead (1.57 is level). */
export const THRUST_RAISE = 1.5;

/**
 * Pure function. The [rx, ry, rz] of a gnome's right arm for a state: the wave while it greets, the thrust while it strikes, else the walking swing.
 *
 * @param {string} state - mobs.js state ("greet", "strike", anything else walks)
 * @param {number} age - seconds the gnome has lived (drives the wave)
 * @param {number} swing - the arm's walking swing (radians, forward positive)
 * @returns {number[]} [rx, ry, rz]; rz positive moves the right arm away from the body
 * @example armRightPose("greet", 0, 0) // [2.6, 0, 0]
 * @example armRightPose("strike", 3, 0.2) // [1.5, 0, 0]
 * @example armRightPose("walk", 3, 0.5) // [0.5, 0, 0]
 */
export function armRightPose(state, age, swing) {
  if (state === "greet") return [WAVE_RAISE, 0, Math.sin(age * WAVE_RATE) * WAVE_SWAY];
  if (state === "strike") return [THRUST_RAISE, 0, 0];
  return [swing, 0, 0];
}

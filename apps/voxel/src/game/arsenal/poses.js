/**
 * Held poses of the arsenal weapons, added to the hand's pose table (hand.js `POSES`). The guns raise to their sights on right click (`ads`);
 * the gauntlet is held forward like a fist and pushes when used; the grenade is held low and thrown overhand.
 */
const Z = [0, 0, 0];
const key = (t, pos, rot) => ({t, pos, rot});
/** Resting turn that points a model's muzzle (+x) along the view, like the plain guns. */
const BARREL_FORWARD = [-4, 112, 0];

/** Recoil: the weapon jerks back and up, then settles. */
const recoil = (back, up, time) => ({time, contact: 0.1, keys: [key(0, Z, Z), key(0.1, [0.01, 0.015, back], [up, 0, 0]), key(0.4, [0, 0.005, back / 3], [up / 3, 0, 0]), key(1, Z, Z)]});
/** Reload of the bow: the front tips down while the string is cranked back, then it comes up again. */
const crank = {keys: [key(0, Z, Z), key(0.25, [-0.04, -0.12, 0.08], [30, 4, 10]), key(0.75, [-0.04, -0.12, 0.08], [30, 4, 10]), key(1, Z, Z)]};

/** @type {Object<string, object>} pose table entries by the weapons' `pose` names (designs.js) */
export const ARSENAL_POSES = {
  arsenal_long: {rot: BARREL_FORWARD, ads: true, size: 0.66, depth: 3, grip: [0.34, 0.66], pos: [0.32, -0.34, -0.76], swing: recoil(0.12, 8, 0.3), use: {pos: Z, rot: Z}, reload: crank},
  arsenal_tube: {rot: BARREL_FORWARD, ads: true, size: 0.62, depth: 4, grip: [0.38, 0.62], pos: [0.3, -0.26, -0.72], swing: recoil(0.2, 13, 0.42), use: {pos: Z, rot: Z}, reload: crank},
  arsenal_hand: {rot: BARREL_FORWARD, ads: true, size: 0.5, depth: 3, grip: [0.34, 0.68], pos: [0.3, -0.3, -0.66], swing: recoil(0.03, 1.5, 0.12), use: {pos: Z, rot: Z}},
  arsenal_glove: {rot: [-6, 100, 0], size: 0.5, depth: 4, grip: [0.3, 0.55], pos: [0.3, -0.3, -0.6],
    swing: {time: 0.3, contact: 0.3, keys: [key(0, Z, Z), key(0.3, [-0.06, 0.03, -0.2], [-6, 0, 0]), key(1, Z, Z)]}, use: {pos: [-0.08, 0.06, -0.06], rot: [-4, -6, 0]}},
  arsenal_throw: {rot: [10, -20, 0], size: 0.32, depth: 3, grip: [0.5, 0.6], pos: [0.36, -0.36, -0.6],
    swing: {time: 0.4, contact: 0.5, keys: [key(0, Z, Z), key(0.35, [0.08, 0.2, 0.15], [50, 0, -10]), key(0.55, [-0.06, 0.05, -0.25], [-40, 0, 6]), key(1, Z, Z)]}, use: {pos: [0, 0.02, 0], rot: [-4, 0, 0]}},
};

/** Command. Adds the poses to the hand's table (call once, from hand.js). */
export function addArsenalPoses(table) { Object.assign(table, ARSENAL_POSES); }

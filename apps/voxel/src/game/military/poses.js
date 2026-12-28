/**
 * Held poses of the military guns, added to the hand's pose table (hand.js `POSES`). Each pose has the fields of the plain `aim` pose and a
 * `reload` animation (keys over the reload time). The right button raises the gun to its own sight line (`ads`: hand.js works it out per gun
 * from its icon, arsenal/sights.js); `use` is only the fallback for an item without sights.
 */
/** Resting turn of a gun slab: the icon draws the barrel to the right, this yaw points it along the view (the same as the plain `aim` pose). */
const BARREL_FORWARD = [-4, 112, 0];

const Z = [0, 0, 0];
const key = (t, pos, rot) => ({t, pos, rot});

/** Recoil: the gun jerks back and up, then settles. Differs a little per size. */
const recoil = (back, up, time) => ({time, contact: 0.1, keys: [key(0, Z, Z), key(0.1, [0.01, 0.015, back], [up, 0, 0]), key(0.4, [0, 0.005, back / 3], [up / 3, 0, 0]), key(1, Z, Z)]});

/** Aim down the sights: slides the gun toward the middle of the view and a little up. */
const ADS = {pos: [-0.22, 0.07, 0.06], rot: [0, -3, 0]};

/**
 * Reload for a magazine gun: the gun tips and drops (magazine out), a hand swings in, the gun comes back up with a small slap.
 * @param {number} drop - how far the gun sinks
 */
const magReload = drop => ({keys: [
  key(0, Z, Z), key(0.18, [-0.06, -drop, 0.05], [-26, 6, 18]), key(0.34, [-0.08, -drop * 1.2, 0.07], [-34, 8, 26]),
  key(0.58, [-0.08, -drop * 1.1, 0.06], [-30, 8, 22]), key(0.74, [-0.02, -0.02, 0.03], [-8, 2, 6]), key(0.84, [0, 0.025, -0.02], [6, 0, 0]), key(1, Z, Z)]});

/** Reload for a shell gun: the gun turns on its side and tips up, shells go in one by one (small dips), then the pump. */
const shellReload = {keys: [
  key(0, Z, Z), key(0.12, [-0.1, -0.1, 0.1], [-40, 10, 60]), key(0.3, [-0.1, -0.12, 0.1], [-48, 10, 64]), key(0.4, [-0.1, -0.1, 0.1], [-40, 10, 60]),
  key(0.55, [-0.1, -0.12, 0.1], [-48, 10, 64]), key(0.7, [-0.1, -0.1, 0.1], [-40, 10, 60]), key(0.86, [-0.02, -0.02, 0.02], [-6, 0, 8]), key(1, Z, Z)]};

/** Reload for a tube or a cannon: the end drops, a round slides in, the gun levels. */
const tubeReload = {keys: [
  key(0, Z, Z), key(0.2, [-0.05, -0.14, 0.14], [34, 6, 6]), key(0.5, [-0.05, -0.16, 0.16], [40, 6, 8]), key(0.78, [-0.03, -0.1, 0.1], [20, 3, 4]), key(1, Z, Z)]};

/** @type {Object<string, object>} pose table entries by `GUNS[..].pose` name */
export const MILITARY_POSES = {
  gun_hand: {rot: BARREL_FORWARD, ads: true, size: 0.5, depth: 4, grip: [0.25, 0.75], pos: [0.3, -0.3, -0.66], swing: recoil(0.11, 9, 0.2), use: ADS, reload: magReload(0.16)},
  gun_long: {rot: BARREL_FORWARD, ads: true, size: 0.62, depth: 3, grip: [0.3, 0.62], pos: [0.32, -0.34, -0.74], swing: recoil(0.14, 10, 0.28), use: {...ADS, pos: [-0.24, 0.09, 0.08]}, reload: shellReload},
  gun_smg: {rot: BARREL_FORWARD, ads: true, size: 0.52, depth: 3, grip: [0.3, 0.68], pos: [0.3, -0.32, -0.7], swing: recoil(0.06, 4, 0.12), use: ADS, reload: magReload(0.18)},
  gun_tube: {rot: BARREL_FORWARD, ads: true, size: 0.52, depth: 4, grip: [0.4, 0.55], pos: [0.28, -0.26, -0.7], swing: recoil(0.2, 14, 0.4), use: {...ADS, pos: [-0.2, 0.06, 0.1]}, reload: tubeReload},
  gun_heavy: {rot: BARREL_FORWARD, ads: true, size: 0.6, depth: 4, grip: [0.4, 0.62], pos: [0.3, -0.32, -0.72], swing: recoil(0.05, 3, 0.1), use: {...ADS, pos: [-0.2, 0.06, 0.08]}, reload: magReload(0.22)},
};


/** Command. Adds the poses to the hand's table (call once, from hand.js). */
export function addMilitaryPoses(table) { Object.assign(table, MILITARY_POSES); }

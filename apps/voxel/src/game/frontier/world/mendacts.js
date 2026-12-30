/**
 * Poses of the builders' block-by-block work (crew.js): bending to lift a block from the stack, and setting it with the hammer (reach out and press it home, raise the hammer, strike it).
 * Data and pure poses only (no imports from activities.js: that file merges these in, like workacts.js). The props (the block in the arms, the hammer) are not shown by these poses:
 * crew.js shows them from where the object really is (the stack, the hand, the wall), so nothing is glued to a body for a viewer's benefit. Rig1's pick-up, carry and put-down poses can replace these.
 * Every pose and timing here is invented, not approved by owner.
 */

/** Seconds one lift (bend to the stack, take a block, straighten) and one set (press the block home, raise the hammer, strike) last. */
export const LIFT_SECONDS = 1.6, SET_SECONDS = 2.4;
/** Share of the set (0..1) at which the hammer lands (the block is set on this frame, the sound plays on it): the block is pressed home first, the hammer rises, then it strikes. */
export const SET_CONTACT = 0.62;
/** Seconds of each act made here. */
export const MEND_CYCLE = {lift: LIFT_SECONDS, set: SET_SECONDS};
/** Props each act shows by itself: none (crew.js shows them where they are). */
export const MEND_PROPS_FOR = {lift: [], set: []};
/** The strike of a set: hammer on the block (recorded sound, sfx2: hammer_tap, volume 0.6) and a few sparks. */
export const MEND_CONTACTS = {set: [[SET_CONTACT, "hammer_tap", 0.6]]};
export const MEND_FX = {set: [[SET_CONTACT, [0.9, 0.85, 0.7], 6, 2, 0.05, 0.4, 6]]};

/** Pure function. Smooth step 0..1 from a to b. @example smooth(0, 2, 1) // 0.5 */
const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/**
 * Pure function. The pose of lifting a block: bends forward and down to the stack, both hands take the block, straightens with it held against the belly.
 * @param {number} t - seconds into the act @param {{body: number[], head: number[], armL: number[], armR: number[], legL: number[], legR: number[], drop: number, show: string[]}} p - a blank pose
 * @returns {object} the pose
 * @example liftPose(0.5 * 1.6, {body: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0], tilt: {}, show: [], drop: 0}).body[0] > 0.5 // true (bent over the stack)
 */
export function liftPose(t, p) {
  const k = Math.min(1, t / LIFT_SECONDS), bend = smooth(0, 0.4, k) * (1 - smooth(0.55, 1, k)), hold = smooth(0.5, 0.9, k);
  p.body[0] = 0.12 + 0.5 * bend; p.head[0] = 0.2 + 0.2 * bend; p.legL[0] = 0.3 * bend; p.legR[0] = -0.2 * bend;
  p.armR = [0.6 + 0.6 * bend + 0.5 * hold, 0, 0.2 - 0.1 * hold]; p.armL = [0.6 + 0.6 * bend + 0.5 * hold, 0, -0.2 + 0.1 * hold];
  return p;
}

/**
 * Pure function. The pose of setting a block: the held block is pressed into its place with both hands (first part), the right hand takes up the hammer (middle) and strikes the block at SET_CONTACT.
 * @param {number} t - seconds into the act @param {object} p - a blank pose
 * @returns {object} the pose
 * @example setPose(0.62 * 2.4, {body: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0], tilt: {}, show: [], drop: 0}).armR[0] > 1.5 // true (the hammer is down on the block)
 */
export function setPose(t, p) {
  const k = Math.min(1, t / SET_SECONDS), press = smooth(0, 0.25, k) * (1 - smooth(0.3, 0.4, k)), up = smooth(0.35, SET_CONTACT - 0.1, k) * (1 - smooth(SET_CONTACT - 0.1, SET_CONTACT, k)), strike = smooth(SET_CONTACT - 0.1, SET_CONTACT, k) * (1 - smooth(SET_CONTACT + 0.1, 1, k));
  p.body[0] = 0.15 + 0.25 * press + 0.2 * strike; p.head[0] = 0.35; p.legL[0] = 0.2; p.legR[0] = -0.2;
  p.armL = [1.0 + 0.5 * press + 0.2 * strike, 0, -0.3]; p.armR = [1.0 + 0.5 * press + 1.7 * up + 0.7 * strike, 0, 0.15];
  return p;
}

/** The poses of the acts made here, by name: (t, blank pose) -> pose (activities.js merges them into WORK_POSES). */
export const MEND_POSES = {lift: liftPose, set: setPose};

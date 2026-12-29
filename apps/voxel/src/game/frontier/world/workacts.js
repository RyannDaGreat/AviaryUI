/**
 * Poses of the work acts that woodcutters, quarriers and miners need and the game's own poses (occupations/poses.js) and activities.js lack. Data only (no imports from activities.js:
 * that file merges these in), so it has no cycle. Every pose, timing and prop shape here is invented and not approved by owner.
 *
 * Glossary: wait act = the pose of a worker who has nothing to cut yet because the sim has not made more wood (or stone, ore) than what is already cut: they lean on the tool at the work.
 */

/** Seconds one pass of each act made here lasts. */
export const WORK_CYCLE = {fell: 3.2, fell_wait: 6, pick_wait: 6};
/** Props (activities.js PROPS keys) each act made here shows. */
export const WORK_PROPS_FOR = {fell: ["axe"], fell_wait: ["axe"], pick_wait: ["pickaxe"]};
/** Radians a prop is turned about its own up axis in each act (activities.js pose): an axe's cutting edge is on its +x side, turned to the front (-z) so the edge leads the swing. */
export const WORK_TURN = {fell: {axe: -Math.PI / 2}, fell_wait: {axe: -Math.PI / 2}};
/** Share of the swing (0..1) at which the axe edge lands: the sound, the chips and the deepening of the cut all happen at this moment (activities.js CONTACTS). */
export const FELL_CONTACT = 0.64;
/** Contacts and puffs of the acts made here (activities.js CONTACTS and FX rows): a chip of the tree on the blow. */
export const WORK_CONTACTS = {fell: [[FELL_CONTACT, "dig_wood", 0.7]]};
export const WORK_FX = {fell: [[FELL_CONTACT, [0.75, 0.55, 0.32], 8, 2.5, 0.09, 0.5, 6]]};
/**
 * How far ahead of the feet (blocks) the front of the axe head is at the moment of the blow, measured on the gnome model in the felling pose (body leant 0.5, both arms at 2.0 rad,
 * hands together): the woodcutter stands so that this reaches the trunk face and no further. Re-measure (tests/frontier_woods.mjs prints nothing: agents/.scratchpad/worksee2/rig3.cjs) when the pose or the model changes.
 */
export const AXE_REACH = 1.034;

/**
 * Pure function. A worker leaning on their tool: upright, both hands on the haft in front, the head turned to the work, a slow breath.
 *
 * @param {number} t - seconds into the act @param {{body: number[], head: number[], armL: number[], armR: number[], legL: number[], legR: number[], tilt: object, show: string[]}} p - a blank pose to fill in
 * @param {string} prop - the tool shown (PROPS key)
 * @returns {object} the pose
 * @example leanPose(0, {body: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0], tilt: {}, show: []}, "axe").show // ["axe"]
 */
export function leanPose(t, p, prop) {
  const breath = Math.sin(t * 1.1);
  p.body[0] = 0.08 + 0.015 * breath; p.head[0] = 0.15; p.head[1] = 0.25 * Math.sin(t * 0.5);
  p.armR = [0.55, 0, 0.1]; p.armL = [0.5, 0, -0.15]; p.legL[0] = 0.05; p.legR[0] = -0.05; p.show = [prop];
  return p;
}

/** Pure function. Smooth step 0..1 from a to b. @example smooth(0, 2, 1) // 0.5 */
const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/** Arm angles (rad, forward-positive) of the felling swing: at rest, wound up over the shoulder, at the blow; the lean of the body at wind-up and at the blow; the inward turn that brings the hands together on the haft. */
export const FELL = {armRest: 1.1, armUp: 3.0, armBlow: 2.0, leanUp: 0.25, leanBlow: 0.5, hands: 0.5, stance: 0.3};

/**
 * Pure function. The pose of the felling swing `t` seconds in: both hands wind the axe up over the shoulder, bring it down fast so the edge lands on the trunk at FELL_CONTACT of the cycle, hold in the cut
 * an instant, and recover. Both hands are on the haft; the body leans into the blow; one foot forward.
 *
 * @param {number} t - seconds into the cycle @param {object} p - a blank pose
 * @returns {object} the pose
 * @example fellPose(0.64 * 3.2, {body: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0], tilt: {}, show: [], drop: 0}).armR[0] // 2
 */
export function fellPose(t, p) {
  const k = (t % WORK_CYCLE.fell) / WORK_CYCLE.fell, up = smooth(0, FELL_CONTACT - 0.1, k), strike = smooth(FELL_CONTACT - 0.1, FELL_CONTACT, k), recover = smooth(FELL_CONTACT + 0.06, 1, k);
  const arm = (FELL.armRest + (FELL.armUp - FELL.armRest) * up - (FELL.armUp - FELL.armBlow) * strike) * (1 - recover) + FELL.armRest * recover;
  const lean = (FELL.leanUp * up + (FELL.leanBlow - FELL.leanUp) * strike) * (1 - recover) + 0.1 * recover;
  p.body[0] = lean; p.head[0] = 0.25; p.armR = [arm, 0, -FELL.hands]; p.armL = [arm, 0, FELL.hands]; p.legL[0] = FELL.stance; p.legR[0] = -FELL.stance; p.show = ["axe"];
  return p;
}

/** The poses of the acts made here, by name: (t, blank pose) -> pose. */
export const WORK_POSES = {fell: fellPose, fell_wait: (t, p) => leanPose(t, p, "axe"), pick_wait: (t, p) => leanPose(t, p, "pickaxe")};

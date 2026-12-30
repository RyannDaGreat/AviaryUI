/**
 * Poses of the work acts that woodcutters, quarriers and miners need and the game's own poses (occupations/poses.js) and activities.js lack. Data only (no imports from activities.js:
 * that file merges these in), so it has no cycle. Every pose, timing and prop shape here is invented and not approved by owner.
 *
 * Glossary: wait act = the pose of a worker who has nothing to cut yet because the sim has not made more wood (or stone, ore) than what is already cut: they lean on the tool at the work.
 */

/** Seconds one pass of each act made here lasts. */
export const WORK_CYCLE = {fell: 3.2, fell_wait: 6, pick_wait: 6, pick: 3.2, pick_high: 3.2, haul_take: 0.7, put_log: 0.7, put_crate: 0.7}; // the pick swings share the felling swing's cycle (swingPose); the haul acts last LIFT_SECONDS
/** Seconds a worker takes to pick a broken block or a log up from where it lies, or to put it down (the haul acts). */
export const LIFT_SECONDS = 0.7;
/** Props (activities.js PROPS keys) each act made here shows. */
export const WORK_PROPS_FOR = {fell: ["axe"], fell_wait: ["axe"], pick_wait: ["pickaxe"], pick: ["pickaxe"], pick_high: ["pickaxe"], haul_take: [], put_log: ["log"], put_crate: ["crate"]};
/** Radians a prop is turned about its own up axis in each act (activities.js pose): an axe's cutting edge (and a pickaxe's point) is on its +x side, turned to the front (-z) so it leads the swing. */
export const WORK_TURN = {fell: {axe: -Math.PI / 2}, fell_wait: {axe: -Math.PI / 2}, pick: {pickaxe: -Math.PI / 2}, pick_high: {pickaxe: -Math.PI / 2}, pick_wait: {pickaxe: -Math.PI / 2}};
/** Share of the swing (0..1) at which the axe edge lands: the sound, the chips and the deepening of the cut all happen at this moment (activities.js CONTACTS). */
export const FELL_CONTACT = 0.64;
/** Contacts and puffs of the acts made here (activities.js CONTACTS and FX rows): a chip of the tree on the blow. */
export const WORK_CONTACTS = {fell: [[FELL_CONTACT, "dig_wood", 0.7]], pick: [[FELL_CONTACT, "dig_stone", 0.8]], pick_high: [[FELL_CONTACT, "dig_stone", 0.8]]};
const CHIP = [[FELL_CONTACT, [0.62, 0.62, 0.64], 10, 2.5, 0.09, 0.5, 6]];
export const WORK_FX = {fell: [[FELL_CONTACT, [0.75, 0.55, 0.32], 8, 2.5, 0.09, 0.5, 6]], pick: CHIP, pick_high: CHIP};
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
  // The rest pose is the swing's own rest (fellPose at recover = 1) so the change between waiting and swinging has no jump.
  p.body[0] = FELL.restLean + 0.015 * breath; p.head[0] = FELL.restHead; p.head[1] = 0.25 * Math.sin(t * 0.5);
  p.armR = [FELL.armRest, 0, -FELL.hands]; p.armL = [FELL.armRest, 0, FELL.hands]; p.legL[0] = FELL.stance; p.legR[0] = -FELL.stance; p.show = [prop];
  return p;
}

/** Pure function. Smooth step 0..1 from a to b. @example smooth(0, 2, 1) // 0.5 */
const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/** Arm angles (rad, forward-positive) of the felling swing: at rest, wound up over the shoulder, at the blow; the lean of the body at wind-up and at the blow; the inward turn that brings the hands together on the haft. */
export const FELL = {armRest: 1.1, armUp: 3.0, armBlow: 2.0, leanUp: 0.25, leanBlow: 0.5, hands: 0.5, stance: 0.3, restLean: 0.1, restHead: 0.25};

/**
 * Pure function. The pose of the felling swing `t` seconds in: both hands wind the axe up over the shoulder, bring it down fast so the edge lands on the trunk at FELL_CONTACT of the cycle, hold in the cut
 * an instant, and recover. Both hands are on the haft; the body leans into the blow; one foot forward.
 *
 * @param {number} t - seconds into the cycle @param {object} p - a blank pose
 * @returns {object} the pose
 * @example fellPose(0.64 * 3.2, {body: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0], tilt: {}, show: [], drop: 0}).armR[0] // 2
 */
export const fellPose = (t, p) => swingPose(t, p, "axe", FELL.armBlow, FELL.leanBlow);

/**
 * Pure function. A two-handed overhead swing with a tool (the felling swing's shape): wound up over the shoulder, brought down so the tool lands at FELL_CONTACT of the cycle at arm angle
 * `armBlow` and body lean `leanBlow`, held an instant, recovered to rest.
 *
 * @param {number} t - seconds into the cycle @param {object} p - a blank pose @param {string} prop - the tool (PROPS key) @param {number} armBlow - arm angle (rad) at the blow: bigger = the tool lands higher
 * @param {number} leanBlow - body lean (rad) at the blow @returns {object} the pose
 * @example swingPose(0.64 * 3.2, {body: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0], tilt: {}, show: []}, "pickaxe", 2.6, 0.4).armR[0] // 2.6
 */
export function swingPose(t, p, prop, armBlow, leanBlow) {
  const k = (t % WORK_CYCLE.fell) / WORK_CYCLE.fell, up = smooth(0, FELL_CONTACT - 0.1, k), strike = smooth(FELL_CONTACT - 0.1, FELL_CONTACT, k), recover = smooth(FELL_CONTACT + 0.06, 1, k);
  const arm = (FELL.armRest + (FELL.armUp - FELL.armRest) * up - (FELL.armUp - armBlow) * strike) * (1 - recover) + FELL.armRest * recover;
  const lean = (FELL.restLean + (FELL.leanUp - FELL.restLean) * up + (leanBlow - FELL.leanUp) * strike) * (1 - recover) + FELL.restLean * recover;
  p.body[0] = lean; p.head[0] = FELL.restHead; p.armR = [arm, 0, -FELL.hands]; p.armL = [arm, 0, FELL.hands]; p.legL[0] = FELL.stance; p.legR[0] = -FELL.stance; p.show = [prop];
  return p;
}

/**
 * Where the pick lands on a rock face, by the height of the block (1 = the block standing on the floor, 2 = the one above it): arm angle and body lean at the blow, and how far ahead of the feet
 * (blocks) the pick's frontmost point is then (PICK_REACH). Measured on the gnome model with the pickaxe turned like the axe (agents/.scratchpad/worksee2/rig3.cjs, PROP=pickaxe, head fwd): the low
 * blow's head covers 0.26..1.07 above the feet and reaches 1.248 ahead, the high blow's covers 0.94..1.67 and reaches 1.202. So the miner stands exactly that far from the face and the point meets it.
 */
export const PICK_BLOW = {1: {arm: 2.0, lean: 0.5}, 2: {arm: 2.6, lean: 0.4}}, PICK_REACH = {1: 1.248, 2: 1.202};

/** Body lean (rad) at the bottom of a lift or a put-down, and the arm angle (rad, forward-positive) reaching for the load: invented, not approved by owner. */
const HAUL_BEND = 0.55, HAUL_ARM = 1.3;

/**
 * Pure function. Bending to pick a load up from the ground (`down`: the body leans over it, arms reaching) or to put it down (the body comes up from the lean).
 *
 * @param {number} t - seconds into the act (0..LIFT_SECONDS) @param {object} p - a blank pose @param {boolean} down - true to pick up, false to put down @param {string|null} prop - the load shown in the arms
 * @returns {object} the pose
 * @example bendPose(0, {body: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0], tilt: {}, show: []}, true, null).body[0] // 0.1
 * @example bendPose(0.7, {body: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0], tilt: {}, show: []}, true, null).body[0] // 0.55
 */
export function bendPose(t, p, down, prop) {
  const k = smooth(0, LIFT_SECONDS, t), bend = down ? k : 1 - k;
  p.body[0] = FELL.restLean + (HAUL_BEND - FELL.restLean) * bend; p.head[0] = FELL.restHead;
  p.armR = [FELL.armRest + (HAUL_ARM - FELL.armRest) * bend, 0, -FELL.hands]; p.armL = [FELL.armRest + (HAUL_ARM - FELL.armRest) * bend, 0, FELL.hands];
  p.legL[0] = FELL.stance; p.legR[0] = -FELL.stance; p.show = prop ? [prop] : [];
  return p;
}

/** The poses of the acts made here, by name: (t, blank pose) -> pose. */
export const WORK_POSES = {
  haul_take: (t, p) => bendPose(t, p, true, null), put_log: (t, p) => bendPose(t, p, false, "log"), put_crate: (t, p) => bendPose(t, p, false, "crate"),
  fell: fellPose, fell_wait: (t, p) => leanPose(t, p, "axe"), pick_wait: (t, p) => leanPose(t, p, "pickaxe"),
  pick: (t, p) => swingPose(t, p, "pickaxe", PICK_BLOW[1].arm, PICK_BLOW[1].lean), pick_high: (t, p) => swingPose(t, p, "pickaxe", PICK_BLOW[2].arm, PICK_BLOW[2].lean),
};

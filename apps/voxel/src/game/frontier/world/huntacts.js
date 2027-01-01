/**
 * What a hunter looks like while hunting: the bow in the hand. A Frontier villager's figure bakes in no weapon (the gnome model draws the props an act asks for, activities.js), so the hunter's
 * errand (huntrun.js) asks for three: the bow carried while walking (a prop in the left hand, the arm held forward a little), the bow raised with the string drawn and an arrow nocked (act "shoot":
 * the verb `shoot`), and the bow raised with the string slack (act "shoot_watch": the verb `wait`, watching where the arrow goes). The arrow in flight, the hit and the drop are the game's own
 * (actor/arrows.js); this file only draws the archer. Shapes, colours and angles are invented, not approved by the owner.
 *
 * Glossary: prop = boxes hung on a limb of the figure (activities.js PROPS); act = a named pose of the figure (activities.js poseOf2); carry = a prop held while walking (activities.js holdCarry).
 */

import {WEAPON_MODELS} from "../../weapons/models.js";

/** The bow of the hunter is the bow the player holds: weapons/models.js `hunting_bow` (boxes on a 16-unit grid: x from the back to the muzzle, y from the top down, z across; `parts.mag` = the nocked arrow). */
const BOW_MODEL = WEAPON_MODELS.hunting_bow, NOCKED_ARROW = new Set(BOW_MODEL.parts.mag);
/** Where the hand holds the model, on its grid (the middle of the grip box: x, y). */
const GRIP_AT = [6.2, 6.5];
/** Blocks per grid unit (the bow's limbs are 12.6 units tall: 1.26 blocks); invented, not approved by owner. */
const BLOCKS_PER_UNIT = 0.1;
/** Thinnest a prop box is drawn, in blocks (the string is 0.2 units wide: a hair at 0.1 blocks per unit); invented, not approved by owner. */
const MIN_THICK = 0.03;
/** Radians the raised bow is turned about the line from the archer to the target (a bow is held a little canted: seen from behind its limb and string then do not lie on one vertical line); not approved by owner. */
const BOW_CANT = 0.5;
/** Where the hand holds the bow, in blocks down the arm from its pivot (activities.js HAND). */
const HAND_Y = -0.34;

/**
 * Pure function. The boxes of the player's hunting bow as activities.js PROPS ({size, at, hex} in blocks from the arm's pivot, the hand at HAND_Y down the arm). "raised": the arm is held out forward, the
 * model's x (back to muzzle) lies along the arm's -y (forward), its y (top down) along the arm's z, and the bow stands upright. "carried": the arm hangs, the bow's y is the arm's -y (the bow upright) and
 * its x (toward the muzzle) is the arm's -z (forward). `nocked`: the arrow on the string is drawn too.
 *
 * @param {"raised"|"carried"} hold @param {boolean} nocked
 * @returns {Array<{size: number[], at: number[], hex: string}>}
 * @example bowProps("raised", true).length - bowProps("raised", false).length // 3 (the arrow's shaft, head and feathers)
 * @example bowProps("carried", false)[0] // the grip: size about [0.14, 0.3, 0.16] (across, along the arm, thick), at [0, -0.34, 0], hex "#3a2a1a"
 */
export function bowProps(hold, nocked) {
  const u = BLOCKS_PER_UNIT;
  return BOW_MODEL.boxes.filter((_, i) => nocked || !NOCKED_ARROW.has(i)).map(([x0, y0, z0, x1, y1, z1, hex]) => {
    const cx = (x0 + x1) / 2 - GRIP_AT[0], cy = (y0 + y1) / 2 - GRIP_AT[1], cz = (z0 + z1) / 2, dx = (x1 - x0) * u, dy = (y1 - y0) * u, dz = Math.max((z1 - z0) * u, MIN_THICK);
    return hold === "raised"
      ? {size: [dz, dx, dy], at: [cz * u, HAND_Y - cx * u, cy * u], hex}
      : {size: [dz, dy, dx], at: [cz * u, HAND_Y - cy * u, -cx * u], hex};
  });
}

/** The props of a hunter: bow (carried), bowaim (raised, arrow nocked), bowup (raised, the arrow loosed). No quiver: he carries no quiver the player does not (his arrows are in his pack). */
export const HUNT_PROPS = {bow: bowProps("carried", false), bowaim: bowProps("raised", true), bowup: bowProps("raised", false)};
/** Where each prop hangs: the left arm (the boxes carry the hand's offset themselves). */
export const HUNT_MOUNT = {bow: {part: "armL", at: [0, 0, 0]}, bowaim: {part: "armL", at: [0, 0, 0]}, bowup: {part: "armL", at: [0, 0, 0]}};
/** Radians a prop is turned in its mount about the mount's y (activities.js pose, with workacts.js WORK_TURN): the raised bow canted (BOW_CANT). */
export const HUNT_TURN = {shoot: {bowaim: BOW_CANT}, shoot_watch: {bowup: BOW_CANT}};
/** Seconds of the acts made here (they hold a pose: the cycle is the period of the small sway). */
export const HUNT_CYCLE = {shoot: 4, shoot_watch: 4, butcher: 2};
/** The props each act shows. */
export const HUNT_PROPS_FOR = {shoot: ["bowaim"], shoot_watch: ["bowup"], butcher: []};
/** The act of each `doing` text of a hunter's errand (huntrun.js DOING). */
export const HUNT_DOING_ACT = {"is shooting a deer with a bow": "shoot", "is watching the arrow": "shoot_watch", "is butchering a deer": "butcher"};
/** Radians ([rx, ry, rz]; forward-positive) of the arms in "shoot": the left arm straight out holding the bow, the right hand brought to the string at the shoulder; SWAY = the left arm's sway. */
const AIM = {armL: [1.5, 0, -0.05], armR: [1.2, 0, 0.75]}, SWAY = 0.012, WATCH_ARM_R = [0.15, 0, 0.1], STANCE = 0.15, HEAD_UP = -0.05;
/** The left arm while walking with the bow in that hand (activities.js holdCarry puts it so; the right arm is left to the walk): forward a little, so the bow hangs clear of the leg. */
export const HUNT_CARRY_ARMS = {bow: {armL: [0.45, 0, -0.12]}};

/**
 * Pure function. The pose of the hunter's acts: "shoot" holds the bow out and the string drawn, "shoot_watch" holds the bow out slack with the right arm down; both with a small sway.
 *
 * @param {number} t - seconds into the cycle @param {{head: number[], armL: number[], armR: number[], legL: number[], legR: number[], show: string[]}} p - a blank pose (activities.js restPose), changed
 * @param {"shoot"|"shoot_watch"} act
 * @returns {object} p
 * @example huntPose(0, {head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0], show: []}, "shoot").show // ["bowaim", "quiver"]
 */
export function huntPose(t, p, act) {
  p.armL = [AIM.armL[0] + SWAY * Math.sin(t / HUNT_CYCLE[act] * Math.PI * 2), AIM.armL[1], AIM.armL[2]];
  p.armR = act === "shoot" ? [...AIM.armR] : [...WATCH_ARM_R];
  p.legL[0] = STANCE; p.legR[0] = -STANCE; p.head[0] = HEAD_UP;
  p.show = [act === "shoot" ? "bowaim" : "bowup", "quiver"];
  return p;
}

/** The butcher kneels upright on one knee beside the carcass (the front thigh forward with the knee bent and the foot flat, the back knee on the ground, the shin folded back), the trunk only a little forward and the head over his hands, which cut in turn (a stroke every half cycle). The first version bent the trunk 0.55 over a crouch like the bait digger's and the readers saw him collapse; the numbers are invented, not approved by owner. Radians and blocks. */
const BUTCHER_BEND = 0.3, BUTCHER_HEAD = 0.3, BUTCHER_DROP = 0.4, BUTCHER_THIGHS = [1.0, 0.15], BUTCHER_KNEES = [1.1, 1.7], BUTCHER_REACH = 1.1, BUTCHER_STROKE = 0.4;

/**
 * Pure function. The pose of the butcher: kneeling upright by the carcass, the hands reaching down to it and cutting in turn, the bow put away (nothing shown).
 *
 * @param {number} t - seconds into the cycle @param {object} p - a blank pose (activities.js restPose: body, head, arms, legs, kneeL, kneeR, drop, show), changed
 * @returns {object} p
 * @example butcherPose(0, {body: [0, 0, 0], head: [0, 0, 0], armL: [0, 0, 0], armR: [0, 0, 0], legL: [0, 0, 0], legR: [0, 0, 0], kneeL: 0, kneeR: 0, drop: 0, show: []}).kneeR // 1.7 (the back knee on the ground)
 */
export function butcherPose(t, p) {
  const stroke = Math.sin(t / HUNT_CYCLE.butcher * Math.PI * 2) * BUTCHER_STROKE;
  p.body[0] = BUTCHER_BEND; p.head[0] = BUTCHER_HEAD; p.drop = BUTCHER_DROP;
  p.armR = [BUTCHER_REACH + stroke, 0, 0.1]; p.armL = [BUTCHER_REACH - stroke, 0, -0.1];
  [p.legL[0], p.legR[0]] = BUTCHER_THIGHS; [p.kneeL, p.kneeR] = BUTCHER_KNEES; p.show = [];
  return p;
}

/** The poses of the acts made here, by name: (t, blank pose) -> pose. */
export const HUNT_POSES = {shoot: (t, p) => huntPose(t, p, "shoot"), shoot_watch: (t, p) => huntPose(t, p, "shoot_watch"), butcher: butcherPose};

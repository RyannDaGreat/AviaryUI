/**
 * A person sitting on the ground (a picnic): hips on the ground, knees up, soles planted on the ground in front of the hips, the torso leaning, the right hand going to a point (the food on the cloth, the mouth) by
 * the rig's solver (people/limbs.js). Built on people/handwork.js poseFigure and the sitting numbers of seatpose.js (the same sunk hips, the same mouth). Everything is in the figure's ROOT frame (x to its right,
 * y up with 0 at its soles on the body's own height, -z in front) unless said otherwise. Every number here is invented and not approved by owner.
 *
 * Glossary: ground lift = blocks the whole body is raised above the floor so that the hips rest on the ground (negative: the body's root is below the ground, the knees and the soles come back up to it);
 * seated k = 0 standing .. 1 sitting on the ground (the transition of sitting down and standing up).
 */
import {poseFigure} from "../../../people/handwork.js";
import {sitDrop, sitLift, sitLean} from "./seatpose.js";

/** Blocks apart of the two feet either side of the middle when sitting on the ground. Invented, not approved by owner. (How far in front of the hips the soles stand follows from the leg: `soleAhead`.) */
export const GROUND_FEET = {apart: 0.13};
/** Blocks above the hips' resting height where the hands rest on the knees when they are not busy (root frame, a little in front). */
const LAP_RISE = 0.12, LAP_AHEAD = 0.2, LAP_ASIDE = 0.2;

/**
 * Pure function. Blocks the body is raised above the ground so that a person of `scale` sits on the ground (negative: the hips are lower than a standing person's soles are long): the thighs lie on the ground,
 * or, when a coat hangs lower than the thighs (`rig.hem`: blocks of the coat's lowest point below the hip pivot, 0 or less, measured from the model by mealfx.js), the hem lies on it and the body is raised so the coat is not sunk in.
 * @param {{hipY: number, hem?: number}} rig @param {number} [scale] @returns {number}
 * @example groundLift({hipY: 0.4}, 1).toFixed(2) // "-0.09"
 * @example groundLift({hipY: 0.4, hem: -0.31}, 1).toFixed(2) // "0.11" (a long coat: the hem is 0.11 below the hip's sunk height)
 */
export const groundLift = (rig, scale = 1) => Math.max(sitLift(rig, 0, scale), -scale * (rig.hipY - sitDrop(rig) + (rig.hem ?? Infinity)));

/**
 * Pure function. Blocks in front of the hips where the soles stand so that the shin is upright and the sole lies flat on the ground: the knee is a shin's length above the ground, the thigh reaches it from the hip.
 * @param {{thigh: number, sole: number[]}} rig @param {number} groundY - the ground's height in the root frame @param {number} hipY - the sunk hips' height in the root frame @returns {number}
 * @example soleAhead({thigh: 0.2, sole: [0, -0.2, 0]}, 0.09, 0.2).toFixed(2) // "0.18"
 */
export const soleAhead = (rig, groundY, hipY) => Math.sqrt(Math.max(0, rig.thigh ** 2 - (groundY + Math.abs(rig.sole[1]) - hipY) ** 2));

/**
 * Pure function. The whole figure sitting on the ground part of the way (k), the right hand on a point (null: resting on the knee), the left hand resting on the other knee.
 *
 * @param {object} rig - rigOfParts @param {{hand?: number[]|null, k?: number, scale?: number, held?: boolean}} o - hand: root-frame point of the right hand (given for the CURRENT k, the caller places it);
 *   k: 0 standing .. 1 seated on the ground; scale: the figure's scale
 * @returns {{fig: object, lean: number, ok: boolean, lift: number}} fig: poseFigure result (apply with handwork.js setFigure); lift: blocks the body is raised (groundLift * k); ok false: the hand cannot reach
 * @example (() => { const rig = {hipY: 0.4, hip: {L: [-0.13, 0.4, 0], R: [0.13, 0.4, 0]}, shoulder: {L: [-0.32, 0.4, 0], R: [0.32, 0.4, 0]}, upper: 0.17, thigh: 0.2, grip: [0, -0.17, 0], sole: [0, -0.2, 0]}; return groundFigure(rig, {k: 1}).lift.toFixed(2); })() // "-0.09"
 */
export function groundFigure(rig, {hand = null, k = 1, scale = 1} = {}) {
  const drop = k * sitDrop(rig), lift = k * groundLift(rig, scale), hipY = rig.hipY - drop;
  const ahead = k * soleAhead(rig, -groundLift(rig, scale) / scale, rig.hipY - sitDrop(rig)); // flat soles at the seated height, drawn in step with k
  const feet = {L: [-GROUND_FEET.apart, -ahead, -lift / scale], R: [GROUND_FEET.apart, -ahead, -lift / scale]}; // soles stay on the ground while the body comes down
  const rest = side => [side === "L" ? -LAP_ASIDE : LAP_ASIDE, hipY + LAP_RISE, -LAP_AHEAD], right = hand ?? rest("R");
  const {lean, ok} = k === 1 ? sitLean(rig, right) : {lean: 0, ok: true};
  const fig = poseFigure(rig, {lean, drop, feet, arms: {L: {at: rest("L")}, R: {at: right}}});
  return {fig, lean, ok: ok && !fig.flags.armR.length && !fig.flags.legL.length && !fig.flags.legR.length, lift};
}

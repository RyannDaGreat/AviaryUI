/**
 * A person sitting at a table: where the hips sit on the seat, the legs hanging, the torso leaning, and the right hand going to a point (the dish, the mouth) by the rig's solver
 * (people/limbs.js). Built on people/handwork.js poseFigure. Everything is in the figure's ROOT frame (x to its right, y up with 0 at its soles on the body's own height, -z in front)
 * unless said otherwise. Every number here is invented and not approved by owner.
 *
 * Glossary: seat top = height of the seat above the floor block (stool 11/16, bench 9/16); lift = blocks the whole body is raised above the floor so that the hips rest on the seat;
 * sit drop = blocks the hips are sunk (the body's own `drop`, as the poses' `sinkTo`).
 */
import {poseFigure, MAX_LEAN, MAX_DROP} from "../../../people/handwork.js";
import {solveArm} from "../../../people/limbs.js";

/** Pure function. Blocks the hips are sunk when seated: the most the rig allows (MAX_DROP, handwork.js), or half the hip height of a small body, so the thighs lie flat. @example sitDrop({hipY: 0.4}) // 0.2 */
export const sitDrop = rig => Math.min(MAX_DROP, rig.hipY / 2);
/** Half the thickness of a thigh (blocks): the hip pivot is this far above the seat top, so the thigh box lies on the seat. */
export const THIGH_HALF = 0.11;
/** Blocks the sitter's centre is moved from the seat's centre towards the table, so the knees are under the slab's edge and the belly is a hand's width from it. */
export const SEAT_SHIFT = 0.24;
/** Where the soles hang when seated, from the hips: [blocks apart from the middle, blocks below the hips, blocks in front]. The feet dangle (a stool is higher than a gnome's leg is long). */
const FOOT = {apart: 0.13, ahead: 0.2};
/** Blocks in front of, above and to the right of the torso middle where the mouth is (aside = share of the shoulder offset; above and ahead are past the torso box) (the head's middle is a head's half height over the shoulders' line). */
const MOUTH = {ahead: 0, above: 0.04, aside: 0.3};
/** Bisection steps of the lean search, and the steps of the scan from upright that finds where reaching starts. */
const LEAN_STEPS = 30, LEAN_SCAN = 24;

/**
 * Pure function. Blocks the body is raised above the floor so that a person of `scale` sits with the hips on a seat.
 *
 * @param {{hipY: number}} rig @param {number} top - seat top, blocks above the floor block @param {number} [scale] - the figure's scale (children are smaller)
 * @returns {number} lift, blocks
 * @example sitLift({hipY: 0.4}, 11 / 16, 1).toFixed(3) // "0.598" (a stool)
 * @example sitLift({hipY: 0.4}, 9 / 16, 1).toFixed(3) // "0.473" (a bench)
 */
export const sitLift = (rig, top, scale = 1) => top + THIGH_HALF * scale - scale * (rig.hipY - sitDrop(rig));

/**
 * Pure function. The least forward lean (radians) at which the right hand reaches a point while the hips are sunk to sit, by bisection (continuous in the point).
 *
 * @param {object} rig @param {number[]} target - root frame [x, y, z]
 * @returns {{lean: number, ok: boolean}} ok false: not even the most leant torso reaches
 * @example sitLean({hipY: 0.4, shoulder: {L: [-0.32, 0.4, 0], R: [0.32, 0.4, 0]}, upper: 0.17, grip: [0, -0.17, 0]}, [0.32, 0.5, -0.1]).ok // true (the point is close)
 */
export function sitLean(rig, target) {
  const reaches = s => solveArm(rig, "R", {target, body: [-s * MAX_LEAN, 0, 0], drop: sitDrop(rig)}).ok;
  if (reaches(0)) return {lean: 0, ok: true};
  let lo = 0, hi = null; // a lean that is too far shuts the arm out too (the shoulder turns away), so the first reaching lean is looked for from the upright side
  for (let i = 1; i <= LEAN_SCAN && hi === null; i++) { if (reaches(i / LEAN_SCAN)) hi = i / LEAN_SCAN; else lo = i / LEAN_SCAN; }
  if (hi === null) return {lean: MAX_LEAN, ok: false};
  for (let i = 0; i < LEAN_STEPS; i++) { const mid = (lo + hi) / 2; if (reaches(mid)) hi = mid; else lo = mid; }
  return {lean: hi * MAX_LEAN, ok: true};
}

/**
 * Pure function. The whole figure sitting, the right hand on a point (null: resting in the lap) and the left hand resting on the table edge or in the lap.
 *
 * @param {object} rig @param {{hand?: number[]|null, restL?: number[]}} o - hand: root-frame point for the right hand; restL: root-frame point for the left hand (default: in the lap)
 * @returns {{fig: object, lean: number, ok: boolean}} fig: poseFigure result (apply with handwork.js setFigure); ok false: the hand cannot reach
 */
export function sitFigure(rig, {hand = null, restL = null} = {}) {
  const hipY = rig.hipY - sitDrop(rig), lap = side => [side === "L" ? -0.2 : 0.2, hipY + 0.12, -0.2];
  const rest = restL ?? lap("L"), right = hand ?? lap("R"), {lean, ok} = sitLean(rig, right);
  const feet = {L: [-FOOT.apart, -FOOT.ahead], R: [FOOT.apart, -FOOT.ahead]};
  const arms = {L: {at: rest}, R: {at: right}};
  const fig = poseFigure(rig, {lean, drop: sitDrop(rig), feet, arms});
  return {fig, lean, ok: ok && !fig.flags.armR.length};
}

/** Share of its full reach (upper arm and hand) the right hand may be from its shoulder when it is at the mouth: a bent elbow, so a short-armed child's hand still arrives. */
const MOUTH_REACH = 0.85;

/**
 * Pure function. The root-frame point the right hand goes to for a bite: the mouth of a body that sits, drawn in towards the shoulder when the arm cannot reach out so far (the head tips to meet the hand).
 *
 * @param {object} rig - rigOfParts
 * @returns {number[]} [x, y, z]
 * @example mouthPoint({hipY: 0.4, shoulder: {R: [0.32, 0.4, 0]}, bodyBox: [0.5, 0.45, 0.32], upper: 0.17, grip: [0, -0.17, -0.02]})[1].toFixed(2) // "0.69"
 */
export function mouthPoint(rig) {
  const mouth = [rig.shoulder.R[0] * MOUTH.aside, rig.hipY - sitDrop(rig) + rig.bodyBox[1] + MOUTH.above, -(rig.bodyBox[2] / 2 + MOUTH.ahead)];
  const shoulder = [rig.shoulder.R[0], rig.hipY - sitDrop(rig) + rig.shoulder.R[1], 0], out = mouth.map((v, i) => v - shoulder[i]), reach = (rig.upper + Math.abs(rig.grip[1])) * MOUTH_REACH, d = Math.hypot(...out);
  return d <= reach ? mouth : shoulder.map((s, i) => s + out[i] * reach / d);
}

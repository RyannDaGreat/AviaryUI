/**
 * How each tool is swung: the STYLES of a strike (rigacts.js strikeAt), as functions of the body (the hand points depend on where the shoulder is). A plan step names a style and the surface the head
 * must touch; the stage works the numbers out for the body that plays it (rigplan.js planAt), so a plan can be made without knowing who will be seen playing it.
 *
 * Glossary: style = the way one tool is swung (wind-up and blow: hand points in the root frame, tool turns); surface = {n, d} the plane the head may touch but never pass (rigacts.js).
 * Every number below not taken from the game is invented and not approved by the owner.
 */
import {shoulderAt} from "../../people/limbs.js";
import {SCYTHE_TILT} from "./rigacts.js";

/** Pure function. The shoulder of the right arm of a body (root frame). @param {object} rig */
const shoulder = rig => shoulderAt(rig, "R", [0, 0, 0], 0);

/**
 * The swings. Each takes the rig and gives the hand points and the tool turns of a strike spec: {windHand, hitHand, windRot, hitRot} (+ windTurn, hitTurn for a sweeping blow), all in the root frame.
 * chop: the axe over the shoulder, then low on a trunk's face (rigacts.js actSteps "chop").
 */
export const STYLES = {
  chop: rig => { const sh = shoulder(rig); return {windHand: [sh[0] - 0.04, sh[1] + 0.1, -0.15], windRot: [-2.3, Math.PI / 2, 0], hitHand: [0.1, sh[1] - 0.15, -0.35], hitRot: [1.2, Math.PI / 2, 0]}; },
  /** pick_low: the chop's swing with the handle turned level at the blow (PICK_LOW_TILT), so the head (about 0.2 to 1.1 above the soles) meets the block standing on the floor; the pick's head is longer than the axe's, so it reaches about 1.25 ahead of the feet. */
  pick_low: rig => { const s = STYLES.chop(rig); return {...s, hitRot: [PICK_LOW_TILT, s.hitRot[1], 0]}; },
  /** pick_high: the handle turned further (the head above the hands) and the hands PICK_RAISE higher, so the head (about 0.7 to 1.6) meets the block above the floor one. */
  pick_high: rig => { const s = STYLES.chop(rig); return {...s, windHand: [s.windHand[0], s.windHand[1] + PICK_RAISE, s.windHand[2]], hitHand: [s.hitHand[0], s.hitHand[1] + PICK_RAISE, s.hitHand[2]], hitRot: [PICK_HIGH_TILT, s.hitRot[1], 0]}; },
  /** hoe: raised behind the shoulder, brought down so the blade bites the soil out in front (farm plough). */
  hoe: rig => { const sh = shoulder(rig); return {windHand: [sh[0] - 0.04, sh[1] + 0.05, -0.05], windRot: [Math.PI * 2 - 2.4, 0, 0], hitHand: [sh[0] - 0.1, sh[1] - 0.2, -0.3], hitRot: [HOE_HIT_TILT, 0, 0]}; },
  /** scythe: wound back to the right, swept through the stalks from right to left with the blade flat (rigacts.js actSteps "reap"). */
  reap: rig => { const sh = shoulder(rig); return {windHand: [sh[0] + 0.18, sh[1] - 0.3, -0.25], windRot: [SCYTHE_TILT, 0, 0], windTurn: -0.5, hitHand: [0, sh[1] - 0.35, -0.45], hitRot: [SCYTHE_TILT, 0, 0], hitTurn: 0.9}; },
  /** sow: the seed bag on its strap is swung from the hip forward and tipped, so the seed pours out of its spout over the soil. */
  sow: rig => { const sh = shoulder(rig); return {windHand: [sh[0] + 0.1, sh[1] - 0.5, 0.05], windRot: [-0.3, 0, 0], hitHand: [sh[0] - 0.1, sh[1] - 0.45, -0.4], hitRot: [SOW_TIP, 0, 0]}; },
};
/** Radians the hoe handle leans forward at the bite (its blade then lies ahead of the hand, low), and the bag tip when it pours. Not approved by owner. */
const HOE_HIT_TILT = 0.8, SOW_TIP = 1.4;
/** Blocks the hands are higher for the pick's blow on the upper block of a column and the radians the handle is tilted at the low and the high blow (found by scanning: every body of the four reaches both blows). Not approved by owner. */
const PICK_RAISE = 0.1, PICK_LOW_TILT = 1.6, PICK_HIGH_TILT = 2.2;

/**
 * Pure function. The full strike spec of a style against a surface, for a body.
 * @param {object} rig @param {string} style - STYLES key @param {{n: number[], d: number}} surface @returns {object} spec for rigacts.js strikeAt (without tool and strikes)
 * @example specOf(rig, "chop", {n: [0, 0, 1], d: 0.5}).surface.d // 0.5
 */
export function specOf(rig, style, surface) {
  if (!STYLES[style]) throw new Error(`strikes: no swing style "${style}"`);
  return {...STYLES[style](rig), surface};
}

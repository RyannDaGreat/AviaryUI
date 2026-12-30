/**
 * How each tool is swung: the STYLES of a strike (rigacts.js strikeAt), as functions of the body (the hand points depend on where the shoulder is). A plan step names a style and the surface the head
 * must touch; the stage works the numbers out for the body that plays it (rigplan.js planAt), so a plan can be made without knowing who will be seen playing it.
 *
 * Glossary: style = the way one tool is swung (wind-up and blow: hand points in the root frame, tool turns); surface = {n, d} the plane the head may touch but never pass (rigacts.js).
 * Every number below not taken from the game is invented and not approved by the owner.
 */
import {shoulderAt} from "../../people/limbs.js";

/** Pure function. The shoulder of the right arm of a body (root frame). @param {object} rig */
const shoulder = rig => shoulderAt(rig, "R", [0, 0, 0], 0);

/**
 * The swings. Each takes the rig and gives the hand points and the tool turns of a strike spec: {windHand, hitHand, windRot, hitRot} (+ windTurn, hitTurn for a sweeping blow), all in the root frame.
 * chop: the axe over the shoulder, then low on a trunk's face (rigacts.js actSteps "chop").
 */
export const STYLES = {
  chop: rig => { const sh = shoulder(rig); return {windHand: [sh[0] - 0.04, sh[1] + 0.1, -0.15], windRot: [-2.3, Math.PI / 2, 0], hitHand: [0.1, sh[1] - 0.15, -0.35], hitRot: [1.2, Math.PI / 2, 0]}; },
};

/**
 * Pure function. The full strike spec of a style against a surface, for a body.
 * @param {object} rig @param {string} style - STYLES key @param {{n: number[], d: number}} surface @returns {object} spec for rigacts.js strikeAt (without tool and strikes)
 * @example specOf(rig, "chop", {n: [0, 0, 1], d: 0.5}).surface.d // 0.5
 */
export function specOf(rig, style, surface) {
  if (!STYLES[style]) throw new Error(`strikes: no swing style "${style}"`);
  return {...STYLES[style](rig), surface};
}

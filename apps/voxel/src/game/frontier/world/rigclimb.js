/**
 * A person climbing a ladder, as a pure function of how many rungs they have climbed: face to the ladder, both hands on rungs, both feet on rungs, one hand and the opposite foot moving up (or down)
 * a double rung at a time while the other two hold (three points of contact at every instant but the hand-over). The soles' level is the person's own ground (the plan gives it per second:
 * rigplan.js climb step); the hands and feet are on points of the ladder, which stands in front of the person.
 *
 * Glossary: rungs = how many rungs the soles have been lifted since the climb began (a number, not a whole number); pitch = blocks between two rungs; the hand-over = the moment a limb leaves its rung for the next but one.
 * Every number below not taken from the game is invented and not approved by owner.
 */
import {poseFigure} from "../../people/handwork.js";

/** Blocks between two rungs of the shaft ladder (a gnome's step: the thigh and the shin of the rig are about 0.2 each). Not approved by owner. */
export const RUNG_PITCH = 0.3;
/** Blocks ahead of the person (root frame, -z) that the hands hold the rungs, and the feet stand on them (a rung is 0.1 thick, the ladder stands a hand's breadth off the wall). Not approved by owner. */
export const HANDS_AHEAD = 0.22, FEET_AHEAD = 0.16;
/** Blocks left and right of the middle that the hands and the feet are on the rails' rungs (the rungs are wider than a person's hips). Not approved by owner. */
const HANDS_APART = 0.15, FEET_APART = 0.1;
/** Blocks the hands move above and below the shoulder's height over a double rung, and how far the feet range above the soles. */
const HAND_RANGE = RUNG_PITCH, FOOT_RANGE = RUNG_PITCH;
/** Radians the body leans toward the ladder, and the blocks the hips sink (the knees bend: a foot a rung up and a hand-breadth ahead is out of reach of straight legs). Not approved by owner. */
const LEAN = 0.12, DROP = 0.1;
/** The share of a hand-over's double rung a limb waits on its rung before it moves (the climber rises first, then the limb moves up while it carries the weight no longer), and the share it takes to move. */
const HOLD_SHARE = 0.5;

/** Pure function. Smooth 0..1 ramp from `a` to `b`. @example smooth(0, 1, 0.5) // 0.5 */
const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/**
 * Pure function. How high (blocks above the soles) a limb is when the climber has climbed `rungs` rungs: the limb holds a rung for HOLD_SHARE of its double rung (the soles rise past it), then moves up two rungs.
 * @param {number} rungs @param {number} parity - 0 or 1: which of the two alternating limbs @param {number} top - its height above the soles right after it has moved (blocks)
 * @returns {number} blocks above the soles, between top - RUNG_PITCH and top
 * @example limbHeight(0, 0, 0.6) // 0.6 (just moved up: at its highest)
 * @example limbHeight(1, 0, 0.6) // 0.3 (the soles rose one rung past it)
 * @example limbHeight(0.5, 1, 0.6) // 0.45 (the other limb: half a rung into its hold)
 */
export function limbHeight(rungs, parity, top) {
  const u = (rungs + parity) / 2, k = Math.floor(u), f = u - k;
  return top + 2 * RUNG_PITCH * (smooth(HOLD_SHARE, 1, f) - f); // the rung is fixed in the world: the soles rise 2 * pitch over the double rung, the limb moves up 2 * pitch in its last half
}

/**
 * Pure function. The whole figure of a person on the ladder `rungs` rungs from where the climb began.
 * @param {object} rig - people/limbs.js rigOfParts (scaled: rigscene.js scaledRig) @param {number} rungs
 * @returns {ReturnType<typeof poseFigure>} angles, drop, flags, miss, hands (root-frame points the hands are on)
 */
export function climbFigure(rig, rungs) {
  const shoulder = rig.hipY + rig.shoulder.R[1] - DROP, handTop = shoulder + HAND_RANGE / 2, footTop = FOOT_RANGE;
  const hand = (side, parity) => ({at: [(side === "L" ? -1 : 1) * HANDS_APART, limbHeight(rungs, parity, handTop), -HANDS_AHEAD]});
  const foot = (side, parity) => [(side === "L" ? -1 : 1) * FEET_APART, -FEET_AHEAD, limbHeight(rungs, parity, footTop)];
  return poseFigure(rig, {lean: LEAN, drop: DROP, feet: {L: foot("L", 0), R: foot("R", 1)}, arms: {L: hand("L", 1), R: hand("R", 0)}});
}

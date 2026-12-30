/**
 * Swings and throws on the rig: a hand and the tool in it go through a list of KEY POSES (carry, wind-up, release, follow-through, back to the carry) in seconds, as a pure function of time, with
 * the moments something leaves the hand (a cast's release, a haul's lift) as events. It is the general sibling of rigacts.js `strikeAt` (which swings a tool against a surface): a swing has no
 * surface, so it serves a cast, a lift, a throw or a wave. Also here: the straight line between two points as a box frame (a fishing line, a rope), and the arc a thrown thing flies on.
 * Nothing here touches a mesh. A trade registers its swings with `registerSwing` (fishstyles.js: the cast and the haul), like rigacts.js TOOLS.
 *
 * Glossary: swing = one block of key poses from the carry back to the carry; key = {t, hand, rot, turn?} the hand point (root frame, people/limbs.js) and tool node rotation at second t; hit = a second
 * at which the event "hit" falls (the tool lets go of the line, the fish clears the water); span = the box frame of a thin straight thing between two points.
 * Every number below not taken from the game is invented and not approved by the owner.
 */
import {sub, length} from "../../people/limbs.js";
import {holdFrame, stanceFigure, ease01, mix} from "../../people/handwork.js";
import {thingOf} from "./rigacts.js";

/** The swings by style: {dur: seconds, hits: seconds into the swing, keys: rig => key poses (first and last at the carry, t = 0 and t = dur)}. */
export const SWINGS = {};

/**
 * Command. Registers a swing style (mutates the module registry); registering a style twice is a bug and throws.
 * @param {string} style @param {{dur: number, hits: number[], keys: (rig: object, carry: {hand: number[], rot: number[]}) => Array<{t: number, hand: number[], rot: number[], turn?: number}>}} def
 */
export function registerSwing(style, def) {
  if (SWINGS[style]) throw new Error(`rigswing: swing style "${style}" is already registered`);
  SWINGS[style] = def;
}

/**
 * Pure function. The seconds a swing lasts and the seconds into it at which each hit falls: independent of the body, so a plan can be timed without a figure.
 * @param {string} style @returns {{dur: number, hits: number[]}}
 * @example swingTimes("cast") // {dur: 1.6, hits: [0.85]} once fishstyles.js has registered the cast
 */
export function swingTimes(style) {
  const def = SWINGS[style];
  if (!def) throw new Error(`rigswing: no swing style "${style}"`);
  return {dur: def.dur, hits: def.hits};
}

/**
 * Pure function. The key poses of a style for a body: the carry (the tool as it is held, standing) at both ends and the style's own poses between.
 * @param {object} rig - people/limbs.js rigOfParts @param {string} style @param {string} tool - the THINGS key the tool is carried as @returns {Array<{t: number, hand: number[], rot: number[], turn?: number}>}
 */
export function keysOf(rig, style, tool) {
  const def = SWINGS[style], carried = holdFrame(rig, tool, "one_hand"), carry = {hand: carried.grips.R, rot: carried.frame.rot};
  const keys = def.keys(rig, carry);
  return [{t: 0, ...carry}, ...keys, {t: def.dur, ...carry}];
}

/**
 * Pure function. The whole figure and the tool's frame `t` seconds into a swing: the hand goes from key to key (eased), the tool turns with it, the other hand hangs.
 *
 * @param {object} rig @param {{style: string, tool: string}} spec - tool: the rig tool's name (rigacts.js thingOf says how it is carried) @param {number} t - seconds into the swing
 * @returns {{fig: object, frame: {pos: number[], rot: number[]}, hit: boolean, ok: boolean, duration: number}} hit: a hit second was passed in the last HIT_FLASH seconds
 * @example swingAt(rig, {style: "cast", tool: "rod"}, 0).frame.rot[0] // 2.3 (the rod as it is carried)
 */
export function swingAt(rig, spec, t) {
  const {dur, hits} = swingTimes(spec.style), keys = keysOf(rig, spec.style, thingOf(spec.tool)), tt = Math.min(dur, Math.max(0, t));
  const i = Math.max(0, keys.findIndex((k, n) => tt >= k.t && tt < (keys[n + 1]?.t ?? Infinity))), a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
  const k = b.t > a.t ? ease01((tt - a.t) / (b.t - a.t)) : 1, hand = mix(a.hand, b.hand, k), rot = mix(a.rot, b.rot, k), turn = mix(a.turn ?? 0, b.turn ?? 0, k);
  const made = stanceFigure(rig, {R: hand}, null, turn);
  return {fig: made.fig, frame: {pos: hand, rot}, hit: hits.some(h => tt >= h && tt < h + HIT_FLASH), ok: made.frameOk, duration: dur};
}

/** Seconds after a hit second during which a swing reports `hit` (a frame of the live game is shorter). */
export const HIT_FLASH = 0.1;

/**
 * Pure function. A point on the arc a thrown thing flies from `a` to `b`: the straight way plus a rise that is 0 at both ends and `rise` blocks at the middle.
 * @param {number[]} a @param {number[]} b @param {number} rise @param {number} k - 0..1 of the way
 * @returns {number[]}
 * @example arcAt([0, 1, 0], [4, 1, 0], 2, 0.5) // [2, 3, 0]
 * @example arcAt([0, 1, 0], [4, 1, 0], 2, 1) // [4, 1, 0]
 */
export const arcAt = (a, b, rise, k) => { const p = mix(a, b, k); return [p[0], p[1] + 4 * rise * k * (1 - k), p[2]]; };

/**
 * Pure function. The box frame of a thin straight thing from `a` to `b`: its middle, the unit direction (the box's long axis is +z, as gear.js's string) and its length.
 * @param {number[]} a @param {number[]} b @returns {{pos: number[], dir: number[], length: number}} dir [0, 0, 1] when a and b are the same point
 * @example spanFrame([0, 0, 0], [0, 0, -4]) // {pos: [0, 0, -2], dir: [0, 0, -1], length: 4}
 * @example spanFrame([1, 2, 3], [1, 2, 3]).length // 0
 */
export function spanFrame(a, b) {
  const d = sub(b, a), len = length(d);
  return {pos: mix(a, b, 0.5), dir: len > 0 ? d.map(v => v / len) : [0, 0, 1], length: len};
}

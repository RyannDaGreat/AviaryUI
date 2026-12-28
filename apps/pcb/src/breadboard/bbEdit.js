/**
 * Edit planning for the breadboard view: what a turn, a leg-spacing change or a delete would do, as plain data.
 * Pure: runs in node and the browser. The view applies a plan inside commit() so every edit can be undone.
 */
import {catalogueEntry, placeLegs, checkPlacement, effectiveSpan} from "./bbCatalogue.js";
import {DEFAULT_COLUMNS} from "./bbGeometry.js";

const QUARTER_TURN = 90;

/**
 * Pure function. The rotations to try after the current one, in order: [90, 180, 270, 0] for a part that turns freely, [180, 0] for a chip.
 * @param {number[]} allowed rotations the part allows
 * @param {number} rot current rotation
 * @returns {number[]}
 * @example turnsAfter([0, 90, 180, 270], 0) // [90, 180, 270]
 * @example turnsAfter([0, 180], 0) // [180]
 * @example turnsAfter([0], 0) // []
 */
export function turnsAfter(allowed, rot) {
  const next = [];
  for (let step = QUARTER_TURN, turn = (rot + step) % 360; turn !== rot; turn = (turn + step) % 360) if (allowed.includes(turn)) next.push(turn);
  return next;
}

/**
 * Pure function. Turn a placed part by a quarter turn (a chip or button by half a turn), keeping its top-left leg in its cell. Turns that do not fit are skipped,
 * so one press of R always lands on the next position that works.
 *
 * @param {{columns?: number, parts: object[], wires: object[]}} breadboard
 * @param {{uid: string, symbol: string, pose: {gx: number, gz: number, rot: number, span: number}}} part
 * @returns {{ok: true, placement: object} | {ok: false, message: string}}
 * @example planTurn({parts: [], wires: []}, {uid: 'a', symbol: 'R', pose: {gx: 5, gz: 3, rot: 0, span: 4}}).placement.legs // [{pin: '1', hole: 'e5'}, {pin: '2', hole: 'a5'}]
 * @example planTurn({parts: [], wires: []}, {uid: 'a', symbol: 'Battery', pose: {gx: 3, gz: 0, rot: 0, span: 1}}).message // 'A battery cannot be turned: its leads go in any two holes.'
 */
export function planTurn(breadboard, part) {
  const entry = catalogueEntry(part.symbol);
  const options = turnsAfter(entry.rots, part.pose.rot);
  if (!options.length) return {ok: false, message: entry.free ? `A ${entry.kind} cannot be turned: its leads go in any two holes.` : "This part has only one way to sit on the board."};
  let firstProblem = "";
  for (const rot of options) {
    const result = tryPose(breadboard, part, {rot, span: part.pose.span, cell: {gx: part.pose.gx, gz: part.pose.gz}});
    if (result.ok) return result;
    firstProblem ||= result.message;
  }
  return {ok: false, message: `It does not fit when turned: ${firstProblem}`};
}

/**
 * Pure function. Change how far apart the legs of a bendable part are.
 * @param {object} breadboard
 * @param {object} part
 * @param {number} span wanted spacing in pitches
 * @returns {{ok: true, placement: object} | {ok: false, message: string}}
 * @example planSpan({parts: [], wires: []}, {uid: 'a', symbol: 'R', pose: {gx: 5, gz: 5, rot: 0, span: 4}}, 6).placement.legs // [{pin: '1', hole: 'c5'}, {pin: '2', hole: 'c11'}]
 * @example planSpan({parts: [], wires: []}, {uid: 'a', symbol: 'R', pose: {gx: 5, gz: 5, rot: 0, span: 4}}, 1).placement.pose.span // 3
 */
export function planSpan(breadboard, part, span) {
  const entry = catalogueEntry(part.symbol);
  if (!entry.flex) return {ok: false, message: "The legs of this part are fixed: it cannot be stretched."};
  return tryPose(breadboard, part, {rot: part.pose.rot, span: effectiveSpan(entry, span), cell: {gx: part.pose.gx, gz: part.pose.gz}});
}

/**
 * Pure function. Try one pose for a part: legal holes, no hole used twice.
 * @returns {{ok: true, placement: object} | {ok: false, message: string}}
 * @example tryPose({parts: [], wires: []}, {uid: 'a', symbol: 'R'}, {rot: 0, span: 4, cell: {gx: 5, gz: 5}}).ok // true
 */
export function tryPose(breadboard, part, {rot, span, cell}) {
  const placement = placeLegs(part.symbol, cell, {rot, span, columns: breadboard.columns ?? DEFAULT_COLUMNS});
  if (!placement.ok) return {ok: false, message: placement.error};
  const problems = checkPlacement(breadboard, placement.legs, part.uid);
  return problems.length ? {ok: false, message: problems[0]} : {ok: true, placement};
}

/**
 * Pure function. The breadboard without some parts and wires.
 * @param {{parts: object[], wires: object[]}} breadboard
 * @param {Set<string>} uids
 * @returns {{parts: object[], wires: object[], removed: number}}
 * @example deleteFrom({parts: [{uid: 'a'}, {uid: 'b'}], wires: [{uid: 'w'}]}, new Set(['a', 'w'])) // {parts: [{uid: 'b'}], wires: [], removed: 2}
 */
export function deleteFrom(breadboard, uids) {
  const parts = breadboard.parts.filter(p => !uids.has(p.uid)), wires = breadboard.wires.filter(w => !uids.has(w.uid));
  return {parts, wires, removed: breadboard.parts.length + breadboard.wires.length - parts.length - wires.length};
}

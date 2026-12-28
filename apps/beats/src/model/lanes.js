/**
 * Lanes of the piano roll: the strip under the notes that edits one value per note. Velocity is on every channel; the
 * other lanes are for the singing voice (see lyrics.js for the note fields). The bend lane is different: it edits a curve
 * on the one selected note (see bendValue and friends).
 */

/** Semitones from the middle of the bend lane to its top and bottom edge (the lane's drawing scale; a bend point may be dragged only inside it). */
export const BEND_LANE_SEMITONES = 4;

/** Value lanes: label, the note key, its default when the note has none, and the value range the full lane height spans. */
export const LANES = {
  velocity: {label: "Velocity", key: "vel", fallback: 0.8, min: 0, max: 1},
  vibrato: {label: "Vibrato", key: "vib", fallback: 1, min: 0, max: 2},
  breath: {label: "Breath", key: "breath", fallback: 0, min: 0, max: 1},
  dynamics: {label: "Dynamics", key: "dyn", fallback: 0, min: -1, max: 1},
};
/** The lane names in menu order, and the extra curve lane. */
export const LANE_NAMES = [...Object.keys(LANES), "bend"];

/**
 * Pure function. A note's value in a lane.
 *
 * @param {string} lane - a LANES key
 * @param {object} note
 * @returns {number}
 * @example laneValue("vibrato", {})            // 1
 * @example laneValue("dynamics", {dyn: -0.5})  // -0.5
 */
export function laneValue(lane, note) {
  const {key, fallback} = LANES[lane];
  return note[key] ?? fallback;
}

/**
 * Pure function. Where a value sits in the lane, 0 (bottom) to 1 (top).
 *
 * @param {string} lane
 * @param {number} value
 * @returns {number}
 * @example laneFraction("dynamics", 0)     // 0.5
 * @example laneFraction("velocity", 0.25)  // 0.25
 */
export function laneFraction(lane, value) {
  const {min, max} = LANES[lane];
  return Math.min(1, Math.max(0, (value - min) / (max - min)));
}

/**
 * Pure function. The value at a height in the lane (0 at the bottom, 1 at the top); the lane's range is its only limit.
 *
 * @param {string} lane
 * @param {number} fraction
 * @returns {number}
 * @example valueAtFraction("vibrato", 0.5)    // 1
 * @example valueAtFraction("dynamics", 1)     // 1
 */
export function valueAtFraction(lane, fraction) {
  const {min, max} = LANES[lane];
  return min + Math.min(1, Math.max(0, fraction)) * (max - min);
}

/**
 * Pure function. Insert a bend point, keeping the list sorted by t.
 *
 * @param {{t: number, s: number}[]|undefined} points
 * @param {{t: number, s: number}} point
 * @returns {{t: number, s: number}[]}
 * @example addBendPoint([{t: 0, s: 0}, {t: 1, s: 0}], {t: 0.5, s: 2}).map(point => point.t)  // [0, 0.5, 1]
 */
export function addBendPoint(points, point) {
  return [...(points ?? []), point].sort((a, b) => a.t - b.t);
}

/**
 * Pure function. Index of the bend point nearest to a position inside `reach` (in the same units as the distance
 * function returns), or -1.
 *
 * @param {{t: number, s: number}[]|undefined} points
 * @param {(point: {t: number, s: number}) => number} distance - distance of a point to the pointer
 * @param {number} reach
 * @returns {number}
 * @example nearestBendPoint([{t: 0, s: 0}, {t: 1, s: 0}], point => Math.abs(point.t - 0.9), 0.2)  // 1
 */
export function nearestBendPoint(points, distance, reach) {
  let best = -1, bestDistance = reach;
  (points ?? []).forEach((point, index) => {
    const d = distance(point);
    if (d <= bestDistance) { best = index; bestDistance = d; }
  });
  return best;
}

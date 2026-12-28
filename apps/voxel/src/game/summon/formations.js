/**
 * Formations: where each member of a group stands. Offsets are in the group's own frame, `[side, ahead]` in blocks (side: positive to the right of the group's heading, ahead: positive
 * along it), the first member at [0, 0]. `rotate` turns them into world offsets for a heading.
 */

/** Formation names, in the order `/summon` completes them. */
export const FORMATIONS = ["line", "ring", "grid", "wedge", "scatter"];

/** The share of the spread of a scatter that is empty in the middle, so the first members are not all stacked on the centre. */
const SCATTER_HOLE = 0.25;
/** Golden angle (radians): successive members of a scatter turn by it, so they never line up. */
const GOLDEN_ANGLE = 2.399963;

/**
 * Pure function. Offsets of `count` members, `gap` blocks apart.
 *
 * line: side by side, centred, facing the heading. ring: evenly round the centre (the one member is the centre). grid: rows facing the heading, as square as it gets, centred.
 * wedge: a V with its point first, each rank one gap behind and half a gap wider. scatter: a spiral of spread-out spots (the same spots for the same count).
 *
 * @param {string} name - one of FORMATIONS
 * @param {number} count - whole number, 1 or more
 * @param {number} gap - blocks between neighbours (at least the biggest member's width)
 * @returns {number[][]} `count` pairs [side, ahead]
 * @throws {Error} for an unknown name
 *
 * @example formationOffsets("line", 3, 4) // [[-4, 0], [0, 0], [4, 0]]
 * @example formationOffsets("grid", 4, 5) // [[-2.5, 2.5], [2.5, 2.5], [-2.5, -2.5], [2.5, -2.5]]
 * @example formationOffsets("wedge", 3, 4) // [[0, 0], [-2, -4], [2, -4]]
 * @example formationOffsets("ring", 4, 4).map(([s, a]) => [Math.round(s) + 0, Math.round(a) + 0]) // [[4, 0], [0, 4], [-4, 0], [0, -4]]
 */
export function formationOffsets(name, count, gap) {
  const ids = Array.from({length: count}, (_, i) => i);
  if (name === "line") return ids.map(i => [(i - (count - 1) / 2) * gap, 0]);
  if (name === "grid") {
    const cols = Math.ceil(Math.sqrt(count)), rows = Math.ceil(count / cols);
    return ids.map(i => [((i % cols) - (cols - 1) / 2) * gap, ((rows - 1) / 2 - Math.floor(i / cols)) * gap]);
  }
  if (name === "wedge") return ids.map(i => { const rank = Math.ceil(i / 2), side = i % 2 ? -1 : 1; return i === 0 ? [0, 0] : [side * rank * gap / 2, -rank * gap]; });
  if (name === "ring") {
    if (count === 1) return [[0, 0]];
    const radius = count === 2 ? gap : gap / (2 * Math.sin(Math.PI / count)); // the straight line between neighbours is one gap (two members stand a gap from the middle each)
    return ids.map(i => [Math.cos(i / count * 2 * Math.PI) * radius, Math.sin(i / count * 2 * Math.PI) * radius]);
  }
  if (name === "scatter") {
    const spread = Math.sqrt(count) * gap * 0.75;
    return ids.map(i => { const r = (SCATTER_HOLE + (1 - SCATTER_HOLE) * Math.sqrt((i + 0.5) / count)) * spread, a = i * GOLDEN_ANGLE; return [Math.cos(a) * r, Math.sin(a) * r]; });
  }
  throw new Error(`summon: no formation "${name}" (use ${FORMATIONS.join(", ")})`);
}

/**
 * Pure function. Turns formation offsets into world offsets for a heading (yaw 0 faces -z, as everywhere in the game, and a positive yaw turns left).
 *
 * @param {number[][]} offsets - [side, ahead] pairs
 * @param {number} yaw - radians
 * @returns {number[][]} [dx, dz] pairs
 *
 * @example rotate([[0, 1]], 0) // [[0, -1]]  (ahead is -z)
 * @example rotate([[1, 0]], 0) // [[1, 0]]  (right is +x)
 */
export function rotate(offsets, yaw) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  return offsets.map(([side, ahead]) => [side * c - ahead * s, -side * s - ahead * c]);
}

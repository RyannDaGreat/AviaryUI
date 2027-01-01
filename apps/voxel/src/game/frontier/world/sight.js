/**
 * Who can see a broken place: the sight test of the Frontier's noticing (mend.js). Damage to a house, a workshop or the town wall is a fact of the world the moment a block is gone, but the town
 * does not know it until a person sees it: they must be near enough, it must be light enough where the hole is (daylight, or a lantern, torch or window light), and nothing opaque may stand
 * in the line from their eyes to the hole. Pure functions over reader callbacks, so they run in node tests.
 * Every distance and light level here is invented, not approved by owner.
 *
 * Glossary: hole = a block of a finished building or the wall that was removed (dug, blown up, burned); witness = the first person whose eyes reach a hole; eye = the point 1.5 blocks over the feet.
 */

/**
 * Blocks a person sees a hole from by day, and from by lantern light; a guard on watch looks out over the wall and sees GUARD_FACTOR times as far. A gap 3 blocks wide still spans about 4 degrees of view
 * at 45 blocks (the town wall's own breaches are that wide and taller), so 48: a measured town (Ashglade) has its nearest field hand 39 blocks from the wall, and 24 meant a breach nobody could ever see.
 */
export const SIGHT_RANGE = 48, GUARD_FACTOR = 2;
/** Least light (0..1, the game's world light: sky by day, lamps by night) on the side of the target the viewer looks at (canSee) for it to be seen. Deep shade or a moonless night is not. Invented, not approved by owner. */
export const MIN_SEEN_LIGHT = 0.3;
/** Blocks over a resident's feet their eyes are. */
export const EYE_HEIGHT = 1.5;
/** Blocks between samples along the line of sight (a block is 1 wide, so half a block never skips one). */
const RAY_STEP = 0.5;

/**
 * Pure function. The line of sight between two points: whether it passes through no opaque block (the cell the target is in does not count: a hole is open by definition), the last open cell
 * on the viewer's side of the target (the face he looks at; his own cell when the target is next to him), and the cell just past the target on the same line (what lies behind the opening).
 *
 * @param {number[]} from - [x, y, z] eye @param {number[]} to - [x, y, z] the target's centre @param {(x: number, y: number, z: number) => boolean} opaqueAt - whether the block at an integer cell blocks sight
 * @returns {{clear: boolean, face: number[], behind: number[]}} cells as [x, y, z] integers
 * @example sightLine([0.5, 1.5, 0.5], [5.5, 1.5, 0.5], () => false) // {clear: true, face: [4, 1, 0], behind: [6, 1, 0]}
 * @example sightLine([0.5, 1.5, 0.5], [5.5, 1.5, 0.5], (x, y, z) => x === 3 && y === 1).clear // false (a wall block stands at x = 3)
 */
export function sightLine(from, to, opaqueAt) {
  const delta = [0, 1, 2].map(i => to[i] - from[i]), len = Math.hypot(...delta), steps = Math.ceil(len / RAY_STEP), here = to.map(Math.floor), start = from.map(Math.floor);
  const at = k => [0, 1, 2].map(i => Math.floor(from[i] + delta[i] * k));
  let face = start;
  for (let i = 1; i < steps; i++) {
    const cell = at(i / steps), target = cell.every((v, j) => v === here[j]), own = cell.every((v, j) => v === start[j]);
    if (target) continue;
    if (!own && opaqueAt(...cell)) return {clear: false, face, behind: here};
    face = cell;
  }
  return {clear: true, face, behind: [0, 1, 2].map(i => Math.floor(to[i] + delta[i] / (len || 1)))};
}

/**
 * Pure function. Whether the straight line between two points passes through no opaque block (sightLine's `clear`).
 * @example lineClear([0.5, 1.5, 0.5], [5.5, 1.5, 0.5], (x, y, z) => x === 3 && y === 1) // false (a wall block stands at x = 3)
 * @example lineClear([0.5, 1.5, 0.5], [5.5, 1.5, 0.5], () => false) // true
 */
export const lineClear = (from, to, opaqueAt) => sightLine(from, to, opaqueAt).clear;

/**
 * Pure function. Whether a person at a place sees a hole (or, by the same rule, a body, an ore, a drop, a crop: whatever sits in a cell). A thing is seen by the light on the side you look at: the light
 * is read in the last open cell on the viewer's line before the target (the face he looks at), or in the cell just past the target (daylight or lamplight coming through an opening shows its
 * far face to someone inside), whichever is brighter; the light inside the target's own cell is never read (a hole in a wall under a roof is dark at noon, and its face to the street is not).
 * Callers: mend.js findWitness (holes), deaths.js (a body), huntwork.js sightOf (game animals), knownplaces.js visible (places, crops, drops).
 * The range and MIN_SEEN_LIGHT are invented, not approved by owner (header).
 *
 * @param {{x: number, y: number, z: number, guard?: boolean}} person - feet position; guard: on watch (sees further)
 * @param {number[]} hole - [x, y, z] block cell @param {(x: number, y: number, z: number) => number} lightAt - world light 0..1 at a cell
 * @param {(x: number, y: number, z: number) => boolean} opaqueAt
 * @returns {boolean}
 * @example canSee({x: 0.5, y: 41, z: 0.5}, [10, 42, 0], () => 1, () => false) // true
 * @example canSee({x: 0.5, y: 41, z: 0.5}, [60, 42, 0], () => 1, () => false) // false (too far)
 * @example canSee({x: 0.5, y: 41, z: 0.5}, [10, 42, 0], () => 0.1, () => false) // false (dark)
 * @example canSee({x: 0.5, y: 41, z: 0.5}, [10, 42, 0], (x, y, z) => (x === 10 ? 0.1 : 1), () => false) // true (the hole cell is dark, the cell in front of it is lit)
 */
export function canSee(person, hole, lightAt, opaqueAt) {
  const range = SIGHT_RANGE * (person.guard ? GUARD_FACTOR : 1), c = [hole[0] + 0.5, hole[1] + 0.5, hole[2] + 0.5];
  if (Math.hypot(c[0] - person.x, c[1] - person.y, c[2] - person.z) > range) return false;
  const line = sightLine([person.x, person.y + EYE_HEIGHT, person.z], c, opaqueAt);
  return line.clear && Math.max(lightAt(...line.face) ?? -1, lightAt(...line.behind) ?? -1) >= MIN_SEEN_LIGHT; // a null reading is UNKNOWN light (lightread.js): nothing is seen by a light nobody has read; not judged dark, the caller asks again
}

/**
 * Pure function. The holes a person sees from where they stand.
 * @param {{x: number, y: number, z: number, guard?: boolean}} person @param {number[][]} holes - [x, y, z] cells @returns {number[][]} the seen ones
 * @example seenBy({x: 0.5, y: 41, z: 0.5}, [[3, 42, 0], [90, 42, 0]], () => 1, () => false) // [[3, 42, 0]]
 */
export const seenBy = (person, holes, lightAt, opaqueAt) => holes.filter(h => canSee(person, h, lightAt, opaqueAt));

/**
 * Pure function. The first person (in the order given) who sees any hole, with the holes they see; null when nobody does.
 * @param {Array<{id: number, x: number, y: number, z: number, guard?: boolean}>} people - residents out of doors (indoors and asleep people are not passed) @param {number[][]} holes
 * @returns {{id: number, cells: number[][]}|null}
 * @example firstWitness([{id: 4, x: 90, y: 41, z: 0}, {id: 7, x: 0.5, y: 41, z: 0.5}], [[3, 42, 0]], () => 1, () => false) // {id: 7, cells: [[3, 42, 0]]}
 */
export function firstWitness(people, holes, lightAt, opaqueAt) {
  for (const p of people) { const cells = seenBy(p, holes, lightAt, opaqueAt); if (cells.length) return {id: p.id, cells}; }
  return null;
}

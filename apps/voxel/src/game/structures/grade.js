/**
 * The pure geometry of grounding (see grounding.js): the apron's slope, how far it reaches, the distance to a base rectangle and the grade of every column.
 * No imports, so a worker-side plan generator (a structure plan) can use it; grounding.js re-exports all of it.
 */

/** Rise of the apron: blocks of height per block of distance outward, so a walker climbs it with one jump every two blocks. */
export const SKIRT_SLOPE = 0.5;
/** Blocks past the base rectangle that the grade reaches (it must be at least |natural - base| / SKIRT_SLOPE where the site stands; the site search keeps that small). */
export const GRADE_REACH = 28;

/**
 * Pure function. Distance (blocks, flat) from a point to a rectangle; 0 inside it.
 *
 * @param {number} x @param {number} z
 * @param {number[]} rect - [x0, z0, x1, z1] inclusive
 * @example rectDistance(0, 0, [-2, -2, 2, 2]) // 0
 * @example rectDistance(5, 2, [-2, -2, 2, 2]) // 3
 * @example rectDistance(5, 6, [-2, -2, 2, 2]) // 5  (a 3-4-5 corner)
 */
export const rectDistance = (x, z, [x0, z0, x1, z1]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));

/**
 * Pure function. The ground height the grade leaves at distance d outside the base: the natural height g, held within `slope * d` of the base
 * level L, so the apron rises or falls gently from the base and joins the natural ground where the two meet. Inside the base (d 0) it is L.
 *
 * @param {number} L - base ground height @param {number} g - natural ground height @param {number} d - distance outside the base rectangle
 * @param {number} [slope]
 * @example gradeTarget(50, 60, 0) // 50
 * @example gradeTarget(50, 60, 8) // 54   (4 blocks up after 8 out)
 * @example gradeTarget(50, 60, 30) // 60  (joined the natural ground)
 * @example gradeTarget(50, 44, 4) // 48
 */
export const gradeTarget = (L, g, d, slope = SKIRT_SLOPE) => d <= 0 ? L : Math.round(Math.min(L + d * slope, Math.max(L - d * slope, g)));

/**
 * Pure function (allocates). The columns a grade changes: every column within `reach` of the base rectangle whose target height differs from
 * the natural one, plus every column of the base.
 *
 * @param {function(number, number): number} heightAt - natural ground height at (x, z)
 * @param {number[]} rect @param {number} L - the base rectangle and its ground height
 * @param {Array<{rect: number[], level: number}>} [others] - neighbouring bases (same grade): their own columns are not touched, and the apron joins their slope too
 * @returns {Array<{x: number, z: number, g: number, t: number, inside: boolean}>} g: natural height, t: height after the grade
 * @example gradeColumns(() => 10, [0, 0, 1, 1], 10, 3).length // 4   (flat land: only the base itself)
 * @example gradeColumns(() => 14, [0, 0, 0, 0], 10, 6).find(c => c.inside).t // 10  (the base is level; the cells round it climb to 14)
 * @example gradeColumns(() => 30, [0, 0, 0, 0], 10, 20, 0.5, [{rect: [10, 0, 10, 0], level: 10}]).find(c => c.x === 5).t // 13 (not 20: between two bases at 10 the hill is held to both slopes)
 */
export function gradeColumns(heightAt, rect, L, reach = GRADE_REACH, slope = SKIRT_SLOPE, others = []) {
  const [x0, z0, x1, z1] = rect, out = [];
  for (let z = z0 - reach; z <= z1 + reach; z++) for (let x = x0 - reach; x <= x1 + reach; x++) {
    const d = rectDistance(x, z, rect);
    if (d > reach || others.some(o => rectDistance(x, z, o.rect) === 0)) continue;
    const g = heightAt(x, z);
    let lo = L - d * slope, hi = L + d * slope; // the grade holds the ground between these; a neighbouring base narrows them
    for (const o of others) { const e = rectDistance(x, z, o.rect); if (e <= reach) { lo = Math.max(lo, o.level - e * slope); hi = Math.min(hi, o.level + e * slope); } }
    const t = d <= 0 ? L : Math.round(Math.min(hi, Math.max(lo, g)));
    if (d === 0 || t !== g) out.push({x, z, g, t, inside: d === 0});
  }
  return out;
}

/**
 * Pure function (allocates). THE shared helper for putting a flat-based site into the land (agents/brief.md: every arena, range, gym, pad and
 * chamber uses it, never a slab placed in the air or dumped on the ground): the columns to change, each with its natural ground height g and
 * the height t it must have after. Fill is g < t, cut is g > t; the base (inside) is level at `level`, the apron outside ramps to the land.
 * `gradeSite` applies the list to a painter or a world; a worker-side generator can use the list directly.
 *
 * @param {function(number, number): number} heightAt - the natural ground height at (x, z), in the same frame as `rect` and `level`
 * @param {number[]} rect - [x0, z0, x1, z1] the base, inclusive @param {number} level - the base's ground height (its top block)
 * @returns {Array<{x: number, z: number, g: number, t: number, inside: boolean}>}
 * @example groundSite(() => 10, [0, 0, 1, 1], 10).length // 4
 */
export const groundSite = (heightAt, rect, level, reach = GRADE_REACH, slope = SKIRT_SLOPE, others = []) => gradeColumns(heightAt, rect, level, reach, slope, others);

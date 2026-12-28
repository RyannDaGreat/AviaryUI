/**
 * Contour (level) lines of a per-vertex scalar on any indexed triangle mesh, by marching triangles.
 */

/**
 * Pure function. Segments where the linearly interpolated vertex value crosses each level. A vertex counts as
 * "above" when value >= level, so a level through a vertex yields one segment, not two. Triangles with a
 * non-finite value are skipped.
 *
 * @param {object} o
 * @param {Float32Array} o.positions - [N*3]
 * @param {Uint32Array} o.indices - [T*3]
 * @param {Float32Array} o.values - [N]
 * @param {number[]} o.levels
 * @returns {Float32Array} [S*2*3] segment end points
 *
 * @example
 * // one triangle with values 0, 2, 2 at (0,0,0), (2,0,0), (0,2,0); level 1 cuts the midpoints of two edges
 * contourSegments({ positions: new Float32Array([0,0,0, 2,0,0, 0,2,0]), indices: new Uint32Array([0, 1, 2]),
 *   values: new Float32Array([0, 2, 2]), levels: [1] }) // Float32Array [1,0,0, 0,1,0]
 */
export function contourSegments({ positions, indices, values, levels }) {
  const out = [];
  const cut = (a, b, level) => {
    const t = (level - values[a]) / (values[b] - values[a]);
    for (let c = 0; c < 3; c++) out.push(positions[a * 3 + c] + t * (positions[b * 3 + c] - positions[a * 3 + c]));
  };
  for (const level of levels) {
    for (let t = 0; t < indices.length; t += 3) {
      const v = [indices[t], indices[t + 1], indices[t + 2]];
      if (!Number.isFinite(values[v[0]] + values[v[1]] + values[v[2]])) continue;
      const above = v.map((i) => values[i] >= level);
      if (above[0] === above[1] && above[1] === above[2]) continue;
      // the odd vertex out is on one side alone; the segment joins its two edges
      const lone = above[0] === above[1] ? 2 : above[0] === above[2] ? 1 : 0;
      cut(v[lone], v[(lone + 1) % 3], level);
      cut(v[lone], v[(lone + 2) % 3], level);
    }
  }
  return Float32Array.from(out);
}

/**
 * Pure function. About `count` evenly spaced "nice" levels (step 1, 2 or 5 times a power of ten) inside [min, max].
 *
 * @param {number} min
 * @param {number} max
 * @param {number} count - wanted number of levels (the step is the smallest nice step giving at most this many)
 * @returns {number[]}
 *
 * @example niceLevels(0, 10, 5) // [0, 2, 4, 6, 8, 10]
 * @example niceLevels(-1.3, 2.7, 8) // [-1, -0.5, 0, 0.5, 1, 1.5, 2, 2.5]
 */
export function niceLevels(min, max, count) {
  if (!(max > min) || !(count > 0)) return [];
  const raw = (max - min) / count, power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw);
  const levels = [];
  for (let i = Math.ceil(min / step); i * step <= max; i++) levels.push(Number((i * step).toPrecision(12)));
  return levels;
}

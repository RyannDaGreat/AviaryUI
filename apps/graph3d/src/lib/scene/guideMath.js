// Pure segment builders for the box, grids and axes, in MATH coordinates. Bounds here are [[xlo, xhi], [ylo, yhi], [zlo, zhi]].

/**
 * Pure function. The 12 edges of the box.
 *
 * @param {number[][]} b - [[xlo, xhi], [ylo, yhi], [zlo, zhi]]
 * @returns {Float32Array} [12*2*3]
 *
 * @example boxEdges([[0, 1], [0, 1], [0, 1]]).length // 72
 */
export function boxEdges(b) {
  const out = [];
  for (let axis = 0; axis < 3; axis++) {
    const [u, v] = [0, 1, 2].filter((a) => a !== axis);
    for (const bu of b[u]) for (const bv of b[v]) {
      const p = [0, 0, 0];
      p[u] = bu;
      p[v] = bv;
      out.push(...withAxis(p, axis, b[axis][0]), ...withAxis(p, axis, b[axis][1]));
    }
  }
  return new Float32Array(out);
}

/**
 * Pure function. Copy of point p with coordinate `axis` set to `value`.
 *
 * @example withAxis([1, 2, 3], 2, 9) // [1, 2, 9]
 */
export function withAxis(p, axis, value) {
  const q = [...p];
  q[axis] = value;
  return q;
}

/**
 * Pure function. Grid lines on the plane `axis = value`: for each of the other two axes, one line per
 * coordinate in `lines[otherAxis]`, spanning the box along the remaining axis.
 *
 * @param {number[][]} b - bounds
 * @param {number} axis - 0, 1 or 2: the plane's normal axis
 * @param {number} value - plane position along that axis
 * @param {number[][]} lines - [xs, ys, zs]: line coordinates per axis (the plane's own axis entry is ignored)
 * @returns {Float32Array} [S*2*3]
 *
 * @example planeGrid([[0, 1], [0, 1], [0, 1]], 2, 0, [[0.5], [0.5], []])
 * // Float32Array [0.5,0,0, 0.5,1,0, 0,0.5,0, 1,0.5,0]
 */
export function planeGrid(b, axis, value, lines) {
  const [u, v] = [0, 1, 2].filter((a) => a !== axis);
  const out = [];
  for (const [along, across] of [[u, v], [v, u]])
    for (const c of lines[along]) {
      const p = withAxis(withAxis([0, 0, 0], axis, value), along, c);
      out.push(...withAxis(p, across, b[across][0]), ...withAxis(p, across, b[across][1]));
    }
  return new Float32Array(out);
}

/**
 * Pure function. Where the axes cross: the origin, clamped into the box per axis.
 *
 * @param {number[][]} b
 * @returns {number[]} [x, y, z]
 *
 * @example axisAnchor([[-1, 1], [2, 5], [-3, -1]]) // [0, 2, -1]
 */
export function axisAnchor(b) {
  return b.map(([lo, hi]) => Math.min(hi, Math.max(lo, 0)));
}

/**
 * Pure function. The three axis lines through axisAnchor, each spanning its full range.
 *
 * @param {number[][]} b
 * @returns {Float32Array} [3*2*3]
 *
 * @example axisSegments([[-1, 1], [-1, 1], [0, 2]]).slice(0, 6) // Float32Array [-1,0,0, 1,0,0]
 */
export function axisSegments(b) {
  const o = axisAnchor(b);
  return new Float32Array([0, 1, 2].flatMap((a) => [...withAxis(o, a, b[a][0]), ...withAxis(o, a, b[a][1])]));
}

/**
 * Pure function. Grid line coordinates between lo and hi: multiples of `step` (major) and, when `minorDiv` > 1,
 * the extra multiples of step/minorDiv (minor, majors excluded).
 *
 * @param {number} lo
 * @param {number} hi
 * @param {number} step
 * @param {number} minorDiv
 * @returns {{major: number[], minor: number[]}}
 *
 * @example gridCoords(0, 2, 1, 2) // {major: [0, 1, 2], minor: [0.5, 1.5]}
 */
export function gridCoords(lo, hi, step, minorDiv) {
  const fine = step / minorDiv;
  const major = [], minor = [];
  for (let k = Math.ceil(lo / fine - 1e-9); k <= Math.floor(hi / fine + 1e-9); k++)
    (k % minorDiv === 0 ? major : minor).push(k * fine);
  return {major, minor};
}

/**
 * Pure function. Picks the box faces nearest the camera so tick labels sit on the edges facing it: the
 * returned value per axis is the bound (lo or hi) on the camera's side.
 *
 * @param {number[]} cam - camera position, math coordinates
 * @param {number[][]} b
 * @returns {number[]} [x side, y side, z side]
 *
 * @example nearSides([10, -10, 5], [[-1, 1], [-1, 1], [-1, 1]]) // [1, -1, 1]
 */
export function nearSides(cam, b) {
  return b.map(([lo, hi], i) => (cam[i] < (lo + hi) / 2 ? lo : hi));
}

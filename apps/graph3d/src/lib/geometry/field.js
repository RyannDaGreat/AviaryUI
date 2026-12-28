/**
 * Vector fields (P(x,y,z), Q(x,y,z), R(x,y,z)): arrow lattices and streamlines.
 */

/**
 * Pure function (if fn is pure). Samples a vector field on an n x n x n lattice inset half a cell from the bounds
 * (so arrows never sit on the box faces). Points where the field is non-finite are left out.
 *
 * @param {object} o
 * @param {(x, y, z, P, out: Float64Array) => void} o.fn - writes the vector (vx, vy, vz) into out
 * @param {object} o.P
 * @param {{x: number[], y: number[], z: number[]}} o.bounds
 * @param {number} o.n - lattice points per axis
 * @returns {{origins: Float32Array, vectors: Float32Array, magnitudes: Float32Array, maxMagnitude: number}}
 *   origins/vectors [M*3], magnitudes [M], M <= n^3
 *
 * @example
 * const f = fieldArrows({ fn: (x, y, z, P, o) => { o[0] = -y; o[1] = x; o[2] = 0; }, P: {},
 *   bounds: { x: [-1, 1], y: [-1, 1], z: [-1, 1] }, n: 2 });
 * // f.origins[0..2] = [-0.5, -0.5, -0.5], f.vectors[0..2] = [0.5, -0.5, 0], f.maxMagnitude ~ 0.7071
 */
export function fieldArrows({ fn, P, bounds, n }) {
  const out = new Float64Array(3), origins = new Float32Array(n * n * n * 3), vectors = new Float32Array(n * n * n * 3);
  const magnitudes = new Float32Array(n * n * n);
  const at = (range, i) => range[0] + (range[1] - range[0]) * (i + 0.5) / n;
  let m = 0, maxMagnitude = 0;
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = at(bounds.x, i), y = at(bounds.y, j), z = at(bounds.z, k);
    fn(x, y, z, P, out);
    const mag = Math.hypot(out[0], out[1], out[2]);
    if (!Number.isFinite(Math.fround(mag))) continue;
    origins[m * 3] = x; origins[m * 3 + 1] = y; origins[m * 3 + 2] = z;
    vectors.set(out, m * 3);
    magnitudes[m++] = mag;
    maxMagnitude = Math.max(maxMagnitude, mag);
  }
  return { origins: origins.slice(0, m * 3), vectors: vectors.slice(0, m * 3), magnitudes: magnitudes.slice(0, m), maxMagnitude };
}

/**
 * Pure function (if fn is pure). Streamlines: from each seed, RK4 steps of length h along the NORMALIZED field
 * (so points are evenly spaced whatever the field strength). A line stops early where the field is zero or
 * non-finite, or (when bounds are given) when it leaves the box.
 *
 * @param {object} o
 * @param {(x, y, z, P, out: Float64Array) => void} o.fn
 * @param {object} o.P
 * @param {Array<[number, number, number]>} o.seeds
 * @param {number} o.steps - steps per line
 * @param {number} o.h - arc length per step (negative = upstream)
 * @param {{x: number[], y: number[], z: number[]}} [o.bounds]
 * @returns {Float32Array[]} one polyline [k*3] per seed (k <= steps + 1)
 *
 * @example
 * // rotation about z from (1, 0, 0): stays on the unit circle
 * streamlines({ fn: (x, y, z, P, o) => { o[0] = -y; o[1] = x; o[2] = 0; }, P: {}, seeds: [[1, 0, 0]], steps: 4, h: 0.1 })[0]
 * // Float32Array [1,0,0, 0.995,0.0998,0, ...] (length 15)
 */
export function streamlines({ fn, P, seeds, steps, h, bounds = null }) {
  const out = new Float64Array(3);
  // dir(x, y, z, d): unit field direction into d; false where it does not exist.
  const dir = (x, y, z, d) => {
    fn(x, y, z, P, out);
    const len = Math.hypot(out[0], out[1], out[2]);
    if (!(len > 0) || !Number.isFinite(len)) return false;
    d[0] = out[0] / len; d[1] = out[1] / len; d[2] = out[2] / len;
    return true;
  };
  const inside = (p) => !bounds || (p[0] >= bounds.x[0] && p[0] <= bounds.x[1] && p[1] >= bounds.y[0] && p[1] <= bounds.y[1] && p[2] >= bounds.z[0] && p[2] <= bounds.z[1]);
  const k1 = new Float64Array(3), k2 = new Float64Array(3), k3 = new Float64Array(3), k4 = new Float64Array(3);
  return seeds.map((seed) => {
    const line = new Float32Array((steps + 1) * 3), p = Float64Array.from(seed);
    line.set(p, 0);
    let count = 1;
    for (let s = 0; s < steps; s++) {
      if (!dir(p[0], p[1], p[2], k1)) break;
      if (!dir(p[0] + h / 2 * k1[0], p[1] + h / 2 * k1[1], p[2] + h / 2 * k1[2], k2)) break;
      if (!dir(p[0] + h / 2 * k2[0], p[1] + h / 2 * k2[1], p[2] + h / 2 * k2[2], k3)) break;
      if (!dir(p[0] + h * k3[0], p[1] + h * k3[1], p[2] + h * k3[2], k4)) break;
      for (let c = 0; c < 3; c++) p[c] += h / 6 * (k1[c] + 2 * k2[c] + 2 * k3[c] + k4[c]);
      if (!inside(p)) break;
      line.set(p, count++ * 3);
    }
    return line.slice(0, count * 3);
  });
}

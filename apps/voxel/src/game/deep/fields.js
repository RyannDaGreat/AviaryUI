/**
 * Coarse 3D noise for the deep: a field is sampled only on a lattice of points LAT blocks apart (aligned to world coordinates, so every slab
 * and every column reads the same lattice values) and filled in between with trilinear interpolation. The noise of the deep is smooth at the
 * lattice scale, so this looks the same as sampling every block and costs about 1/64 of it.
 *
 * Layout: a window of lattice points [nx, nz, ny] in x, z, y order, x fastest: index (iy * nz + iz) * nx + ix.
 */

/** Lattice step in blocks (a power of two, so a block's cell is a shift away). */
export const LAT = 4;
const LAT_SHIFT = 2;

/**
 * Pure function. The lattice window that covers blocks x0..x1, z0..z1, y0..y1 (inclusive) with one point beyond on each side where needed.
 *
 * @returns {{lx0: number, lz0: number, ly0: number, nx: number, nz: number, ny: number}} first lattice point (blocks) and point counts
 * @example latticeWindow(-1, -1, -64, 16, 16, -1) // {lx0: -4, lz0: -4, ly0: -64, nx: 7, nz: 7, ny: 17}
 */
export function latticeWindow(x0, z0, y0, x1, z1, y1) {
  const lx0 = Math.floor(x0 / LAT) * LAT, lz0 = Math.floor(z0 / LAT) * LAT, ly0 = Math.floor(y0 / LAT) * LAT;
  return {lx0, lz0, ly0, nx: Math.floor((x1 - lx0) / LAT) + 2, nz: Math.floor((z1 - lz0) / LAT) + 2, ny: Math.floor((y1 - ly0) / LAT) + 2};
}

/**
 * Pure function of the noise. Samples a 3D noise on the lattice points of a window (block coordinates scaled by sx, sy, sz).
 *
 * @param {(x: number, y: number, z: number) => number} n3 @param {number} sx @param {number} sy @param {number} sz - scales in blocks
 * @param {object} win - latticeWindow(...) @param {number} ox @param {number} oz - world offset of the window's block coordinates
 * @returns {Float32Array} values, index (iy * nz + iz) * nx + ix
 * @example sampleLattice(() => 0.5, 1, 1, 1, latticeWindow(0, 0, 0, 3, 3, 3), 0, 0)[0] // 0.5
 */
export function sampleLattice(n3, sx, sy, sz, win, ox, oz) {
  const out = new Float32Array(win.nx * win.nz * win.ny);
  let i = 0;
  for (let iy = 0; iy < win.ny; iy++) for (let iz = 0; iz < win.nz; iz++) for (let ix = 0; ix < win.nx; ix++)
    out[i++] = n3((ox + win.lx0 + ix * LAT) / sx, (win.ly0 + iy * LAT) / sy, (oz + win.lz0 + iz * LAT) / sz);
  return out;
}

/**
 * Pure function. The values of a lattice field along one block column (x, z) at every lattice height: bilinear in x and z. Fill `out`
 * (length win.ny) and read a block with `columnValue`.
 *
 * @param {Float32Array} field @param {object} win @param {number} x @param {number} z - block coordinates in the window's frame
 * @param {Float32Array} out - written, length win.ny
 * @returns {Float32Array} out
 * @example const w = latticeWindow(0, 0, 0, 7, 7, 7); columnOf(sampleLattice((x) => x, 1, 1, 1, w, 0, 0), w, 2, 0, new Float32Array(w.ny))[0] // 2
 */
export function columnOf(field, win, x, z, out) {
  const fx = (x - win.lx0) / LAT, fz = (z - win.lz0) / LAT, ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
  for (let iy = 0; iy < win.ny; iy++) {
    const b = (iy * win.nz + iz) * win.nx + ix;
    const a0 = field[b] + (field[b + 1] - field[b]) * tx, a1 = field[b + win.nx] + (field[b + win.nx + 1] - field[b + win.nx]) * tx;
    out[iy] = a0 + (a1 - a0) * tz;
  }
  return out;
}

/**
 * Pure function. The value of a column (see columnOf) at block height y: linear between the two lattice heights around it.
 *
 * @param {Float32Array} col @param {object} win @param {number} y
 * @returns {number}
 * @example columnValue(new Float32Array([0, 4]), {ly0: 0}, 1) // 0.25
 */
export function columnValue(col, win, y) {
  const d = y - win.ly0, k = d >> LAT_SHIFT, t = (d & (LAT - 1)) / LAT;
  return col[k] + (col[k + 1] - col[k]) * t;
}

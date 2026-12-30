/**
 * The ground a town keeps flat: a distance field round its market square, so a pad (land.js) is the square and a margin, not a disc of the town's reach or the whole town.
 * Lots, lanes and the wall do not need a pad: each stands at its own level on the natural ground (world/paint.js levelLots, paintLot's footing).
 * Pure code: no DOM, no three.js. Every number here is invented and not approved by owner.
 */

/** Cell width (blocks) of the distance field: finer than a 7 block lot, coarse enough that a town is a few thousand cells. */
const CELL = 2;
/** The flat margin (blocks) round the market square: room for the benches, the stall rows and the lane cells that enter it. */
const FILL = 4;

/**
 * Pure function. The rectangles a town keeps flat: its market square.
 *
 * @param {{square: number[]}} t - plan town
 * @returns {number[][]} [x0, z0, x1, z1] rectangles
 * @example townRects({square: [-9, -9, 6, 6], lots: [{x0: 10, z0: 0, x1: 16, z1: 6}], wall: 0}) // [[-9, -9, 6, 6]]
 */
export function townRects(t) {
  return [t.square];
}


/**
 * Pure function (returns a closure over a grid built once). The distance outside a town's flat ground.
 *
 * @param {object} t - plan town (see townRects) @param {number} reachOut - the farthest distance (blocks) the field is asked for: beyond it every answer is Infinity
 * @returns {(x: number, z: number) => number} 0 inside the footprint (its rectangles grown by FILL), else blocks to it, Infinity past reachOut
 * @example footprintDistance({cx: 0, cz: 0, square: [0, 0, 9, 9], lots: [], wall: 0}, 30)(30, 5) // about 17
 * @example footprintDistance({cx: 0, cz: 0, square: [0, 0, 9, 9], lots: [], wall: 0}, 30)(5, 5) // 0
 */
export function footprintDistance(t, reachOut) {
  const rects = townRects(t), grow = FILL + reachOut;
  const x0 = Math.min(...rects.map(r => r[0])) - grow, z0 = Math.min(...rects.map(r => r[1])) - grow, x1 = Math.max(...rects.map(r => r[2])) + grow, z1 = Math.max(...rects.map(r => r[3])) + grow;
  const W = Math.ceil((x1 - x0) / CELL) + 1, H = Math.ceil((z1 - z0) / CELL) + 1, d = new Float32Array(W * H).fill(Infinity);
  for (const [ax, az, bx, bz] of rects) {
    const i0 = Math.max(0, Math.floor((ax - FILL - x0) / CELL)), i1 = Math.min(W - 1, Math.ceil((bx + FILL - x0) / CELL)), j0 = Math.max(0, Math.floor((az - FILL - z0) / CELL)), j1 = Math.min(H - 1, Math.ceil((bz + FILL - z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) d[j * W + i] = 0;
  }
  const DIAG = Math.SQRT2 * CELL, relax = (i, j, ni, nj, w) => { if (ni >= 0 && nj >= 0 && ni < W && nj < H) { const v = d[nj * W + ni] + w; if (v < d[j * W + i]) d[j * W + i] = v; } };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { relax(i, j, i - 1, j, CELL); relax(i, j, i, j - 1, CELL); relax(i, j, i - 1, j - 1, DIAG); relax(i, j, i + 1, j - 1, DIAG); }
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { relax(i, j, i + 1, j, CELL); relax(i, j, i, j + 1, CELL); relax(i, j, i + 1, j + 1, DIAG); relax(i, j, i - 1, j + 1, DIAG); }
  return (x, z) => {
    const fx = (x - x0) / CELL, fz = (z - z0) / CELL, i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0 || j < 0 || i >= W - 1 || j >= H - 1) return Infinity;
    const tx = fx - i, tz = fz - j, a = d[j * W + i], b = d[j * W + i + 1], c = d[(j + 1) * W + i], e = d[(j + 1) * W + i + 1];
    const v = (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + e * tx) * tz;
    return v > reachOut ? Infinity : v;
  };
}

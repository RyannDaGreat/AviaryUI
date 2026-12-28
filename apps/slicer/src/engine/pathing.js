/**
 * Path ordering helpers: nearest-neighbour ordering of lines and loops, seam choice for loops, and the
 * "does this travel stay inside the part" test used to skip retractions.
 * All coordinates are mm; polylines and loops are Float64Arrays of interleaved x, y.
 */

const SEAM_ALIGN_RADIUS_MM = 5; // aligned seams follow a seam of the previous layer if one is this close
const CROSS_EPS = 1e-9;

/**
 * Pure function. Reverses the point order of an interleaved xy polyline.
 * @example reversePolyline(Float64Array.of(0, 0, 1, 1)) // Float64Array [1, 1, 0, 0]
 */
export function reversePolyline(xy) {
  const out = new Float64Array(xy.length);
  for (let i = 0, n = xy.length / 2; i < n; i++) { out[2 * i] = xy[2 * (n - 1 - i)]; out[2 * i + 1] = xy[2 * (n - 1 - i) + 1]; }
  return out;
}

/**
 * Pure function. Total length of a polyline in mm.
 * @example polylineLength(Float64Array.of(0, 0, 3, 4)) // 5
 */
export function polylineLength(xy) {
  let len = 0;
  for (let i = 2; i < xy.length; i += 2) len += Math.hypot(xy[i] - xy[i - 2], xy[i + 1] - xy[i - 1]);
  return len;
}

/**
 * Pure function. Greedy nearest-neighbour order of open polylines, reversing lines when their far end is closer.
 * @param {Float64Array[]} lines polylines (each at least 2 points)
 * @param {number} x start x
 * @param {number} y start y
 * @returns {Float64Array[]} the same lines, reordered and possibly reversed
 * @example orderLines([Float64Array.of(10, 0, 20, 0), Float64Array.of(0, 0, 5, 0)], 0, 0).map(l => l[0]) // [0, 10]
 */
export function orderLines(lines, x, y) {
  const n = lines.length;
  const alive = lines.slice();
  const ordered = [];
  let remaining = n;
  while (remaining > 0) {
    let best = -1, bestD = Infinity, bestRev = false;
    for (let i = 0; i < remaining; i++) {
      const l = alive[i];
      const d0 = (l[0] - x) ** 2 + (l[1] - y) ** 2;
      const d1 = (l[l.length - 2] - x) ** 2 + (l[l.length - 1] - y) ** 2;
      if (d0 < bestD) { bestD = d0; best = i; bestRev = false; }
      if (d1 < bestD) { bestD = d1; best = i; bestRev = true; }
    }
    const line = alive[best];
    alive[best] = alive[remaining - 1];
    remaining--;
    const oriented = bestRev ? reversePolyline(line) : line;
    ordered.push(oriented);
    x = oriented[oriented.length - 2]; y = oriented[oriented.length - 1];
  }
  return ordered;
}

/**
 * Pure function. Index of the vertex of a closed loop where printing should start.
 * @param {Float64Array} loop interleaved xy, not repeating the first point
 * @param {"nearest"|"aligned"|"back"} mode seam strategy
 * @param {number} x current nozzle x
 * @param {number} y current nozzle y
 * @param {number[][]} previousSeams seam points [x, y] of the previous layer (used by "aligned")
 * @returns {number} vertex index
 * @example seamIndex(Float64Array.of(0, 0, 10, 0, 10, 10, 0, 10), "back", 0, 0, []) // 3 (largest y, then smallest x)
 */
export function seamIndex(loop, mode, x, y, previousSeams) {
  const n = loop.length / 2;
  const backmost = () => {
    let best = 0;
    for (let i = 1; i < n; i++) {
      if (loop[2 * i + 1] > loop[2 * best + 1] + CROSS_EPS || (Math.abs(loop[2 * i + 1] - loop[2 * best + 1]) <= CROSS_EPS && loop[2 * i] < loop[2 * best])) best = i;
    }
    return best;
  };
  const nearestTo = points => {
    let best = -1, bestD = Infinity;
    for (let i = 0; i < n; i++) for (const [px, py] of points) {
      const d = (loop[2 * i] - px) ** 2 + (loop[2 * i + 1] - py) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    return {best, dist: Math.sqrt(bestD)};
  };
  if (mode === "nearest") return nearestTo([[x, y]]).best;
  if (mode === "aligned" && previousSeams.length) {
    const {best, dist} = nearestTo(previousSeams);
    if (dist <= SEAM_ALIGN_RADIUS_MM) return best;
  }
  return backmost();
}

/**
 * Pure function. Rotates a closed loop so that it starts at `start` (and does not repeat the first point).
 * @example rotateLoop(Float64Array.of(0, 0, 1, 0, 1, 1), 1) // Float64Array [1, 0, 1, 1, 0, 0]
 */
export function rotateLoop(loop, start) {
  const n = loop.length / 2, out = new Float64Array(loop.length);
  for (let i = 0; i < n; i++) { const s = (start + i) % n; out[2 * i] = loop[2 * s]; out[2 * i + 1] = loop[2 * s + 1]; }
  return out;
}

/**
 * Pure function. Whether open segments p-q and a-b cross strictly (touching or collinear overlap does not count).
 * @example segmentsCross(0, 0, 2, 2, 0, 2, 2, 0) // true
 */
export function segmentsCross(px, py, qx, qy, ax, ay, bx, by) {
  const d1 = (qx - px) * (ay - py) - (qy - py) * (ax - px);
  const d2 = (qx - px) * (by - py) - (qy - py) * (bx - px);
  const d3 = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
  const d4 = (bx - ax) * (qy - ay) - (by - ay) * (qx - ax);
  return ((d1 > CROSS_EPS && d2 < -CROSS_EPS) || (d1 < -CROSS_EPS && d2 > CROSS_EPS)) &&
         ((d3 > CROSS_EPS && d4 < -CROSS_EPS) || (d3 < -CROSS_EPS && d4 > CROSS_EPS));
}

/**
 * Pure function. Even-odd point-in-polygons test over several closed loops.
 * @param {Float64Array[]} loops closed loops (xy, mm)
 * @example pointInLoops(5, 5, [Float64Array.of(0, 0, 10, 0, 10, 10, 0, 10)]) // true
 */
export function pointInLoops(x, y, loops) {
  let inside = false;
  for (const l of loops) {
    for (let i = 0, n = l.length / 2, j = n - 1; i < n; j = i++) {
      const xi = l[2 * i], yi = l[2 * i + 1], xj = l[2 * j], yj = l[2 * j + 1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

/**
 * Pure function. Whether the straight travel from (x0, y0) to (x1, y1) stays inside the region bounded by `loops`
 * (both ends inside and no boundary crossed). Used to skip retraction on travels hidden inside the part.
 * @param {Float64Array[]} loops closed boundary loops, outer and holes (xy, mm)
 * @example travelInside([Float64Array.of(0, 0, 10, 0, 10, 10, 0, 10)], 1, 1, 9, 9) // true
 */
export function travelInside(loops, x0, y0, x1, y1) {
  if (!pointInLoops(x0, y0, loops) || !pointInLoops(x1, y1, loops)) return false;
  for (const l of loops) {
    for (let i = 0, n = l.length / 2, j = n - 1; i < n; j = i++) {
      if (segmentsCross(x0, y0, x1, y1, l[2 * j], l[2 * j + 1], l[2 * i], l[2 * i + 1])) return false;
    }
  }
  return true;
}

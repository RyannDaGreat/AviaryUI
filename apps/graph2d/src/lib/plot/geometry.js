/**
 * Geometry helpers shared by the plotters: view scales, polyline clipping, ring orientation, segment joining and
 * segment-segment intersection. Everything works on flat [x0, y0, x1, y1, ...] arrays in world coordinates.
 */

/**
 * Pure function. Pixels per world unit along each axis of a view.
 *
 * @param {{xmin: number, xmax: number, ymin: number, ymax: number, width: number, height: number}} view
 * @returns {{kx: number, ky: number}}
 *
 * @example viewScale({xmin: -10, xmax: 10, ymin: -5, ymax: 5, width: 800, height: 400}) // {kx: 40, ky: 40}
 */
export function viewScale(view) {
  return { kx: view.width / (view.xmax - view.xmin), ky: view.height / (view.ymax - view.ymin) };
}

/**
 * Pure function. The view rectangle grown by `fraction` of its size on every side.
 *
 * @param {{xmin: number, xmax: number, ymin: number, ymax: number}} view
 * @param {number} fraction - 0.5 adds half the width left and right and half the height above and below
 * @returns {{xmin: number, xmax: number, ymin: number, ymax: number}}
 *
 * @example expandedBox({xmin: 0, xmax: 10, ymin: 0, ymax: 4}, 0.5) // {xmin: -5, xmax: 15, ymin: -2, ymax: 6}
 */
export function expandedBox(view, fraction) {
  const dx = (view.xmax - view.xmin) * fraction;
  const dy = (view.ymax - view.ymin) * fraction;
  return { xmin: view.xmin - dx, xmax: view.xmax + dx, ymin: view.ymin - dy, ymax: view.ymax + dy };
}

/**
 * Pure function. The view with the x and y roles exchanged (used to plot x = f(y) with the y = f(x) code).
 *
 * @param {{xmin: number, xmax: number, ymin: number, ymax: number, width: number, height: number}} view
 * @returns {{xmin: number, xmax: number, ymin: number, ymax: number, width: number, height: number}}
 *
 * @example swapView({xmin: 0, xmax: 2, ymin: 5, ymax: 6, width: 200, height: 100})
 * // {xmin: 5, xmax: 6, ymin: 0, ymax: 2, width: 100, height: 200}
 */
export function swapView(view) {
  return { xmin: view.ymin, xmax: view.ymax, ymin: view.xmin, ymax: view.xmax, width: view.height, height: view.width };
}

/**
 * Pure function. Copy of a flat point array with each (x, y) pair swapped to (y, x).
 *
 * @param {ArrayLike<number>} points - [x0, y0, x1, y1, ...]
 * @returns {Float64Array}
 *
 * @example swapXY([1, 2, 3, 4]) // Float64Array [2, 1, 4, 3]
 */
export function swapXY(points) {
  const out = new Float64Array(points.length);
  for (let i = 0; i < points.length; i += 2) {
    out[i] = points[i + 1];
    out[i + 1] = points[i];
  }
  return out;
}

/**
 * Pure function. Liang-Barsky clip of the segment p0 -> p1 to a box, as the parameter range kept.
 *
 * @param {number} x0
 * @param {number} y0
 * @param {number} x1
 * @param {number} y1
 * @param {{xmin: number, xmax: number, ymin: number, ymax: number}} box
 * @returns {[number, number] | null} [t0, t1] with 0 <= t0 <= t1 <= 1, or null when the segment misses the box
 *
 * @example clipSegment(-1, 0, 1, 0, {xmin: 0, xmax: 2, ymin: -1, ymax: 1}) // [0.5, 1]
 * @example clipSegment(5, 5, 6, 6, {xmin: 0, xmax: 2, ymin: -1, ymax: 1}) // null
 */
export function clipSegment(x0, y0, x1, y1, box) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  let t0 = 0;
  let t1 = 1;
  const edges = [[-dx, x0 - box.xmin], [dx, box.xmax - x0], [-dy, y0 - box.ymin], [dy, box.ymax - y0]];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const r = q / p;
    if (p < 0) {
      if (r > t1) return null;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return null;
      if (r < t1) t1 = r;
    }
  }
  return [t0, t1];
}

/**
 * Pure function. Clips a polyline to a box, splitting it wherever it leaves the box.
 *
 * @param {ArrayLike<number>} points - [x0, y0, x1, y1, ...]
 * @param {{xmin: number, xmax: number, ymin: number, ymax: number}} box
 * @returns {Float64Array[]} the pieces inside the box (each with at least 2 points)
 *
 * @example clipPolyline([-1, 0, 1, 0, 3, 0], {xmin: 0, xmax: 2, ymin: -1, ymax: 1}) // [Float64Array [0, 0, 1, 0, 2, 0]]
 * @example clipPolyline([0, 0, 0, 5, 1, 0], {xmin: -1, xmax: 2, ymin: -1, ymax: 1}).length // 2 (leaves and re-enters)
 */
export function clipPolyline(points, box) {
  const out = [];
  let cur = null;
  const flush = () => {
    if (cur && cur.length >= 4) out.push(Float64Array.from(cur));
    cur = null;
  };
  for (let i = 0; i + 3 < points.length; i += 2) {
    const x0 = points[i], y0 = points[i + 1], x1 = points[i + 2], y1 = points[i + 3];
    const t = clipSegment(x0, y0, x1, y1, box);
    if (!t) {
      flush();
      continue;
    }
    const dx = x1 - x0, dy = y1 - y0;
    if (!cur || t[0] > 0) {
      flush();
      cur = t[0] > 0 ? [x0 + t[0] * dx, y0 + t[0] * dy] : [x0, y0];
    }
    if (t[1] < 1) {
      cur.push(x0 + t[1] * dx, y0 + t[1] * dy);
      flush();
    } else cur.push(x1, y1);
  }
  flush();
  return out;
}

/**
 * Pure function. Clamps a polyline's y values into [ylo, yhi], inserting the points where it crosses those levels, so
 * the clamped polyline matches the original exactly inside the band (used to close fill polygons at the view edge).
 *
 * @param {ArrayLike<number>} points - [x0, y0, x1, y1, ...]
 * @param {number} ylo
 * @param {number} yhi
 * @returns {number[]}
 *
 * @example clampPolylineY([0, 0, 2, 4], 0, 2) // [0, 0, 1, 2, 2, 2]
 */
export function clampPolylineY(points, ylo, yhi) {
  const out = [];
  const clamp = (y) => (y < ylo ? ylo : y > yhi ? yhi : y);
  for (let i = 0; i < points.length; i += 2) {
    const x1 = points[i], y1 = points[i + 1];
    if (i > 0) {
      const x0 = points[i - 2], y0 = points[i - 1];
      const ts = [];
      for (const level of [ylo, yhi]) {
        const t = (level - y0) / (y1 - y0);
        if (t > 0 && t < 1) ts.push(t);
      }
      ts.sort((a, b) => a - b);
      for (const t of ts) out.push(x0 + t * (x1 - x0), clamp(y0 + t * (y1 - y0)));
    }
    out.push(x1, clamp(y1));
  }
  return out;
}

/**
 * Pure function. Signed area of a closed ring (positive when counter-clockwise in world coordinates, y up).
 *
 * @param {ArrayLike<number>} ring - [x0, y0, x1, y1, ...], closed implicitly
 * @returns {number}
 *
 * @example signedArea([0, 0, 2, 0, 2, 1, 0, 1]) // 2
 * @example signedArea([0, 0, 0, 1, 2, 1, 2, 0]) // -2
 */
export function signedArea(ring) {
  let sum = 0;
  const n = ring.length;
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n;
    sum += ring[i] * ring[j + 1] - ring[j] * ring[i + 1];
  }
  return sum / 2;
}

/**
 * Pure function. The ring as a Float64Array, reversed if needed so it is counter-clockwise.
 *
 * @param {ArrayLike<number>} ring
 * @returns {Float64Array}
 *
 * @example ccwRing([0, 0, 0, 1, 1, 0]) // Float64Array [1, 0, 0, 1, 0, 0]
 */
export function ccwRing(ring) {
  const out = Float64Array.from(ring);
  if (signedArea(out) >= 0) return out;
  for (let i = 0, j = out.length - 2; i < j; i += 2, j -= 2) {
    const x = out[i], y = out[i + 1];
    out[i] = out[j];
    out[i + 1] = out[j + 1];
    out[j] = x;
    out[j + 1] = y;
  }
  return out;
}

/**
 * Pure function. Joins segments that share endpoint keys into the longest possible polylines. A chain that returns
 * to its start is closed by repeating its first point. Every key may be shared by at most two segments.
 *
 * @param {Array<[number, number, number[] | null]>} segments - [keyA, keyB, interior points (flat) or null]
 * @param {Map<number, [number, number]>} points - endpoint key -> world point
 * @returns {Float64Array[]}
 *
 * @example
 * const pts = new Map([[1, [0, 0]], [2, [1, 0]], [3, [1, 1]]]);
 * joinSegments([[2, 3, null], [1, 2, null]], pts) // [Float64Array [0, 0, 1, 0, 1, 1]]
 */
export function joinSegments(segments, points) {
  const byKey = new Map();
  segments.forEach((s, i) => {
    for (const k of [s[0], s[1]]) {
      const list = byKey.get(k);
      if (list) list.push(i);
      else byKey.set(k, [i]);
    }
  });
  const used = new Uint8Array(segments.length);
  const nextFrom = (key) => (byKey.get(key) || []).find((i) => !used[i]);
  // Walks from `key` through unused segments; returns the visited keys and interior points in walk order.
  const walk = (key) => {
    const chain = [];
    for (let i = nextFrom(key); i !== undefined; i = nextFrom(key)) {
      used[i] = 1;
      const [a, b, mid] = segments[i];
      const forward = a === key;
      key = forward ? b : a;
      chain.push({ key, mid: mid && !forward ? reversePairs(mid) : mid });
    }
    return chain;
  };
  const out = [];
  for (let i = 0; i < segments.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const [a, b, mid] = segments[i];
    const ahead = walk(b);
    const closed = ahead.length > 0 && ahead[ahead.length - 1].key === a;
    const behind = closed ? [] : walk(a);
    const flat = [];
    // behind holds keys walked away from a; emit them reversed, each followed by the interior points leading to the next.
    for (let j = behind.length - 1; j >= 0; j--) {
      flat.push(...points.get(behind[j].key));
      if (behind[j].mid) flat.push(...reversePairs(behind[j].mid));
    }
    flat.push(...points.get(a));
    if (mid) flat.push(...mid);
    flat.push(...points.get(b));
    for (const step of ahead) {
      if (step.mid) flat.push(...step.mid);
      flat.push(...points.get(step.key));
    }
    out.push(Float64Array.from(flat));
  }
  return out;
}

/**
 * Pure function. Reverses the order of the (x, y) pairs of a flat point array.
 *
 * @param {number[]} pts
 * @returns {number[]}
 *
 * @example reversePairs([1, 2, 3, 4]) // [3, 4, 1, 2]
 */
export function reversePairs(pts) {
  const out = [];
  for (let i = pts.length - 2; i >= 0; i -= 2) out.push(pts[i], pts[i + 1]);
  return out;
}

/**
 * Pure function. Intersection points of the segments of two sets of polylines, found with a uniform grid of buckets
 * so the cost is near linear in the number of segments. Collinear overlaps give no point.
 *
 * @param {Float64Array[]} linesA
 * @param {Float64Array[]} linesB
 * @param {number} cellX - bucket width in world units (a few pixels)
 * @param {number} cellY - bucket height in world units
 * @returns {Array<{x: number, y: number}>} possibly with near duplicates where polylines meet at shared vertices
 *
 * @example polylineIntersections([Float64Array.of(-1, 0, 1, 0)], [Float64Array.of(0, -1, 0, 1)], 1, 1) // [{x: 0, y: 0}]
 */
export function polylineIntersections(linesA, linesB, cellX, cellY) {
  const buckets = new Map();
  const cellKey = (i, j) => i * 1e9 + j; // grid indices stay far below 1e9 for any view with buckets of a few pixels
  forEachSegment(linesB, (x0, y0, x1, y1) => {
    const seg = [x0, y0, x1, y1];
    for (let i = Math.floor(Math.min(x0, x1) / cellX); i <= Math.floor(Math.max(x0, x1) / cellX); i++) {
      for (let j = Math.floor(Math.min(y0, y1) / cellY); j <= Math.floor(Math.max(y0, y1) / cellY); j++) {
        const k = cellKey(i, j);
        const list = buckets.get(k);
        if (list) list.push(seg);
        else buckets.set(k, [seg]);
      }
    }
  });
  const out = [];
  forEachSegment(linesA, (x0, y0, x1, y1) => {
    const seen = new Set();
    for (let i = Math.floor(Math.min(x0, x1) / cellX); i <= Math.floor(Math.max(x0, x1) / cellX); i++) {
      for (let j = Math.floor(Math.min(y0, y1) / cellY); j <= Math.floor(Math.max(y0, y1) / cellY); j++) {
        for (const s of buckets.get(cellKey(i, j)) || []) {
          if (seen.has(s)) continue;
          seen.add(s);
          const p = segmentIntersection(x0, y0, x1, y1, s[0], s[1], s[2], s[3]);
          if (p) out.push(p);
        }
      }
    }
  });
  return out;
}

/**
 * Command (calls `visit` for every segment, which may have side effects). Iterates the segments of polylines.
 *
 * @param {Float64Array[]} lines
 * @param {(x0: number, y0: number, x1: number, y1: number) => void} visit
 */
function forEachSegment(lines, visit) {
  for (const l of lines) for (let i = 0; i + 3 < l.length; i += 2) visit(l[i], l[i + 1], l[i + 2], l[i + 3]);
}

/**
 * Pure function. Intersection point of segments p0p1 and q0q1 (endpoints included), or null.
 *
 * @returns {{x: number, y: number} | null}
 *
 * @example segmentIntersection(0, 0, 2, 2, 0, 2, 2, 0) // {x: 1, y: 1}
 * @example segmentIntersection(0, 0, 1, 0, 0, 1, 1, 1) // null
 */
export function segmentIntersection(px0, py0, px1, py1, qx0, qy0, qx1, qy1) {
  const rx = px1 - px0, ry = py1 - py0, sx = qx1 - qx0, sy = qy1 - qy0;
  const den = rx * sy - ry * sx;
  if (den === 0) return null;
  const wx = qx0 - px0, wy = qy0 - py0;
  const t = (wx * sy - wy * sx) / den;
  const u = (wx * ry - wy * rx) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: px0 + t * rx, y: py0 + t * ry };
}

/**
 * Pure function. Drops points closer than `px` screen pixels to an earlier point of the same kind.
 *
 * @param {Array<{x: number, y: number, kind: string}>} points
 * @param {{kx: number, ky: number}} scale - pixels per world unit
 * @param {number} px
 * @returns {Array<{x: number, y: number, kind: string}>}
 *
 * @example dedupePoints([{x: 0, y: 0, kind: 'root'}, {x: 0.001, y: 0, kind: 'root'}], {kx: 100, ky: 100}, 1).length // 1
 */
export function dedupePoints(points, scale, px) {
  const out = [];
  for (const p of points) {
    const dup = out.some((q) => q.kind === p.kind && Math.hypot((q.x - p.x) * scale.kx, (q.y - p.y) * scale.ky) < px);
    if (!dup) out.push(p);
  }
  return out;
}

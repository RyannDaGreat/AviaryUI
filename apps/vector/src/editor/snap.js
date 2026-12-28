/**
 * Smart guides and snapping, pure: candidate lines from other objects and artboards, and the smallest correction
 * that brings a moving box's edges or centre onto one, with the guide lines to draw.
 */

/**
 * Pure function. Snap lines from boxes: each box gives its left, centre and right x, and top, middle and bottom y,
 * with the box it came from (so a guide can span between the two objects).
 *
 * Args:
 *     boxes ({x1, y1, x2, y2}[])
 *
 * Returns:
 *     {xs: [{v, box}], ys: [{v, box}]}
 *
 * Examples:
 *     >>> snapLines([{x1: 0, y1: 0, x2: 10, y2: 4}]).xs.map(l => l.v)
 *     [0, 5, 10]
 */
export function snapLines(boxes) {
  const xs = [], ys = [];
  for (const box of boxes) {
    xs.push({v: box.x1, box}, {v: (box.x1 + box.x2) / 2, box}, {v: box.x2, box});
    ys.push({v: box.y1, box}, {v: (box.y1 + box.y2) / 2, box}, {v: box.y2, box});
  }
  return {xs, ys};
}

/**
 * Pure function. The best correction along one axis: the smallest distance from any of `values` to any line, within
 * `threshold`, and every value/line pair that matches it (several guides can show at once).
 *
 * Examples:
 *     >>> bestSnap([10, 20], [{v: 21, box: null}], 3).delta
 *     1
 *     >>> bestSnap([10], [{v: 50, box: null}], 3).delta
 *     0
 */
export function bestSnap(values, lines, threshold) {
  let delta = null;
  for (const v of values) for (const l of lines) {
    const d = l.v - v;
    if (Math.abs(d) < threshold && (delta === null || Math.abs(d) < Math.abs(delta))) delta = d;
  }
  if (delta === null) return {delta: 0, hits: []};
  const TIE = 1e-6;  // matches equal to the winner within float error also draw their guides
  const hits = [];
  for (const v of values) for (const l of lines) if (Math.abs(l.v - v - delta) < TIE) hits.push({v: l.v, box: l.box});
  return {delta, hits};
}

/**
 * Pure function. Snaps a moving box: returns the correction (dx, dy) and guides as segments to draw, each spanning
 * from the moved box to the object it lines up with.
 *
 * Args:
 *     box ({x1, y1, x2, y2}): the moving box, already offset by the raw drag
 *     lines ({xs, ys}): from snapLines()
 *     threshold (number): snap distance in world units
 *     which ({x?: number[], y?: number[]}): which of the box's x and y values may snap; default edges and centre
 *
 * Returns:
 *     {dx, dy, guides: [{x1, y1, x2, y2}]}
 *
 * Examples:
 *     >>> snapBox({x1: 0, y1: 0, x2: 10, y2: 10}, snapLines([{x1: 12, y1: 30, x2: 20, y2: 40}]), 3).dx
 *     2
 */
export function snapBox(box, lines, threshold, which = {}) {
  const xv = which.x ?? [box.x1, (box.x1 + box.x2) / 2, box.x2];
  const yv = which.y ?? [box.y1, (box.y1 + box.y2) / 2, box.y2];
  const sx = bestSnap(xv, lines.xs, threshold), sy = bestSnap(yv, lines.ys, threshold);
  const moved = {x1: box.x1 + sx.delta, y1: box.y1 + sy.delta, x2: box.x2 + sx.delta, y2: box.y2 + sy.delta};
  const guides = [
    ...sx.hits.map(h => ({x1: h.v, x2: h.v, y1: Math.min(moved.y1, h.box?.y1 ?? moved.y1), y2: Math.max(moved.y2, h.box?.y2 ?? moved.y2)})),
    ...sy.hits.map(h => ({y1: h.v, y2: h.v, x1: Math.min(moved.x1, h.box?.x1 ?? moved.x1), x2: Math.max(moved.x2, h.box?.x2 ?? moved.x2)})),
  ];
  return {dx: sx.delta, dy: sy.delta, guides};
}

/**
 * Pure function. Snaps a single point (pen, shape corner, node drag) to lines and to anchor points.
 *
 * Args:
 *     p ({x, y})
 *     lines ({xs, ys})
 *     points ({x, y}[]): anchors that attract the point
 *     threshold (number)
 *
 * Returns:
 *     {x, y, guides, point: {x, y} | null}   point: the anchor it snapped onto, if any
 *
 * Examples:
 *     >>> snapPoint({x: 9, y: 0}, {xs: [], ys: []}, [{x: 10, y: 1}], 3).x
 *     10
 */
export function snapPoint(p, lines, points, threshold) {
  let near = null, nd = threshold;
  for (const q of points) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < nd) { nd = d; near = q; } }
  if (near) return {x: near.x, y: near.y, guides: [], point: near};
  const r = snapBox({x1: p.x, y1: p.y, x2: p.x, y2: p.y}, lines, threshold, {x: [p.x], y: [p.y]});
  return {x: p.x + r.dx, y: p.y + r.dy, guides: r.guides, point: null};
}

/**
 * Pure function. Rounds to a grid step.
 *
 * Examples:
 *     >>> toGrid(13, 10)
 *     10
 */
export const toGrid = (v, step) => Math.round(v / step) * step;

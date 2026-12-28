/**
 * Solid-building helpers for the demo models. Everything returns a triangle soup (Float32Array, 9 floats per triangle, counter-clockwise
 * seen from outside) of a CLOSED manifold: every edge is shared by exactly two triangles, so vertices must coincide exactly across faces.
 * Polygons are arrays of [x, y] points. Caps are triangulated by ear clipping (earcut) with holes bridged to the outline.
 *
 * Because caps are triangulated from the polygon's own vertices and walls are built from the same vertices, there are no T-junctions, as
 * long as no polygon has three collinear consecutive points (assertCleanPolygon enforces that and fails loudly).
 */
import earcut from "earcut";

/** Cross product magnitude (mm2) below which three polygon points count as collinear / two points as equal. */
const DEGENERATE_EPS = 1e-9;
/** Segment intersection tolerance in mm. */
const TOUCH_EPS = 1e-9;
const DEFAULT_REVOLVE_SEGMENTS = 96;

// ---- polygon helpers ----

/**
 * Pure function. Signed area of a polygon (positive for counter-clockwise).
 * @param {number[][]} pts [[x, y], ...]
 * @returns {number} mm2
 * @example polygonArea([[0, 0], [2, 0], [2, 2], [0, 2]]) // 4
 */
export function polygonArea(pts) {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
    sum += x0 * y1 - x1 * y0;
  }
  return sum / 2;
}

/**
 * Pure function. The polygon wound counter-clockwise (reversed copy if it was clockwise).
 * @example polygonArea(ensureCCW([[0, 0], [0, 1], [1, 1], [1, 0]])) // 1
 */
export const ensureCCW = pts => (polygonArea(pts) >= 0 ? pts : [...pts].reverse());

/**
 * Pure function. The polygon wound clockwise (reversed copy if it was counter-clockwise).
 * @example polygonArea(ensureCW([[0, 0], [1, 0], [1, 1], [0, 1]])) // -1
 */
export const ensureCW = pts => (polygonArea(pts) <= 0 ? pts : [...pts].reverse());

/**
 * Pure function. Regular-ish circle polygon, counter-clockwise, first point at `startAngle`.
 * @param {number} cx centre x
 * @param {number} cy centre y
 * @param {number} r radius mm
 * @param {number} segments point count (>= 3)
 * @param {number} [startAngle] radians
 * @returns {number[][]}
 * @example circlePolygon(0, 0, 1, 4) // [[1, 0], [0, 1], [-1, 0], [0, -1]] (up to rounding)
 */
export function circlePolygon(cx, cy, r, segments, startAngle = 0) {
  if (segments < 3) throw new Error("circlePolygon needs at least 3 segments");
  return Array.from({length: segments}, (_, i) => {
    const a = startAngle + 2 * Math.PI * i / segments;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
}

/**
 * Pure function. Axis-aligned rectangle polygon, counter-clockwise from the lower-left corner.
 * @example rectPolygon(0, 0, 2, 1) // [[0, 0], [2, 0], [2, 1], [0, 1]]
 */
export const rectPolygon = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/**
 * Pure function. Rectangle with quarter-circle corners, counter-clockwise.
 * @param {number} x0 left
 * @param {number} y0 bottom
 * @param {number} x1 right
 * @param {number} y1 top
 * @param {number} r corner radius (must be less than half of both sides)
 * @param {number} arcSegments points per corner arc (>= 2)
 * @returns {number[][]}
 * @example roundedRectPolygon(0, 0, 10, 6, 1, 3).length // 12
 */
export function roundedRectPolygon(x0, y0, x1, y1, r, arcSegments) {
  if (!(r > 0) || 2 * r >= Math.min(x1 - x0, y1 - y0)) throw new Error("roundedRectPolygon: radius must be positive and less than half the sides");
  if (arcSegments < 2) throw new Error("roundedRectPolygon: arcSegments must be at least 2");
  const corners = [[x1 - r, y0 + r, -Math.PI / 2], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, Math.PI / 2], [x0 + r, y0 + r, Math.PI]];
  return corners.flatMap(([cx, cy, a0]) => Array.from({length: arcSegments}, (_, i) => {
    const a = a0 + (Math.PI / 2) * i / (arcSegments - 1);
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  }));
}

/**
 * Pure function. Scales a polygon about a centre (sx, sy may differ).
 * @example scalePolygon([[2, 0], [0, 2], [-2, 0]], 0.5, 0.5, 0, 0) // [[1, 0], [0, 1], [-1, 0]]
 */
export const scalePolygon = (pts, sx, sy, cx = 0, cy = 0) => pts.map(([x, y]) => [cx + (x - cx) * sx, cy + (y - cy) * sy]);

/**
 * Pure function. Rotates a polygon counter-clockwise by `angle` radians about (cx, cy).
 * @example rotatePolygon([[1, 0]], Math.PI / 2, 0, 0) // [[0, 1]] (up to rounding)
 */
export const rotatePolygon = (pts, angle, cx = 0, cy = 0) => pts.map(([x, y]) => [
  cx + (x - cx) * Math.cos(angle) - (y - cy) * Math.sin(angle),
  cy + (x - cx) * Math.sin(angle) + (y - cy) * Math.cos(angle),
]);

/**
 * Pure function. Translates a polygon.
 * @example translatePolygon([[0, 0]], 1, 2) // [[1, 2]]
 */
export const translatePolygon = (pts, dx, dy) => pts.map(([x, y]) => [x + dx, y + dy]);

/**
 * Pure function. Ray-casting point-in-polygon test (boundary points give an unspecified answer; callers keep clear of boundaries).
 * @example pointInPolygon([1, 1], [[0, 0], [2, 0], [2, 2], [0, 2]]) // true
 */
export function pointInPolygon([px, py], poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Pure function. Orientation sign of c relative to the directed line a->b (>0 left). */
const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

/**
 * Pure function. True if the closed segments p1p2 and p3p4 share any point (touching counts).
 * @example segmentsIntersect([0, 0], [2, 2], [0, 2], [2, 0]) // true
 */
export function segmentsIntersect(p1, p2, p3, p4) {
  const d1 = orient(p3, p4, p1), d2 = orient(p3, p4, p2), d3 = orient(p1, p2, p3), d4 = orient(p1, p2, p4);
  if (((d1 > TOUCH_EPS && d2 < -TOUCH_EPS) || (d1 < -TOUCH_EPS && d2 > TOUCH_EPS)) && ((d3 > TOUCH_EPS && d4 < -TOUCH_EPS) || (d3 < -TOUCH_EPS && d4 > TOUCH_EPS))) return true;
  const onSegment = (a, b, c) => Math.abs(orient(a, b, c)) <= TOUCH_EPS && Math.min(a[0], b[0]) - TOUCH_EPS <= c[0] && c[0] <= Math.max(a[0], b[0]) + TOUCH_EPS && Math.min(a[1], b[1]) - TOUCH_EPS <= c[1] && c[1] <= Math.max(a[1], b[1]) + TOUCH_EPS;
  return onSegment(p3, p4, p1) || onSegment(p3, p4, p2) || onSegment(p1, p2, p3) || onSegment(p1, p2, p4);
}

/**
 * Pure function. True if the boundaries of two polygons cross or touch.
 * @example boundariesTouch(rectPolygon(0, 0, 2, 2), rectPolygon(1, 1, 3, 3)) // true
 */
export function boundariesTouch(a, b) {
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) if (segmentsIntersect(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length])) return true;
  }
  return false;
}

/**
 * Pure function. True if `inner` lies strictly inside `outer` (no shared boundary points).
 * @example strictlyInside(rectPolygon(1, 1, 2, 2), rectPolygon(0, 0, 4, 4)) // true
 */
export const strictlyInside = (inner, outer) => !boundariesTouch(inner, outer) && pointInPolygon(inner[0], outer);

/**
 * Pure function. True if two polygons share no area and no boundary point.
 * @example polygonsDisjoint(rectPolygon(0, 0, 1, 1), rectPolygon(2, 2, 3, 3)) // true
 */
export const polygonsDisjoint = (a, b) => !boundariesTouch(a, b) && !pointInPolygon(a[0], b) && !pointInPolygon(b[0], a);

/**
 * Pure function. Throws unless the polygon has >= 3 points, no repeated consecutive points and no three consecutive collinear points
 * (collinear points would become T-junctions between walls and caps). Returns the polygon.
 * @param {number[][]} pts
 * @param {string} label for the error message
 * @returns {number[][]} the same polygon
 * @example assertCleanPolygon(rectPolygon(0, 0, 1, 1), "r").length // 4
 */
export function assertCleanPolygon(pts, label) {
  if (pts.length < 3) throw new Error(`${label}: polygon has fewer than 3 points`);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[(i + pts.length - 1) % pts.length], b = pts[i];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < DEGENERATE_EPS) throw new Error(`${label}: repeated point at index ${i}`);
  }
  for (let i = 0; i < pts.length; i++) {
    const a = pts[(i + pts.length - 1) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
    if (Math.abs(orient(a, b, c)) < DEGENERATE_EPS) throw new Error(`${label}: points ${(i + pts.length - 1) % pts.length}, ${i}, ${(i + 1) % pts.length} are collinear`);
  }
  if (Math.abs(polygonArea(pts)) < DEGENERATE_EPS) throw new Error(`${label}: zero area`);
  return pts;
}

// ---- triangle builders ----

/** Command. Appends one triangle (three [x, y, z] points) to `out`. */
function pushTriangle(out, a, b, c) {
  out.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
}

/**
 * Command. Appends the side wall between ring A (at za) and ring B (at zb); both rings have the same point count and wind
 * counter-clockwise for an outer boundary (the wall then faces outward) or clockwise for a hole (the wall then faces into the hole).
 */
function pushBand(out, ringA, za, ringB, zb) {
  if (ringA.length !== ringB.length) throw new Error("band rings must have the same number of points");
  const n = ringA.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a0 = [ringA[i][0], ringA[i][1], za], b0 = [ringA[j][0], ringA[j][1], za];
    const a1 = [ringB[i][0], ringB[i][1], zb], b1 = [ringB[j][0], ringB[j][1], zb];
    pushTriangle(out, a0, b0, b1);
    pushTriangle(out, a0, b1, a1);
  }
}

/**
 * Pure function. Throws unless every boundary edge of the rings (consecutive point indices, rings stored one after another) is an edge of
 * exactly one triangle. Ear clipping silently drops collinear points shared between rings, which would leave a T-junction (an open
 * edge) in the finished solid: this turns that into an immediate error naming the cause.
 * @param {number[]|Uint32Array} idx triangle point indices (3 per triangle)
 * @param {number[]} ringLengths point counts of the outline and then each hole
 * @example assertBoundaryCovered([0, 1, 2], [3]) // passes
 */
export function assertBoundaryCovered(idx, ringLengths) {
  const used = new Map();
  for (let t = 0; t < idx.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = idx[t + e], b = idx[t + (e + 1) % 3];
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      used.set(key, (used.get(key) || 0) + 1);
    }
  }
  let start = 0;
  for (const length of ringLengths) {
    for (let i = 0; i < length; i++) {
      const a = start + i, b = start + (i + 1) % length;
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (used.get(key) !== 1) throw new Error(`cap triangulation lost boundary edge ${a}-${b}: collinear points shared between rings? (move one of the shapes)`);
    }
    start += length;
  }
}

/**
 * Command. Appends a flat face at height z covering `outer` minus `holes`, triangulated by ear clipping, facing up (+Z) or down (-Z).
 */
function pushCap(out, outer, holes, z, faceUp) {
  const pts = [...outer, ...holes.flat()];
  const holeStarts = [];
  let offset = outer.length;
  for (const h of holes) { holeStarts.push(offset); offset += h.length; }
  const idx = earcut(pts.flat(), holeStarts);
  assertBoundaryCovered(idx, [outer.length, ...holes.map(h => h.length)]);
  for (let t = 0; t < idx.length; t += 3) {
    let [a, b, c] = [pts[idx[t]], pts[idx[t + 1]], pts[idx[t + 2]]];
    const up = orient(a, b, c) > 0;
    if (up !== faceUp) [b, c] = [c, b];
    pushTriangle(out, [a[0], a[1], z], [b[0], b[1], z], [c[0], c[1], z]);
  }
}

// ---- public solids ----

/**
 * Pure function. Extrudes a polygon with holes straight up from z0 to z1. This is the general building block: the outline may be any simple
 * polygon, holes any simple polygons inside it. Closed manifold, outward counter-clockwise faces.
 * @param {number[][]} outer outline [[x, y], ...] (any winding)
 * @param {number[][][]} [holes] hole outlines (any winding), each strictly inside `outer` and disjoint from each other
 * @param {number} z0 bottom height
 * @param {number} z1 top height (> z0)
 * @returns {Float32Array} (9n)
 * @example extrudePolygonWithHoles(rectPolygon(0, 0, 10, 10), [circlePolygon(5, 5, 2, 12)], 0, 4).length / 9 // 12*2 (hole wall) + 8 (outer wall) + caps
 */
export function extrudePolygonWithHoles(outer, holes = [], z0, z1) {
  return loftSolid([{z: z0, polygon: outer}, {z: z1, polygon: outer}], holes);
}

/**
 * Pure function. Loft between horizontal sections with the SAME number of polygon points (point k of one section joins point k of the next):
 * straight prisms, tapers, chamfers. Optional vertical through-holes.
 * @param {{z: number, polygon: number[][]}[]} sections at least two, z strictly increasing
 * @param {number[][][]} [holes] vertical through-holes from the first to the last z
 * @returns {Float32Array} (9n)
 * @example loftSolid([{z: 0, polygon: rectPolygon(0, 0, 4, 4)}, {z: 3, polygon: rectPolygon(1, 1, 3, 3)}]) // a truncated pyramid
 */
export function loftSolid(sections, holes = []) {
  if (sections.length < 2) throw new Error("loftSolid needs at least two sections");
  const rings = sections.map((s, k) => ensureCCW(assertCleanPolygon(s.polygon, `section ${k}`)));
  rings.forEach((r, k) => { if (r.length !== rings[0].length) throw new Error(`section ${k} has ${r.length} points, expected ${rings[0].length}`); });
  sections.forEach((s, k) => { if (k > 0 && !(s.z > sections[k - 1].z)) throw new Error("loftSolid: section heights must increase"); });
  const holeRings = holes.map((h, k) => ensureCW(assertCleanPolygon(h, `hole ${k}`)));
  const [zBottom, zTop] = [sections[0].z, sections[sections.length - 1].z];
  const out = [];
  for (let k = 0; k + 1 < rings.length; k++) pushBand(out, rings[k], sections[k].z, rings[k + 1], sections[k + 1].z);
  for (const h of holeRings) pushBand(out, h, zBottom, h, zTop);
  pushCap(out, rings[0], holeRings, zBottom, false);
  pushCap(out, rings[rings.length - 1], holeRings, zTop, true);
  return Float32Array.from(out);
}

/**
 * Pure function. Solid of revolution about the Z axis.
 * Open profile: starts and ends on the axis (r = 0) and goes bottom to top along the outside; the poles are fanned. Closed profile
 * (closedLoop): a loop not touching the axis, wound counter-clockwise in the (r, z) plane (r to the right) — e.g. a torus cross-section.
 * @param {number[][]} profile points [r, z]
 * @param {number} [segments] steps around the axis
 * @param {boolean} [closedLoop]
 * @returns {Float32Array} (9n)
 * @example revolveProfile([[0, 0], [5, 0], [5, 10], [0, 10]], 16).length / 9 // 16 * (1 + 2 + 1) = 64
 */
export function revolveProfile(profile, segments = DEFAULT_REVOLVE_SEGMENTS, closedLoop = false) {
  if (segments < 3) throw new Error("revolveProfile needs at least 3 segments");
  if (!closedLoop) {
    if (profile[0][0] !== 0 || profile[profile.length - 1][0] !== 0) throw new Error("open profile must start and end on the axis (r = 0)");
  } else if (polygonArea(profile) <= 0) throw new Error("closed profile must be counter-clockwise in the (r, z) plane");
  const ring = (r, z, j) => [r * Math.cos(2 * Math.PI * j / segments), r * Math.sin(2 * Math.PI * j / segments), z];
  const out = [];
  const edgeCount = closedLoop ? profile.length : profile.length - 1;
  for (let e = 0; e < edgeCount; e++) {
    const [r0, z0] = profile[e], [r1, z1] = profile[(e + 1) % profile.length];
    for (let j = 0; j < segments; j++) {
      const a = ring(r0, z0, j), b = ring(r0, z0, j + 1), c = ring(r1, z1, j + 1), d = ring(r1, z1, j);
      if (r0 === 0) pushTriangle(out, a, c, d);
      else if (r1 === 0) pushTriangle(out, a, b, c);
      else { pushTriangle(out, a, b, c); pushTriangle(out, a, c, d); }
    }
  }
  return Float32Array.from(out);
}

/**
 * Pure function. Stacked solid from a tree of vertical blocks. A node is `{polygon, top?, height, holes?, children?}`:
 * `polygon` is the footprint at the bottom, `top` (optional, same point count) the footprint at the top (a taper), `height` its thickness, and
 * `children` blocks that continue upward from its top face. A child is either NARROWER (strictly inside the parent's top footprint, becomes
 * a pillar on top of a ledge; siblings must be disjoint) or WIDER (the parent's top footprint is strictly inside the child, it overhangs;
 * then it is the only child and the parent has no holes). Holes (vertical through-holes) are allowed only on the root and on wider
 * children, since elsewhere they would end in a pocket. The result is one closed manifold with no coincident faces.
 * @param {object} node root block
 * @param {number} [z0] height of the root's bottom
 * @returns {Float32Array} (9n)
 * @example stackTree({polygon: rectPolygon(-5, -5, 5, 5), height: 2, children: [{polygon: rectPolygon(-1, -1, 1, 1), height: 3}]}) // a plate with a pillar
 */
export function stackTree(node, z0 = 0) {
  const out = [];
  emitNode(out, node, z0, "root");
  return Float32Array.from(out);
}

/** Command. Emits one node (walls, hole walls, faces) and recurses into its children. `mode`: "root" | "narrow" | "wide". */
function emitNode(out, node, z, mode) {
  if (!(node.height > 0)) throw new Error("stackTree: node height must be positive");
  const bottom = ensureCCW(assertCleanPolygon(node.polygon, "node polygon"));
  const top = node.top ? ensureCCW(assertCleanPolygon(node.top, "node top")) : bottom;
  const holes = (node.holes || []).map(h => ensureCW(assertCleanPolygon(h, "node hole")));
  const kids = node.children || [];
  if (mode === "narrow" && holes.length) throw new Error("stackTree: holes are only allowed on the root and on wider children");
  const zTop = z + node.height;
  pushBand(out, bottom, z, top, zTop);
  for (const h of holes) pushBand(out, h, z, h, zTop);
  if (mode === "root") pushCap(out, bottom, holes, z, false);

  const wide = kids.filter(k => strictlyInside(top, k.polygon));
  const narrow = kids.filter(k => !wide.includes(k));
  if (wide.length) {
    if (kids.length !== 1 || holes.length) throw new Error("stackTree: a wider child must be the only child and its parent must have no holes");
    const kid = kids[0];
    (kid.holes || []).forEach((h, j) => { if (!polygonsDisjoint(h, top)) throw new Error(`stackTree: wider child's hole ${j} overlaps the parent's top`); });
    pushCap(out, ensureCCW(kid.polygon), [...(kid.holes || []).map(ensureCW), top], zTop, false);
    emitNode(out, kid, zTop, "wide");
    return;
  }
  const kidPolys = narrow.map((k, i) => {
    if (!strictlyInside(k.polygon, top)) throw new Error(`stackTree: child ${i} is neither strictly inside nor strictly around its parent`);
    holes.forEach((h, j) => { if (!polygonsDisjoint(k.polygon, h)) throw new Error(`stackTree: child ${i} overlaps hole ${j}`); });
    return ensureCW(k.polygon);
  });
  kidPolys.forEach((a, i) => kidPolys.forEach((b, j) => { if (j > i && !polygonsDisjoint(a, b)) throw new Error(`stackTree: children ${i} and ${j} overlap`); }));
  pushCap(out, top, [...holes, ...kidPolys], zTop, true);
  for (const kid of narrow) emitNode(out, kid, zTop, "narrow");
}

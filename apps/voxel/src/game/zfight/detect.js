/**
 * Z-fighting detector, pure geometry: finds faces of boxes that lie in the same plane, face the same way, overlap in area and are drawn in different colours or materials.
 * Two such faces get the same depth at every pixel of the overlap, so the depth test picks one or the other per pixel and the surface flickers and glitches as the camera moves.
 *
 * Boxes are oriented: `{id, c: [x, y, z] centre, axes: [[ux], [uy], [uz]] unit vectors, half: [hx, hy, hz], look: string, faceLooks?: string[6], lifts?: number[6]}` (faceLooks: a look per face; lifts: how far each face's drawn quad stands off the box, blocks; both in the order +x -x +y -y +z -z) (see `rigBoxes` for the ones of a part list and `aabb`
 * for axis aligned ones). A face is one of the six sides of a box. Two faces fight when
 *   1. their normals point the same way (within MAX_TILT): opposite faces that touch (a hat on a head) are never both seen, a front-face-only material culls the back one;
 *   2. over their overlap polygon the gap between the two planes is under EPS somewhere (the band where it is, if the faces are tilted a little, is what counts);
 *   3. that band is at least MIN_AREA (the overlap of faces that only cross each other at an edge is a thin line, not a patch);
 *   4. they differ in `look` (equal colour and material: the flicker cannot be seen);
 *   5. the band is not buried inside a third box (hidden faces are not drawn at all).
 */

/** Largest plane gap (blocks) that still fights. The depth buffer has 24 bits, the camera near is 0.06 and far 600 (render.js): the smallest depth step at distance d is about d^2 / (0.06 * 2^24), which is 0.004 at 63 blocks, where a gnome is under 15 pixels tall. */
export const EPS = 0.004;
/** Smallest fighting patch (block^2): one texel of a 16 texel per block texture. A smaller patch is a speck, not a visible glitch. */
export const MIN_AREA = 1 / 256;
/** Largest sine of the angle between two normals for the faces to count as parallel: at 0.05 (about 3 degrees) a 0.4 block face leaves its own gap by 0.02, and the band inside EPS is 0.16 blocks wide. */
export const MAX_SIN_TILT = 0.05;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const addScaled = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];

/**
 * Pure function. The six faces of an oriented box: normal, centre, two edge axes with half lengths, and the four corners.
 *
 * @param {{id: string, c: number[], axes: number[][], half: number[]}} box
 * @returns {{box: object, axis: number, sign: number, n: number[], c: number[], u: number[], v: number[], hu: number, hv: number}[]}
 * @example boxFaces(aabb("a", [0, 0, 0], [2, 2, 2], "x")).length // 6
 * @example boxFaces(aabb("a", [0, 0, 0], [2, 4, 6], "x"))[2].c // [0, 2, 0]
 */
export function boxFaces(box) {
  const faces = [];
  for (let axis = 0; axis < 3; axis++) for (const sign of [1, -1]) {
    const [i, j] = [0, 1, 2].filter(k => k !== axis);
    const n = box.axes[axis].map(v => v * sign);
    faces.push({box, axis, sign, n, c: addScaled(box.c, n, box.half[axis] + (box.lifts?.[axis * 2 + (sign > 0 ? 0 : 1)] ?? 0)), u: box.axes[i], v: box.axes[j], hu: box.half[i], hv: box.half[j]});
  }
  return faces;
}

/**
 * Pure function. An axis aligned box from its centre and size.
 *
 * @param {string} id @param {number[]} c - centre @param {number[]} size - [w, h, d] @param {string} look
 * @returns {object} oriented box
 * @example aabb("a", [0, 1, 0], [2, 2, 2], "red").half // [1, 1, 1]
 */
export const aabb = (id, c, size, look, extra = {}) => ({id, c, axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], half: size.map(s => s / 2), look, ...extra});

/** Pure function. What a face is drawn with: the box's `faceLooks` entry for it (order +x -x +y -y +z -z), else the box's `look`. */
const lookOf = f => f.box.faceLooks?.[f.axis * 2 + (f.sign > 0 ? 0 : 1)] ?? f.box.look;

/**
 * Pure function. Is a point strictly inside an oriented box?
 * @example insideBox(aabb("a", [0, 0, 0], [2, 2, 2], "x"), [0.5, 0.5, 0.5]) // true
 * @example insideBox(aabb("a", [0, 0, 0], [2, 2, 2], "x"), [1, 0, 0]) // false
 */
export const insideBox = (box, p) => { const d = sub(p, box.c); return box.axes.every((ax, i) => Math.abs(dot(d, ax)) < box.half[i]); };

/** Pure function. Clips a convex polygon of [x, y, value] vertices to value >= lo (keep = +1) or value <= hi (keep = -1), the value interpolated along edges. */
function clipValue(poly, bound, keep) {
  const out = [], inside = p => keep * (p[2] - bound) >= 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if (inside(a)) out.push(a);
    if (inside(a) !== inside(b)) { const t = (bound - a[2]) / (b[2] - a[2]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, bound]); }
  }
  return out;
}

/** Pure function. Clips a convex polygon of [x, y, value] to the half plane keep * (x * nx + y * ny - off) >= 0, interpolating the value. */
function clipLine(poly, nx, ny, off) {
  const f = p => p[0] * nx + p[1] * ny - off, out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); }
  }
  return out;
}

/** Pure function. Area of a polygon of [x, y, ...] vertices (shoelace). @example polyArea([[0, 0], [2, 0], [2, 3], [0, 3]]) // 6 */
export function polyArea(poly) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; s += a[0] * b[1] - b[0] * a[1]; }
  return Math.abs(s) / 2;
}

/**
 * Pure function. The part of face B's rectangle that lies over face A's rectangle and within `eps` of A's plane, as a polygon in A's plane coordinates; empty when there is none.
 *
 * @param {object} A - a face (boxFaces) @param {object} B - a face the same way as A @param {number} eps
 * @returns {{poly: number[][], point: number[]}|null} poly: [u, v, gap] vertices (gap = B's plane above A's, along A's normal); point: the centre of the band in 3D
 */
function fightBand(A, B, eps) {
  // B's corners in A's plane coordinates (u, v) with the gap along A's normal
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([su, sv]) => {
    const p = addScaled(addScaled(B.c, B.u, su * B.hu), B.v, sv * B.hv), d = sub(p, A.c);
    return [dot(d, A.u), dot(d, A.v), dot(d, A.n)];
  });
  let poly = corners;
  poly = clipLine(poly, 1, 0, -A.hu); poly = clipLine(poly, -1, 0, -A.hu); // |u| <= hu
  poly = clipLine(poly, 0, 1, -A.hv); poly = clipLine(poly, 0, -1, -A.hv); // |v| <= hv
  if (poly.length < 3) return null;
  poly = clipValue(clipValue(poly, -eps, 1), eps, -1);
  if (poly.length < 3) return null;
  const cu = poly.reduce((s, p) => s + p[0], 0) / poly.length, cv = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  return {poly, point: addScaled(addScaled(A.c, A.u, cu), A.v, cv)};
}

/**
 * Pure function. Every pair of faces that z-fight in a set of boxes (see the file comment for the rules).
 *
 * @param {object[]} boxes - oriented boxes; a box may carry `group` (a label for reports) and `skip` (never reported: a hidden or invisible part)
 * @param {{eps?: number, minArea?: number, maxSin?: number, skipPair?: (a: object, b: object) => boolean, seeThrough?: (a: object, b: object) => boolean}} [o] - skipPair: pairs to leave out; seeThrough: pairs reported even when something else covers them (a fix wants this for parts that move together, since the cover can move away)
 * @returns {{a: string, b: string, ia: number, ib: number, faceA: string, faceB: string, axisB: number, signB: number, area: number, gap: number}[]} a and b are box ids, ia and ib their index in `boxes` (a before b); faces are "+x", "-y"...; gap = mean height of B over A along A's normal
 * @example coplanarFaces([aabb("body", [0, 0, 0], [2, 2, 2], "red"), aabb("belt", [0, 0, 0], [2, 0.5, 2], "brown")]).map(r => r.faceA + r.faceB) // ["+x+x", "-x-x", "+z+z", "-z-z"]
 * @example coplanarFaces([aabb("body", [0, 0, 0], [2, 2, 2], "red"), aabb("belt", [0, 0, 0], [2.02, 0.5, 2.02], "brown")]).length // 0
 * @example coplanarFaces([aabb("a", [0, 0, 0], [2, 2, 2], "red"), aabb("b", [0, 0, 0], [2, 0.5, 2], "red")]).length // 0
 */
export function coplanarFaces(boxes, {eps = EPS, minArea = MIN_AREA, maxSin = MAX_SIN_TILT, skipPair = null, seeThrough = null} = {}) {
  const live = boxes.filter(b => !b.skip), faceCache = [], found = [], cosMin = Math.sqrt(1 - maxSin * maxSin);
  const faces = i => faceCache[i] ??= boxFaces(live[i]);
  const reach = live.map(b => [0, 1, 2].map(k => b.axes.reduce((s, ax, i) => s + Math.abs(ax[k]) * b.half[i], 0))); // half extent of the world axis aligned bounds
  const name = f => `${f.sign > 0 ? "+" : "-"}${"xyz"[f.axis]}`;
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    if (skipPair?.(live[i], live[j])) continue;
    const ci = live[i].c, cj = live[j].c, ri = reach[i], rj = reach[j];
    if (Math.abs(ci[0] - cj[0]) > ri[0] + rj[0] + eps || Math.abs(ci[1] - cj[1]) > ri[1] + rj[1] + eps || Math.abs(ci[2] - cj[2]) > ri[2] + rj[2] + eps) continue; // bounds apart: they cannot touch
    for (const A of faces(i)) for (const B of faces(j)) {
      if (dot(A.n, B.n) < cosMin || lookOf(A) === lookOf(B)) continue;
      const band = fightBand(A, B, eps);
      if (!band) continue;
      const area = polyArea(band.poly);
      if (area < minArea) continue;
      const above = addScaled(band.point, A.n, 3 * eps);
      if (!seeThrough?.(live[i], live[j]) && live.some((C, k) => k !== i && k !== j && insideBox(C, above))) continue;
      const gap = band.poly.reduce((s, p) => s + p[2], 0) / band.poly.length;
      found.push({a: live[i].id, b: live[j].id, ia: boxes.indexOf(live[i]), ib: boxes.indexOf(live[j]), faceA: name(A), faceB: name(B), axisB: B.axis, signB: B.sign, area, gap});
    }
  }
  return found;
}

/**
 * Independent cross-section of a triangle soup, for checking the engine against the geometry (not against itself):
 * the section at height z is the set of segments where the plane cuts the triangles; points are tested with the even-odd rule.
 */

/**
 * Pure function. Segments where the plane z = `z` cuts the mesh. Triangles touching the plane only at a vertex or lying in it are skipped, so
 * pick z away from vertex heights (the middle of a layer).
 * @param {Float32Array} tri (9n)
 * @param {number} z plane height, mm
 * @returns {Float64Array} 4 numbers per segment: x0 y0 x1 y1
 * @example crossSectionSegments(cube10, 5).length // 4 sides, 2 triangles each: 32
 */
export function crossSectionSegments(tri, z) {
  const out = [];
  for (let t = 0; t < tri.length; t += 9) {
    const hits = [];
    for (let e = 0; e < 3; e++) {
      const a = t + e * 3, b = t + ((e + 1) % 3) * 3;
      const za = tri[a + 2] - z, zb = tri[b + 2] - z;
      if ((za < 0) === (zb < 0) || za === 0 || zb === 0) continue; // edge not crossing the plane strictly
      const u = za / (za - zb);
      hits.push(tri[a] + u * (tri[b] - tri[a]), tri[a + 1] + u * (tri[b + 1] - tri[a + 1]));
    }
    if (hits.length === 4) out.push(...hits);
  }
  return Float64Array.from(out);
}

/**
 * Pure function. Even-odd point-in-section test.
 * @param {number} x
 * @param {number} y
 * @param {Float64Array} segs from crossSectionSegments
 * @returns {boolean}
 * @example pointInSection(5, 5, crossSectionSegments(cube10, 5)) // true
 */
export function pointInSection(x, y, segs) {
  let inside = false;
  for (let i = 0; i < segs.length; i += 4) {
    const [x0, y0, x1, y1] = [segs[i], segs[i + 1], segs[i + 2], segs[i + 3]];
    if ((y0 > y) !== (y1 > y) && x < x0 + (y - y0) * (x1 - x0) / (y1 - y0)) inside = !inside;
  }
  return inside;
}

/**
 * Pure function. Distance from a point to the nearest segment.
 * @param {number} x
 * @param {number} y
 * @param {ArrayLike<number>} segs 4 numbers per segment (x0 y0 x1 y1)
 * @returns {number} mm (Infinity if there are no segments)
 * @example distanceToSegments(5, 5, new Float64Array([0, 0, 10, 0])) // 5
 */
export function distanceToSegments(x, y, segs) {
  let best = Infinity;
  for (let i = 0; i < segs.length; i += 4) {
    const [x0, y0] = [segs[i], segs[i + 1]];
    const dx = segs[i + 2] - x0, dy = segs[i + 3] - y0;
    const len2 = dx * dx + dy * dy;
    const u = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / len2));
    best = Math.min(best, Math.hypot(x - (x0 + u * dx), y - (y0 + u * dy)));
  }
  return best;
}

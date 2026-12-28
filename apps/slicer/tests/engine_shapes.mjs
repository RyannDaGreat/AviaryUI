/**
 * Test shapes for the engine tests: closed, outward-facing (counter-clockwise) triangle soups built here so that
 * the engine tests do not depend on the demo models. Not a test file itself (run.mjs only runs *.test.mjs).
 */

/** Pure function. Appends a triangle (9 floats) to `out`. */
const tri = (out, a, b, c) => out.push(...a, ...b, ...c);

/**
 * Pure function. Closed box.
 * @returns {Float32Array} 12 triangles
 * @example boxMesh(0, 0, 0, 10, 10, 10).length // 108
 */
export function boxMesh(x0, y0, z0, x1, y1, z1) {
  const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const out = [];
  const quad = (a, b, c, d) => { tri(out, v[a], v[b], v[c]); tri(out, v[a], v[c], v[d]); };
  quad(0, 3, 2, 1); quad(4, 5, 6, 7); quad(0, 1, 5, 4); quad(1, 2, 6, 5); quad(2, 3, 7, 6); quad(3, 0, 4, 7);
  return Float32Array.from(out);
}

/**
 * Pure function. Closed vertical tube (or solid cylinder when rInner is 0).
 * @returns {Float32Array}
 */
export function tubeMesh(cx, cy, rOuter, rInner, z0, z1, segments = 64) {
  const out = [];
  const ring = (r, z, i) => [cx + r * Math.cos(2 * Math.PI * i / segments), cy + r * Math.sin(2 * Math.PI * i / segments), z];
  for (let i = 0; i < segments; i++) {
    const j = i + 1;
    // outer wall (outward normals)
    tri(out, ring(rOuter, z0, i), ring(rOuter, z0, j), ring(rOuter, z1, j));
    tri(out, ring(rOuter, z0, i), ring(rOuter, z1, j), ring(rOuter, z1, i));
    if (rInner > 0) {
      tri(out, ring(rInner, z0, j), ring(rInner, z0, i), ring(rInner, z1, i)); // inner wall faces the axis
      tri(out, ring(rInner, z0, j), ring(rInner, z1, i), ring(rInner, z1, j));
      tri(out, ring(rInner, z1, i), ring(rOuter, z1, i), ring(rOuter, z1, j)); // top annulus
      tri(out, ring(rInner, z1, i), ring(rOuter, z1, j), ring(rInner, z1, j));
      tri(out, ring(rInner, z0, i), ring(rInner, z0, j), ring(rOuter, z0, j)); // bottom annulus
      tri(out, ring(rInner, z0, i), ring(rOuter, z0, j), ring(rOuter, z0, i));
    } else {
      tri(out, [cx, cy, z1], ring(rOuter, z1, i), ring(rOuter, z1, j));
      tri(out, [cx, cy, z0], ring(rOuter, z0, j), ring(rOuter, z0, i));
    }
  }
  return Float32Array.from(out);
}

/** Pure function. Concatenates triangle soups that touch face to face but do not overlap. */
export function joinMeshes(...meshes) {
  const out = new Float32Array(meshes.reduce((n, m) => n + m.length, 0));
  let o = 0;
  for (const m of meshes) { out.set(m, o); o += m.length; }
  return out;
}

/**
 * Pure function. Right wedge: a box whose top slopes from height h0 at x0 to h1 at x1 (a ramp).
 * @returns {Float32Array}
 */
export function rampMesh(x0, y0, x1, y1, h0, h1) {
  const v = [[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0], [x0, y0, h0], [x1, y0, h1], [x1, y1, h1], [x0, y1, h0]];
  const out = [];
  const quad = (a, b, c, d) => { tri(out, v[a], v[b], v[c]); tri(out, v[a], v[c], v[d]); };
  quad(0, 3, 2, 1); quad(4, 5, 6, 7); quad(0, 1, 5, 4); quad(1, 2, 6, 5); quad(2, 3, 7, 6); quad(3, 0, 4, 7);
  return Float32Array.from(out);
}

/**
 * Pure function. Overhanging "T": a post with a wide arm on top (needs support under the arm).
 * @returns {Float32Array}
 */
export function tShapeMesh(cx, cy, postSize, postHeight, armWidth, armHeight) {
  const p = postSize / 2, a = armWidth / 2;
  return joinMeshes(boxMesh(cx - p, cy - p, 0, cx + p, cy + p, postHeight), boxMesh(cx - a, cy - p, postHeight, cx + a, cy + p, postHeight + armHeight));
}

/** Pure function. Volume of a closed triangle soup (mm3), by the divergence theorem. */
export function meshVolume(tris) {
  let v = 0;
  for (let i = 0; i < tris.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = tris.subarray(i, i + 9);
    v += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  return v;
}

/**
 * Pure function. UV sphere resting on z = 0, outward-facing. 2 * rings * sectors - 2 * sectors triangles.
 * @returns {Float32Array}
 * @example sphereMesh(0, 0, 10, 20, 20).length / 9 // 760
 */
export function sphereMesh(cx, cy, r, rings, sectors) {
  const p = (i, j) => {
    const th = Math.PI * i / rings, ph = 2 * Math.PI * j / sectors;
    return [cx + r * Math.sin(th) * Math.cos(ph), cy + r * Math.sin(th) * Math.sin(ph), r - r * Math.cos(th)];
  };
  const out = [];
  for (let i = 0; i < rings; i++) for (let j = 0; j < sectors; j++) {
    const a = p(i, j), b = p(i + 1, j), c = p(i + 1, j + 1), d = p(i, j + 1);
    if (i > 0) tri(out, a, d, b);
    if (i < rings - 1) tri(out, b, d, c);
  }
  return Float32Array.from(out);
}

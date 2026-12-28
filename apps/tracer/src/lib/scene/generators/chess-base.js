/**
 * Chess base: the turned foot every Staunton-style piece stands on, plus the shared lathe tools the chess-* and
 * watch-* generators use to turn a profile, carve it (crenellations, mitre slits, crown points, knurling) and finish it
 * with crisp-edged normals.
 *
 * Pieces are designed in millimetres (a real king is ~95 mm tall) and scaled to metres at the end, because
 * toCreasedNormals quantizes positions to 0.01 units: in metres that would weld every vertex within a centimetre.
 * Every finished piece is a closed mesh, so glass refracts through it as a solid.
 */
import * as THREE from "three";
import {mergeGeometries, toCreasedNormals} from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const MM = 0.001;                                 // design unit -> metres
const CREASE_ANGLE = THREE.MathUtils.degToRad(35);       // faces meeting at more than this are a hard edge; curved profiles turn far less per sample
const SAMPLES_PER_MM = 1.0;                              // profile samples along curves: a 10 mm head gets ~30 samples, smooth in close-ups
const MIN_AREA = 1e-12;                                  // mm²: triangles smaller than this are the degenerate ones at the axis

/**
 * Pure function. Points on a circular arc in the (r, y) profile plane.
 *
 * Args:
 *   cx, cy (number): centre (mm)
 *   radius (number): mm
 *   from, to (number): start and end angle in degrees (0 = +r, 90 = +y)
 *   steps (number): segments
 *
 * Returns:
 *   [[r, y], ...] (steps + 1 points)
 *
 * Examples:
 *   >>> // arc(0, 10, 5, -90, 90, 2) -> [[0, 5], [5, 10], [0, 15]] (up to rounding)
 */
export function arc(cx, cy, radius, from, to, steps) {
  return Array.from({length: steps + 1}, (_, i) => {
    const angle = THREE.MathUtils.degToRad(from + (to - from) * i / steps);
    return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
  });
}

/**
 * Pure function. Samples a profile made of smooth groups into one polyline. Each group is a list of control points
 * joined by a Catmull-Rom spline (two points = a straight line, sampled only at its ends); consecutive groups share
 * their joining point, which becomes a sharp corner.
 *
 * Args:
 *   groups ([[[r, y], ...], ...]): control points in mm, bottom (on the axis) to top (on the axis)
 *   samplesPerMm (number): sampling density along curves
 *
 * Returns:
 *   [[r, y], ...]
 *
 * Examples:
 *   >>> // sampleProfile([[[0, 0], [5, 0]], [[5, 0], [5, 3]]], 1) -> [[0, 0], [5, 0], [5, 3]]
 */
export function sampleProfile(groups, samplesPerMm = SAMPLES_PER_MM) {
  const out = [];
  for (const group of groups) {
    const points = group.map(([r, y]) => new THREE.Vector2(r, y));
    const curve = new THREE.SplineCurve(points);
    const steps = points.length === 2 ? 1 : Math.max(2, Math.ceil(curve.getLength() * samplesPerMm));
    const sampled = points.length === 2 ? points : curve.getSpacedPoints(steps);
    for (const point of sampled) {
      const last = out[out.length - 1];
      if (last && Math.hypot(last[0] - point.x, last[1] - point.y) < 1e-9) continue;  // the shared joining point
      out.push([Math.max(0, point.x), point.y]);  // a spline may overshoot the axis by a hair
    }
  }
  return out;
}

/**
 * Pure function. Turns a profile around the Y axis into a closed, indexed mesh (seam welded, axis triangles dropped).
 * An optional deform moves each vertex afterwards (carving notches or points keeps the mesh closed).
 *
 * Args:
 *   profile ([[r, y], ...]): from a point on the axis at the bottom to one on the axis at the top
 *   segments (number): steps around
 *   deform ((p: THREE.Vector3, angle: number) => void | null): mutates p; angle in radians around Y from +Z
 *
 * Returns:
 *   THREE.BufferGeometry: indexed, position + uv (u around, v up the profile), outward winding, no normals yet
 *
 * Examples:
 *   >>> // revolve([[0, 0], [5, 0], [5, 10], [0, 10]], 32) -> a closed 10 mm cylinder, 128 triangles
 */
export function revolve(profile, segments, deform = null) {
  const rings = profile.length, positions = new Float32Array(rings * segments * 3), uvs = new Float32Array(rings * segments * 2);
  const lengths = [0];
  for (let i = 1; i < rings; i++) lengths.push(lengths[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
  const point = new THREE.Vector3();
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segments; j++) {
      const angle = 2 * Math.PI * j / segments, [r, y] = profile[i], k = i * segments + j;
      point.set(r * Math.sin(angle), y, r * Math.cos(angle));
      if (deform) deform(point, angle);
      point.toArray(positions, k * 3);
      uvs[k * 2] = j / segments; uvs[k * 2 + 1] = lengths[i] / lengths[rings - 1];
    }
  }
  const index = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const pushIfReal = (i0, i1, i2) => {
    a.fromArray(positions, i0 * 3); b.fromArray(positions, i1 * 3); c.fromArray(positions, i2 * 3);
    if (b.sub(a).cross(c.sub(a)).lengthSq() > MIN_AREA) index.push(i0, i1, i2);
  };
  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < segments; j++) {
      const p00 = i * segments + j, p01 = i * segments + (j + 1) % segments, p10 = p00 + segments, p11 = p01 + segments;
      pushIfReal(p00, p01, p10);
      pushIfReal(p01, p11, p10);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  return geometry;
}

/**
 * Pure function. An extruded, beveled 2D shape, centred on z = 0 (the bevel included), as a closed mesh.
 *
 * Args:
 *   shape (THREE.Shape): outline in the XY plane, mm
 *   depth (number): thickness in mm, bevel included
 *   bevel (number): bevel size in mm (how far the rounding reaches across the face)
 *   options ({curveSegments: samples per curve of the outline, thickness: how far the rounding reaches along z
 *             (default: bevel), segments: bevel steps, keepOutline: if true the widest point of the bevel is the
 *             outline itself and the flat faces shrink inside it; if false the bevel grows the outline by `bevel`})
 *
 * Returns:
 *   THREE.BufferGeometry: non-indexed, position + normal + uv
 *
 * Examples:
 *   >>> // extrudeShape(squareShape10mm, 4, 0.5).boundingBox z range -> [-2, 2]
 *   >>> // extrudeShape(squareShape10mm, 8, 1.5, {thickness: 3, keepOutline: true}) -> a 10 mm pillow, 8 mm thick
 */
export function extrudeShape(shape, depth, bevel, {curveSegments = 24, thickness = bevel, segments = 4, keepOutline = false} = {}) {
  const core = depth - 2 * thickness;
  const geometry = new THREE.ExtrudeGeometry(shape, {depth: core, bevelEnabled: bevel > 0, bevelThickness: thickness, bevelSize: bevel, bevelOffset: keepOutline ? -bevel : 0, bevelSegments: segments, curveSegments});
  geometry.translate(0, 0, -core / 2);
  return geometry;
}

/**
 * Pure function. Merges parts built in mm into one mesh with crisp normals at hard edges and smooth ones elsewhere.
 * Must run in mm: toCreasedNormals welds positions to 0.01 units, which would be a centimetre in metres.
 *
 * Args:
 *   parts (THREE.BufferGeometry[]): each with position and uv, in mm
 *   creaseAngle (number): radians; faces meeting at more than this keep separate normals
 *
 * Returns:
 *   THREE.BufferGeometry: non-indexed, position + normal + uv, still in mm
 *
 * Examples:
 *   >>> // creaseMerge([revolve(profile, 64), extrudeShape(shape, 4, 0.5)]).attributes.normal -> present
 */
export function creaseMerge(parts, creaseAngle = CREASE_ANGLE) {
  const creased = parts.map(part => {
    const plain = new THREE.BufferGeometry();
    plain.setAttribute("position", part.attributes.position);
    plain.setAttribute("uv", part.attributes.uv);
    if (part.index) plain.setIndex(part.index);
    return toCreasedNormals(plain, creaseAngle);
  });
  const merged = mergeGeometries(creased);
  if (!merged) throw new Error("creaseMerge: parts have different attributes");
  return merged;
}

/**
 * Pure function. Merges mm parts into one piece (creaseMerge), scaled to metres so the piece is exactly `height` tall
 * (its bottom stays at y = 0).
 *
 * Args:
 *   parts (THREE.BufferGeometry[]): each with position and uv, in mm
 *   height (number): final height in metres
 *
 * Returns:
 *   THREE.BufferGeometry: non-indexed, position + normal + uv, metres
 *
 * Examples:
 *   >>> // finishPiece([revolve(profile44mmTall, 64)], 0.05).boundingBox.max.y -> 0.05
 */
export function finishPiece(parts, height) {
  const merged = creaseMerge(parts);
  merged.computeBoundingBox();
  const scale = height / merged.boundingBox.max.y;
  merged.scale(scale, scale, scale);
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Pure function. The turned foot of a piece: a felt-pad bottom, a fat torus, a cove and a smaller bead.
 *
 * Args:
 *   radius (number): foot radius in mm
 *
 * Returns:
 *   {groups: profile groups from the axis up to the top of the foot, top: [r, y] where the stem starts}
 *
 * Examples:
 *   >>> // footGroups(15).top -> [9.8, 8.8]
 */
export function footGroups(radius) {
  const R = radius;
  const top = [R - 5.2, 8.8];
  return {
    top,
    groups: [
      [[0, 0], [R - 0.6, 0]],
      [[R - 0.6, 0], [R, 0.6]],                                              // chamfer at the floor
      [[R, 0.6], [R, 1.2]],
      [[R, 1.2], [R + 0.35, 2.5], [R - 0.2, 3.8], [R - 1.4, 4.4]],          // fat torus
      [[R - 1.4, 4.4], [R - 3.3, 4.9], [R - 4.1, 6.1]],                     // cove
      [[R - 4.1, 6.1], [R - 3.5, 7.0], [R - 3.9, 8.1], top],                // small bead
    ],
  };
}

/**
 * Pure function. A turned collar: a flat underside, a rounded rim and a flat top stepping in to the neck.
 *
 * Args:
 *   start ([r, y]): where the stem ends (the collar's underside starts here), mm
 *   radius (number): outer radius of the collar, mm
 *   height (number): thickness of the collar, mm
 *   neck (number): radius the top steps in to, mm
 *
 * Returns:
 *   {groups, top: [r, y]}
 *
 * Examples:
 *   >>> // collarGroups([6, 40], 10, 2.4, 5).top -> [5, 43.36]
 */
export function collarGroups(start, radius, height, neck) {
  const [r0, y0] = start, under = height * 0.2, over = height * 0.2;
  const y1 = y0 + under, y2 = y1 + height, top = [neck, y2 + over];
  return {
    top,
    groups: [
      [start, [radius, y1]],
      [[radius, y1], [radius + height * 0.22, (y1 + y2) / 2], [radius, y2]],
      [[radius, y2], top],
    ],
  };
}

/**
 * Pure function. Chains profile pieces that each return {groups, top} or are plain groups lists.
 *
 * Examples:
 *   >>> // joinGroups(footGroups(14), [[[8.8, 8.8], [0, 8.8]]]).length -> 7
 */
export function joinGroups(...parts) {
  return parts.flatMap(part => Array.isArray(part) ? part : part.groups);
}

/**
 * Pure function. A smooth 0 -> 1 ramp.
 *
 * Examples:
 *   >>> // smoothstep(0, 2, 1) -> 0.5
 */
export function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

const FOOT_RADIUS = 16;  // mm: a generic foot, the size of a rook's

export default {
  name: "chess-base",
  label: "Chess base",
  hidden: true,  // a building block of the pieces, not useful on its own
  params: {radius: FOOT_RADIUS * MM, segments: 96},
  /**
   * Pure function. A lone turned foot, capped flat.
   *
   * Args:
   *   params ({radius (m), segments})
   *
   * Returns:
   *   THREE.BufferGeometry
   *
   * Examples:
   *   >>> // build({radius: 0.016, segments: 96}) -> a 9 mm tall closed foot
   */
  build({radius, segments}) {
    const foot = footGroups(FOOT_RADIUS);
    const profile = sampleProfile(joinGroups(foot, [[foot.top, [0, foot.top[1]]]]));
    return finishPiece([revolve(profile, segments)], foot.top[1] * radius / FOOT_RADIUS);
  },
};

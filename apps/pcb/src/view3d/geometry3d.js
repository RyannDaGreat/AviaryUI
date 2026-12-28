/**
 * Board geometry for the 3D view: top and bottom faces with real holes, outline and hole walls, and the stack of layers.
 * World frame: x = board x, z = board y (so the board reads the same from above), y = up. The board centre is the origin.
 * Board polygons are [[x, y], ...] in mm, y down the screen (see core/geom.js).
 */
import * as THREE from "three";
import {bbox, pointInPolygon, polygonArea} from "../core/geom.js";

const MIN_HOLE_SIDES = 12;  // a smaller polygon looks like a diamond, not a hole
const HOLE_SIDES_PER_MM = 40;  // sides per mm of radius: a 0.3 mm via gets 12, a 3.2 mm mounting hole gets 64
const MAX_HOLE_SIDES = 96;  // a larger polygon adds triangles nobody can see

/**
 * Pure function. A circle as a polygon.
 * @param {number} cx
 * @param {number} cy
 * @param {number} r
 * @param {number} [sides]
 * @returns {number[][]} [[x, y], ...] counter-clockwise on a y-up plot
 * @example circlePolygon(0, 0, 1, 4) // [[1, 0], [0, 1], [-1, 0], [0, -1]] (up to rounding)
 */
export function circlePolygon(cx, cy, r, sides = Math.min(MAX_HOLE_SIDES, Math.max(MIN_HOLE_SIDES, Math.ceil(r * HOLE_SIDES_PER_MM)))) {
  return Array.from({length: sides}, (_, i) => [cx + r * Math.cos((2 * Math.PI * i) / sides), cy + r * Math.sin((2 * Math.PI * i) / sides)]);
}

/**
 * Pure function. The outline of a drilled hole: a circle, or a stadium for a slot (hole from drillList: {x, y, d, slot?: {x2, y2}}).
 * @example holePolygon({x: 5, y: 5, d: 1}).length // 20
 * @example holePolygon({x: 0, y: 0, d: 1, slot: {x2: 2, y2: 0}}).every(([x]) => x >= -0.5 && x <= 2.5) // true
 */
export function holePolygon(hole) {
  const r = hole.d / 2;
  if (!hole.slot) return circlePolygon(hole.x, hole.y, r);
  const {x2, y2} = hole.slot, angle = Math.atan2(y2 - hole.y, x2 - hole.x), sides = Math.max(MIN_HOLE_SIDES, Math.ceil(r * HOLE_SIDES_PER_MM)), out = [];
  for (let i = 0; i <= sides / 2; i++) { const t = angle - Math.PI / 2 + (Math.PI * i) / (sides / 2); out.push([x2 + r * Math.cos(t), y2 + r * Math.sin(t)]); }
  for (let i = 0; i <= sides / 2; i++) { const t = angle + Math.PI / 2 + (Math.PI * i) / (sides / 2); out.push([hole.x + r * Math.cos(t), hole.y + r * Math.sin(t)]); }
  return out;
}

/**
 * Pure function. The board's centre and size, the frame every 3D object is built in.
 * @param {number[][]} outline
 * @returns {{cx: number, cy: number, w: number, h: number, x1: number, y1: number}} cx, cy: board point that becomes the world origin; w, h: size; x1, y1: top-left corner
 * @example boardFrame([[0, 0], [50, 0], [50, 40], [0, 40]]) // {cx: 25, cy: 20, w: 50, h: 40, x1: 0, y1: 0}
 */
export function boardFrame(outline) {
  const b = bbox(outline);
  return {cx: (b.x1 + b.x2) / 2, cy: (b.y1 + b.y2) / 2, w: b.x2 - b.x1, h: b.y2 - b.y1, x1: b.x1, y1: b.y1};
}

/**
 * Pure function. Board point to world position at height y.
 * @example toWorld([30, 25], {cx: 25, cy: 20}, 0.8) // [5, 0.8, 5]
 */
export const toWorld = ([x, y], frame, height = 0) => [x - frame.cx, height, y - frame.cy];

/**
 * Pure function. Keep only the holes whose centre lies inside the outline and whose outline does not cross another hole's centre.
 * A hole outside the board would make the triangulation produce garbage; a hole sharing a spot with another (two pads on one drill) is drawn once.
 * @example keepHoles([{x: 5, y: 5, d: 1}, {x: 99, y: 5, d: 1}, {x: 5, y: 5, d: 1}], [[0, 0], [10, 0], [10, 10], [0, 10]]).length // 1
 */
export function keepHoles(holes, outline) {
  const kept = [];
  for (const hole of holes) {
    if (!pointInPolygon([hole.x, hole.y], outline)) continue;
    if (kept.some(k => Math.hypot(k.x - hole.x, k.y - hole.y) < 1e-6 && Math.abs(k.d - hole.d) < 1e-6 && !!k.slot === !!hole.slot)) continue;
    kept.push(hole);
  }
  return kept;
}

/**
 * Pure function. Triangles of a face (outline with holes) at one height, facing up or down, with UVs that span the board's bounding box.
 * u runs left to right with board x, v runs bottom to top (v = 1 is board y1), so a canvas texture of the board box maps without flipping.
 *
 * @param {number[][]} outline
 * @param {number[][][]} holes polygons
 * @param {{cx: number, cy: number, w: number, h: number, x1: number, y1: number}} frame from boardFrame
 * @param {number} height world y of the face
 * @param {boolean} up whether the face points up (+y) or down
 * @returns {{positions: Float32Array, normals: Float32Array, uvs: Float32Array, index: number[]}}
 * @example faceArrays([[0, 0], [2, 0], [2, 2], [0, 2]], [], boardFrame([[0, 0], [2, 2]]), 0.8, true).index.length // 6
 */
export function faceArrays(outline, holes, frame, height, up) {
  const rings = [outline, ...holes], flat = rings.flat();
  const contour = outline.map(([x, y]) => new THREE.Vector2(x, y)), holeRings = holes.map(h => h.map(([x, y]) => new THREE.Vector2(x, y)));
  const faces = THREE.ShapeUtils.triangulateShape(contour, holeRings);
  const positions = new Float32Array(flat.length * 3), normals = new Float32Array(flat.length * 3), uvs = new Float32Array(flat.length * 2);
  flat.forEach(([x, y], i) => {
    positions.set(toWorld([x, y], frame, height), i * 3);
    normals.set([0, up ? 1 : -1, 0], i * 3);
    uvs.set([(x - frame.x1) / frame.w, 1 - (y - frame.y1) / frame.h], i * 2);
  });
  const index = [];
  for (const [a, b, c] of faces) {
    const crossY = (flat[b][1] - flat[a][1]) * (flat[c][0] - flat[a][0]) - (flat[b][0] - flat[a][0]) * (flat[c][1] - flat[a][1]);
    const facesUp = crossY > 0;  // the triangle normal's y sign for points taken as (x, z)
    if (facesUp === up) index.push(a, b, c); else index.push(a, c, b);
  }
  return {positions, normals, uvs, index};
}

/**
 * Query. A THREE.BufferGeometry of a face (see faceArrays).
 * @returns {THREE.BufferGeometry}
 */
export function faceGeometry(outline, holes, frame, height, up) {
  const {positions, normals, uvs, index} = faceArrays(outline, holes, frame, height, up);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  g.setIndex(index);
  return g;
}

/**
 * Pure function. A vertical wall around a closed polygon between two heights, as flat-shaded quads.
 * Normals point out of the polygon (the board edge) or into it (the inside of a drilled hole).
 * u is the distance along the polygon in mm; v runs from 0 at y0 to 1 at y1.
 *
 * @param {number[][]} poly board polygon [[x, y], ...]
 * @param {{cx: number, cy: number}} frame
 * @param {number} y0 lower world height
 * @param {number} y1 upper world height
 * @param {boolean} outward true: normals leave the polygon; false: normals point to its middle
 * @returns {{positions: Float32Array, normals: Float32Array, uvs: Float32Array, index: number[]}}
 * @example wallArrays([[0, 0], [2, 0], [2, 2], [0, 2]], {cx: 1, cy: 1}, 0, 1, true).index.length // 24
 * @example wallArrays([[0, 0], [2, 0], [2, 2], [0, 2]], {cx: 1, cy: 1}, 0, 1, true).normals.slice(0, 3) // x, y, z of the first normal: [0, 0, -1] (the wall on the board's y = 0 edge faces away from the middle)
 */
export function wallArrays(poly, frame, y0, y1, outward) {
  const n = poly.length, positions = new Float32Array(n * 12), normals = new Float32Array(n * 12), uvs = new Float32Array(n * 8), index = [];
  const area = polygonArea(poly.map(([x, y]) => [x, y]));  // positive when the points run clockwise on the y-down screen
  let along = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    const ex = b[0] - a[0], ey = b[1] - a[1], len = Math.hypot(ex, ey) || 1;
    // for a polygon running clockwise on screen (area > 0) the outward normal in (x, y) is (ey, -ex) / len
    const sign = (area > 0 ? 1 : -1) * (outward ? 1 : -1);
    const normal = [(sign * ey) / len, 0, (sign * -ex) / len];
    const base = i * 4;
    [[a, y0, 0], [b, y0, len], [b, y1, len], [a, y1, 0]].forEach(([p, h, du], k) => {
      positions.set(toWorld(p, frame, h), (base + k) * 3);
      normals.set(normal, (base + k) * 3);
      uvs.set([along + du, h === y0 ? 0 : 1], (base + k) * 2);
    });
    along += len;
    const [p0, p1, p2] = [0, 1, 2].map(k => [positions[(base + k) * 3], positions[(base + k) * 3 + 1], positions[(base + k) * 3 + 2]]);
    const u = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], v = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const agrees = cross[0] * normal[0] + cross[2] * normal[2] > 0;  // winding follows the normal, whichever way the polygon runs
    if (agrees) index.push(base, base + 1, base + 2, base, base + 2, base + 3); else index.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  return {positions, normals, uvs, index};
}

/**
 * Query. A THREE.BufferGeometry of a wall (see wallArrays).
 * @returns {THREE.BufferGeometry}
 */
export function wallGeometry(poly, frame, y0, y1, outward) {
  const {positions, normals, uvs, index} = wallArrays(poly, frame, y0, y1, outward);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  g.setIndex(index);
  return g;
}

/**
 * Pure function. How far the camera must be to see a board of size w x h fully, for a vertical field of view and an aspect ratio.
 * @param {number} w board width, mm
 * @param {number} h board height, mm
 * @param {number} fovDeg vertical field of view in degrees
 * @param {number} aspect canvas width / height
 * @returns {number} distance in mm
 * @example Math.round(fitDistance(50, 40, 35, 1.5)) // 63
 */
export function fitDistance(w, h, fovDeg, aspect) {
  const half = Math.tan((fovDeg * Math.PI) / 360);
  return Math.max(h / (2 * half), w / (2 * half * aspect));
}

/** Pure function. Whether a board polygon has at least three corners (anything less cannot be a board). @example hasOutline({outline: [[0, 0], [1, 0], [1, 1]]}) // true */
export const hasOutline = board => Array.isArray(board?.outline) && board.outline.length >= 3;

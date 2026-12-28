/**
 * Placement maths for models on the build plate. A model is an immutable plain object:
 *   {id, name, tri: Float32Array (9 floats per triangle, local coordinates, centred on its bounding box),
 *    pos: [x, y, z] (bed mm of the bounding-box centre), quat: [x, y, z, w], scale: [sx, sy, sz] (a negative scale mirrors)}
 * Bed coordinates: origin front-left, +X right, +Y back, +Z up.
 */
import {Matrix4, Quaternion, Vector3} from "three";

const COMPONENTS_PER_VERTEX = 3;
const VERTICES_PER_TRIANGLE = 3;
const FLOATS_PER_TRIANGLE = COMPONENTS_PER_VERTEX * VERTICES_PER_TRIANGLE;
const ARRANGE_STEP_MM = 1;  // candidate positions are tried on this grid; finer is slower and gains nothing a printer can resolve
const DOWN = new Vector3(0, 0, -1);

let nextId = 1;
/** Command. Returns a fresh model id (advances a counter). */
export const newId = () => nextId++;

/**
 * Pure function. Bounding box of a triangle soup.
 * @param {Float32Array} tri 9 floats per triangle
 * @returns {{min: number[], max: number[]}} (x, y, z) mm
 * @example bounds(new Float32Array([0,0,0, 1,0,0, 0,2,3])) // {min: [0,0,0], max: [1,2,3]}
 */
export function bounds(tri) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tri.length; i += COMPONENTS_PER_VERTEX) for (let a = 0; a < COMPONENTS_PER_VERTEX; a++) {
    const v = tri[i + a];
    if (v < min[a]) min[a] = v;
    if (v > max[a]) max[a] = v;
  }
  return {min, max};
}

/**
 * Pure function. Re-centres a triangle soup so its bounding-box centre is the origin.
 * @param {Float32Array} tri 9 floats per triangle
 * @returns {{tri: Float32Array, size: number[]}} new soup and its size (x, y, z) mm
 * @example centred(new Float32Array([0,0,0, 2,0,0, 0,2,2])).tri // [-1,-1,-1, 1,-1,-1, -1,1,1]
 */
export function centred(tri) {
  const {min, max} = bounds(tri);
  const centre = min.map((lo, a) => (lo + max[a]) / 2);
  const out = new Float32Array(tri.length);
  for (let i = 0; i < tri.length; i++) out[i] = tri[i] - centre[i % COMPONENTS_PER_VERTEX];
  return {tri: out, size: max.map((hi, a) => hi - min[a])};
}

/**
 * Pure function. A new model from a triangle soup, resting on the bed at (x, y).
 * @example makeModel("cube", cubeTri, 110, 110).pos // [110, 110, 10] for a 20 mm cube
 */
export function makeModel(name, soup, x, y) {
  const {tri, size} = centred(soup);
  return {id: newId(), name, tri, pos: [x, y, size[2] / 2], quat: [0, 0, 0, 1], scale: [1, 1, 1]};
}

/** Pure function. The model's local-to-bed matrix. */
export const modelMatrix = m => new Matrix4().compose(new Vector3(...m.pos), new Quaternion(...m.quat), new Vector3(...m.scale));

/**
 * Pure function. World-space triangle soup of a model (winding fixed when the scale mirrors it).
 * @param {object} m model
 * @returns {Float32Array} 9 floats per triangle, bed mm, counter-clockwise seen from outside
 * @example bakeTriangles(makeModel("t", tri, 0, 0)).length === tri.length
 */
export function bakeTriangles(m) {
  const e = modelMatrix(m).elements, out = new Float32Array(m.tri.length), src = m.tri;
  const mirrored = m.scale[0] * m.scale[1] * m.scale[2] < 0;
  for (let i = 0; i < src.length; i += COMPONENTS_PER_VERTEX) {
    const x = src[i], y = src[i + 1], z = src[i + 2];
    out[i] = e[0] * x + e[4] * y + e[8] * z + e[12];
    out[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    out[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
  }
  if (mirrored) for (let t = 0; t < out.length; t += FLOATS_PER_TRIANGLE) {
    for (let a = 0; a < COMPONENTS_PER_VERTEX; a++) {
      const second = t + COMPONENTS_PER_VERTEX + a, third = t + 2 * COMPONENTS_PER_VERTEX + a;
      [out[second], out[third]] = [out[third], out[second]];
    }
  }
  return out;
}

/**
 * Pure function. Exact world bounding box of a model (scans every vertex).
 * @returns {{min: number[], max: number[]}} bed mm
 */
export const worldBounds = m => bounds(bakeTriangles(m));

/**
 * Pure function. Fast conservative world bounding box from the 8 corners of the local box (used while dragging).
 * @returns {{min: number[], max: number[]}} bed mm
 */
export function cornerBounds(m, localBox) {
  const matrix = modelMatrix(m), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let corner = 0; corner < 8; corner++) {
    const p = new Vector3(corner & 1 ? localBox.max[0] : localBox.min[0], corner & 2 ? localBox.max[1] : localBox.min[1], corner & 4 ? localBox.max[2] : localBox.min[2]).applyMatrix4(matrix);
    for (let a = 0; a < COMPONENTS_PER_VERTEX; a++) { min[a] = Math.min(min[a], p.getComponent(a)); max[a] = Math.max(max[a], p.getComponent(a)); }
  }
  return {min, max};
}

/**
 * Pure function. The model moved up or down so its lowest point rests exactly on the bed (z = 0).
 * @example dropToBed({...m, pos: [0, 0, 50]}).pos[2] // half the model's height
 */
export function dropToBed(m) {
  const {min} = worldBounds(m);
  return {...m, pos: [m.pos[0], m.pos[1], m.pos[2] - min[2]]};
}

/** Pure function. The model with its bounding-box centre at bed (x, y), z unchanged. */
export const moveTo = (m, x, y) => ({...m, pos: [x, y, m.pos[2]]});

/**
 * Pure function. The model rotated by `quat` about its own centre (applied after its current rotation), then dropped to the bed.
 * @param {number[]} q [x, y, z, w] world-space rotation
 */
export function rotateBy(m, q) {
  const next = new Quaternion(...q).multiply(new Quaternion(...m.quat));
  return dropToBed({...m, quat: [next.x, next.y, next.z, next.w]});
}

/**
 * Pure function. The model mirrored across one world axis (0 = X, 1 = Y, 2 = Z) through its own centre. The current
 * rotation and scale are baked into the geometry (a mirror across a world plane is not a local scale flip once the model is turned).
 * @example mirror(model, 0).tri // the model's triangles with X reversed and winding reversed
 */
export function mirror(m, axis) {
  const world = bakeTriangles(m), {min, max} = bounds(world), middle = (min[axis] + max[axis]) / 2;
  for (let i = axis; i < world.length; i += COMPONENTS_PER_VERTEX) world[i] = 2 * middle - world[i];
  for (let t = 0; t < world.length; t += FLOATS_PER_TRIANGLE) for (let a = 0; a < COMPONENTS_PER_VERTEX; a++) {
    const second = t + COMPONENTS_PER_VERTEX + a, third = t + 2 * COMPONENTS_PER_VERTEX + a;
    [world[second], world[third]] = [world[third], world[second]];
  }
  const {tri} = centred(world);
  return {...m, tri, quat: [0, 0, 0, 1], scale: [1, 1, 1], pos: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]};
}

/**
 * Pure function. Rotation that lays a face flat: turns world-space unit normal `n` to point straight down.
 * @param {number[]} normal world-space face normal (x, y, z)
 * @returns {number[]} quaternion [x, y, z, w]
 * @example layFlatQuaternion([0, 0, -1]) // [0, 0, 0, 1]  (already flat)
 */
export function layFlatQuaternion(normal) {
  const q = new Quaternion().setFromUnitVectors(new Vector3(...normal).normalize(), DOWN);
  return [q.x, q.y, q.z, q.w];
}

/**
 * Pure function. World-space unit normal of triangle `index` of a model.
 * @example faceNormal(model, 0) // [0, 0, -1] for the bottom face of an unrotated cube
 */
export function faceNormal(m, index) {
  const s = m.tri, o = index * FLOATS_PER_TRIANGLE;
  const a = new Vector3(s[o], s[o + 1], s[o + 2]), b = new Vector3(s[o + 3], s[o + 4], s[o + 5]), c = new Vector3(s[o + 6], s[o + 7], s[o + 8]);
  const local = b.sub(a).cross(c.sub(a));
  const mirrored = m.scale[0] * m.scale[1] * m.scale[2] < 0;
  const normalMatrix = new Matrix4().compose(new Vector3(), new Quaternion(...m.quat), new Vector3(...m.scale)).invert().transpose();
  const world = local.applyMatrix4(normalMatrix).normalize();
  return (mirrored ? world.negate() : world).toArray();
}

/**
 * Pure function. Footprint rectangle (bed mm) of a model: its world bounding box in X and Y.
 * @returns {{w: number, h: number}}
 */
export function footprint(m) {
  const {min, max} = worldBounds(m);
  return {w: max[0] - min[0], h: max[1] - min[1]};
}

/**
 * Pure function. Packs rectangles on the bed: biggest first, each at the first free grid position (rows from the front,
 * left to right), keeping `gap` mm between them. Returns the centre of each rectangle; rectangles that do not fit get
 * `null` (the caller places them beside the bed and warns).
 * @param {{w: number, h: number}[]} rects
 * @param {number} bedX @param {number} bedY @param {number} gap
 * @returns {(number[]|null)[]} [x, y] centres in the input order, centred as a group on the bed
 * @example packRects([{w: 20, h: 20}, {w: 20, h: 20}], 100, 100, 5) // two squares side by side, centred
 */
export function packRects(rects, bedX, bedY, gap) {
  const order = rects.map((_, i) => i).sort((a, b) => rects[b].w * rects[b].h - rects[a].w * rects[a].h);
  const placed = [], result = new Array(rects.length).fill(null);
  const free = (x, y, r) => placed.every(p => x + r.w + gap <= p.x || p.x + p.w + gap <= x || y + r.h + gap <= p.y || p.y + p.h + gap <= y);
  for (const i of order) {
    const r = rects[i];
    search: for (let y = 0; y + r.h <= bedY; y += ARRANGE_STEP_MM) for (let x = 0; x + r.w <= bedX; x += ARRANGE_STEP_MM) {
      if (!free(x, y, r)) continue;
      placed.push({x, y, w: r.w, h: r.h});
      result[i] = [x + r.w / 2, y + r.h / 2];
      break search;
    }
  }
  if (!placed.length) return result;
  const lo = [Math.min(...placed.map(p => p.x)), Math.min(...placed.map(p => p.y))];
  const hi = [Math.max(...placed.map(p => p.x + p.w)), Math.max(...placed.map(p => p.y + p.h))];
  const shift = [(bedX - (hi[0] - lo[0])) / 2 - lo[0], (bedY - (hi[1] - lo[1])) / 2 - lo[1]];
  return result.map(c => c && [c[0] + shift[0], c[1] + shift[1]]);
}

/**
 * Pure function. Every model arranged on the bed (see packRects); models that do not fit are lined up behind the bed.
 * @returns {{models: object[], overflow: number}} arranged models and how many did not fit
 */
export function arrangeModels(models, bedX, bedY, gap) {
  const centres = packRects(models.map(footprint), bedX, bedY, gap);
  let overflow = 0;
  const arranged = models.map((m, i) => {
    const {min, max} = worldBounds(m), cx = (min[0] + max[0]) / 2, cy = (min[1] + max[1]) / 2;
    const target = centres[i] ?? [bedX + gap + (++overflow) * gap, bedY / 2];
    return {...m, pos: [m.pos[0] + target[0] - cx, m.pos[1] + target[1] - cy, m.pos[2]]};
  });
  return {models: arranged, overflow};
}

/**
 * Pure function. Problems of a model on this printer: off the plate, too tall.
 * @returns {string[]} human-readable warnings (empty when fine)
 * @example fitWarnings(modelAt(-5, 10), 220, 220, 250) // ["Hangs off the plate (left)"]
 */
export function fitWarnings(m, bedX, bedY, maxZ) {
  const {min, max} = worldBounds(m), out = [];
  const sides = [[min[0] < 0, "left"], [max[0] > bedX, "right"], [min[1] < 0, "front"], [max[1] > bedY, "back"]].filter(s => s[0]).map(s => s[1]);
  if (sides.length) out.push(`Hangs off the plate (${sides.join(", ")})`);
  if (max[2] > maxZ) out.push(`Taller than the printer (${(max[2]).toFixed(0)} > ${maxZ} mm)`);
  if (min[2] > 0.01) out.push("Floats above the plate");
  return out;
}

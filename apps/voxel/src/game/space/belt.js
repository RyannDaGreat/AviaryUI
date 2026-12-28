/**
 * Belt geometry: where things are in belt space (space/worlds.js), and how a place in a world (a chart cell and a height) turns into a point
 * in belt space and back. Pure functions, no three.js (node tests run them). Quaternions are [x, y, z, w]; a ship's local frame looks
 * along -z with +y up and +x to the right, as the game's assemblies do.
 */
import {SEA} from "../constants.js";
import {develop, surfacePoint, faceCell, canonFrame, makeChart, fromChartDir, toChartDir, NORMALS} from "./cube.js";
import {CUBE_WORLDS, HOME_BODY, STATION} from "./worlds.js";

/** Every body of the belt: the home world first, then the cube worlds. */
export const BODIES = [HOME_BODY, ...CUBE_WORLDS];
/** Pure function. A body by id (the station too). @example bodyById("moon").N // 2048 */
export const bodyById = id => id === STATION.id ? STATION : BODIES.find(b => b.id === id);

/**
 * Pure function. Where a body (or the station) is at a time (seconds): its fixed centre, or a point on its orbit, a circle round the body it
 * orbits, tilted by `incline` about the x axis.
 *
 * @example bodyCentre(bodyById("home"), 0) // [0, 0, 0]
 * @example Math.round(len(bodyCentre(STATION, 123))) // 36000
 */
export function bodyCentre(body, t) {
  return orbitCentre(body, t);
}

/**
 * Pure function. The orientation of a body at a time: its spin turned on by the time (identity for a body that does not spin, like the home world).
 *
 * @example bodyQuat(bodyById("home"), 100) // [0, 0, 0, 1]
 */
export function bodyQuat(body, t) {
  const s = body.spin;
  return s ? qaxis(norm(s.axis), s.phase + 2 * Math.PI * t / s.period) : [0, 0, 0, 1];
}

/** Pure function. Where a body's orbit has it (see bodyCentre). */
function orbitCentre(body, t) {
  const o = body.orbit;
  if (!o) return body.centre;
  const c = bodyCentre(bodyById(o.around), t), a = o.phase + 2 * Math.PI * t / o.period, x = Math.cos(a) * o.radius, z0 = Math.sin(a) * o.radius;
  return [c[0] + x, c[1] - z0 * Math.sin(o.incline), c[2] + z0 * Math.cos(o.incline)];
}

/* ---------------- small vector and quaternion helpers ---------------- */

/** Pure function. a + b. @example add([1, 2, 3], [1, 1, 1]) // [2, 3, 4] */
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** Pure function. a - b. @example sub([1, 2, 3], [1, 1, 1]) // [0, 1, 2] */
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** Pure function. a * k. @example scale([1, 2, 3], 2) // [2, 4, 6] */
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
/** Pure function. Length. @example len([3, 4, 0]) // 5 */
export const len = a => Math.hypot(a[0], a[1], a[2]);
/** Pure function. Unit vector (zero stays zero). @example norm([0, 0, 5]) // [0, 0, 1] */
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Pure function. Dot product. @example vdot([1, 0, 0], [0, 1, 0]) // 0 */
export const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Pure function. Cross product. @example vcross([1, 0, 0], [0, 1, 0]) // [0, 0, 1] */
export const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Pure function. Quaternion product a * b (apply b, then a). @example qmul([0, 0, 0, 1], [0, 1, 0, 0]) // [0, 1, 0, 0] */
export const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
/** Pure function. Conjugate (inverse of a unit quaternion). @example qconj([1, 2, 3, 4]) // [-1, -2, -3, 4] */
export const qconj = q => [-q[0], -q[1], -q[2], q[3]];
/** Pure function. Unit quaternion. @example qnorm([0, 0, 0, 2]) // [0, 0, 0, 1] */
export const qnorm = q => { const l = Math.hypot(...q) || 1; return q.map(c => c / l); };
/** Pure function. Rotation by angle (radians) about a unit axis. @example qaxis([0, 1, 0], Math.PI)[1] // 1 */
export const qaxis = (axis, angle) => { const s = Math.sin(angle / 2); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)]; };
/** Pure function. A vector rotated by a unit quaternion. @example qrot(qaxis([0, 1, 0], Math.PI / 2), [1, 0, 0]).map(Math.round) // [0, 0, -1] */
export function qrot(q, v) {
  const [x, y, z, w] = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2];
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}

/**
 * Pure function. The quaternion of a frame given by its forward (local -z) and up (local +y) directions (orthonormalised, up adjusted).
 *
 * @example qrot(qfromBasis([1, 0, 0], [0, 1, 0]), [0, 0, -1]).map(c => Math.round(c)) // [1, 0, 0]
 */
export function qfromBasis(forward, up) {
  const f = norm(forward), r = norm(vcross(f, up)), u = vcross(r, f), z = scale(f, -1); // columns: x = r, y = u, z = -f
  const m00 = r[0], m01 = u[0], m02 = z[0], m10 = r[1], m11 = u[1], m12 = z[1], m20 = r[2], m21 = u[2], m22 = z[2], tr = m00 + m11 + m22;
  let q;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]; }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]; }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]; }
  return qnorm(q);
}

/* ---------------- worlds and belt space ---------------- */

/** The frame of the home world in belt space: its land is the top face of its cube (x east, y up, z south). */
export const HOME_FRAME = {n: [0, 1, 0], A: [1, 0, 0], B: [0, 0, 1]};
/**
 * Home world places shown as the six faces of the home cube: the middle of each face is this far (blocks) from the launch anchor along x,
 * so landing on another face of the home cube takes you to another part of the endless home world (inside World.columnKey's +-2^19 reach).
 */
export const HOME_FACE_SPACING = 60000;
/** Pure function. Offset (x, z) in the home world of the middle of a face of the home cube, from the launch anchor. @example homeFaceOffset(2) // [0, 0] */
export const homeFaceOffset = face => face === 2 ? [0, 0] : [(face < 2 ? face + 1 : face) * HOME_FACE_SPACING * (face % 2 ? -1 : 1), 0];

/**
 * Pure function. The frame (n, A, B in cube space) and the cube point under a world place: for a cube world from its chart, for home the top face
 * around the anchor.
 *
 * @param {object} body - a BODIES row
 * @param {object|null} chart - the cube world's chart (null for home)
 * @param {number} x @param {number} z - world (chart) position
 * @param {number[]|null} [anchor] - home only: the launch anchor [x, z] (none: [0, 0])
 * @returns {{frame: {n: number[], A: number[], B: number[]}, P: number[], face: number, u: number, v: number}}
 */
export function groundFrame(body, chart, x, z, anchor) {
  if (!chart) {
    const [ax, az] = anchor ?? [0, 0], h = body.N / 2, u = x - ax + h, v = z - az + h; // a ship that has not left yet has no anchor
    return {frame: HOME_FRAME, P: [u - h, h, v - h], face: 2, u, v};
  }
  const s = develop(chart, x, z), c = faceCell(s, chart.N);
  return {frame: {n: s.n, A: s.A, B: s.B}, P: surfacePoint(s, chart.N), face: c.face, u: c.u, v: c.v};
}

/**
 * Pure function. Belt position of a world place (chart x, z and height y; the cube's surface is at sea level).
 *
 * @example worldToBelt(bodyById("moon"), makeChart(2048), 0, 32, 0) // the middle of the Moon's +y face: centre + [0, 1024, 0]
 */
export function worldToBelt(body, chart, x, y, z, anchor, t = 0) {
  const g = groundFrame(body, chart, x, z, anchor);
  return add(bodyCentre(body, t), qrot(bodyQuat(body, t), add(g.P, scale(g.frame.n, y - SEA))));
}

/**
 * Pure function. The belt orientation of a ship in a world: yaw (0 looks toward chart -z) and a pitch (radians, up positive) at a place.
 *
 * @example qrot(shipQuatAt(HOME_FRAME, 0, 0), [0, 0, -1]).map(Math.round) // [0, 0, -1]
 */
export function shipQuatAt(frame, yaw, pitch = 0) {
  const fwd = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], up = [Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch)];
  return qfromBasis(fromChartDir(fwd, frame), fromChartDir(up, frame));
}

/**
 * Pure function. The yaw a ship has in a world frame for a belt orientation (its nose projected onto the ground; straight down keeps 0).
 *
 * @example shipYawIn(HOME_FRAME, shipQuatAt(HOME_FRAME, 1.2)) // 1.2 (to rounding)
 */
export function shipYawIn(frame, q) {
  const f = toChartDir(qrot(q, [0, 0, -1]), frame);
  return Math.hypot(f[0], f[2]) < 1e-6 ? 0 : Math.atan2(-f[0], -f[2]);
}

/**
 * Pure function. Where a belt point lies relative to a body: the face it is over (the axis of largest reach), the face point under it (clamped to
 * the face) and its height above the face plane (negative inside the cube).
 *
 * @example overBody(bodyById("tide"), add(bodyById("tide").centre, [0, 6000, 0])) // {face: 2, u: 4096, v: 4096, h: 1904}
 */
export function overBody(body, p, t = 0) {
  const l = qrot(qconj(bodyQuat(body, t)), sub(p, bodyCentre(body, t))), a = l.map(Math.abs), axis = a[0] >= a[1] && a[0] >= a[2] ? 0 : a[1] >= a[2] ? 1 : 2;
  const n = [0, 0, 0]; n[axis] = Math.sign(l[axis]) || 1;
  const face = NORMALS.findIndex(m => m[0] === n[0] && m[1] === n[1] && m[2] === n[2]), {A, B} = canonFrame(face), h = body.N / 2;
  const clampFace = c => Math.max(0, Math.min(body.N - 1e-6, c));
  return {face, u: clampFace(vdot(l, A) + h), v: clampFace(vdot(l, B) + h), h: a[axis] - h};
}

/**
 * Pure function. The body whose surface is nearest a belt point, with the facts of `overBody`.
 *
 * @returns {{body: object, face: number, u: number, v: number, h: number}}
 * @example nearestBody(bodyById("tide").centre).body.id // "tide"
 */
export function nearestBody(p, t = 0) {
  let best = null;
  for (const body of BODIES) { const o = overBody(body, p, t); if (!best || o.h < best.h) best = {body, ...o}; }
  return best;
}

/**
 * Pure function. Where a ray first meets a body's cube: the distance along the ray, the face and the face point (canonical u, v), or null.
 *
 * @param {object} body - BODIES row
 * @param {number[]} o - ray origin (belt space) @param {number[]} d - unit direction (belt space)
 * @param {number} t - belt time
 * @returns {{distance: number, face: number, u: number, v: number}|null}
 * @example rayBody(bodyById("tide"), add(bodyById("tide").centre, [0, 9000, 0]), [0, -1, 0], 0) // {distance: 4904, face: 2, u: 4096, v: 4096}
 */
export function rayBody(body, o, d, t) {
  const q = qconj(bodyQuat(body, t)), lo = qrot(q, sub(o, bodyCentre(body, t))), ld = qrot(q, d), h = body.N / 2;
  let near = -Infinity, far = Infinity, axis = -1;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(ld[i]) < 1e-12) { if (Math.abs(lo[i]) > h) return null; continue; }
    let t0 = (-h - lo[i]) / ld[i], t1 = (h - lo[i]) / ld[i];
    if (t0 > t1) [t0, t1] = [t1, t0];
    if (t0 > near) { near = t0; axis = i; }
    far = Math.min(far, t1);
  }
  if (near > far || far < 0 || near < 0 || axis < 0) return null; // a miss, behind the eye, or the eye inside the cube
  const p = add(lo, scale(ld, near)), n = [0, 0, 0]; n[axis] = Math.sign(p[axis]);
  const face = NORMALS.findIndex(m => m[0] === n[0] && m[1] === n[1] && m[2] === n[2]), {A, B} = canonFrame(face);
  return {distance: near, face, u: vdot(p, A) + h, v: vdot(p, B) + h};
}

/** Half the height (blocks) of the box a shot meets for the station: its ring, rooms and spokes are about this thick. */
export const STATION_HALF_HEIGHT = 12;

/**
 * Pure function. Where a ray first meets the orbital station: a flat box as wide as its ring (the station does not turn). The point met is
 * given on the ring's plan as (u, v) from its corner, like a cube face's.
 *
 * @param {number[]} o - ray origin (belt space) @param {number[]} d - unit direction (belt space)
 * @param {number} t - belt time
 * @returns {{distance: number, face: number, u: number, v: number}|null}
 * @example rayStation(add(bodyCentre(STATION, 0), [0, 500, 0]), [0, -1, 0], 0) // {distance: 488, face: 2, u: 80, v: 80}
 */
export function rayStation(o, d, t) {
  const lo = sub(o, bodyCentre(STATION, t)), half = [STATION.size / 2, STATION_HALF_HEIGHT, STATION.size / 2];
  let near = -Infinity, far = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-12) { if (Math.abs(lo[i]) > half[i]) return null; continue; }
    let t0 = (-half[i] - lo[i]) / d[i], t1 = (half[i] - lo[i]) / d[i];
    if (t0 > t1) [t0, t1] = [t1, t0];
    near = Math.max(near, t0); far = Math.min(far, t1);
  }
  if (near > far || far < 0 || near < 0) return null; // a miss, behind the eye, or the eye inside the box
  const p = add(lo, scale(d, near));
  return {distance: near, face: 2, u: p[0] + half[0], v: p[2] + half[2]};
}

/**
 * Pure function. The chart a ship arriving over a face point gets: centred on that face, with the face's middle at chart (0, 0), and the chart
 * position of the face point.
 *
 * @example arrivalChart(bodyById("moon"), 2, 1024, 1500).x // 0
 */
export function arrivalChart(body, face, u, v) {
  const chart = makeChart(body.N, face);
  return {chart, x: u - body.N / 2, z: v - body.N / 2};
}

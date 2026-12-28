/**
 * Cube world geometry: pure math, no DOM, no three.js (it runs in the world workers too).
 *
 * A cube world is the surface of a cube of side N blocks. Each face is flat ground; walking over an edge carries you onto the next face
 * with gravity turning with you, so the edge feels flat. The game itself only knows flat worlds with y up, so a cube world is shown
 * through a CHART: a flat development of the cube surface around the face the player is on (the "centre face").
 *
 * The chart: the centre face is a square [0, N) x [0, N) of chart cells (relative to the chart's origin). The four neighbours are laid flat
 * against its four edges, and the rows and columns through the centre face run on round the cube's belts for ever (a belt of four faces
 * is a cylinder, so it lies flat without a cut). The four corner quadrants are split along their diagonals: the half nearer a belt shows
 * what you reach by walking along that belt and then straight off it. Every chart point is reached by a straight walk along the face
 * axes, so it maps to exactly one place on the cube, and around the player the chart is the true surface. The only cuts are rays that
 * start at the eight cube corners; each corner holds a world pillar (an impassable landmark) that stands over the start of its cuts.
 *
 * When the player walks onto another face the chart is re-centred on that face, with the face kept where it lies, so nothing near the
 * player moves (`recentre`). Far parts of the chart change; the runtime regenerates those columns and moves saved edits (`space/runtime`).
 *
 * Cube space: the cube is centred on the origin, axes x, y, z. A face is named by its outward normal. A frame is (n, A, B): n the face
 * normal (chart up, +y), A the 3D direction of chart +x, B of chart +z, with B = A x n (x east, y up, z south is right-handed).
 * Vectors are integer arrays [x, y, z].
 *
 * Glossary: chart = flat development shown to the game; centre face = the face the chart is built around; cell = one block column
 * (integer chart x, z); face cell = (face, u, v) in the face's canonical frame; rot = quarter turns from a frame to the canonical frame.
 */
import {requireFinite, requirePositive} from "../finite.js";

/** Face normals by face index: 0 +x, 1 -x, 2 +y, 3 -y, 4 +z, 5 -z. */
export const NORMALS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** Canonical A axis (direction of face u) of each face; the canonical B (direction of v) is A x n. */
const CANON_A = [[0, 0, -1], [0, 0, 1], [1, 0, 0], [1, 0, 0], [1, 0, 0], [-1, 0, 0]];

/** Pure function. Cross product. @example cross([1, 0, 0], [0, 1, 0]) // [0, 0, 1] */
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Pure function. Dot product. @example dot([1, 2, 3], [4, 5, 6]) // 32 */
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Pure function. Negated vector. @example neg([1, 0, -2]) // [-1, 0, 2] (as numbers; -0 counts as 0 everywhere here) */
export const neg = a => [-a[0], -a[1], -a[2]];
/** Pure function. Whether two integer vectors are equal. @example same([0, 1, 0], [0, 1, 0]) // true */
export const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** Pure function. Face index of a unit axis normal. @example faceOf([0, -1, 0]) // 3 */
export function faceOf(n) {
  const i = NORMALS.findIndex(m => same(m, n));
  if (i < 0) throw new Error(`cube: ${n} is not a face normal`);
  return i;
}

/**
 * Pure function. The canonical frame of a face: its normal, A (u direction) and B (v direction, = A x n).
 *
 * @param {number} f - face index 0..5
 * @returns {{n: number[], A: number[], B: number[]}}
 * @example canonFrame(2) // {n: [0, 1, 0], A: [1, 0, 0], B: [0, 0, 1]}
 */
export function canonFrame(f) {
  const n = NORMALS[f], A = CANON_A[f];
  return {n, A, B: cross(A, n).map(c => c + 0)};
}

/**
 * Pure function. Quarter turns about n that take frame axes (A, B) to the canonical (A0, B0) of the same face: A = R^rot applied to A0,
 * where R turns A0 to B0. So a chart direction +x is the face's canonical direction rot quarter turns on from +u toward +v.
 *
 * @param {number[]} A - the frame's A axis
 * @param {number} f - face index
 * @returns {number} 0..3
 * @example rotOf([1, 0, 0], 2) // 0
 * @example rotOf([0, 0, 1], 2) // 1
 * @example rotOf([-1, 0, 0], 2) // 2
 */
export function rotOf(A, f) {
  const {A: A0, B: B0} = canonFrame(f);
  if (same(A, A0)) return 0;
  if (same(A, B0)) return 1;
  if (same(A, neg(A0))) return 2;
  if (same(A, neg(B0))) return 3;
  throw new Error(`cube: ${A} is not an axis of face ${f}`);
}

/**
 * Pure function. One straight walk along the frame's A axis (axis "a") or B axis (axis "b") by d blocks (d may be negative), crossing
 * edges as needed. Crossing the +A edge: the new normal is A and the new A is -n (you walk on down the next face); B stays.
 *
 * @param {{n: number[], A: number[], B: number[], a: number, b: number}} s - frame and position in the face square [0, N)^2
 * @param {"a"|"b"} axis
 * @param {number} d - blocks
 * @param {number} N - face size
 * @returns {{n: number[], A: number[], B: number[], a: number, b: number}}
 * @example walk({n: [0, 1, 0], A: [1, 0, 0], B: [0, 0, 1], a: 0, b: 0}, "a", 12, 8) // on face +x: {n: [1, 0, 0], A: [0, -1, 0], B: [0, 0, 1], a: 4, b: 0}
 */
export function walk(s, axis, d, N) {
  requireFinite("walk", d); requirePositive("walk face size", N); // the loops below take away N until the position is inside the face
  let {n, A, B} = s, a = s.a, b = s.b;
  if (axis === "a") {
    a += d;
    while (a >= N) { [n, A] = [A, neg(n)]; a -= N; }
    while (a < 0) { [n, A] = [neg(A), n]; a += N; }
  } else {
    b += d;
    while (b >= N) { [n, B] = [B, neg(n)]; b -= N; }
    while (b < 0) { [n, B] = [neg(B), n]; b += N; }
  }
  return {n, A, B, a, b};
}

/**
 * Pure function. A chart: the centre face frame (n, A, B), the chart point of the centre face's corner (ox, oz), and the face size N.
 *
 * @param {number} N - face size in blocks
 * @param {number} [face] - centre face index (default 2, the +y face)
 * @param {number} [ox] @param {number} [oz] - chart point of the centre face's corner (default: centre the face on chart 0, 0)
 * @returns {{N: number, n: number[], A: number[], B: number[], ox: number, oz: number}}
 * @example makeChart(64).ox // -32
 */
export function makeChart(N, face = 2, ox = -N / 2, oz = -N / 2) {
  const {n, A, B} = canonFrame(face);
  return {N, n, A, B, ox, oz};
}

/**
 * Pure function. Where a chart point lies on the cube: the face, the frame there and the position in the face square.
 * Rule (see the top of the file): the centre square and the strips are reached by one walk; a corner quadrant by a walk along the
 * nearer belt, then straight off it (ties go along A first).
 *
 * @param {{N: number, n: number[], A: number[], B: number[], ox: number, oz: number}} chart
 * @param {number} x @param {number} z - chart point (floats allowed)
 * @returns {{n: number[], A: number[], B: number[], a: number, b: number, ia: number, ib: number}} ia, ib: the chart square (in faces) of the point
 * @example develop(makeChart(8, 2, 0, 0), 3, 5).a // 3 (on the centre face)
 * @example develop(makeChart(8, 2, 0, 0), 9, 5).n // [1, 0, 0] (east of the +y face lies the +x face)
 */
export function develop(chart, x, z) {
  const N = chart.N, a = x - chart.ox, b = z - chart.oz;
  const ia = Math.floor(a / N), ib = Math.floor(b / N);
  let s = {n: chart.n, A: chart.A, B: chart.B, a: 0, b: 0};
  let aFirst = true;
  if (ia !== 0 && ib !== 0) {
    const da = Math.abs(a - (a < 0 ? 0 : N)), db = Math.abs(b - (b < 0 ? 0 : N));
    aFirst = da >= db;
  } else if (ib === 0) aFirst = true;
  else aFirst = false;
  if (aFirst) { s = walk(s, "a", a, N); s = walk(s, "b", b, N); }
  else { s = walk(s, "b", b, N); s = walk(s, "a", a, N); }
  return {...s, ia, ib};
}

/**
 * Pure function. 3D point on the cube surface of a frame position (the cube is centred on the origin).
 *
 * @example surfacePoint({n: [0, 1, 0], A: [1, 0, 0], B: [0, 0, 1], a: 4, b: 4}, 8) // [0, 4, 0]
 */
export function surfacePoint(s, N) {
  const h = N / 2, ua = s.a - h, ub = s.b - h;
  return [0, 1, 2].map(i => s.n[i] * h + s.A[i] * ua + s.B[i] * ub);
}

/**
 * Pure function. Canonical face cell of a frame position: face index, u, v (floats as given), and rot (quarter turns, see rotOf).
 *
 * @example faceCell({n: [0, 1, 0], A: [0, 0, 1], B: [-1, 0, 0], a: 1, b: 2}, 8) // {face: 2, u: 6, v: 1, rot: 1}
 */
export function faceCell(s, N) {
  const face = faceOf(s.n), {A: A0, B: B0} = canonFrame(face), P = surfacePoint(s, N), h = N / 2;
  return {face, u: dot(P, A0) + h, v: dot(P, B0) + h, rot: rotOf(s.A, face)};
}

/**
 * Pure function. Chart point -> canonical face cell (the one function the terrain generator needs).
 *
 * @example locate(makeChart(8, 2, 0, 0), 3, 5) // {face: 2, u: 3, v: 5, rot: 0}
 */
export const locate = (chart, x, z) => faceCell(develop(chart, x, z), chart.N);

/**
 * Pure function. The frame of a face cell in a given frame orientation, at canonical (u, v): its position in that frame.
 *
 * @param {number} face @param {number} u @param {number} v
 * @param {number[]} A - frame A axis (must be an axis of the face)
 * @param {number} N
 * @returns {{a: number, b: number}}
 * @example framePos(2, 1, 2, [1, 0, 0], 8) // {a: 1, b: 2}
 */
export function framePos(face, u, v, A, N) {
  const n = NORMALS[face], B = cross(A, n), {A: A0, B: B0} = canonFrame(face), h = N / 2;
  const P = [0, 1, 2].map(i => n[i] * h + A0[i] * (u - h) + B0[i] * (v - h));
  return {a: dot(P, A) + h, b: dot(P, B) + h};
}

/** The chart squares (in faces) where each face is looked up by `place`: the centre, its four neighbours, and the opposite face two squares east. */
const PRIMARY_SQUARES = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0]];

/**
 * Pure function. The chart point of a canonical face point: where the centre face, its neighbours and (two squares east) the opposite
 * face are laid. `develop` of the result gives the same face point back.
 *
 * @param {object} chart
 * @param {number} face @param {number} u @param {number} v - canonical face point
 * @returns {{x: number, z: number, rot: number}} rot: quarter turns of the chart frame there (see rotOf)
 * @example place(makeChart(8, 2, 0, 0), 2, 3, 5) // {x: 3, z: 5, rot: 0}
 */
export function place(chart, face, u, v) {
  const N = chart.N;
  for (const [ia, ib] of PRIMARY_SQUARES) {
    const s = walk(walk({n: chart.n, A: chart.A, B: chart.B, a: 0, b: 0}, "a", ia * N, N), "b", ib * N, N);
    if (faceOf(s.n) !== face) continue;
    const {a, b} = framePos(face, u, v, s.A, N);
    return {x: chart.ox + ia * N + a, z: chart.oz + ib * N + b, rot: rotOf(s.A, face)};
  }
  throw new Error(`cube: face ${face} is not laid in the chart`);
}

/**
 * Pure function. The chart re-centred on the face that holds chart point (x, z), with that face left where it lies (so the land around
 * the point does not move). Returns the same chart when the point is on the centre face.
 *
 * @example recentre(makeChart(8, 2, 0, 0), 10, 3).n // [1, 0, 0]
 * @example recentre(makeChart(8, 2, 0, 0), 10, 3).ox // 8
 */
export function recentre(chart, x, z) {
  const s = develop(chart, x, z);
  if (s.ia === 0 && s.ib === 0) return chart;
  return {N: chart.N, n: s.n, A: s.A, B: s.B, ox: chart.ox + s.ia * chart.N, oz: chart.oz + s.ib * chart.N};
}

/** Pure function. Face index of a chart's centre face. @example centreFace(makeChart(8)) // 2 */
export const centreFace = chart => faceOf(chart.n);

/**
 * Pure function. Maps a chart point (and a yaw) from one chart to another through the cube: the same place on the cube, laid where the
 * second chart lays it. Yaw turns by the change of frame (yaw 0 looks toward chart -z, positive turns left, as in the game).
 *
 * @param {object} from @param {object} to - charts of the same cube
 * @param {number} x @param {number} z @param {number} [yaw]
 * @returns {{x: number, z: number, yaw: number}}
 * @example moveBetween(makeChart(8, 2, 0, 0), makeChart(8, 2, 8, 8), 1, 2).x // 9
 */
export function moveBetween(from, to, x, z, yaw = 0) {
  const c = locate(from, x, z), p = place(to, c.face, c.u, c.v);
  // a chart frame rot quarter turns on from canonical +u toward +v; going from rot r1 to r2 turns the chart frame by (r2 - r1) quarter turns,
  // so a heading fixed on the ground turns the other way in the new chart. Chart +x -> +z is a right turn (yaw falls), hence the sign.
  return {x: p.x, z: p.z, yaw: yaw + (p.rot - c.rot) * Math.PI / 2};
}

/**
 * Pure function. Chebyshev (square) distance from a face point to the nearest cube corner, with that corner. A corner is named by the
 * signs of its 3D position (index bit 0: x > 0, bit 1: y > 0, bit 2: z > 0). Every chart shows the same square around a corner, because
 * the faces round a corner are laid at quarter turns about it.
 *
 * @param {number} face @param {number} u @param {number} v
 * @param {number} N
 * @returns {{r: number, s: number, corner: number, du: number, dv: number}} r: square distance (max of du, dv), s: the smaller of the two
 * @example cornerDistance(2, 3, 5, 64) // {r: 5, s: 3, corner: 2, du: 3, dv: 5}
 */
export function cornerDistance(face, u, v, N) {
  const cu = u < N / 2 ? 0 : N, cv = v < N / 2 ? 0 : N, du = Math.abs(u - cu), dv = Math.abs(v - cv);
  const {n, A, B} = canonFrame(face), h = N / 2;
  const P = [0, 1, 2].map(i => n[i] * h + A[i] * (cu - h) + B[i] * (cv - h));
  const corner = (P[0] > 0 ? 1 : 0) | (P[1] > 0 ? 2 : 0) | (P[2] > 0 ? 4 : 0);
  return {r: Math.max(du, dv), s: Math.min(du, dv), corner, du, dv};
}

/**
 * Pure function. The neighbouring face across each canonical edge of a face: [u = 0 edge, u = N edge, v = 0 edge, v = N edge].
 *
 * @example neighbours(2) // [1, 0, 5, 4]  (west -x, east +x, north -z, south +z)
 */
export function neighbours(face) {
  const {A, B} = canonFrame(face);
  return [faceOf(neg(A)), faceOf(A), faceOf(neg(B)), faceOf(B)];
}

/**
 * Pure function. Unit 3D direction in cube space -> chart direction [x, y, z] (chart y is the face normal) in a frame.
 *
 * @example toChartDir([1, 0, 0], {n: [0, 1, 0], A: [1, 0, 0], B: [0, 0, 1]}) // [1, 0, 0]
 */
export const toChartDir = (d, f) => [dot(d, f.A), dot(d, f.n), dot(d, f.B)];

/**
 * Pure function. Chart direction -> cube space direction in a frame (inverse of toChartDir).
 *
 * @example fromChartDir([0, 1, 0], {n: [0, 0, 1], A: [1, 0, 0], B: [0, -1, 0]}) // [0, 0, 1]
 */
export const fromChartDir = (c, f) => [0, 1, 2].map(i => f.A[i] * c[0] + f.n[i] * c[1] + f.B[i] * c[2]);

/**
 * Pure function. The chart as plain data for the world's `extras` (it travels with every generation job and is saved with the world).
 *
 * @example chartToExtra(makeChart(64)).kind // "cube_chart"
 */
export const chartToExtra = c => ({kind: "cube_chart", N: c.N, n: c.n, A: c.A, ox: c.ox, oz: c.oz});

/**
 * Pure function. The chart held in a world's extras, or null.
 *
 * @example chartFromExtras([chartToExtra(makeChart(64))]).ox // -32
 */
export function chartFromExtras(extras) {
  const e = (extras ?? []).find(x => x.kind === "cube_chart");
  return e ? {N: e.N, n: e.n, A: e.A, B: cross(e.A, e.n).map(c => c + 0), ox: e.ox, oz: e.oz} : null;
}

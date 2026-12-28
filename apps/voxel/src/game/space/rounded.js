/**
 * The cube world as one smooth shape for light (owner msg 293: "the cubes suddenly change light moving between areas, jarring"; "halfway between the cube and the world
 * it switches ... which makes no sense"). A cube's faces point three ways at once, so the sun's height over a walker jumped by a quarter turn at every edge. The
 * shading normal here leans from the face's own toward its neighbour's across a band at each edge (a rounded cube: smooth shading on the world's shape, the geometry
 * itself stays a cube), so the light, the sky's sun and the drawn cube all change a little at a time. Pure maths, no three.js.
 */
import {smoothstep} from "../noise.js";
import {norm, scale, sub, vdot} from "./belt.js";
import {cross} from "./cube.js";

/** Share of a face's half width, measured in from each edge, over which the normal leans toward the neighbouring face (0.35: 360 blocks each side on the Moon, 2900 on the Garden Cube). */
export const EDGE_BLEND = 0.35;

/**
 * Pure function. The smooth shading normal at a point of a cube's surface: the face normal in the middle of a face, leaning toward the neighbouring faces across
 * the edge band, the mean of the two faces' normals on an edge and of the three at a corner. Continuous over the whole surface.
 *
 * @param {number[]} p - point on the surface, cube centred on the origin (one coordinate is +-half)
 * @param {number} half - half the cube's width (blocks)
 * @param {number} [blend] - EDGE_BLEND
 * @returns {number[]} unit vector
 * @example roundedNormal([0, 8, 0], 8) // [0, 1, 0]
 * @example roundedNormal([8, 8, 0], 8).map(v => v.toFixed(2)) // ["0.71", "0.71", "0.00"]
 * @example roundedNormal([8, 0, 7], 8).map(v => v.toFixed(2)) // ["0.99", "0.00", "0.17"] (the +x face, close to its +z edge)
 */
export function roundedNormal(p, half, blend = EDGE_BLEND) {
  return norm(p.map(c => Math.sign(c) * smoothstep(1 - blend, 1, Math.abs(c) / half)));
}

/**
 * Pure function. A ground frame turned to the smooth normal: up is `roundedNormal`, the horizontal axes are the frame's own, tipped to stay level with it. Where two faces
 * meet, both faces' frames give the same result, so a walker crossing the edge sees the sky turn through the band, not at the edge.
 *
 * @param {{n: number[], A: number[], B: number[]}} frame - the ground frame of a chart point (cube.js develop)
 * @param {number[]} P - the point on the cube's surface under it (belt.js groundFrame)
 * @param {number} N - the cube's face width
 * @returns {{n: number[], A: number[], B: number[]}} orthonormal, B = A x n like the canonical frames
 * @example smoothFrame({n: [0, 1, 0], A: [1, 0, 0], B: [0, 0, 1]}, [0, 8, 0], 16).n // [0, 1, 0] (a face's middle: no change)
 */
export function smoothFrame(frame, P, N) {
  const n = roundedNormal(P, N / 2), level = v => norm(sub(v, scale(n, vdot(v, n)))), A = level(frame.A);
  return {n, A, B: cross(A, n)};
}

/**
 * Pure function. Where the stops of a face's shading grid lie along one side (0..1 of the face width): close together in the edge bands where the normal changes, a
 * single gap across the flat middle.
 *
 * @param {number} [blend] - EDGE_BLEND
 * @param {number} [steps] - grid steps inside each band
 * @returns {number[]} ascending, from 0 to 1, symmetric
 * @example faceStops(0.4, 2) // [0, 0.1, 0.2, 0.5, 0.8, 0.9, 1]
 */
export function faceStops(blend = EDGE_BLEND, steps = 4) {
  const band = blend / 2, inner = Array.from({length: steps + 1}, (_, i) => band * i / steps), mid = inner.at(-1) < 0.5 ? [0.5] : [];
  return [...inner, ...mid, ...inner.map(t => 1 - t).reverse()].filter((t, i, all) => i === 0 || t > all[i - 1] + 1e-12);
}

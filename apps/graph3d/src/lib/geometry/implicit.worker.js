/**
 * Module Web Worker: marching cubes off the main thread.
 *
 * In:  {id, src, P, bounds, res, colorSrc}
 * Out: {id, positions, normals, indices, values, ms} (buffers transferred) or {id, error}.
 *
 * `src` and `colorSrc` are JavaScript function BODIES over the parameters (x, y, z, P) that `return` a number
 * (exactly what src/lib/math/classify.js emits: implicit descriptors have fnArgs [x, y, z, P], and
 * compileScalar(text, ["x", "y", "z"]) gives the same for colours). colorSrc may be null (colour by z).
 */
import { marchingCubes } from './marching.js';

/** Parameter names of the compiled field and colour functions. Must match the descriptor fnArgs from classify.js. */
export const FIELD_PARAMS = ['x', 'y', 'z', 'P'];

/**
 * Pure function. Builds the field function from its source body.
 *
 * @param {string} src - function body, e.g. 'return x*x + y*y + z*z - P["r"]**2;'
 * @returns {(x: number, y: number, z: number, P: object) => number}
 *
 * @example buildFieldFn('return x + y + z;')(1, 2, 3, {}) // 6
 */
export function buildFieldFn(src) {
  return new Function(...FIELD_PARAMS, src);
}

/**
 * Command (posts a message to the page). Runs one job; failures are posted back as {id, error}, never swallowed.
 */
function handle({ id, src, P, bounds, res, colorSrc }) {
  const start = performance.now();
  try {
    const mesh = marchingCubes({ fn: buildFieldFn(src), P, bounds, res, colorFn: colorSrc ? buildFieldFn(colorSrc) : null });
    const ms = performance.now() - start;
    self.postMessage({ id, ...mesh, ms }, [mesh.positions.buffer, mesh.normals.buffer, mesh.indices.buffer, mesh.values.buffer]);
  } catch (err) {
    // Reported to the client as data (shown on the row), not hidden.
    self.postMessage({ id, error: String(err?.message ?? err) });
  }
}

if (typeof self !== 'undefined' && typeof self.postMessage === 'function' && typeof window === 'undefined') {
  self.onmessage = (event) => handle(event.data);
}

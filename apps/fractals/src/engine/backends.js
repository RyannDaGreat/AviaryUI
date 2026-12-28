/**
 * Chooses the renderer backend. WebGPU is used when the browser has it (it needs a secure context: https or
 * localhost) and the user has not asked for WebGL2; otherwise WebGL2. Nothing falls back silently: the reason
 * a backend was not used is returned so the interface can say it.
 */
import {GLRenderer} from "./gl-renderer.js";

/**
 * Query. Which backends this page could use, and a plain note about WebGPU when it is missing.
 *
 * @returns {{webgpu: boolean, note: string}}
 */
export function backendSupport() {
  if (typeof navigator !== "undefined" && navigator.gpu) return {webgpu: true, note: ""};
  const secure = typeof isSecureContext !== "undefined" && isSecureContext;
  return {webgpu: false, note: secure ? "This browser has no WebGPU." : "WebGPU needs https or localhost."};
}

/**
 * Command. Builds a renderer on a canvas. With `preference` "auto" it tries WebGPU first when available.
 * Resolves {renderer, note}; note names why WebGPU was not used (empty when it was, or when WebGL2 was asked for).
 * If WebGPU is tried and fails, `retryCanvas` is called to get a fresh canvas (a canvas keeps the first context type
 * it was given) before WebGL2 is built.
 *
 * @param {HTMLCanvasElement} canvas - Target canvas
 * @param {"auto"|"webgpu"|"webgl2"} preference - Wanted backend
 * @param {() => Promise<HTMLCanvasElement>} retryCanvas - Returns a fresh canvas after a failed WebGPU start
 * @returns {Promise<{renderer: object, note: string, canvas: HTMLCanvasElement}>}
 */
export async function createRenderer(canvas, preference, retryCanvas) {
  let note = "";
  if (preference !== "webgl2") {
    const support = backendSupport();
    if (support.webgpu) {
      try {
        const {GPURenderer} = await import("./gpu-renderer.js");
        const renderer = new GPURenderer(canvas);
        await renderer.ready;
        return {renderer, note: "", canvas};
      } catch (error) {
        note = `WebGPU could not start (${error.message}); using WebGL2.`;
        canvas = await retryCanvas();
      }
    } else note = support.note;
  }
  const renderer = new GLRenderer(canvas);
  await renderer.ready;
  return {renderer, note, canvas};
}

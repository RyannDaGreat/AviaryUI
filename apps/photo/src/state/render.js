// The app's one GPU context, its compositor and its on-screen canvas (moved between views, never remade).
import {Gpu} from "../engine/gl/gpu.js";
import {Compositor} from "../engine/gl/compositor.js";

let renderer = null;

/**
 * Command (creates the context once). The shared renderer: {canvas, gpu, compositor}.
 * @returns {{canvas: HTMLCanvasElement, gpu: Gpu, compositor: Compositor}}
 */
export function getRenderer() {
  if (renderer) return renderer;
  const canvas = document.createElement("canvas");
  canvas.className = "gl-view";
  const gpu = new Gpu(canvas);
  renderer = {canvas, gpu, compositor: new Compositor(gpu)};
  return renderer;
}

/**
 * Command (creates the context once). The longest side, in pixels, a document can have: the GPU's texture limit.
 * @returns {number}
 */
export function maxPictureSide() { return getRenderer().gpu.maxSide; }

/**
 * Query. The sentence that says a picture size is too large, or null when it fits.
 * @example sizeProblem(30000, 100) // "The graphics card allows pictures up to 16384 pixels on a side."
 * @returns {string|null}
 */
export function sizeProblem(width, height) {
  const max = maxPictureSide();
  return Math.max(width, height) > max ? `The graphics card allows pictures up to ${max} pixels on a side.` : null;
}

/**
 * Command (runs the GPU). The editor's composite as straight-alpha ImageData.
 *
 * @param {import("./editor.svelte.js").Editor} editor
 * @param {{matte?: string|null, rect?: {x:number,y:number,w:number,h:number}}} [options]
 * @returns {ImageData}
 */
export function compositeImage(editor, {matte = null, rect} = {}) {
  const {compositor} = getRenderer();
  return compositor.readComposite(editor, editor.doc, editor.scene, editor.generation, matte, rect);
}

/**
 * Command (runs the GPU). A list of nodes composited alone (merge, sample-all tools) as straight ImageData.
 * @returns {ImageData}
 */
export function compositeNodes(editor, nodes) {
  return getRenderer().compositor.readNodes(nodes, editor.doc, {});
}

/**
 * Query. The composite colour under a document pixel as {r, g, b, a} (0..255), or null outside the document.
 */
export function sampleComposite(editor, x, y) {
  x = Math.floor(x); y = Math.floor(y);
  if (x < 0 || y < 0 || x >= editor.doc.width || y >= editor.doc.height) return null;
  const [r, g, b, a] = compositeImage(editor, {rect: {x, y, w: 1, h: 1}}).data;
  return {r, g, b, a};
}

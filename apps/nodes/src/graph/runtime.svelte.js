/*
  Runtime: owns the GPU engine and the frame loop. Each animation frame, if the document changed (or the clock plays),
  it brings the node textures up to date, repaints the thumbnails of the nodes that changed, and bumps `revision` so the
  2D and 3D views repaint.
*/
import {createEngine} from "../engine/engine.js";
import {defOf} from "../engine/registry.js";
import {visiblePorts} from "./layout.js";
import {doc} from "./doc.svelte.js";

export const runtime = $state({
  ready: false,
  fatal: null,        // message when the GPU engine could not start
  ms: 0,              // last evaluation time
  rendered: 0,        // nodes re-rendered by the last evaluation
  errors: {},         // node id -> error message
  revision: 0,        // bumps whenever any texture changed
  playing: false,     // the animation clock
  time: 0,            // seconds on the clock
  renderer: "",
  floatTargets: true,
});

/** @type {ReturnType<typeof createEngine>|null} */
export let engine = null;
const thumbs = new Map();  // node id -> canvas
const pendingThumbs = new Set();
let dirty = true;
let lastFrame = 0;

/** Command. Marks the document as changed: the next frame re-evaluates. */
export function markDirty() { dirty = true; }

/**
 * Pure function. The output a node's thumbnail shows: the first visible output, or the Material's base colour.
 *
 * @param {object} def
 * @returns {string} output id
 *
 * @example thumbPort({outputs: [{id: "baseColor", hidden: true}], inputs: []}) // "baseColor"
 */
export function thumbPort(def) {
  return visiblePorts(def).outputs[0]?.id ?? def.outputs[0].id;
}

/** Command. Paints one node's thumbnail canvas from its texture. */
function paintThumb(id) {
  const canvas = thumbs.get(id);
  const node = doc.nodes.find(n => n.id === id);
  if (!canvas || !node || !engine) return;
  const size = Math.round(canvas.clientWidth * devicePixelRatio);
  if (size < 1) return;
  if (canvas.width !== size) canvas.width = canvas.height = size;
  const styles = getComputedStyle(canvas);
  engine.paintOutput(canvas.getContext("2d"), size, size, id, thumbPort(defOf(node.type)), {
    checker: size / 8,
    checkerA: cssColor(styles.getPropertyValue("--checker-a")), checkerB: cssColor(styles.getPropertyValue("--checker-b")),
    background: cssColor(styles.getPropertyValue("--panel")),
  });
}

/**
 * Pure function. A CSS hex colour (#rgb, #rrggbb, #rrggbbaa) as [r, g, b, a] in 0..1; transparent black when it is not hex.
 *
 * @param {string} text
 * @returns {number[]}
 *
 * @example cssColor("#ff0000") // [1, 0, 0, 1]
 * @example cssColor(" #0f08") // [0, 1, 0, 0.5333333333333333]
 */
export function cssColor(text) {
  const hex = text.trim().replace("#", "");
  if (!/^[0-9a-f]+$/i.test(hex)) return [0, 0, 0, 0];
  const full = hex.length <= 4 ? [...hex].map(c => c + c).join("") : hex;
  const v = [0, 2, 4, 6].map(i => parseInt(full.slice(i, i + 2) || "ff", 16) / 255);
  return v;
}

/** Command. Registers a node's thumbnail canvas; returns the unregister function. */
export function registerThumb(id, canvas) {
  thumbs.set(id, canvas);
  pendingThumbs.add(id);
  return () => { if (thumbs.get(id) === canvas) thumbs.delete(id); };
}

/** Command. Repaints every thumbnail (after a theme change, or a resize of the device pixel ratio). */
export function repaintThumbs() { for (const id of thumbs.keys()) pendingThumbs.add(id); }

/** Command. One frame: evaluate if needed, then repaint what changed. */
function frame(now) {
  requestAnimationFrame(frame);
  if (runtime.playing) { runtime.time += Math.min((now - lastFrame) / 1000, 0.1); }  // a hidden tab's long gap is not a jump in time
  lastFrame = now;
  if (dirty || runtime.playing) {
    dirty = false;
    const result = engine.evaluate(doc, {resolution: doc.settings.resolution, time: runtime.time, playing: runtime.playing});
    if (result.changed.length) {
      runtime.ms = result.ms;
      runtime.rendered = result.changed.length;
      runtime.revision++;
      for (const id of result.changed) pendingThumbs.add(id);
      const errors = {};
      for (const node of doc.nodes) { const message = engine.error(node.id); if (message) errors[node.id] = message; }
      if (JSON.stringify(errors) !== JSON.stringify(runtime.errors)) runtime.errors = errors;
    }
  }
  for (const id of pendingThumbs) paintThumb(id);
  pendingThumbs.clear();
}

/** Command. Starts the engine and the frame loop once; reports a fatal error (no WebGL2) in runtime.fatal. */
export function startRuntime() {
  if (engine || runtime.fatal) return;
  try {
    engine = createEngine();
  } catch (error) {
    runtime.fatal = error.message;
    throw error;
  }
  runtime.renderer = engine.renderer;
  runtime.floatTargets = engine.floatTargets;
  runtime.ready = true;
  lastFrame = performance.now();
  requestAnimationFrame(frame);
}

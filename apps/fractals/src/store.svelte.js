/**
 * Shared reactive state: the scene being drawn, render settings and interface state.
 * Everything that changes the picture lives in `app.scene` (saved in files); `app.settings` are the render quality
 * and view options (kept in the browser only).
 */
import {defaultScene} from "./engine/scene.js";

/** Render quality and view options. */
export const DEFAULT_SETTINGS = Object.freeze({
  resolution: 1,        // pixel ratio multiplier: 1 is the screen's own, 2 draws four times the pixels
  adaptive: true,       // lower the resolution while the picture changes, to stay fluid
  targetFps: 30,
  samples: 64,          // progressive samples when still; each one adds anti-aliasing, depth of field blur
  maxSteps: 300,
  shadowSteps: 48,      // 0 turns shadows off
  aoSteps: 5,
  detail: 1,            // hit threshold as a multiple of the pixel footprint; below 1 is finer
  stepScale: 0.85,      // shorten every march step by this, to stay safe with approximate distances
  maxDist: 40,
  autofocus: true,
  flySpeed: 0.8,        // fly camera: fraction of the distance to the nearest surface covered per second
  backend: "auto",      // "auto", "webgpu" or "webgl2"
});

export const app = $state({
  scene: defaultScene(),
  settings: {...DEFAULT_SETTINGS},
  stats: {},
  bookmarks: [],
  keyframes: [],
  animation: {duration: 10, loop: false, ease: "flow", fps: 30, time: 0, playing: false},
  message: "",
});

/**
 * Command. Replaces the whole scene (used by Open, demos and New).
 *
 * @param {object} scene - Scene object from defaultScene() or a file
 */
export function setScene(scene) {
  app.scene = scene;
}

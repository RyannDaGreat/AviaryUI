/**
 * Scene files: one JSON format for scenes and animations. A file is
 * {format: "penguin-fractals", version, scene, animation?, bookmarks?}.
 * Loading fills in anything missing from the defaults, so older or hand-edited files still open, and it throws a
 * plain-words error for anything it cannot understand.
 */
import {defaultScene, SCENE_VERSION} from "./scene.js";
import {FORMULAS, defaultParams} from "./formulas.js";
import {PALETTES, LIGHTING} from "./presets.js";

export const FORMAT = "penguin-fractals";

/** Animation settings that a file may carry, with their defaults. */
export const DEFAULT_ANIMATION = Object.freeze({duration: 10, loop: false, ease: "flow", fps: 30});

/**
 * Pure function. Completes a scene object read from a file: missing fields come from the defaults, and values are
 * checked. Throws Error with a plain message when something cannot be used.
 *
 * @param {object} raw - Scene as parsed from JSON
 * @returns {object} complete scene
 *
 * @example normalizeScene({a: "menger"}).pa.scale // 3
 * @example normalizeScene({}).palette // "ember"
 */
export function normalizeScene(raw) {
  if (typeof raw !== "object" || raw === null) throw new Error("The scene in this file is not an object.");
  const a = raw.a ?? "mandelbulb", b = raw.b ?? "mandelbox";
  for (const type of [a, b]) if (!(type in FORMULAS)) throw new Error(`This file uses a fractal called "${type}" that this version does not have.`);
  const base = defaultScene(a);
  const scene = {
    ...base, ...raw, version: SCENE_VERSION, a, b,
    pa: {...defaultParams(a), ...(raw.pa ?? {})}, pb: {...defaultParams(b), ...(raw.pb ?? {})},
    n: {...base.n, ...(raw.n ?? {})}, colors: {...base.colors, ...(raw.colors ?? {})},
    camera: {...base.camera, ...(raw.camera ?? {})},
  };
  if (!(scene.palette in PALETTES)) throw new Error(`This file uses a palette called "${scene.palette}" that this version does not have.`);
  if (scene.lighting && !(scene.lighting in LIGHTING)) scene.lighting = "";
  checkVector(scene.camera.pos, 3, "camera position");
  checkVector(scene.camera.quat, 4, "camera orientation");
  for (const [key, value] of Object.entries({...scene.n, ...scene.pa, ...scene.pb})) {
    if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`The number "${key}" in this file is not a valid number.`);
  }
  return scene;
}

/**
 * Pure function. Throws unless `value` is an array of `count` finite numbers.
 *
 * @param {*} value - Value to check
 * @param {number} count - Wanted length
 * @param {string} name - Name for the message
 * @returns {void}
 *
 * @example checkVector([0, 0, 1], 3, "position") // ok
 */
function checkVector(value, count, name) {
  if (!Array.isArray(value) || value.length !== count || value.some(v => typeof v !== "number" || !Number.isFinite(v))) {
    throw new Error(`The ${name} in this file is not a list of ${count} numbers.`);
  }
}

/**
 * Pure function. Text of a scene file.
 *
 * @param {object} scene - Scene
 * @param {{animation?: object, keyframes?: object[], bookmarks?: object[]}} [extras] - Include an animation and bookmarks
 * @returns {string} JSON text
 *
 * @example JSON.parse(serializeDocument(defaultScene())).format // "penguin-fractals"
 */
export function serializeDocument(scene, {animation, keyframes, bookmarks} = {}) {
  const doc = {format: FORMAT, version: SCENE_VERSION, scene};
  if (keyframes?.length) doc.animation = {...pickAnimation(animation), keyframes};
  if (bookmarks?.length) doc.bookmarks = bookmarks;
  return JSON.stringify(doc, null, 1);
}

/**
 * Pure function. The saved part of the animation settings.
 *
 * @param {object} [animation] - Any object with duration, loop, ease and fps
 * @returns {{duration: number, loop: boolean, ease: string, fps: number}}
 *
 * @example pickAnimation({duration: 4, time: 2, playing: true}).duration // 4
 * @example pickAnimation().fps // 30
 */
export function pickAnimation(animation = {}) {
  const out = {};
  for (const key of Object.keys(DEFAULT_ANIMATION)) out[key] = animation[key] ?? DEFAULT_ANIMATION[key];
  return out;
}

/**
 * Pure function. Reads the text of a scene file. Throws Error with a plain message if it is not one.
 *
 * @param {string} text - File text
 * @returns {{scene: object, animation: object, keyframes: object[], bookmarks: object[]}}
 *
 * @example parseDocument(serializeDocument(defaultScene())).scene.a // "mandelbulb"
 */
export function parseDocument(text) {
  let doc;
  try { doc = JSON.parse(text); } catch (error) { throw new Error(`This file is not valid JSON (${error.message}).`); }
  if (doc?.format !== FORMAT) throw new Error("This is not a Penguin Fractals file.");
  if (typeof doc.version !== "number" || doc.version > SCENE_VERSION) throw new Error(`This file is from a newer version (${doc.version}); this one reads version ${SCENE_VERSION} and older.`);
  const scene = normalizeScene(doc.scene);
  const keyframes = (doc.animation?.keyframes ?? []).map((key, index) => {
    checkVector(key.pos, 3, `keyframe ${index + 1} position`);
    checkVector(key.quat, 4, `keyframe ${index + 1} orientation`);
    if (typeof key.t !== "number" || !Number.isFinite(key.t)) throw new Error(`Keyframe ${index + 1} has no valid time.`);
    return {t: key.t, pos: key.pos, quat: key.quat, nums: key.nums ?? {}, d: key.d ?? 1};
  });
  return {scene, animation: pickAnimation(doc.animation), keyframes, bookmarks: doc.bookmarks ?? []};
}

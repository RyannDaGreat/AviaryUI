/**
 * Everything the interface can do to the document: keyframes and playback, bookmarks, camera helpers, files.
 * Each function is a Command: it changes `app` (store.svelte.js) and records undo steps where the user edits.
 */
import {app, DEFAULT_SETTINGS} from "./store.svelte.js";
import {session, handles, notify} from "./session.svelte.js";
import {commit, resetHistory} from "./history.svelte.js";
import {defaultScene, snapshotNumbers, cameraFacingOrigin} from "./engine/scene.js";
import {sampleTrack, sortKeys} from "./engine/animation.js";
import {levelHorizon, basis, mul, add} from "./engine/camera.js";
import {parseDocument, serializeDocument, DEFAULT_ANIMATION} from "./engine/document.js";
import {FORMULAS} from "./engine/formulas.js";
import {saveBlob, openText} from "./files.js";

/** Seconds a bookmark jump takes. */
const FLY_SECONDS = 1.6;
/**
 * Longest step of the playhead in one frame, in seconds. A longer frame (slow drawing, a hidden tab, a shader still compiling)
 * advances the animation by this much only, so playback slows down instead of jumping ahead or straight to the end.
 */
const MAX_PLAY_STEP_S = 0.25;
/** Keyframes closer in time than this count as the same moment when adding. */
const SAME_MOMENT_S = 0.05;
/** Bookmark thumbnail size in pixels (16:9). */
const THUMB_W = 192, THUMB_H = 108;
const BOOKMARK_KEY = "penguin-fractals-bookmarks";
const SETTINGS_KEY = "penguin-fractals-settings";

// -- camera -------------------------------------------------------------------------------------------------------

/** Query. Distance from the camera to the nearest surface, from the latest probe (1 before the first probe). */
export function surfaceDistance() {
  const d = handles.engine?.probeResult?.surfaceD;
  return d > 0 ? d : 1;
}

/**
 * Pure function. Where the camera starts for a formula: looking at the origin from outside its bounding sphere,
 * or inside the packing for formulas with no bound.
 *
 * @param {string} type - Formula key
 * @returns {{pos: number[], quat: number[], mode: string, pivot: number}}
 *
 * @example homeCamera("mandelbulb").mode // "orbit"
 */
export function homeCamera(type) {
  const radius = FORMULAS[type].boundRadius;
  return cameraFacingOrigin([0.35, 0.25, 1], radius > 0 ? radius * 2.3 : 2);
}

/** Command. Puts the camera back at its starting view for the current formula. */
export function resetCamera() {
  cancelFly();
  app.scene.camera = homeCamera(app.scene.a);
  commit();
}

/** Command. Rolls the camera until its horizon is level. */
export function levelCamera() {
  app.scene.camera.quat = levelHorizon(app.scene.camera.quat);
  commit();
}

/**
 * Command. Switches between orbit and fly camera. Orbit pivots at the surface in view.
 *
 * @param {"orbit"|"fly"} mode - New mode
 */
export function setCameraMode(mode) {
  app.scene.camera.mode = mode;
  if (mode === "orbit") {
    const hit = handles.engine?.probeResult?.hitT;
    if (hit > 0) app.scene.camera.pivot = hit;
  }
  commit();
}

// -- keyframes and playback --------------------------------------------------------------------------------------------

/** Query. Keyframes sorted by time. */
export const sortedKeys = () => sortKeys($state.snapshot(app.keyframes));

/**
 * Query. A keyframe that captures the scene as it is now.
 *
 * @param {number} t - Time for the keyframe
 * @returns {object} {t, pos, quat, nums, d}
 */
export function keyFromScene(t) {
  const scene = $state.snapshot(app.scene);
  return {t, pos: [...scene.camera.pos], quat: [...scene.camera.quat], nums: snapshotNumbers(scene), d: surfaceDistance()};
}

/**
 * Command. Writes a sampled camera and numbers into a scene object (mutates `scene`).
 *
 * @param {object} scene - Scene to change
 * @param {{pos: number[], quat: number[], nums: Object<string, number>}} sample - From sampleTrack
 */
function writeSample(scene, {pos, quat, nums}) {
  scene.camera.pos = pos;
  scene.camera.quat = quat;
  for (const [key, value] of Object.entries(nums)) {
    if (key.startsWith("a.")) { if (key.slice(2) in scene.pa) scene.pa[key.slice(2)] = value; }
    else if (key.startsWith("b.")) { if (key.slice(2) in scene.pb) scene.pb[key.slice(2)] = value; }
    else if (key in scene.n) scene.n[key] = value;
  }
}

/** Command. Writes a sampled camera and numbers into the live scene (no undo step; playback is not an edit). */
export const applySample = sample => writeSample(app.scene, sample);

/**
 * Query. A copy of the scene as the animation shows it at time t (the live scene is not changed). Used by video export.
 *
 * @param {number} t - Seconds
 * @returns {object} scene
 */
export function sceneAt(t) {
  const scene = structuredClone($state.snapshot(app.scene));
  const keys = sortedKeys();
  if (keys.length) writeSample(scene, sampleTrack(keys, t, {ease: app.animation.ease}));
  return scene;
}

/** Command. Jumps the scene to the animation at time t. */
export function applyTime(t) {
  const keys = sortedKeys();
  if (!keys.length) return;
  applySample(sampleTrack(keys, t, {ease: app.animation.ease}));
}

/** Query. Length of the animation: its set duration, or the last keyframe if that is later. */
export const endTime = () => app.keyframes.reduce((end, key) => Math.max(end, key.t), app.animation.duration);

/**
 * Command. Puts a keyframe into the list (replacing one at the same moment), selects it and records one undo step.
 *
 * @param {{t: number, pos: number[], quat: number[], nums: Object<string, number>, d: number}} key - The keyframe
 * @param {boolean} [show] - Also show the animation at the keyframe's time (before the undo step is recorded)
 * @returns {number} index of the new keyframe in sorted order
 */
function insertKeyframe(key, show = false) {
  const rest = app.keyframes.filter(other => Math.abs(other.t - key.t) > SAME_MOMENT_S);
  app.keyframes = sortKeys([...rest, key]);
  session.selectedKey = app.keyframes.findIndex(other => other.t === key.t);
  if (key.t > app.animation.duration) app.animation.duration = key.t;
  if (show) applyTime(key.t);
  commit();
  return session.selectedKey;
}

/**
 * Command. Adds a keyframe at the playhead from the current view, replacing one at the same moment.
 *
 * @returns {number} index of the new keyframe in sorted order
 */
export function addKeyframe() {
  return insertKeyframe(keyFromScene(app.animation.time));
}

/**
 * Command. Adds a keyframe at the playhead from a view captured earlier, then shows the animation there (so the view
 * now equals the new keyframe). Used when the view has already been overwritten by a scrub.
 *
 * @param {{pos: number[], quat: number[], nums: Object<string, number>, d: number}} view - From keyFromScene
 * @returns {number} index of the new keyframe in sorted order
 */
export function addKeyframeFromView(view) {
  return insertKeyframe({...view, t: app.animation.time}, true);
}

/** Command. Removes keyframe i. */
export function deleteKeyframe(i) {
  app.keyframes = app.keyframes.filter((_, index) => index !== i);
  session.selectedKey = Math.min(session.selectedKey, app.keyframes.length - 1);
  commit();
}

/** Command. Replaces keyframe i with the current view, keeping its time. */
export function updateKeyframe(i) {
  const t = app.keyframes[i].t;
  app.keyframes[i] = keyFromScene(t);
  commit();
}

/** Command. Moves keyframe i to time t and keeps the list sorted. Returns the new index. */
export function moveKeyframe(i, t) {
  const moved = {...$state.snapshot(app.keyframes[i]), t: Math.max(0, t)};
  const others = $state.snapshot(app.keyframes).filter((_, index) => index !== i);
  const sorted = sortKeys([...others, moved]);
  app.keyframes = sorted;
  session.selectedKey = sorted.indexOf(moved);
  return session.selectedKey;
}

/** Command. Shows keyframe i: the playhead goes there and the scene takes its camera and numbers. */
export function gotoKeyframe(i) {
  const key = app.keyframes[i];
  session.selectedKey = i;
  app.animation.time = key.t;
  applySample($state.snapshot(key));
}

let playFrame = 0, playLast = 0;

/** Command. One step of playback. */
function playTick(now) {
  if (!app.animation.playing) return;
  playFrame = requestAnimationFrame(playTick);
  const dt = Math.min((now - playLast) / 1000, MAX_PLAY_STEP_S);
  playLast = now;
  const end = endTime();
  let t = app.animation.time + dt;
  if (t >= end) {
    if (app.animation.loop) t = end > 0 ? t % end : 0;
    else { t = end; pause(); }
  }
  app.animation.time = t;
  applyTime(t);
}

/** Command. Plays the animation from the playhead (from the start if it is at the end). */
export function play() {
  if (app.keyframes.length < 2) { notify("Add at least two keyframes to play an animation."); return; }
  cancelFly();
  if (app.animation.time >= endTime()) app.animation.time = 0;
  app.animation.playing = true;
  playLast = performance.now();
  playFrame = requestAnimationFrame(playTick);
}

/** Command. Stops playback where it is. */
export function pause() {
  app.animation.playing = false;
  cancelAnimationFrame(playFrame);
}

/** Command. Plays or pauses. */
export function togglePlay() {
  if (app.animation.playing) pause(); else play();
}

/** Command. Moves the playhead and shows the animation there. */
export function seek(t) {
  app.animation.time = Math.max(0, t);
  applyTime(app.animation.time);
}

// -- bookmark jumps ------------------------------------------------------------------------------------------------------

let flyFrame = 0;

/** Command. Stops a running jump (any camera input does this). */
export function cancelFly() {
  cancelAnimationFrame(flyFrame);
  flyFrame = 0;
}

/**
 * Command. Moves smoothly from the current view to another scene's view. If the fractal itself differs, it switches at
 * once and only the camera travels.
 *
 * @param {object} scene - A complete scene (a plain object or a state proxy)
 */
export function flyTo(scene) {
  cancelFly();
  pause();
  const target = $state.snapshot(scene);
  const here = $state.snapshot(app.scene);
  const sameShape = here.a === target.a && here.b === target.b && here.hybridMode === target.hybridMode;
  const from = keyFromScene(0);
  const to = {t: FLY_SECONDS, pos: [...target.camera.pos], quat: [...target.camera.quat], nums: snapshotNumbers(target), d: surfaceDistance()};
  Object.assign(app.scene, {a: target.a, b: target.b, hybridMode: target.hybridMode, deMode: target.deMode, juliaOn: target.juliaOn, palette: target.palette, trap: target.trap, lighting: target.lighting, colors: {...target.colors}});
  if (!sameShape) { app.scene = structuredClone(target); commit(); return; }
  app.scene.camera.mode = target.camera.mode;
  app.scene.camera.pivot = target.camera.pivot;
  const started = performance.now();
  const step = now => {
    const t = Math.min((now - started) / 1000, FLY_SECONDS);
    applySample(sampleTrack([from, to], t, {ease: "stop"}));
    if (t < FLY_SECONDS) flyFrame = requestAnimationFrame(step); else { flyFrame = 0; commit(); }
  };
  flyFrame = requestAnimationFrame(step);
}

// -- bookmarks ---------------------------------------------------------------------------------------------------------

/** Command. Reads saved bookmarks from the browser. A failure is shown in the status bar. */
export function loadBookmarks() {
  try {
    const text = localStorage.getItem(BOOKMARK_KEY);
    app.bookmarks = text ? JSON.parse(text) : [];
  } catch (error) {
    notify(`Saved bookmarks could not be read: ${error.message}`, true);
  }
}

/** Command. Writes bookmarks to the browser. A failure is shown in the status bar. */
function storeBookmarks() {
  try {
    localStorage.setItem(BOOKMARK_KEY, JSON.stringify($state.snapshot(app.bookmarks)));
  } catch (error) {
    notify(`Bookmarks could not be saved in this browser: ${error.message}`, true);
  }
}

/**
 * Query. A small JPEG of the canvas, cropped to 16:9, as a data URL.
 *
 * @returns {string}
 */
function thumbnail() {
  const canvas = handles.canvas;
  const out = Object.assign(document.createElement("canvas"), {width: THUMB_W, height: THUMB_H});
  const ratio = THUMB_W / THUMB_H;
  const w = Math.min(canvas.width, canvas.height * ratio), h = w / ratio;
  out.getContext("2d").drawImage(canvas, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h, 0, 0, THUMB_W, THUMB_H);
  return out.toDataURL("image/jpeg", 0.8);
}

/**
 * Command. A new unique id for a bookmark. (crypto.randomUUID is missing on plain http pages, so the time and a random number are used.)
 *
 * @returns {string}
 */
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** Command. Saves the current view as a bookmark. */
export function addBookmark() {
  const scene = $state.snapshot(app.scene);
  const number = app.bookmarks.length + 1;
  app.bookmarks = [...app.bookmarks, {id: newId(), name: `${FORMULAS[scene.a].name} ${number}`, scene, thumb: thumbnail()}];
  storeBookmarks();
  notify("Bookmark saved.");
}

/** Command. Deletes a bookmark. */
export function removeBookmark(id) {
  app.bookmarks = app.bookmarks.filter(mark => mark.id !== id);
  storeBookmarks();
}

/** Command. Renames a bookmark. */
export function renameBookmark(id, name) {
  const mark = app.bookmarks.find(item => item.id === id);
  if (mark && name.trim()) mark.name = name.trim();
  storeBookmarks();
}

/** Command. Jumps to a bookmark. */
export function gotoBookmark(id) {
  const mark = app.bookmarks.find(item => item.id === id);
  if (mark) flyTo(mark.scene);
}

// -- documents and files -------------------------------------------------------------------------------------------------

/**
 * Command. Replaces the whole document (scene, keyframes, animation settings) and starts a fresh undo history.
 *
 * @param {{scene: object, keyframes?: object[], animation?: object}} doc - Parsed document
 */
export function loadDocument({scene, keyframes = [], animation = DEFAULT_ANIMATION}) {
  cancelFly();
  pause();
  app.scene = scene;
  app.keyframes = keyframes;
  app.animation = {...animation, time: 0, playing: false};
  session.selectedKey = -1;
  resetHistory();
  handles.engine?.invalidate();
}

/** Command. Starts an empty document with the default fractal. */
export function newDocument() {
  loadDocument({scene: defaultScene()});
  app.scene.camera = homeCamera(app.scene.a);
  resetHistory();
}

/** Query. A file-name-safe version of the scene name. */
export const fileStem = () => (app.scene.name || "scene").trim().replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "") || "scene";

/** Command. Saves the scene (camera, fractal, colours, light) as a file. */
export async function saveScene() {
  const text = serializeDocument($state.snapshot(app.scene), {bookmarks: $state.snapshot(app.bookmarks)});
  const saved = await saveBlob(`${fileStem()}.fractal.json`, new Blob([text], {type: "application/json"}), {description: "Penguin Fractals scene", accept: {"application/json": [".json"]}});
  if (saved) notify("Scene saved.");
}

/** Command. Saves the scene together with its keyframes and animation settings. */
export async function saveAnimation() {
  if (!app.keyframes.length) { notify("There are no keyframes yet. Add some in the timeline, or use Save scene."); return; }
  const text = serializeDocument($state.snapshot(app.scene), {animation: $state.snapshot(app.animation), keyframes: sortedKeys(), bookmarks: $state.snapshot(app.bookmarks)});
  const saved = await saveBlob(`${fileStem()}.animation.fractal.json`, new Blob([text], {type: "application/json"}), {description: "Penguin Fractals animation", accept: {"application/json": [".json"]}});
  if (saved) notify("Animation saved.");
}

/** Command. Asks for a file and opens it. Errors are shown in the status bar in plain words. */
export async function openFile() {
  const file = await openText(".json,application/json");
  if (!file) return;
  try {
    const parsed = parseDocument(file.text);
    loadDocument(parsed);
    if (parsed.bookmarks.length) {
      const known = new Set(app.bookmarks.map(mark => mark.id));
      app.bookmarks = [...app.bookmarks, ...parsed.bookmarks.filter(mark => !known.has(mark.id))];
      storeBookmarks();
    }
    notify(`Opened ${file.name}${parsed.keyframes.length ? ` with ${parsed.keyframes.length} keyframes` : ""}.`);
  } catch (error) {
    notify(`${file.name} could not be opened: ${error.message}`, true);
  }
}

// -- settings ------------------------------------------------------------------------------------------------------------------

/** Command. Reads render settings saved in this browser, if any. */
export function loadSettings() {
  try {
    const text = localStorage.getItem(SETTINGS_KEY);
    if (text) Object.assign(app.settings, JSON.parse(text));
  } catch (error) {
    notify(`Saved render settings could not be read: ${error.message}`, true);
  }
}

/** Command. Saves render settings in this browser. */
export function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify($state.snapshot(app.settings)));
  } catch (error) {
    notify(`Render settings could not be saved in this browser: ${error.message}`, true);
  }
}

/** Command. Puts the render settings back to their defaults. */
export function resetSettings() {
  Object.assign(app.settings, DEFAULT_SETTINGS);
  saveSettings();
}

/** Command. Moves the camera along its view direction by a distance (used by keys and the wheel). */
export function dolly(distance) {
  const {fwd} = basis(app.scene.camera.quat);
  app.scene.camera.pos = add(app.scene.camera.pos, mul(fwd, distance));
}

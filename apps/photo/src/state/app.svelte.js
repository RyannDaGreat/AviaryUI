// App-wide state: open documents, the current tool and its options, colours, theme and view toggles.
import {Editor} from "./editor.svelte.js";
import {sizeProblem} from "./render.js";

const params = new URLSearchParams(location.search);

/** Tool options, by tool id. Sizes are document pixels; opacity, flow and hardness are 0..1. */
const OPTIONS = {
  move: {autoSelect: true},
  marquee: {mode: "new", feather: 0, antialias: true},
  ellipse: {mode: "new", feather: 0, antialias: true},
  lasso: {mode: "new", feather: 0, antialias: true},
  polygon: {mode: "new", feather: 0, antialias: true},
  wand: {mode: "new", tolerance: 32, contiguous: true, sampleAll: false, antialias: true},
  crop: {ratio: "free", deletePixels: true},
  eyedropper: {sampleAll: true, size: 1},
  brush: {size: 24, hardness: 0.85, opacity: 1, flow: 1, spacing: 0.12, pressureSize: true, pressureOpacity: false, smoothing: 0.25},
  eraser: {size: 48, hardness: 0.7, opacity: 1, flow: 1, spacing: 0.12, pressureSize: true, pressureOpacity: false, smoothing: 0.25},
  clone: {size: 60, hardness: 0.5, opacity: 1, flow: 1, spacing: 0.1, aligned: true, sampleAll: true, pressureSize: true, pressureOpacity: false},
  heal: {size: 40, hardness: 0.5, opacity: 1, flow: 1, spacing: 0.1, aligned: true, sampleAll: true, pressureSize: true, pressureOpacity: false},
  gradient: {type: "linear", preset: "fg-bg", opacity: 1, reverse: false, dither: true},
  bucket: {tolerance: 32, contiguous: true, sampleAll: false, opacity: 1, antialias: true},
  text: {font: "Inter", size: 96, weight: 700, italic: false, align: "left", lineHeight: 1.15, tracking: 0},
  hand: {},
  zoom: {},
  transform: {},
};

const PANELS = ["layers", "adjust", "history", "navigator"];

/**
 * Pure function. The drawer panel a ?panel= address asks for: a known panel id, "layers" when absent, none otherwise.
 *
 * @example openPanel("history") // "history"
 * @example openPanel(null) // "layers"
 * @example openPanel("none") // null
 */
function openPanel(requested) {
  if (requested === null) return "layers";
  return PANELS.includes(requested) ? requested : null;
}

export const app = $state({
  editors: [],
  activeIndex: -1,
  tool: "brush",
  previousTool: "brush",  // where free transform returns to
  viewportSize: {w: 0, h: 0},  // the canvas view's size in CSS pixels (fit and centre need it)
  insets: {top: 0, right: 0, bottom: 0, left: 0},  // CSS pixels of the view that docked clusters and the open drawer cover: fit keeps the photo clear of them
  options: OPTIONS,
  fg: "#1f2a44",
  bg: "#ffffff",
  theme: params.get("theme") ?? "dark",
  family: params.get("family") ?? "graphite",
  grid: false,
  quickMask: false,
  spaceHeld: false,
  message: null,  // {text, kind: "info" | "error"} shown in the status line
  panel: openPanel(params.get("panel")),  // the open slide-over drawer: "layers" | "adjust" | "history" | "navigator" | null
  dialog: null,  // {id, props} of the open dialog, or null
  paletteOpen: false,
  lastFilter: null,  // {id, params} of the last filter applied from a dialog (Repeat last filter)
  cursor: {x: 0, y: 0, inside: false},  // pointer in document pixels, for the info cluster
  clipboard: null,  // {canvas, x, y}: the app's own copy buffer (works without a secure context)
  recents: [],  // names of demos opened this session
});

/** Query. The active editor, or null. */
export function activeEditor() {
  return app.editors[app.activeIndex] ?? null;
}

/**
 * Command. Open a document in a new tab and make it active.
 * @param {object} doc
 * @param {string} [label] - First history step
 * @returns {Editor}
 */
export function openDocument(doc, label = "Open") {
  const problem = sizeProblem(doc.width, doc.height);
  if (problem) throw new Error(`Cannot open a ${doc.width} × ${doc.height} picture. ${problem}`);
  const editor = new Editor(doc, label);
  app.editors.push(editor);
  app.activeIndex = app.editors.length - 1;
  return editor;
}

/** Command. Close a document tab by index. */
export function closeDocument(index) {
  app.editors.splice(index, 1);
  app.activeIndex = Math.min(app.activeIndex, app.editors.length - 1);
}

/** Command. Show a short message in the status bar (errors stay until the next message). */
export function notify(text, kind = "info") {
  app.message = {text, kind, at: Date.now()};
}

/** Command. Open a dialog by id (App.svelte maps ids to components). */
export function openDialog(id, props = {}) {
  app.dialog = {id, props};
}

/** Command. Close the open dialog. */
export function closeDialog() {
  app.dialog = null;
}

/** Command. Swap the foreground and background colours. */
export function swapColors() {
  [app.fg, app.bg] = [app.bg, app.fg];
}

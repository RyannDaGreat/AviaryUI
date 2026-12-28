// Selection tools: rectangle, ellipse, lasso, polygon lasso and magic wand. Drawing updates the selection live (no history
// step); letting go commits one step. Shift adds, Alt subtracts, both intersect; dragging inside an existing selection with
// the "new" mode moves its outline.
import {app, notify} from "../state/app.svelte.js";
import {makeCanvas, context2d} from "../engine/surface.js";
import {blurMask, combineMasks, ellipseMask, pathMask, rectMask, wandMask} from "../engine/selection.js";
import {rectFromPoints} from "../engine/rect.js";
import {compositeImage} from "../state/render.js";
import {setSelection} from "../commands/select.js";
import {shiftMask} from "./basic.svelte.js";
import SelectOverlay from "./SelectOverlay.svelte";

const MIN_DRAG = 2;  // a drag shorter than this (screen pixels) counts as a click
const CLOSE_DISTANCE = 8;  // screen pixels: a polygon closes when its last click is this near its first point
const LASSO_SPACING = 1.5;  // document pixels between recorded lasso points

/** Live drawing state the overlay reads: {kind, points (document pixels), cursor}. */
export const draft = $state({kind: null, points: [], cursor: null});

/**
 * Pure function. The combine mode for a pointer event: the option, or Shift (add), Alt (subtract), both (intersect).
 *
 * @example modeFor("new", {shift: true, alt: false}) // "add"
 * @example modeFor("new", {shift: false, alt: true}) // "subtract"
 * @example modeFor("new", {shift: true, alt: true}) // "intersect"
 * @example modeFor("add", {shift: false, alt: false}) // "add"
 */
export function modeFor(option, {shift, alt}) {
  return shift && alt ? "intersect" : shift ? "add" : alt ? "subtract" : option;
}

/**
 * Query (reads pixels). A document-sized straight RGBA image of the active layer, or of everything when sampling all layers.
 *
 * @param {import("../state/editor.svelte.js").Editor} editor
 * @param {boolean} sampleAll
 * @returns {ImageData|null} null when there is no active pixel layer
 */
export function documentImage(editor, sampleAll) {
  if (sampleAll) return compositeImage(editor);
  const surface = editor.active?.surface;
  if (!surface) return null;
  const canvas = makeCanvas(editor.doc.width, editor.doc.height);
  const ctx = context2d(canvas);
  ctx.drawImage(surface.canvas, surface.x, surface.y);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/** Command. Make a drag-a-shape tool: `shape(width, height, rect)` gives the mask for the dragged rectangle. */
function dragShapeTool(id, label, icon, shape) {
  let drag = null;
  return {
    cursor: () => "crosshair",
    down(ctx) {
      const {editor} = ctx, options = app.options[id], base = editor.doc.selection, mode = modeFor(options.mode, ctx);
      if (mode === "new" && base?.at(ctx.p.x, ctx.p.y) >= 0.5) { drag = {moving: true, start: ctx.p, before: editor.doc, base}; return; }
      drag = {start: ctx.p, before: editor.doc, base, mode, last: null};
    },
    move(ctx) {
      if (!drag) return;
      const {editor} = ctx;
      if (drag.moving) {
        const mask = shiftMask(drag.base, Math.round(ctx.p.x - drag.start.x), Math.round(ctx.p.y - drag.start.y));
        return editor.set({...drag.before, selection: mask});
      }
      const rect = rectFromPoints(drag.start, ctx.p);
      drag.last = rect;
      const {width, height} = editor.doc;
      let made = shape(width, height, rect);
      if (app.options[id].feather > 0) made = blurMask(made, app.options[id].feather / 2);
      editor.set({...drag.before, selection: combineMasks(drag.base, made, drag.mode)});
    },
    up(ctx) {
      if (!drag) return;
      const {editor} = ctx, state = drag;
      drag = null;
      if (state.moving) {
        if (editor.doc.selection !== state.base) editor.commit("Move selection outline", editor.doc, {icon: "mdi:cursor-move", before: state.before});
        return;
      }
      const tiny = !state.last || (state.last.w < MIN_DRAG && state.last.h < MIN_DRAG);
      if (tiny) {  // a plain click deselects, as in other editors
        editor.set(state.before);
        if (state.mode === "new" && state.before.selection) setSelection(editor, null, "Deselect", "mdi:select-off");
        return;
      }
      editor.commit(label, editor.doc, {icon, before: state.before});
    },
    cancel(editor) { if (drag) { editor.set(drag.before); drag = null; } },
  };
}

export const marquee = dragShapeTool("marquee", "Rectangular select", "mdi:selection", rectMask);
export const ellipse = dragShapeTool("ellipse", "Elliptical select", "mdi:selection-ellipse", ellipseMask);

/** Command. Finish a lasso or polygon: build the mask from the points and commit it. */
function finishPath(editor, base, mode, before, label, id) {
  const points = draft.points;
  draft.kind = null; draft.points = []; draft.cursor = null;
  if (points.length < 3) return editor.set(before);
  const options = app.options[id];
  let made = pathMask(editor.doc.width, editor.doc.height, points, options.antialias);
  if (options.feather > 0) made = blurMask(made, options.feather / 2);
  editor.set({...before, selection: combineMasks(base, made, mode)});
  editor.commit(label, editor.doc, {icon: "mdi:lasso", before});
}

let lasso_ = null;
export const lasso = {
  cursor: () => "crosshair",
  overlay: SelectOverlay,
  down(ctx) {
    const {editor} = ctx;
    lasso_ = {before: editor.doc, base: editor.doc.selection, mode: modeFor(app.options.lasso.mode, ctx)};
    draft.kind = "lasso"; draft.points = [{x: ctx.p.x, y: ctx.p.y}];
  },
  move(ctx) {
    if (!lasso_) return;
    for (const p of ctx.points) {
      const last = draft.points.at(-1);
      if (Math.hypot(p.x - last.x, p.y - last.y) >= LASSO_SPACING) draft.points.push({x: p.x, y: p.y});
    }
  },
  up(ctx) {
    if (!lasso_) return;
    const state = lasso_;
    lasso_ = null;
    finishPath(ctx.editor, state.base, state.mode, state.before, "Lasso", "lasso");
  },
  cancel(editor) { if (lasso_) { draft.kind = null; draft.points = []; editor.set(lasso_.before); lasso_ = null; } },
};

let polygon_ = null;
export const polygon = {
  cursor: () => "crosshair",
  overlay: SelectOverlay,
  down(ctx) {
    const {editor} = ctx;
    if (!polygon_) {
      polygon_ = {before: editor.doc, base: editor.doc.selection, mode: modeFor(app.options.polygon.mode, ctx)};
      draft.kind = "polygon"; draft.points = [];
    }
    const first = draft.points[0];
    if (first && draft.points.length >= 3 && Math.hypot((ctx.p.x - first.x) * editor.view.zoom, (ctx.p.y - first.y) * editor.view.zoom) <= CLOSE_DISTANCE) return this.commit(editor);
    draft.points.push({x: ctx.p.x, y: ctx.p.y});
  },
  hover(ctx) { if (polygon_) draft.cursor = {x: ctx.p.x, y: ctx.p.y}; },
  move(ctx) { if (polygon_) draft.cursor = {x: ctx.p.x, y: ctx.p.y}; },
  /** Command. Close the polygon (Enter, a click on its first point). */
  commit(editor) {
    if (!polygon_) return;
    const state = polygon_;
    polygon_ = null;
    finishPath(editor, state.base, state.mode, state.before, "Polygon select", "polygon");
  },
  cancel(editor) { if (polygon_) { draft.kind = null; draft.points = []; draft.cursor = null; polygon_ = null; editor.set(editor.doc); } },
  deactivate(editor) { this.commit(editor); },
  keydown(ctx, event) {
    if (event.key === "Enter" && polygon_) { this.commit(ctx.editor); return true; }
    if (event.key === "Escape" && polygon_) { this.cancel(ctx.editor); return true; }
    if (event.key === "Backspace" && polygon_) { draft.points.pop(); return true; }
    return false;
  },
};

export const wand = {
  cursor: () => "crosshair",
  down(ctx) {
    const {editor} = ctx, options = app.options.wand;
    const image = documentImage(editor, options.sampleAll);
    if (!image) return notify("Select a pixel layer, or turn on Sample all layers.", "error");
    let made = wandMask(image, ctx.p.x, ctx.p.y, options.tolerance, options.contiguous);
    if (options.antialias) made = blurMask(made, 0.6);
    const mode = modeFor(options.mode, ctx);
    if (made.empty && mode === "new") return setSelection(editor, null, "Deselect", "mdi:select-off");
    setSelection(editor, combineMasks(editor.doc.selection, made, mode), "Magic wand", "mdi:auto-fix");
  },
};


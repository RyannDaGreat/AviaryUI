// Gradient and paint bucket. The gradient draws into the stroke buffer while you drag (so it previews, and respects the
// selection and layer mask like a brush stroke) and merges as one history step. The bucket fills the area the magic wand
// would select with the foreground colour.
import {app, notify} from "../state/app.svelte.js";
import {blurMask, growMask, wandMask} from "../engine/selection.js";
import {GRADIENT_PRESETS, gradientTable, renderGradient, resolveStops} from "../engine/gradient.js";
import {rectIntersect, rectUnion} from "../engine/rect.js";
import {makeCanvas, context2d} from "../engine/surface.js";
import {beginStroke, coverDocument, endStroke, paintTarget} from "./stroke.js";
import {eyedropper} from "./basic.svelte.js";
import {documentImage} from "./select.svelte.js";
import {strokeColor} from "./brush.svelte.js";
import GradientOverlay from "./GradientOverlay.svelte";

const SNAP_STEP = Math.PI / 4;  // Shift snaps the gradient line to multiples of 45 degrees
const FILL_OVERLAP = 1;  // pixels: with "Smooth edges" the bucket fills this far past the matched area, under the antialiased rim of an outline (without it a light halo stays along every stroke)

/** The gradient line being dragged, in document pixels: the overlay draws it. */
export const line = $state({active: false, a: {x: 0, y: 0}, b: {x: 0, y: 0}});

/**
 * Pure function. A point snapped to the nearest multiple of 45 degrees around an origin, keeping its distance.
 *
 * @example snapAngle({x: 0, y: 0}, {x: 10, y: 1}) // {x: 10.04987562112089, y: 0}
 * @example snapAngle({x: 0, y: 0}, {x: 5, y: 5}) // {x: 5, y: 5}
 */
export function snapAngle(origin, point) {
  const dx = point.x - origin.x, dy = point.y - origin.y, length = Math.hypot(dx, dy);
  const angle = Math.round(Math.atan2(dy, dx) / SNAP_STEP) * SNAP_STEP;
  return {x: origin.x + Math.cos(angle) * length, y: origin.y + Math.sin(angle) * length};
}

/**
 * Pure function. The part of the document the viewport shows, in document pixels (clipped to the document), or null.
 *
 * @example visibleRect({zoom: 2, panX: 0, panY: 0}, {w: 200, h: 100}, 1000, 1000) // {x: 0, y: 0, w: 101, h: 51}
 */
export function visibleRect(view, viewport, width, height) {
  const x = Math.floor(-view.panX / view.zoom), y = Math.floor(-view.panY / view.zoom);
  return rectIntersect({x, y, w: Math.ceil(viewport.w / view.zoom) + 1, h: Math.ceil(viewport.h / view.zoom) + 1}, {x: 0, y: 0, w: width, h: height});
}

/** Query. The colour stops a gradient uses now: the preset with the foreground and background, grey when painting a mask. */
function currentStops(target) {
  const options = app.options.gradient, preset = GRADIENT_PRESETS.find(p => p.value === options.preset);
  const stops = resolveStops(preset.stops, app.fg, app.bg, options.reverse);
  return target === "mask" ? stops.map(s => { const v = Math.round(0.299 * s.r + 0.587 * s.g + 0.114 * s.b); return {...s, r: v, g: v, b: v}; }) : stops;
}

let drag = null;

/** Command (CPU). Draw the gradient into the stroke buffer over `rect` (document pixels). */
function paintGradient(drag, rect) {
  const options = app.options.gradient;
  const image = renderGradient(rect, options.type, drag.a, drag.b, gradientTable(currentStops(drag.stroke.target)), options.dither);
  drag.stroke.surface.ctx.putImageData(image, rect.x, rect.y);
  drag.stroke.surface.touch(rect);
  drag.stroke.dirty = rectUnion(drag.stroke.dirty, rect);
  drag.editor.touch();
}

export const gradient = {
  cursor: () => "crosshair",
  overlay: GradientOverlay,
  down(ctx) {
    if (ctx.alt) return eyedropper.pick(ctx, false);
    const {editor} = ctx;
    const stroke = beginStroke(editor, {mode: "paint", opacity: app.options.gradient.opacity});
    if (!stroke) return;
    drag = {editor, stroke, a: {x: ctx.p.x, y: ctx.p.y}, b: {x: ctx.p.x, y: ctx.p.y}};
    Object.assign(line, {active: true, a: drag.a, b: drag.b});
  },
  move(ctx) {
    if (!drag) return;
    drag.b = ctx.shift ? snapAngle(drag.a, ctx.p) : {x: ctx.p.x, y: ctx.p.y};
    line.b = drag.b;
    const rect = visibleRect(ctx.editor.view, app.viewportSize, ctx.editor.doc.width, ctx.editor.doc.height);
    if (rect) paintGradient(drag, rect);  // only what is on screen while dragging; the whole area when you let go
  },
  up(ctx) {
    if (!drag) return;
    const {editor, stroke} = drag;
    if (Math.hypot(drag.b.x - drag.a.x, drag.b.y - drag.a.y) < 1) { this.cancel(editor); return; }  // a click is not a gradient
    const bounds = editor.doc.selection?.bounds;
    const area = rectIntersect(bounds ?? {x: 0, y: 0, w: editor.doc.width, h: editor.doc.height}, {x: 0, y: 0, w: editor.doc.width, h: editor.doc.height});
    if (area) paintGradient(drag, area);
    line.active = false;
    drag = null;
    endStroke(editor, stroke, "Gradient", "mdi:gradient-horizontal");
  },
  cancel(editor) {
    if (!drag) return;
    editor.setScene({stroke: null});
    const {stroke} = drag;
    if (stroke.dirty) { stroke.surface.docContext().clearRect(stroke.dirty.x, stroke.dirty.y, stroke.dirty.w, stroke.dirty.h); stroke.surface.touch(stroke.dirty); }
    line.active = false;
    drag = null;
    editor.touch();
  },
};

/**
 * Command. Fill the area under the pointer (as the wand would select it) with the foreground colour, as one history step.
 *
 * @param {object} ctx - Tool context (tools/registry.js)
 */
function fillAt(ctx) {
  const {editor} = ctx, options = app.options.bucket, where = paintTarget(editor);
  if (where.error) return notify(where.error, "error");
  const image = documentImage(editor, options.sampleAll || where.target === "mask");
  if (!image) return notify("Select a pixel layer, or turn on Sample all layers.", "error");
  let area = wandMask(image, ctx.p.x, ctx.p.y, options.tolerance, options.contiguous);
  if (area.empty) return;
  if (options.antialias) area = blurMask(growMask(area, FILL_OVERLAP), 0.6);
  const {doc, surface} = coverDocument(editor, where.node, where.target);
  const color = makeCanvas(editor.doc.width, editor.doc.height), cctx = context2d(color);
  cctx.fillStyle = strokeColor(app.fg, where.target);
  cctx.fillRect(0, 0, color.width, color.height);
  cctx.globalCompositeOperation = "destination-in";
  cctx.drawImage(area.canvas(), 0, 0);
  if (editor.doc.selection) cctx.drawImage(editor.doc.selection.canvas(), 0, 0);
  const rect = rectIntersect(area.bounds, {x: 0, y: 0, w: editor.doc.width, h: editor.doc.height});
  editor.paint("Paint bucket", surface, rect, draw => {
    draw.globalAlpha = options.opacity;
    draw.drawImage(color, rect.x, rect.y, rect.w, rect.h, rect.x, rect.y, rect.w, rect.h);
  }, {icon: "mdi:format-color-fill", doc});
}

export const bucket = {
  cursor: () => "crosshair",
  down(ctx) {
    if (ctx.alt) return eyedropper.pick(ctx, false);
    fillAt(ctx);
  },
};

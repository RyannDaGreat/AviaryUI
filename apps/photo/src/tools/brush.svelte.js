// Brush and eraser: round dabs with hardness, spacing, flow and pen pressure, painted through the stroke buffer.
import {brushTip, dabShape, smoothPoint, spaceDabs} from "../engine/brush.js";
import {app} from "../state/app.svelte.js";
import {beginStroke, dab, endStroke} from "./stroke.js";
import {eyedropper} from "./basic.svelte.js";
import BrushOverlay from "./BrushOverlay.svelte";

/** Pointer state shared with the brush cursor overlay. */
export const cursor = $state({x: 0, y: 0, visible: false});

/**
 * Pure function. The CSS colour a stroke paints: the foreground, or its grey level when painting a mask.
 *
 * @example strokeColor("#ff0000", "mask") // "rgb(76,76,76)"
 * @example strokeColor("#ff0000", "pixels") // "#ff0000"
 */
export function strokeColor(fg, target) {
  if (target !== "mask") return fg;
  const n = parseInt(fg.slice(1), 16);
  const v = Math.round(0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255));
  return `rgb(${v},${v},${v})`;
}

/**
 * Pure function. Make a paint tool from its dab painter (shared by brush, eraser, clone and heal).
 *
 * @param {object} spec - {id, mode: "paint"|"erase", label, icon, paintDab(editor, stroke, dab, shape, options), start?, finish?}
 * @returns {object} tool with down/move/up/hover handlers
 */
export function paintTool(spec) {
  let stroke = null, last = null, smoothed = null, carry = 0;
  const options = () => app.options[spec.id];
  const paintTo = (editor, raw) => {
    smoothed = smoothPoint(smoothed, raw, options().smoothing ?? 0);
    const step = Math.max(1, options().size * options().spacing);
    const {dabs, carry: rest} = spaceDabs(last, smoothed, step, carry);
    carry = rest;
    for (const d of dabs) spec.paintDab(editor, stroke, d, dabShape(options(), d.p), options());
    last = smoothed;
  };
  return {
    overlay: BrushOverlay,
    cursor: () => "none",
    down(ctx) {
      if (spec.start && !spec.start(ctx)) return;
      stroke = beginStroke(ctx.editor, {mode: spec.mode, opacity: options().opacity});
      if (!stroke) return;
      if (stroke.target === "mask") stroke.mode = "paint";  // a mask is erased by painting the background grey
      stroke.color = strokeColor(spec.mode === "erase" ? app.bg : app.fg, stroke.target);
      last = smoothed = {x: ctx.p.x, y: ctx.p.y, p: ctx.pressure};
      carry = 0;
      spec.begin?.(ctx, stroke);
      spec.paintDab(ctx.editor, stroke, last, dabShape(options(), ctx.pressure), options());
    },
    move(ctx) {
      cursor.x = ctx.screen.x; cursor.y = ctx.screen.y; cursor.visible = true;
      if (!stroke) return;
      for (const point of ctx.points) paintTo(ctx.editor, point);
    },
    up(ctx) {
      if (!stroke) return;
      paintTo(ctx.editor, {x: ctx.p.x, y: ctx.p.y, p: last.p});
      endStroke(ctx.editor, stroke, spec.label, spec.icon, spec.finish ? (bctx, rect) => spec.finish(ctx.editor, stroke, bctx, rect) : null);
      stroke = null;
    },
    hover(ctx) { cursor.x = ctx.screen.x; cursor.y = ctx.screen.y; cursor.visible = true; },
    leave() { cursor.visible = false; },
    cancel(editor) { if (stroke) { editor.setScene({stroke: null}); stroke = null; } },
  };
}

/** Command (paints into the stroke buffer). A round dab in the stroke's colour. */
function roundDab(editor, stroke, d, shape, options) {
  const tip = brushTip(shape.diameter, options.hardness, stroke.color);
  const r = shape.diameter / 2;
  dab(editor, stroke, tip, d.x - r, d.y - r, shape.diameter, shape.diameter, shape.alpha);
}

/** Command. Alt+click samples a colour into the foreground instead of painting (returns false: no stroke). */
function pickWithAlt(ctx) {
  if (!ctx.alt) return true;
  eyedropper.pick(ctx, false);
  return false;
}

export const brush = paintTool({id: "brush", mode: "paint", label: "Brush", icon: "mdi:brush", start: pickWithAlt, paintDab: roundDab});
export const eraser = paintTool({id: "eraser", mode: "erase", label: "Eraser", icon: "mdi:eraser", paintDab: roundDab});

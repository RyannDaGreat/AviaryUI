// Free transform (Edit › Free transform, Ctrl+Alt+T). The active layer (or group) gets a box with eight handles: drag a
// handle to scale (Shift keeps the shape, Alt scales from the centre), drag outside a corner to rotate (Shift snaps to
// 15 degrees), drag inside to move. The layer shows the live result; Enter bakes it, Escape drops it.
import {app, notify} from "../state/app.svelte.js";
import {multiply, rotate, scale, translate} from "../engine/affine.js";
import {isUniformScale, transformNode} from "../engine/docOps.js";
import {rectUnion} from "../engine/rect.js";
import {updateNode, walk} from "../engine/doc.js";
import {selectTool} from "./registry.js";
import TransformOverlay from "./TransformOverlay.svelte";

const HANDLE_HIT = 9;  // screen pixels: a press this close to a handle grabs it
const ROTATE_ZONE = 28;  // screen pixels outside a corner where a press rotates
const ROTATE_SNAP = Math.PI / 12;  // 15 degrees
const MIN_SIDE = 1;  // pixels: a box with zero width or height has no inverse, so the transform could not be undone

/** Live box the overlay draws: its centre, size and angle in document pixels (open: a transform is in progress). */
export const session = $state({open: false, cx: 0, cy: 0, w: 1, h: 1, angle: 0});
let target = null;  // {node, rect}: what is being transformed and its original bounds (not reactive: nodes are not copied into state)
let drag = null;

/**
 * Pure function. The matrix (document → document) of a box state: the layer's original rectangle scaled to w × h, turned by
 * `angle` and centred on (cx, cy).
 *
 * @example boxMatrix({x: 0, y: 0, w: 10, h: 10}, {cx: 5, cy: 5, w: 10, h: 10, angle: 0}) // [1, 0, 0, 1, 0, 0]
 * @example boxMatrix({x: 0, y: 0, w: 10, h: 10}, {cx: 20, cy: 5, w: 20, h: 10, angle: 0}) // [2, 0, 0, 1, 10, 0]
 */
export function boxMatrix(rect, state) {
  const centred = translate(-(rect.x + rect.w / 2), -(rect.y + rect.h / 2));
  return multiply(translate(state.cx, state.cy), multiply(rotate(state.angle), multiply(scale(state.w / rect.w, state.h / rect.h), centred)));
}

/**
 * Pure function. A document point in the box's own axes (origin at its centre, x along its width).
 *
 * @example toLocal({cx: 10, cy: 10, angle: 0}, {x: 15, y: 12}) // {x: 5, y: 2}
 * @example toLocal({cx: 0, cy: 0, angle: Math.PI / 2}, {x: 0, y: 4}).x // 4
 */
export function toLocal(state, p) {
  const c = Math.cos(-state.angle), s = Math.sin(-state.angle), x = p.x - state.cx, y = p.y - state.cy;
  return {x: x * c - y * s, y: x * s + y * c};
}

/**
 * Pure function. The box after dragging handle (hx, hy) (each -1, 0 or 1: which edges move) to a point given in the box's own
 * axes. The opposite edge stays put, or the centre with `fromCentre`; `keep` holds the proportions (corners only).
 *
 * @returns {{cx:number, cy:number, w:number, h:number, angle:number}}
 *
 * @example dragHandle({cx: 5, cy: 5, w: 10, h: 10, angle: 0}, 1, 0, {x: 15, y: 0}, false, false) // {cx: 10, cy: 5, w: 20, h: 10, angle: 0}
 * @example dragHandle({cx: 5, cy: 5, w: 10, h: 10, angle: 0}, 1, 1, {x: 10, y: 5}, true, false) // {cx: 7.5, cy: 7.5, w: 15, h: 15, angle: 0}
 */
export function dragHandle(state, hx, hy, q, keep, fromCentre) {
  const anchor = {x: -hx * state.w / 2, y: -hy * state.h / 2};
  const span = (point, from, h, size) => h === 0 ? size : Math.max(MIN_SIDE, fromCentre ? Math.abs(point) * 2 : (point - from) * h);
  let w = span(q.x, anchor.x, hx, state.w), h = span(q.y, anchor.y, hy, state.h);
  if (keep && hx !== 0 && hy !== 0) {
    const factor = Math.max(w / state.w, h / state.h);
    w = state.w * factor; h = state.h * factor;
  }
  const local = fromCentre ? {x: 0, y: 0} : {x: hx === 0 ? 0 : anchor.x + hx * w / 2, y: hy === 0 ? 0 : anchor.y + hy * h / 2};
  const c = Math.cos(state.angle), s = Math.sin(state.angle);
  return {cx: state.cx + local.x * c - local.y * s, cy: state.cy + local.x * s + local.y * c, w, h, angle: state.angle};
}

/**
 * Pure function. The four corners then the four edge midpoints of a box, in document pixels, each with its handle (hx, hy).
 *
 * @example handlePoints({cx: 5, cy: 5, w: 10, h: 10, angle: 0})[0] // {hx: -1, hy: -1, x: 0, y: 0}
 */
export function handlePoints(state) {
  const c = Math.cos(state.angle), s = Math.sin(state.angle);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [1, 0], [0, 1], [-1, 0]].map(([hx, hy]) => {
    const x = hx * state.w / 2, y = hy * state.h / 2;
    return {hx, hy, x: state.cx + x * c - y * s, y: state.cy + x * s + y * c};
  });
}

/**
 * Pure function. What a press at a point would grab: a scale handle, the inside (move), the zone round a corner (rotate), or nothing.
 *
 * @param {object} state - The box
 * @param {{x:number,y:number}} p - Document pixels
 * @param {number} zoom - Screen pixels per document pixel
 * @returns {{kind: "scale", hx: number, hy: number}|{kind: "move"}|{kind: "rotate"}|null}
 *
 * @example grabAt({cx: 5, cy: 5, w: 10, h: 10, angle: 0}, {x: 10, y: 10}, 10) // {kind: "scale", hx: 1, hy: 1}
 * @example grabAt({cx: 5, cy: 5, w: 10, h: 10, angle: 0}, {x: 5, y: 5}, 10) // {kind: "move"}
 * @example grabAt({cx: 5, cy: 5, w: 10, h: 10, angle: 0}, {x: 100, y: 100}, 10) // null
 */
export function grabAt(state, p, zoom) {
  const points = handlePoints(state), near = (h, radius) => Math.hypot((h.x - p.x) * zoom, (h.y - p.y) * zoom) <= radius;
  const handle = points.find(h => near(h, HANDLE_HIT));
  if (handle) return {kind: "scale", hx: handle.hx, hy: handle.hy};
  const local = toLocal(state, p);
  if (Math.abs(local.x) <= state.w / 2 && Math.abs(local.y) <= state.h / 2) return {kind: "move"};
  return points.slice(0, 4).some(h => near(h, ROTATE_ZONE)) ? {kind: "rotate"} : null;
}

/** Pure function. The CSS cursor for a grab. @example grabCursor({kind: "scale", hx: 1, hy: 0}) // "ew-resize" */
export function grabCursor(grab) {
  if (!grab) return "default";
  if (grab.kind === "move") return "move";
  if (grab.kind === "rotate") return "alias";
  if (grab.hx === 0) return "ns-resize";
  if (grab.hy === 0) return "ew-resize";
  return grab.hx === grab.hy ? "nwse-resize" : "nesw-resize";
}

/**
 * Query. The bounds of a layer or group's pixels in document pixels, leaving out fully transparent margins (a layer made
 * by Layer via copy or by painting has a surface as big as the document; its box must hug what is drawn). Null when it has no pixels.
 */
function boundsOf(node) {
  let rect = null;
  for (const n of walk([node])) if (n.surface) rect = rectUnion(rect, n.surface.contentBounds());
  return rect;
}

/** Command. Show the live result on the photo (the compositor draws the node through the matrix). */
function preview(editor) {
  const ids = [...walk([target.node])].map(n => n.id);
  editor.setScene({transform: {layerId: ids.length === 1 ? ids[0] : null, ids, matrix: boxMatrix(target.rect, session)}});
}

/** Command. Close the transform. With `bake` the box is applied to the layer as one history step; otherwise it is dropped. */
function finish(editor, bake) {
  if (!session.open) return;
  const {node, rect} = target, m = boxMatrix(rect, session);
  editor.setScene({transform: null});
  session.open = false;
  target = null;
  drag = null;
  if (!bake) return;
  const changed = transformNode(node, m, isUniformScale(m));
  editor.commit("Free transform", {...editor.doc, layers: updateNode(editor.doc.layers, node.id, () => changed)}, {icon: "mdi:vector-square-edit"});
}

/** Command. Switch back to the tool used before the transform. */
function leave() {
  if (app.tool === "transform") selectTool(app.previousTool === "transform" ? "move" : app.previousTool);
}

export const transform = {
  overlay: TransformOverlay,
  cursor: ctx => (session.open && ctx ? grabCursor(drag ? {kind: drag.kind, hx: drag.hx, hy: drag.hy} : grabAt(session, ctx.p, ctx.editor.view.zoom)) : "default"),
  /** Command. Open a box round the active layer (called when the tool is chosen). */
  activate(editor) {
    const node = editor.active;
    const rect = node && node.kind !== "adjust" ? boundsOf(node) : null;
    if (!node || node.locked || !rect) {
      notify(!node ? "Select a layer to transform." : node.locked ? `“${node.name}” is locked.` : "This layer has no pixels to transform.", "error");
      leave();
      return;
    }
    target = {node, rect};
    Object.assign(session, {open: true, cx: rect.x + rect.w / 2, cy: rect.y + rect.h / 2, w: rect.w, h: rect.h, angle: 0});
  },
  down(ctx) {
    if (!session.open) return;
    const grab = grabAt(session, ctx.p, ctx.editor.view.zoom);
    if (!grab) return;
    drag = {...grab, from: ctx.p, angle: Math.atan2(ctx.p.y - session.cy, ctx.p.x - session.cx), start: {...session}};
  },
  move(ctx) {
    if (!drag) return;
    const p = ctx.p, start = drag.start;
    if (drag.kind === "move") Object.assign(session, {cx: start.cx + p.x - drag.from.x, cy: start.cy + p.y - drag.from.y});
    else if (drag.kind === "rotate") {
      const angle = start.angle + Math.atan2(p.y - start.cy, p.x - start.cx) - drag.angle;
      session.angle = ctx.shift ? Math.round(angle / ROTATE_SNAP) * ROTATE_SNAP : angle;
    } else Object.assign(session, dragHandle(start, drag.hx, drag.hy, toLocal(start, p), ctx.shift, ctx.alt));
    preview(ctx.editor);
  },
  up() { drag = null; },
  /** Command. Bake the transform and go back to the previous tool. */
  commit(editor) { finish(editor, true); leave(); },
  /** Command. Drop the transform and go back to the previous tool. */
  cancel(editor) { finish(editor, false); leave(); },
  /** Command. Choosing another tool bakes the transform (it shows in History, so nothing is lost silently). */
  deactivate(editor) { finish(editor, true); },
  keydown(ctx, event) {
    if (!session.open) return false;
    if (event.key === "Enter") { this.commit(ctx.editor); return true; }
    if (event.key === "Escape") { this.cancel(ctx.editor); return true; }
    return false;
  },
};

// Crop. Drag a box on the photo, adjust it by its handles or by dragging inside it, then Enter (or Apply) crops the canvas.
// The box may reach outside the picture: the canvas grows with transparent pixels. Escape, or choosing another tool, drops it.
import {app} from "../state/app.svelte.js";
import {cropTo} from "../commands/image.js";
import CropOverlay from "./CropOverlay.svelte";

const HANDLE_HIT = 9;  // screen pixels: a press this close to a handle grabs it
const MIN_SIDE = 1;  // pixels: a crop needs at least one pixel each way

/** The crop box in document pixels (whole numbers). active: a box exists. */
export const box = $state({active: false, x: 0, y: 0, w: 1, h: 1});
let drag = null;

/**
 * Pure function. The width : height a ratio option stands for, or null for "free".
 *
 * @example ratioOf("16:9", 100, 100) // 1.7777777777777777
 * @example ratioOf("original", 300, 200) // 1.5
 * @example ratioOf("free", 300, 200) // null
 */
export function ratioOf(option, docWidth, docHeight) {
  if (option === "free") return null;
  if (option === "original") return docWidth / docHeight;
  const [w, h] = option.split(":").map(Number);
  return w / h;
}

/**
 * Pure function. The eight handle positions of a box, corners first: {handle: [hx, hy], x, y}.
 *
 * @example cropHandles({x: 0, y: 0, w: 10, h: 6})[2] // {hx: 1, hy: 1, x: 10, y: 6}
 */
export function cropHandles({x, y, w, h}) {
  return [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [1, 0], [0, 1], [-1, 0]].map(([hx, hy]) => ({hx, hy, x: x + (hx + 1) * w / 2, y: y + (hy + 1) * h / 2}));
}

/**
 * Pure function. The box after dragging handle (hx, hy) to a point: the opposite edges stay put. With a ratio the box keeps
 * that shape (corners follow the pointer's larger move; an edge adds the other side from the centre line). Whole pixels.
 *
 * @example resizeBox({x: 0, y: 0, w: 10, h: 10}, 1, 1, {x: 20, y: 5}, null) // {x: 0, y: 0, w: 20, h: 5}
 * @example resizeBox({x: 0, y: 0, w: 10, h: 10}, 1, 1, {x: 20, y: 5}, 2) // {x: 0, y: 0, w: 20, h: 10}
 * @example resizeBox({x: 0, y: 0, w: 10, h: 10}, -1, 0, {x: -10, y: 5}, null) // {x: -10, y: 0, w: 20, h: 10}
 */
export function resizeBox(from, hx, hy, p, ratio) {
  let left = from.x, top = from.y, right = from.x + from.w, bottom = from.y + from.h;
  if (hx < 0) left = Math.min(Math.round(p.x), right - MIN_SIDE);
  if (hx > 0) right = Math.max(Math.round(p.x), left + MIN_SIDE);
  if (hy < 0) top = Math.min(Math.round(p.y), bottom - MIN_SIDE);
  if (hy > 0) bottom = Math.max(Math.round(p.y), top + MIN_SIDE);
  if (ratio) {
    let w = right - left, h = bottom - top;
    if (hx !== 0 && (hy === 0 || w / ratio >= h)) h = Math.max(MIN_SIDE, Math.round(w / ratio));
    else w = Math.max(MIN_SIDE, Math.round(h * ratio));
    if (hx < 0) left = right - w; else right = left + w;
    if (hy < 0) top = bottom - h; else if (hy > 0) bottom = top + h;
    else { const mid = Math.round((from.y * 2 + from.h) / 2); top = Math.round(mid - h / 2); bottom = top + h; }
    if (hx === 0) { const mid = Math.round((from.x * 2 + from.w) / 2); left = Math.round(mid - w / 2); right = left + w; }
  }
  return {x: left, y: top, w: right - left, h: bottom - top};
}

/** Command. Drop the box and any drag. */
function clear() {
  box.active = false;
  drag = null;
}

/** Query. The handle under a point (screen distance), or null. */
function handleAt(p, zoom) {
  return cropHandles(box).find(h => Math.hypot((h.x - p.x) * zoom, (h.y - p.y) * zoom) <= HANDLE_HIT) ?? null;
}

export const crop = {
  overlay: CropOverlay,
  cursor: () => "crosshair",
  down(ctx) {
    const {editor, p} = ctx, zoom = editor.view.zoom;
    const handle = box.active && handleAt(p, zoom);
    if (handle) drag = {kind: "resize", hx: handle.hx, hy: handle.hy, from: {...box}};
    else if (box.active && p.x >= box.x && p.y >= box.y && p.x < box.x + box.w && p.y < box.y + box.h) drag = {kind: "move", at: p, from: {...box}};
    else drag = {kind: "new", at: {x: Math.round(p.x), y: Math.round(p.y)}};
  },
  move(ctx) {
    if (!drag) return;
    const {editor, p} = ctx, ratio = ratioOf(app.options.crop.ratio, editor.doc.width, editor.doc.height);
    if (drag.kind === "move") Object.assign(box, {x: drag.from.x + Math.round(p.x - drag.at.x), y: drag.from.y + Math.round(p.y - drag.at.y)});
    else if (drag.kind === "resize") Object.assign(box, {active: true, ...resizeBox(drag.from, drag.hx, drag.hy, p, ratio)});
    else {
      const hx = p.x < drag.at.x ? -1 : 1, hy = p.y < drag.at.y ? -1 : 1;
      Object.assign(box, {active: true, ...resizeBox({x: drag.at.x, y: drag.at.y, w: MIN_SIDE, h: MIN_SIDE}, hx, hy, p, ratio)});
    }
  },
  up() { drag = null; },
  /** Command. Crop the canvas to the box. */
  commit(editor) {
    if (!box.active) return;
    const rect = {x: box.x, y: box.y, w: box.w, h: box.h};
    clear();
    cropTo(editor, rect, app.options.crop.deletePixels);
  },
  /** Command. Drop the box. */
  cancel() { clear(); },
  deactivate() { clear(); },
  /** Command. A change of ratio reshapes the open box. */
  optionChanged(editor, key) {
    if (key !== "ratio" || !box.active) return;
    const ratio = ratioOf(app.options.crop.ratio, editor.doc.width, editor.doc.height);
    if (ratio) Object.assign(box, resizeBox({...box}, 1, 1, {x: box.x + box.w, y: box.y + box.h}, ratio));
  },
  keydown(ctx, event) {
    if (event.key === "Enter" && box.active) { this.commit(ctx.editor); return true; }
    if (event.key === "Escape" && box.active) { this.cancel(); return true; }
    return false;
  },
};

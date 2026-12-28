// Shared painting plumbing: where a stroke paints (layer pixels or the layer mask), the live stroke buffer, and the
// merge into the layer as one undoable step. Brush, eraser, clone and heal all paint through this.
import {Surface} from "../engine/surface.js";
import {rectIntersect, rectInflate, rectUnion} from "../engine/rect.js";
import {updateNode} from "../engine/doc.js";
import {notify} from "../state/app.svelte.js";

const strokeBuffers = new WeakMap();  // editor → document-sized Surface reused by every stroke

/**
 * Query. What a paint tool would paint into: {node, target: "pixels"|"mask"} or {error} with a message for the user.
 * Masks are painted when the editor is in mask mode, and always for layers without pixels (adjustments, groups, fills).
 *
 * @param {import("../state/editor.svelte.js").Editor} editor
 */
export function paintTarget(editor) {
  const node = editor.active;
  if (!node) return {error: "Select a layer to paint on."};
  if (!node.visible) return {error: `“${node.name}” is hidden. Show it to paint on it.`};
  if (node.locked) return {error: `“${node.name}” is locked.`};
  const wantsMask = (editor.maskMode && Boolean(node.mask)) || node.kind !== "raster";  // mask mode left on after undoing "Add layer mask" must not block painting pixels
  if (wantsMask) {
    if (node.mask) return {node, target: "mask"};
    if (node.kind === "text") return {error: "Text layers stay editable: use Layer › Rasterize to paint on one."};
    return {error: `“${node.name}” has no pixels. Add a layer mask to paint on it.`};
  }
  return {node, target: "pixels"};
}

/**
 * Command. Make sure the node's target surface covers the whole document (a moved or small layer grows), so paint
 * never falls off its edge. Returns the document to use and the surface; the document is new when the surface grew.
 */
export function coverDocument(editor, node, target) {
  const key = target === "mask" ? "mask" : "surface";
  const surface = node[key];
  const docRect = {x: 0, y: 0, w: editor.doc.width, h: editor.doc.height};
  const union = rectUnion(surface.rect, docRect);
  if (union.x === surface.x && union.y === surface.y && union.w === surface.width && union.h === surface.height) return {doc: editor.doc, surface};
  const grown = surface.resized(union);
  if (key === "mask" && node.maskOutside > 0) {
    const ctx = grown.docContext();  // the mask's outside value fills the new area, so the grown mask looks the same
    ctx.save();
    ctx.globalCompositeOperation = "destination-over";
    const v = Math.round(node.maskOutside * 255);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(union.x, union.y, union.w, union.h);
    ctx.restore();
    grown.touch();
  }
  const doc = {...editor.doc, layers: updateNode(editor.doc.layers, node.id, n => ({...n, [key]: grown}))};
  return {doc, surface: grown};
}

/**
 * Command. The editor's stroke buffer (document-sized, transparent).
 * @returns {Surface}
 */
export function strokeBuffer(editor) {
  let buffer = strokeBuffers.get(editor);
  if (!buffer || buffer.width !== editor.doc.width || buffer.height !== editor.doc.height) {
    buffer = new Surface(editor.doc.width, editor.doc.height);
    strokeBuffers.set(editor, buffer);
  }
  return buffer;
}

/**
 * Command. Start a live stroke. Returns null (after telling the user why) when there is nothing to paint on.
 *
 * @param {object} editor
 * @param {{mode: "paint"|"erase", opacity: number}} options
 * @returns {{node, target, surface, dirty, mode, opacity, doc}|null}
 */
export function beginStroke(editor, {mode, opacity}) {
  const where = paintTarget(editor);
  if (where.error) { notify(where.error, "error"); return null; }
  const buffer = strokeBuffer(editor);
  const stroke = {layerId: where.node.id, node: where.node, target: where.target, surface: buffer, dirty: null, mode, opacity, selection: editor.doc.selection};
  editor.setScene({stroke});
  return stroke;
}

/**
 * Command. Draw a dab into the stroke buffer and note its area.
 * @param {object} editor
 * @param {object} stroke
 * @param {CanvasImageSource} image
 * @param {number} x - Left in document pixels
 * @param {number} y - Top in document pixels
 * @param {number} w
 * @param {number} h
 * @param {number} alpha
 */
export function dab(editor, stroke, image, x, y, w, h, alpha) {
  const ctx = stroke.surface.docContext();
  ctx.globalAlpha = alpha;
  ctx.drawImage(image, x, y, w, h);
  ctx.globalAlpha = 1;
  const rect = rectIntersect(rectInflate({x, y, w, h}, 1), {x: 0, y: 0, w: editor.doc.width, h: editor.doc.height});
  if (!rect) return;
  stroke.surface.touch(rect);
  stroke.dirty = rectUnion(stroke.dirty, rect);
  editor.touch();
}

/**
 * Command. Merge the stroke into its layer (or mask) as one history step and clear the buffer.
 *
 * @param {object} editor
 * @param {object} stroke
 * @param {string} label - History label
 * @param {string} icon
 * @param {(ctx: CanvasRenderingContext2D, rect: object) => void} [prepare] - Rewrites the buffer before merging (healing)
 */
export function endStroke(editor, stroke, label, icon, prepare = null) {
  editor.setScene({stroke: null});
  const rect = stroke.dirty;
  if (!rect) return;
  const buffer = stroke.surface;
  const bctx = buffer.docContext();
  if (prepare) prepare(bctx, rect);
  if (stroke.selection) {
    bctx.save();
    bctx.globalCompositeOperation = "destination-in";
    bctx.drawImage(stroke.selection.canvas(), rect.x, rect.y, rect.w, rect.h, rect.x, rect.y, rect.w, rect.h);
    bctx.restore();
  }
  const node = editor.active;
  const {doc, surface} = coverDocument(editor, node, stroke.target);
  editor.paint(label, surface, rect, ctx => {
    ctx.globalAlpha = stroke.opacity;
    ctx.globalCompositeOperation = stroke.mode === "erase" ? "destination-out" : "source-over";
    ctx.drawImage(buffer.canvas, rect.x, rect.y, rect.w, rect.h, rect.x, rect.y, rect.w, rect.h);
  }, {icon, doc});
  bctx.clearRect(rect.x, rect.y, rect.w, rect.h);
  buffer.touch(rect);
}

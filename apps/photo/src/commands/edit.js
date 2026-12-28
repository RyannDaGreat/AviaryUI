// Edit commands: undo, redo, clipboard, fill, clear, free transform, flip layer.
import {app, notify} from "../state/app.svelte.js";
import {coverDocument, paintTarget} from "../tools/stroke.js";
import {strokeColor} from "../tools/brush.svelte.js";
import {Surface, makeCanvas, context2d} from "../engine/surface.js";
import {rasterNode, updateNode, uniqueName} from "../engine/doc.js";
import {canvasBlob, imageToCanvas} from "../engine/io.js";
import {compositeImage} from "../state/render.js";
import {addNode} from "./layer.js";
import {selectTool} from "../tools/registry.js";

/**
 * Command. Fill the selection (or the whole layer) of the active paint target with a colour, or clear it.
 * @param {object} editor
 * @param {string|null} color - CSS colour, or null to clear to transparent
 */
export function fillSelection(editor, color) {
  const where = paintTarget(editor);
  if (where.error) return notify(where.error, "error");
  const {doc, surface} = coverDocument(editor, where.node, where.target);
  const selection = editor.doc.selection;
  const rect = selection?.bounds ?? {x: 0, y: 0, w: editor.doc.width, h: editor.doc.height};
  const ink = color === null && where.target === "mask" ? strokeColor("#000000", "mask") : color && strokeColor(color, where.target);
  editor.paint(color === null ? "Clear" : "Fill", surface, rect, ctx => {
    ctx.beginPath();
    ctx.rect(rect.x, rect.y, rect.w, rect.h);
    ctx.clip();
    const layer = document.createElement("canvas");
    layer.width = editor.doc.width; layer.height = editor.doc.height;
    const lctx = layer.getContext("2d");
    lctx.fillStyle = ink ?? "#000";
    lctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    if (selection) { lctx.globalCompositeOperation = "destination-in"; lctx.drawImage(selection.canvas(), 0, 0); }
    ctx.globalCompositeOperation = color === null && where.target !== "mask" ? "destination-out" : "source-over";
    ctx.drawImage(layer, 0, 0);
  }, {icon: color === null ? "mdi:eraser-variant" : "mdi:format-color-fill", doc});
}

/**
 * Command. Copy pixels to the app's clipboard (and to the system clipboard where the browser allows it): the selection, or the
 * whole image area, from the active layer or from the merged picture.
 *
 * @param {object} editor
 * @param {boolean} merged - Copy what is visible, not just the active layer
 * @returns {{canvas: HTMLCanvasElement, x: number, y: number}|null}
 */
export function copyPixels(editor, merged) {
  const {width, height, selection} = editor.doc;
  const node = editor.active;
  if (!merged && !node?.surface) { notify("Select a pixel layer to copy from, or use Copy merged.", "error"); return null; }
  const rect = selection?.bounds ?? {x: 0, y: 0, w: width, h: height};
  const source = makeCanvas(width, height), sctx = context2d(source);
  if (merged) sctx.putImageData(compositeImage(editor), 0, 0);
  else sctx.drawImage(node.surface.canvas, node.surface.x, node.surface.y);
  if (selection) { sctx.globalCompositeOperation = "destination-in"; sctx.drawImage(selection.canvas(), 0, 0); }
  const canvas = makeCanvas(rect.w, rect.h);
  context2d(canvas).drawImage(source, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);
  app.clipboard = {canvas, x: rect.x, y: rect.y};
  return app.clipboard;
}

/** Command (async). Put the app's clipboard image on the system clipboard when the browser allows it; says so when it does not. */
async function toSystemClipboard(verb) {
  if (!navigator.clipboard?.write || !window.isSecureContext) return notify(`${verb}. The system clipboard needs https, so this is kept inside Penguin Photo (paste works here).`);
  await navigator.clipboard.write([new ClipboardItem({"image/png": canvasBlob(app.clipboard.canvas)})]);
  notify(`${verb} to the clipboard.`);
}

/** Command (async). Copy or cut. */
async function copy(editor, {merged = false, cut = false} = {}) {
  if (!copyPixels(editor, merged)) return;
  if (cut) fillSelection(editor, null);
  await toSystemClipboard(cut ? "Cut" : "Copied");
}

/** Command. Paste the app's clipboard as a new layer, where it was copied from (or centred when that is outside the image). */
export function pasteCanvas(editor, canvas, x = null, y = null) {
  const inside = x !== null && x >= 0 && y >= 0 && x + canvas.width <= editor.doc.width && y + canvas.height <= editor.doc.height;
  const surface = Surface.fromImage(canvas, inside ? x : Math.round((editor.doc.width - canvas.width) / 2), inside ? y : Math.round((editor.doc.height - canvas.height) / 2));
  addNode(editor, rasterNode(uniqueName(editor.doc.layers, "Pasted"), surface), "Paste", "mdi:content-paste");
}

/**
 * Command (async). Paste: the system clipboard's image when the browser lets the page read it, else the app's own
 * clipboard. A declined read permission is the one error that falls back; it is reported when nothing is kept in the app either.
 */
async function paste(editor) {
  let declined = false;
  if (navigator.clipboard?.read && window.isSecureContext) {
    try {
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find(t => t.startsWith("image/"));
        if (type) { const bitmap = await createImageBitmap(await item.getType(type)); return pasteCanvas(editor, imageToCanvas(drawBitmap(bitmap))); }
      }
    } catch (error) {
      if (error.name !== "NotAllowedError") throw error;
      declined = true;
    }
  }
  if (!app.clipboard) return notify(declined ? "The browser would not let Penguin Photo read the clipboard. Press Ctrl+V on the picture instead." : "Nothing to paste. Copy first, or press Ctrl+V to paste an image from outside.", "error");
  pasteCanvas(editor, app.clipboard.canvas, app.clipboard.x, app.clipboard.y);
}

/** Command. A bitmap as straight-alpha ImageData. */
function drawBitmap(bitmap) {
  const canvas = makeCanvas(bitmap.width, bitmap.height), ctx = context2d(canvas);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/** Command. Mirror the active layer's pixels across the document's centre line. */
function flipLayer(editor, horizontal) {
  const node = editor.active;
  if (!node?.surface || node.locked) return notify("Select a pixel layer that is not locked to flip it.", "error");
  const {width, height} = editor.doc, s = node.surface;
  const flipped = new Surface(s.width, s.height, horizontal ? width - s.x - s.width : s.x, horizontal ? s.y : height - s.y - s.height);
  flipped.ctx.setTransform(horizontal ? -1 : 1, 0, 0, horizontal ? 1 : -1, horizontal ? s.width : 0, horizontal ? 0 : s.height);
  flipped.ctx.drawImage(s.canvas, 0, 0);
  flipped.ctx.setTransform(1, 0, 0, 1, 0, 0);
  flipped.touch();
  editor.commit(horizontal ? "Flip layer horizontally" : "Flip layer vertically", {...editor.doc, layers: updateNode(editor.doc.layers, node.id, n => ({...n, surface: flipped}))}, {icon: "mdi:flip-horizontal"});
}

export const EDIT_COMMANDS = {
  "edit.undo": {label: "Undo", shortcut: "Mod+Z", icon: "mdi:undo", bar: true, enabled: editor => editor.index > 0, run: editor => editor.undo()},
  "edit.redo": {label: "Redo", shortcut: "Shift+Mod+Z", alsoShortcuts: ["Mod+Y"], icon: "mdi:redo", bar: true, enabled: editor => editor.index < editor.entries.length - 1, run: editor => editor.redo()},
  "edit.cut": {label: "Cut", shortcut: "Mod+X", icon: "mdi:content-cut", run: editor => copy(editor, {cut: true})},
  "edit.copy": {label: "Copy", shortcut: "Mod+C", icon: "mdi:content-copy", run: editor => copy(editor)},
  "edit.copyMerged": {label: "Copy merged", shortcut: "Shift+Mod+C", icon: "mdi:layers-triple-outline", run: editor => copy(editor, {merged: true})},
  "edit.paste": {label: "Paste", icon: "mdi:content-paste", displayKeys: ["Mod", "V"], run: paste},  // Mod+V is the browser's paste event (App.svelte), the only way to read the clipboard over plain http
  "edit.fillFg": {label: "Fill with foreground", shortcut: "Alt+Backspace", icon: "mdi:format-color-fill", run: editor => fillSelection(editor, app.fg)},
  "edit.fillBg": {label: "Fill with background", shortcut: "Mod+Backspace", icon: "mdi:format-color-fill", run: editor => fillSelection(editor, app.bg)},
  "edit.clear": {label: "Clear", shortcut: "Delete", alsoShortcuts: ["Backspace"], icon: "mdi:eraser-variant", run: editor => fillSelection(editor, null)},
  "edit.transform": {label: "Free transform", shortcut: "Alt+Mod+T", icon: "mdi:vector-square-edit", enabled: editor => Boolean(editor.active), run: () => { app.previousTool = app.tool === "transform" ? app.previousTool : app.tool; selectTool("transform"); }},
  "edit.flipLayerH": {label: "Flip layer horizontally", icon: "mdi:flip-horizontal", enabled: editor => Boolean(editor.active?.surface), run: editor => flipLayer(editor, true)},
  "edit.flipLayerV": {label: "Flip layer vertically", icon: "mdi:flip-vertical", enabled: editor => Boolean(editor.active?.surface), run: editor => flipLayer(editor, false)},
};

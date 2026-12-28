// Image commands: canvas size, image size, crop to selection, trim, rotate, flip, invert, desaturate.
import {notify, openDialog} from "../state/app.svelte.js";
import {compositeImage} from "../state/render.js";
import {applyFilter} from "./filter.js";
import {fitView} from "./view.js";
import {orientation, resizeCanvas, scaleDocument, transformDocument} from "../engine/docOps.js";

/**
 * Pure function. The tight rectangle around pixels with any alpha in straight RGBA data, or null when all are transparent.
 *
 * @param {{width:number, height:number, data: Uint8ClampedArray}} image
 * @returns {{x:number,y:number,w:number,h:number}|null}
 *
 * @example opaqueBounds({width: 3, height: 2, data: new Uint8ClampedArray([0,0,0,0, 0,0,0,0, 0,0,0,0,  0,0,0,0, 9,9,9,255, 0,0,0,0])}) // {x: 1, y: 1, w: 1, h: 1}
 */
export function opaqueBounds({width, height, data}) {
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[(y * width + x) * 4 + 3] === 0) continue;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    maxY = y;
  }
  return maxX < 0 ? null : {x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1};
}

/** Command. Replace the document by a changed one as a history step, and refit the view (its size changed). */
function replaceDocument(editor, label, doc, icon) {
  editor.commit(label, doc, {icon});
  fitView(editor);
}

/**
 * Command. Crop the canvas to a rectangle of the document; pixels outside it are removed from every layer.
 *
 * @param {import("../state/editor.svelte.js").Editor} editor
 * @param {{x:number,y:number,w:number,h:number}} rect
 * @param {boolean} [deletePixels] - false keeps pixels outside the new canvas in their layers (hidden, still there)
 */
export function cropTo(editor, rect, deletePixels = true) {
  const doc = resizeCanvas(editor.doc, rect.w, rect.h, -rect.x, -rect.y);
  if (deletePixels) {
    const clip = surface => surface.resized({x: 0, y: 0, w: rect.w, h: rect.h});
    const trim = node => ({...node, surface: node.surface && clip(node.surface), mask: node.mask && clip(node.mask), children: node.children?.map(trim)});
    doc.layers = doc.layers.map(trim);
  }
  replaceDocument(editor, "Crop", doc, "mdi:crop");
}

const orient = (kind, label, icon) => editor => {
  const {matrix, width, height} = orientation(kind, editor.doc.width, editor.doc.height);
  replaceDocument(editor, label, transformDocument(editor.doc, matrix, width, height), icon);
};

export const IMAGE_COMMANDS = {
  "image.canvasSize": {label: "Canvas size…", shortcut: "Alt+Mod+C", icon: "mdi:resize", run: () => openDialog("canvasSize")},
  "image.imageSize": {label: "Image size…", shortcut: "Alt+Mod+I", icon: "mdi:image-size-select-large", run: () => openDialog("imageSize")},
  "image.cropToSelection": {label: "Crop to selection", icon: "mdi:crop", enabled: editor => Boolean(editor.doc.selection), run: editor => cropTo(editor, editor.doc.selection.bounds)},
  "image.trim": {label: "Trim transparent edges", icon: "mdi:image-filter-center-focus", run: editor => {
    const bounds = opaqueBounds(compositeImage(editor));
    if (!bounds) return notify("The image is fully transparent: nothing to keep.", "error");
    if (bounds.w === editor.doc.width && bounds.h === editor.doc.height) return notify("There are no transparent edges to trim.");
    cropTo(editor, bounds);
  }},
  "image.rotateCw": {label: "Rotate 90° clockwise", icon: "mdi:rotate-right", run: orient("cw", "Rotate 90° clockwise", "mdi:rotate-right")},
  "image.rotateCcw": {label: "Rotate 90° counter-clockwise", icon: "mdi:rotate-left", run: orient("ccw", "Rotate 90° counter-clockwise", "mdi:rotate-left")},
  "image.rotate180": {label: "Rotate 180°", icon: "mdi:rotate-3d-variant", run: orient("180", "Rotate 180°", "mdi:rotate-3d-variant")},
  "image.flipH": {label: "Flip canvas horizontally", icon: "mdi:flip-horizontal", run: orient("flipH", "Flip canvas horizontally", "mdi:flip-horizontal")},
  "image.flipV": {label: "Flip canvas vertically", icon: "mdi:flip-vertical", run: orient("flipV", "Flip canvas vertically", "mdi:flip-vertical")},
  "image.invert": {label: "Invert colours", shortcut: "Mod+I", icon: "mdi:invert-colors", enabled: editor => Boolean(editor.active), run: editor => applyFilter(editor, "invert")},
  "image.desaturate": {label: "Desaturate", shortcut: "Shift+Mod+U", icon: "mdi:water-off-outline", enabled: editor => Boolean(editor.active), run: editor => applyFilter(editor, "desaturate")},
};

export {replaceDocument, scaleDocument, resizeCanvas};

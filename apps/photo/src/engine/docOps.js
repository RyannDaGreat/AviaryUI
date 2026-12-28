// Whole-document operations: resize the canvas (crop, extend), scale the image, rotate and flip. Each returns a new document;
// surfaces are copied, never changed, so the old document stays valid for undo.
import {Surface, makeCanvas, context2d} from "./surface.js";
import {Mask} from "./mask.js";
import {multiply, translate, transformedBounds, IDENTITY} from "./affine.js";
import {renderText} from "./text.js";

const EXACT = 1e-6;  // matrix entries closer than this to a whole number count as whole (90° turns produce 6e-17 noise)

/**
 * Pure function. A rectangle snapped outward to whole pixels, ignoring float noise of up to EXACT.
 *
 * @example snapRect({x: 0.0000000001, y: 1.9999999999, w: 10.00000000001, h: 3}) // {x: 0, y: 2, w: 10, h: 3}
 * @example snapRect({x: 0.4, y: 0, w: 1.2, h: 1}) // {x: 0, y: 0, w: 2, h: 1}
 */
export function snapRect({x, y, w, h}) {
  const x0 = Math.floor(x + EXACT), y0 = Math.floor(y + EXACT);
  return {x: x0, y: y0, w: Math.max(1, Math.ceil(x + w - EXACT) - x0), h: Math.max(1, Math.ceil(y + h - EXACT) - y0)};
}

/**
 * Pure function. True when a matrix is a plain scale and move (no rotation, no flip): text can then be re-rendered at a new size.
 *
 * @example isUniformScale([2, 0, 0, 2, 5, 5]) // true
 * @example isUniformScale([0, 1, -1, 0, 0, 0]) // false
 * @example isUniformScale([-1, 0, 0, 1, 0, 0]) // false
 */
export function isUniformScale(m) {
  return Math.abs(m[1]) < EXACT && Math.abs(m[2]) < EXACT && m[0] > 0 && Math.abs(m[0] - m[3]) < EXACT;
}

/**
 * Command. A surface drawn through a matrix (document pixels → document pixels) into a new surface sized to fit the result.
 *
 * @param {Surface} surface
 * @param {number[]} m - [a, b, c, d, e, f]
 * @returns {Surface}
 */
export function transformSurface(surface, m) {
  const full = multiply(m, translate(surface.x, surface.y));
  const rect = snapRect(transformedBounds(full, surface.width, surface.height));
  const out = new Surface(rect.w, rect.h, rect.x, rect.y);
  const ctx = out.ctx;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.setTransform(...multiply(translate(-rect.x, -rect.y), full));
  ctx.drawImage(surface.canvas, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  out.touch();
  return out;
}

/**
 * Command. A selection mask drawn through a matrix into a document of a new size (null stays null).
 *
 * @param {Mask|null} mask
 * @param {number[]} m
 * @param {number} width - New document width
 * @param {number} height
 * @returns {Mask|null}
 */
export function transformMask(mask, m, width, height) {
  if (!mask) return null;
  const canvas = makeCanvas(width, height), ctx = context2d(canvas);
  ctx.imageSmoothingQuality = "high";
  ctx.setTransform(...m);
  ctx.drawImage(mask.canvas(), 0, 0);
  return Mask.fromCanvasAlpha(canvas);
}

/** Command. A node (and its children) through a matrix. Text keeps its text when the matrix is a plain scale, else it becomes pixels. */
export function transformNode(node, m, scaleText) {
  const out = {...node};
  if (node.surface) out.surface = transformSurface(node.surface, m);
  if (node.mask) out.mask = transformSurface(node.mask, m);
  if (node.children) out.children = node.children.map(child => transformNode(child, m, scaleText));
  if (node.text) {
    if (scaleText) {
      const scale = m[0];
      out.text = {...node.text, x: node.text.x * scale + m[4], y: node.text.y * scale + m[5], size: node.text.size * scale, width: node.text.width ? node.text.width * scale : null};
      out.surface = renderText(out.text);
    } else { out.kind = "raster"; delete out.text; }
  }
  return out;
}

/**
 * Command. The document through a matrix, with a new size: the base of rotate, flip, scale and canvas resize.
 *
 * @param {object} doc
 * @param {number[]} m - Document pixels → new document pixels
 * @param {number} width - New width
 * @param {number} height - New height
 * @returns {object}
 */
export function transformDocument(doc, m, width, height) {
  const scaleText = isUniformScale(m);
  return {
    ...doc, width, height, layers: doc.layers.map(node => transformNode(node, m, scaleText)),
    selection: transformMask(doc.selection, m, width, height),
    channels: doc.channels.map(channel => ({...channel, mask: transformMask(channel.mask, m, width, height)})),
  };
}

/**
 * Command. Change the canvas size without scaling the picture: the old top-left lands at (dx, dy).
 *
 * @example // extend 100 px to the right: resizeCanvas(doc, doc.width + 100, doc.height, 0, 0)
 */
export function resizeCanvas(doc, width, height, dx, dy) {
  return transformDocument(doc, [1, 0, 0, 1, dx, dy], width, height);
}

/**
 * Command. Scale the whole image to a new size.
 *
 * @param {object} doc
 * @param {number} width
 * @param {number} height
 */
export function scaleDocument(doc, width, height) {
  return transformDocument(doc, [width / doc.width, 0, 0, height / doc.height, 0, 0], width, height);
}

/**
 * Pure function. The matrix and new size for rotating or flipping a width×height canvas.
 *
 * @param {"cw"|"ccw"|"180"|"flipH"|"flipV"} kind
 * @returns {{matrix: number[], width: number, height: number}}
 *
 * @example orientation("cw", 4, 3) // {matrix: [0, 1, -1, 0, 3, 0], width: 3, height: 4}
 * @example orientation("flipH", 4, 3) // {matrix: [-1, 0, 0, 1, 4, 0], width: 4, height: 3}
 * @example orientation("180", 4, 3).matrix // [-1, 0, 0, -1, 4, 3]
 */
export function orientation(kind, width, height) {
  return {
    cw: {matrix: [0, 1, -1, 0, height, 0], width: height, height: width},
    ccw: {matrix: [0, -1, 1, 0, 0, width], width: height, height: width},
    180: {matrix: [-1, 0, 0, -1, width, height], width, height},
    flipH: {matrix: [-1, 0, 0, 1, width, 0], width, height},
    flipV: {matrix: [1, 0, 0, -1, 0, height], width, height},
  }[kind];
}

export {IDENTITY};

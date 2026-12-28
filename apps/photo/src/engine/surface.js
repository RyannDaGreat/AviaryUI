// A Surface is a block of layer pixels: a 2D canvas placed at (x, y) in document pixels.
// Pixels change in place (strokes, fills, filters) and record a dirty rectangle the GPU uploads; anything that changes
// a surface's size or place makes a new Surface, so the document tree can keep the old one for undo.
import {rectIntersect, rectUnion} from "./rect.js";

let nextId = 1;

/**
 * Command. A 2D canvas with a CPU-side backing store (fast getImageData for undo patches and flood fills).
 *
 * @param {number} width
 * @param {number} height
 * @returns {HTMLCanvasElement}
 */
export function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

/** Query. The canvas's 2D context, CPU-backed (every surface is read back often). */
export function context2d(canvas) {
  return canvas.getContext("2d", {willReadFrequently: true});
}

export class Surface {
  /**
   * Command. A transparent surface.
   *
   * @param {number} width
   * @param {number} height
   * @param {number} [x] - Left edge in document pixels
   * @param {number} [y] - Top edge in document pixels
   */
  constructor(width, height, x = 0, y = 0) {
    this.id = nextId++;
    this.canvas = makeCanvas(width, height);
    this.ctx = context2d(this.canvas);
    this.x = Math.round(x);
    this.y = Math.round(y);
    this.version = 0;
    this.dirty = null;  // document-space rect not yet uploaded to the GPU; null = nothing pending
    this.full = true;  // the next upload sends the whole canvas
  }

  get width() { return this.canvas.width; }
  get height() { return this.canvas.height; }
  /** Query. Bounds in document pixels. */
  get rect() { return {x: this.x, y: this.y, w: this.width, h: this.height}; }

  /**
   * Command. Note changed pixels (document rect; null = everything) so the GPU and thumbnails refresh.
   * @param {{x:number,y:number,w:number,h:number}|null} [rect]
   */
  touch(rect = null) {
    this.version++;
    if (!rect) { this.full = true; return; }
    const clipped = rectIntersect(rect, this.rect);
    if (clipped) this.dirty = rectUnion(this.dirty, clipped);
  }

  /** Command. The 2D context with document coordinates (transform set so document (x, y) maps onto this surface). */
  docContext() {
    this.ctx.setTransform(1, 0, 0, 1, -this.x, -this.y);
    return this.ctx;
  }

  /**
   * Query. Copy of the pixels under a document rect, clipped to this surface; null when they do not overlap.
   * @returns {{rect: {x:number,y:number,w:number,h:number}, data: ImageData}|null}
   */
  readPatch(rect) {
    const r = rectIntersect(rect, this.rect);
    if (!r) return null;
    return {rect: r, data: this.ctx.getImageData(r.x - this.x, r.y - this.y, r.w, r.h)};
  }

  /** Command. Write a patch from readPatch() back. */
  writePatch(patch) {
    this.ctx.putImageData(patch.data, patch.rect.x - this.x, patch.rect.y - this.y);
    this.touch(patch.rect);
  }

  /** Command. A new surface with the same pixels and place. */
  clone() {
    const copy = new Surface(this.width, this.height, this.x, this.y);
    copy.ctx.drawImage(this.canvas, 0, 0);
    return copy;
  }

  /**
   * Command. A new surface covering `rect` (document pixels) holding these pixels where they overlap.
   * @param {{x:number,y:number,w:number,h:number}} rect
   */
  resized(rect) {
    const copy = new Surface(rect.w, rect.h, rect.x, rect.y);
    copy.ctx.drawImage(this.canvas, this.x - rect.x, this.y - rect.y);
    return copy;
  }

  /** Command. A new surface at an offset place, same pixels (layer move). */
  moved(dx, dy) {
    const copy = this.clone();
    copy.x += Math.round(dx);
    copy.y += Math.round(dy);
    return copy;
  }

  /** Command. Fill the whole surface with a CSS colour. */
  fill(color) {
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.fillStyle = color;
    this.ctx.fillRect(0, 0, this.width, this.height);
    this.touch();
    return this;
  }

  /**
   * Command. A surface holding an image (img, bitmap, canvas) at (x, y).
   * @param {CanvasImageSource} image
   */
  static fromImage(image, x = 0, y = 0) {
    const width = image.naturalWidth ?? image.videoWidth ?? image.width, height = image.naturalHeight ?? image.videoHeight ?? image.height;
    const surface = new Surface(width, height, x, y);
    surface.ctx.drawImage(image, 0, 0);
    return surface;
  }

  /**
   * Query. Tight bounds of pixels with any alpha, in document pixels; null when the surface is fully transparent.
   * @returns {{x:number,y:number,w:number,h:number}|null}
   */
  contentBounds() {
    const {width, height} = this;
    const data = this.ctx.getImageData(0, 0, width, height).data;
    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let y = 0; y < height; y++) {
      const row = y * width * 4;
      for (let x = 0; x < width; x++) {
        if (data[row + x * 4 + 3]) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          maxY = y;
        }
      }
    }
    return maxX < 0 ? null : {x: this.x + minX, y: this.y + minY, w: maxX - minX + 1, h: maxY - minY + 1};
  }
}

/*
  The picture being painted: its canvas, the preview overlay canvas above it, the edit in progress and the undo
  history. Tools draw into `work` (a copy of the picture taken when the edit begins), show the changed box at once,
  and `commit()` turns the whole edit into one undo step holding only the pixels that changed.
*/
import {makeBitmap, cloneBitmap, cropBitmap, diffRect, paintMask, unionRect, clipRect} from "./raster.js";
import {emptyHistory, pushPatch, stepBack, stepForward} from "./undo.js";

export class Picture {
  width = $state(0);
  height = $state(0);
  undoSteps = $state(0);
  redoSteps = $state(0);
  canvas = null;
  ctx = null;
  overlay = null;
  octx = null;
  before = null;    // the picture when the current edit began (null: no edit)
  work = null;      // the picture being edited
  workImage = null; // `work` as ImageData (same memory), for putImageData
  history = emptyHistory();

  /** Args: onchange (() => void): called after every committed change, undo and redo (marks the document dirty) */
  constructor(onchange) { this.onchange = onchange; }

  /** Command. Connects the picture and overlay canvases. */
  attach(canvas, overlay) {
    this.canvas = canvas; this.ctx = canvas.getContext("2d", {willReadFrequently: true});
    this.overlay = overlay; this.octx = overlay.getContext("2d");
  }

  /** Command. Sets the pixel size of both canvases (which clears them). */
  setSize(w, h) {
    this.canvas.width = this.overlay.width = w;
    this.canvas.height = this.overlay.height = h;
    this.width = w; this.height = h;
  }

  /** Query. The whole picture as a bitmap (a fresh copy). */
  read() {
    return this.work ? cloneBitmap(this.work) : this.ctx.getImageData(0, 0, this.width, this.height);
  }

  /** Command. Draws a bitmap onto the picture canvas at (x, y), optionally only its part `rect` (in its own pixels). */
  put(bitmap, x = 0, y = 0, rect = null) {
    const image = bitmap instanceof ImageData ? bitmap : new ImageData(bitmap.data, bitmap.width, bitmap.height);
    if (rect) this.ctx.putImageData(image, x, y, rect.x, rect.y, rect.w, rect.h);
    else this.ctx.putImageData(image, x, y);
  }

  /** Command. Starts an edit if none is running; returns the bitmap to draw into. */
  edit() {
    if (!this.work) {
      this.before = this.ctx.getImageData(0, 0, this.width, this.height);
      this.work = cloneBitmap(this.before);
      this.workImage = new ImageData(this.work.data, this.width, this.height);
    }
    return this.work;
  }

  /** Command. Shows the part `rect` of the edit on screen (null: nothing changed). */
  show(rect) {
    if (rect && this.work) this.put(this.workImage, 0, 0, rect);
  }

  /** Command. Ends the edit as one undo step (none if no pixel changed). Returns true if something changed. */
  commit() {
    if (!this.work) return false;
    const rect = diffRect(this.before, this.work);
    if (rect) {
      const size = {w: this.width, h: this.height};
      this.push({x: rect.x, y: rect.y, before: cropBitmap(this.before, rect), after: cropBitmap(this.work, rect), sizeBefore: size, sizeAfter: size});
    }
    this.before = this.work = this.workImage = null;
    if (rect) this.onchange();
    return !!rect;
  }

  /** Command. Abandons the edit, putting the picture back as it was. */
  cancel() {
    if (!this.work) return;
    this.put(this.before);
    this.before = this.work = this.workImage = null;
  }

  /** Command. Replaces the whole picture (any size) as one undo step: resize, rotate, stretch, clear... */
  replace(bitmap) {
    this.commit();
    const before = this.read(), sizeBefore = {w: this.width, h: this.height};
    this.setSize(bitmap.width, bitmap.height);
    this.put(bitmap);
    this.push({x: 0, y: 0, before, after: cloneBitmap(bitmap), sizeBefore, sizeAfter: {w: bitmap.width, h: bitmap.height}});
    this.onchange();
  }

  /** Command. Shows a new picture and forgets the undo history (open, new). */
  load(bitmap) {
    this.before = this.work = this.workImage = null;
    this.setSize(bitmap.width, bitmap.height);
    this.put(bitmap);
    this.history = emptyHistory();
    this.count();
  }

  /** Command. Adds an undo step. */
  push(patch) {
    this.history = pushPatch(this.history, patch);
    this.count();
  }

  /** Command. Undoes one step (finishing any edit first). Returns true if there was one. */
  undo() {
    this.commit();
    const {history, patch} = stepBack(this.history);
    if (!patch) return false;
    this.history = history;
    this.apply(patch.before, patch.sizeBefore, patch);
    return true;
  }

  /** Command. Redoes one step. Returns true if there was one. */
  redo() {
    this.commit();
    const {history, patch} = stepForward(this.history);
    if (!patch) return false;
    this.history = history;
    this.apply(patch.after, patch.sizeAfter, patch);
    return true;
  }

  /** Command. Puts one side of a patch on the canvas, resizing first if the step changed the size. */
  apply(bitmap, size, patch) {
    if (size.w !== this.width || size.h !== this.height) this.setSize(size.w, size.h);
    this.put(bitmap, patch.x, patch.y);
    this.count();
    this.onchange();
  }

  /** Command. Updates the reactive step counts the Edit menu shows. */
  count() {
    this.undoSteps = this.history.done.length;
    this.redoSteps = this.history.undone.length;
  }

  /**
   * Command. Draws previews on the overlay canvas (shapes while dragging, the brush tip under the pointer): a list of
   * {mask, paint}. Replaces the previous preview.
   */
  preview(items) {
    this.clearPreview();
    const box = clipRect(items.reduce((acc, item) => unionRect(acc, item.mask.w > 0 && item.mask.h > 0 ? item.mask : null), null) ?? {x: 0, y: 0, w: 0, h: 0}, this);
    if (!box) return;
    const layer = makeBitmap(box.w, box.h);
    for (const {mask, paint} of items) paintMask(layer, {...mask, x: mask.x - box.x, y: mask.y - box.y}, shiftPaint(paint, box));
    this.octx.putImageData(new ImageData(layer.data, box.w, box.h), box.x, box.y);
    this.previewBox = box;
  }

  /** Command. Clears the overlay canvas. */
  clearPreview() {
    if (this.previewBox) this.octx.clearRect(this.previewBox.x, this.previewBox.y, this.previewBox.w, this.previewBox.h);
    this.previewBox = null;
  }

  /** Query. The picture as a data URL ("image/png" or "image/jpeg"). */
  toDataUrl(type = "image/png") {
    return this.canvas.toDataURL(type);
  }
}

/**
 * Pure function. A paint whose pattern is re-aligned for drawing into a layer that starts at box (x, y), so patterns
 * in previews line up with the picture's own pattern grid.
 *
 * Examples:
 *   shiftPaint({color: [0, 0, 0, 255]}, {x: 3, y: 0}).pattern // undefined (plain colours need no shift)
 */
function shiftPaint(paint, box) {
  if (!paint.pattern) return paint;
  const pattern = new Uint8Array(64);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) pattern[y * 8 + x] = paint.pattern[((y + box.y) & 7) * 8 + ((x + box.x) & 7)];
  return {...paint, pattern};
}

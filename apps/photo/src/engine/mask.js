// A Mask is an immutable document-sized coverage map (0 = out, 255 = fully in): the selection and saved selections.
// Operations return new masks, so the document tree keeps old ones for undo. Selection operations live in selection.js.
import {makeCanvas, context2d} from "./surface.js";

let nextId = 1;

export class Mask {
  /**
   * Command (allocates an id). Wrap coverage data. The data must not change afterwards.
   *
   * @param {number} width
   * @param {number} height
   * @param {Uint8Array} [data] - width*height coverage bytes; default all zero
   */
  constructor(width, height, data = new Uint8Array(width * height)) {
    if (data.length !== width * height) throw new Error(`Mask data has ${data.length} bytes, expected ${width}x${height}`);
    this.id = nextId++;
    this.width = width;
    this.height = height;
    this.data = data;
    this._bounds = undefined;
    this._canvas = null;
  }

  /** Command. A mask covering everything. */
  static full(width, height) {
    return new Mask(width, height, new Uint8Array(width * height).fill(255));
  }

  /**
   * Command. A mask from the alpha channel of a document-sized canvas (draw shapes in white, then read).
   * @param {HTMLCanvasElement} canvas
   */
  static fromCanvasAlpha(canvas) {
    const pixels = context2d(canvas).getImageData(0, 0, canvas.width, canvas.height).data;
    const data = new Uint8Array(canvas.width * canvas.height);
    for (let i = 0; i < data.length; i++) data[i] = pixels[i * 4 + 3];
    return new Mask(canvas.width, canvas.height, data);
  }

  /**
   * Query. Tight bounds of covered pixels (cached); null when nothing is covered.
   * @returns {{x:number,y:number,w:number,h:number}|null}
   */
  get bounds() {
    if (this._bounds !== undefined) return this._bounds;
    const {width, height, data} = this;
    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        if (data[row + x]) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          maxY = y;
        }
      }
    }
    this._bounds = maxX < 0 ? null : {x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1};
    return this._bounds;
  }

  /** Query. True when nothing is covered. */
  get empty() { return this.bounds === null; }

  /** Query. Coverage 0..1 at a document pixel (0 outside). */
  at(x, y) {
    x = Math.floor(x); y = Math.floor(y);
    return x < 0 || y < 0 || x >= this.width || y >= this.height ? 0 : this.data[y * this.width + x] / 255;
  }

  /**
   * Query (cached). A document-sized canvas, white with alpha = coverage, for clipping with destination-in.
   * @returns {HTMLCanvasElement}
   */
  canvas() {
    if (this._canvas) return this._canvas;
    const canvas = makeCanvas(this.width, this.height);
    const ctx = context2d(canvas);
    const image = ctx.createImageData(this.width, this.height);
    const out = image.data;
    for (let i = 0; i < this.data.length; i++) {
      out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = 255;
      out[i * 4 + 3] = this.data[i];
    }
    ctx.putImageData(image, 0, 0);
    this._canvas = canvas;
    return canvas;
  }
}

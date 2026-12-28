/**
 * Drawing helpers for building demo projects in code. A Raster is a pixel buffer (Uint32Array, 0xAABBGGRR) with simple
 * primitives and ASCII-art stamping. Demos build Rasters, then hand their .data to a ProjectData (see lib/composite.js).
 */
import {hexToPixel} from "../lib/color.js";

/**
 * Pure function. A colour argument as a pixel: a hex string, a pixel number, or null / "" / "." for transparent.
 *
 * @example toPixel("#ff0000") // 0xff0000ff
 * @example toPixel(null) // 0
 */
export function toPixel(color) {
  if (color === null || color === undefined || color === "" || color === ".") return 0;
  return typeof color === "number" ? color >>> 0 : hexToPixel(color);
}

/**
 * Near-pure function (advances its own state). Seeded random numbers in [0, 1) (mulberry32), so demos are the same every load.
 *
 * @param {number} seed
 * @returns {() => number}
 *
 * @example const r = rng(1); [r(), r()].map(v => v.toFixed(3)) // ["0.627", "0.735"]
 */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A width x height pixel buffer. Every method that draws is a Command on this raster and returns it, so calls chain. */
export class Raster {
  /** @param {number} w @param {number} h */
  constructor(w, h) {
    this.w = w; this.h = h;
    this.data = new Uint32Array(w * h);
  }

  /** Query. Pixel at (x, y), or 0 outside. */
  get(x, y) {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.data[y * this.w + x];
  }

  /** Command. Set one pixel (ignored outside the raster). */
  set(x, y, color) {
    x = Math.round(x); y = Math.round(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.data[y * this.w + x] = toPixel(color);
    return this;
  }

  /** Command. Filled rectangle. */
  rect(x, y, w, h, color) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, color);
    return this;
  }

  /** Command. One-pixel rectangle outline. */
  frame(x, y, w, h, color) {
    for (let i = x; i < x + w; i++) { this.set(i, y, color); this.set(i, y + h - 1, color); }
    for (let j = y; j < y + h; j++) { this.set(x, j, color); this.set(x + w - 1, j, color); }
    return this;
  }

  /** Command. Bresenham line, both ends included. */
  line(x0, y0, x1, y1, color) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, color);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
    return this;
  }

  /** Command. Ellipse centred on (cx, cy) with radii rx, ry; filled or one-pixel outline. Pixel centres inside count. */
  ellipse(cx, cy, rx, ry, color, filled = true) {
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
      const inside = (px, py) => ((px - cx) / (rx + 0.5)) ** 2 + ((py - cy) / (ry + 0.5)) ** 2 <= 1;
      if (!inside(x, y)) continue;
      if (filled || !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)) this.set(x, y, color);
    }
    return this;
  }

  /** Command. Circle: an ellipse with equal radii. */
  circle(cx, cy, r, color, filled = true) {
    return this.ellipse(cx, cy, r, r, color, filled);
  }

  /** Command. Flood fill the 4-connected region of (x, y)'s colour. */
  fill(x, y, color) {
    const target = this.get(x, y), value = toPixel(color);
    if (target === value) return this;
    const stack = [[x, y]];
    while (stack.length) {
      const [i, j] = stack.pop();
      if (i < 0 || j < 0 || i >= this.w || j >= this.h || this.data[j * this.w + i] !== target) continue;
      this.data[j * this.w + i] = value;
      stack.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
    }
    return this;
  }

  /**
   * Command. Stamp ASCII art: one string per row, one character per pixel. `legend` maps characters to colours;
   * " " and "." are transparent (skipped, so what is under stays). Unknown characters throw.
   *
   * @example new Raster(3, 1).art(0, 0, ["a.b"], {a: "#ff0000", b: "#0000ff"}).data // [0xff0000ff, 0, 0xffff0000]
   */
  art(x, y, rows, legend, {flipX = false} = {}) {
    rows.forEach((row, j) => [...row].forEach((ch, i) => {
      if (ch === " " || ch === ".") return;
      if (!(ch in legend)) throw new Error(`art: no colour for "${ch}" in row ${j}`);
      this.set(x + (flipX ? row.length - 1 - i : i), y + j, legend[ch]);
    }));
    return this;
  }

  /** Command. Copy another raster's non-transparent pixels onto this one at (dx, dy), optionally mirrored. */
  blit(src, dx = 0, dy = 0, {flipX = false, flipY = false} = {}) {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const c = src.data[y * src.w + x];
      if (c) this.set(dx + (flipX ? src.w - 1 - x : x), dy + (flipY ? src.h - 1 - y : y), c);
    }
    return this;
  }

  /** Pure function (returns a new raster). A copy of this raster. */
  clone() {
    const r = new Raster(this.w, this.h);
    r.data.set(this.data);
    return r;
  }
}

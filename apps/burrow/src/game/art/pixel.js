/**
 * PixelArt: a tiny RGBA raster with drawing primitives, used to draw every sprite in code. No DOM needed to draw (so Node tests can
 * run art code); `toCanvas()` needs a browser. Colours are "#rrggbb" or "#rrggbbaa" strings or [r, g, b, a] arrays (0..255).
 * Coordinates are integer pixels; (0, 0) is the top-left; shapes are clipped to the image.
 */
import {hash2, rng} from "../rng.js";

const CACHE = new Map();

/** Pure function. Parse a colour to [r, g, b, a] (0..255). Cached. @example parseColor("#ff8000") // [255, 128, 0, 255] */
export function parseColor(c) {
  if (Array.isArray(c)) return c.length === 3 ? [...c, 255] : c;
  let v = CACHE.get(c);
  if (!v) {
    if (typeof c !== "string" || !/^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(c)) throw new Error(`bad colour ${c}`);
    v = [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16), c.length === 9 ? parseInt(c.slice(7, 9), 16) : 255];
    CACHE.set(c, v);
  }
  return v;
}

/** Pure function. Mix two colours (t = 0 gives a, 1 gives b); returns "#rrggbb". @example mix("#000000", "#ffffff", 0.5) // "#808080" */
export function mix(a, b, t) {
  const A = parseColor(a), B = parseColor(b);
  return toHex(A.map((v, i) => Math.round(v + (B[i] - v) * t)));
}

/** Pure function. Lighten (t > 0) or darken (t < 0) a colour toward white or black. @example shade("#808080", -0.5) // "#404040" */
export const shade = (c, t) => (t >= 0 ? mix(c, "#ffffff", t) : mix(c, "#000000", -t));

/** Pure function. [r, g, b, a] to "#rrggbb" (alpha dropped when 255). @example toHex([255, 0, 0, 255]) // "#ff0000" */
export function toHex(rgba) {
  const h = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${h(rgba[0])}${h(rgba[1])}${h(rgba[2])}${rgba[3] !== undefined && rgba[3] !== 255 ? h(rgba[3]) : ""}`;
}

export class PixelArt {
  /** @param {number} w @param {number} h */
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
  }

  /** Command. Set one pixel (alpha-blends over existing pixels when the colour is translucent). */
  px(x, y, c) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    const [r, g, b, a] = parseColor(c);
    const i = (y * this.w + x) * 4, d = this.data;
    if (a === 255 || d[i + 3] === 0) { d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a; return this; }
    const t = a / 255;
    d[i] = d[i] + (r - d[i]) * t; d[i + 1] = d[i + 1] + (g - d[i + 1]) * t; d[i + 2] = d[i + 2] + (b - d[i + 2]) * t; d[i + 3] = Math.max(d[i + 3], a);
    return this;
  }

  /** Query. The pixel [r, g, b, a] at (x, y), transparent outside. */
  get(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return [0, 0, 0, 0];
    const i = (y * this.w + x) * 4;
    return [this.data[i], this.data[i + 1], this.data[i + 2], this.data[i + 3]];
  }

  /** Query. Is the pixel opaque enough to count as part of the shape? */
  solid(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h && this.data[(y * this.w + x) * 4 + 3] > 0; }

  /** Command. Fill the whole image. */
  fill(c) { return this.rect(0, 0, this.w, this.h, c); }

  /** Command. Filled rectangle (x, y, width, height). */
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c); return this; }

  /** Command. One-pixel rectangle outline. */
  frame(x, y, w, h, c) { return this.rect(x, y, w, 1, c).rect(x, y + h - 1, w, 1, c).rect(x, y, 1, h, c).rect(x + w - 1, y, 1, h, c); }

  /** Command. Bresenham line from (x0, y0) to (x1, y1). */
  line(x0, y0, x1, y1, c) {
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy, x = x0, y = y0;
    for (;;) {
      this.px(x, y, c);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
    }
    return this;
  }

  /** Command. Filled ellipse centred (cx, cy) with radii (rx, ry) (may be fractional). */
  ellipse(cx, cy, rx, ry, c) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) this.px(x, y, c);
    }
    return this;
  }

  /** Command. Filled circle. */
  circle(cx, cy, r, c) { return this.ellipse(cx, cy, r, r, c); }

  /** Command. Filled polygon from [[x, y], ...] (even-odd scanline). */
  poly(points, c) {
    const ys = points.map(p => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      const xs = [];
      for (let i = 0; i < points.length; i++) {
        const [x0, y0] = points[i], [x1, y1] = points[(i + 1) % points.length];
        const yy = y + 0.5;
        if ((y0 <= yy && y1 > yy) || (y1 <= yy && y0 > yy)) xs.push(x0 + ((yy - y0) / (y1 - y0)) * (x1 - x0));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) this.px(x, y, c);
    }
    return this;
  }

  /** Command. Copy another PixelArt onto this one at (x, y); `flip` mirrors it horizontally; `tint` multiplies colours ([r, g, b] 0..1). */
  blit(src, x, y, flip = false, tint = null) {
    for (let j = 0; j < src.h; j++) for (let i = 0; i < src.w; i++) {
      const p = src.get(flip ? src.w - 1 - i : i, j);
      if (p[3] === 0) continue;
      this.px(x + i, y + j, tint ? [p[0] * tint[0], p[1] * tint[1], p[2] * tint[2], p[3]] : p);
    }
    return this;
  }

  /** Command. Add a one-pixel outline in colour c around the opaque shape (4-neighbourhood), drawn into transparent pixels. */
  outline(c) {
    const add = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.solid(x, y)) continue;
      if (this.solid(x - 1, y) || this.solid(x + 1, y) || this.solid(x, y - 1) || this.solid(x, y + 1)) add.push([x, y]);
    }
    for (const [x, y] of add) this.px(x, y, c);
    return this;
  }

  /** Command. Pseudo-3D shading: opaque pixels with a transparent neighbour up-left get lightened, down-right darkened. */
  bevel(light = 0.22, dark = 0.22) {
    const copy = this.data.slice(), solid = (x, y) => x >= 0 && y >= 0 && x < this.w && y < this.h && copy[(y * this.w + x) * 4 + 3] > 0;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (!solid(x, y)) continue;
      const i = (y * this.w + x) * 4;
      let t = 0;
      if (!solid(x, y - 1) || !solid(x - 1, y)) t += light;
      if (!solid(x, y + 1) || !solid(x + 1, y)) t -= dark;
      if (t === 0) continue;
      const k = t > 0 ? 255 : 0, a = Math.abs(t);
      for (let ch = 0; ch < 3; ch++) this.data[i + ch] = copy[i + ch] + (k - copy[i + ch]) * a;
    }
    return this;
  }

  /** Command. Sprinkle random pixel noise: each opaque pixel is shifted lighter or darker by up to `amount` (0..1), deterministic from the seed. */
  speckle(seed, amount = 0.12) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (!this.solid(x, y)) continue;
      const t = ((hash2(x, y, seed) % 1000) / 1000 - 0.5) * 2 * amount, i = (y * this.w + x) * 4, k = t > 0 ? 255 : 0;
      for (let ch = 0; ch < 3; ch++) this.data[i + ch] += (k - this.data[i + ch]) * Math.abs(t);
    }
    return this;
  }

  /** Command. Multiply every opaque pixel by a colour ([r, g, b] 0..1) and optionally set alpha scale. */
  tint(rgb, alpha = 1) {
    for (let i = 0; i < this.data.length; i += 4) {
      this.data[i] *= rgb[0]; this.data[i + 1] *= rgb[1]; this.data[i + 2] *= rgb[2]; this.data[i + 3] *= alpha;
    }
    return this;
  }

  /** Query. A flipped copy (horizontal mirror). */
  flipped() { const out = new PixelArt(this.w, this.h); return out.blit(this, 0, 0, true); }

  /** Query. A copy of a sub-rectangle. */
  crop(x, y, w, h) {
    const out = new PixelArt(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const p = this.get(x + i, y + j); if (p[3]) out.px(i, j, p); }
    return out;
  }

  /** Query. Nearest-neighbour copy scaled by an integer factor. */
  scaled(k) {
    const out = new PixelArt(this.w * k, this.h * k);
    for (let j = 0; j < out.h; j++) for (let i = 0; i < out.w; i++) { const p = this.get((i / k) | 0, (j / k) | 0); if (p[3]) out.px(i, j, p); }
    return out;
  }

  /** Query. ImageData (browser) of this raster. */
  toImageData() { return new ImageData(new Uint8ClampedArray(this.data), this.w, this.h); }

  /** Query. A new canvas holding this raster (browser only). */
  toCanvas() {
    const canvas = document.createElement("canvas");
    canvas.width = this.w; canvas.height = this.h;
    canvas.getContext("2d").putImageData(this.toImageData(), 0, 0);
    return canvas;
  }
}

/**
 * Near-pure function. Value noise helper for patterns: smooth 2D noise in [0, 1] on a repeating grid.
 *
 * @param {number} seed
 * @param {number} period lattice cells per tile edge (the pattern wraps every `period` cells, so tiles repeat without a visible seam)
 * @returns {(x: number, y: number) => number} x, y in lattice units
 *
 * @example const n = tileNoise(1, 4); n(0.5, 0.5) // 0..1, same value at (4.5, 0.5) because it wraps
 */
export function tileNoise(seed, period) {
  const corner = (ix, iy) => (hash2(((ix % period) + period) % period, ((iy % period) + period) % period, seed) % 10000) / 10000;
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = corner(ix, iy), b = corner(ix + 1, iy), c = corner(ix, iy + 1), d = corner(ix + 1, iy + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}

export {rng};

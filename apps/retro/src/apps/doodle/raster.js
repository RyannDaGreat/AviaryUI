/*
  Pixel algorithms for Doodle. Everything is aliased, the way period paint programs drew: no anti-aliasing.

    bitmap  {width, height, data: Uint8ClampedArray}  RGBA rows, the shape of canvas ImageData (ImageData works too)
    mask    {x, y, w, h, bits: Uint8Array}             a one-bit shape: its box in picture pixels, bits row by row
    rect    {x, y, w, h}                               a box in picture pixels
    paint   {color, back?, pattern?}                   how a mask is coloured: RGBA `color`, or an 8 x 8 `pattern`
                                                       (Uint8Array of 64 bits, see colors.js) of `color` on `back`
    point   [x, y]

  Bitmaps here are plain objects so the functions run (and are testable) without a DOM; Doodle wraps them in
  ImageData only at the canvas boundary.
*/

// ---- bitmaps -------------------------------------------------------------------------------------------------

/**
 * Pure function. A new bitmap filled with one colour.
 *
 * Examples:
 *   makeBitmap(2, 1, [255, 0, 0, 255]).data // Uint8ClampedArray [255, 0, 0, 255, 255, 0, 0, 255]
 *   makeBitmap(3, 2).data.length          // 24 (transparent black)
 */
export function makeBitmap(width, height, rgba = [0, 0, 0, 0]) {
  const data = new Uint8ClampedArray(width * height * 4);
  if (rgba.some(Boolean)) new Uint32Array(data.buffer).fill(pack(rgba));
  return {width, height, data};
}

/** Pure function. A copy of a bitmap. Example: cloneBitmap(makeBitmap(1, 1)).width // 1 */
export function cloneBitmap(bitmap) {
  return {width: bitmap.width, height: bitmap.height, data: new Uint8ClampedArray(bitmap.data)};
}

/**
 * Pure function. RGBA array to the 32-bit value of that pixel in a Uint32Array view (little-endian byte order).
 *
 * Examples:
 *   pack([1, 0, 0, 0]) // 1
 *   pack([0, 0, 0, 255]) === 0xff000000 // true
 */
export function pack([r, g, b, a]) {
  return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

/**
 * Pure function. The RGBA of a pixel, or null outside the bitmap.
 *
 * Examples:
 *   getPixel(makeBitmap(1, 1, [9, 8, 7, 255]), 0, 0) // [9, 8, 7, 255]
 *   getPixel(makeBitmap(1, 1), 5, 0)                 // null
 */
export function getPixel(bitmap, x, y) {
  if (x < 0 || y < 0 || x >= bitmap.width || y >= bitmap.height) return null;
  const i = (y * bitmap.width + x) * 4;
  return [...bitmap.data.subarray(i, i + 4)];
}

/**
 * Pure function. The part of a bitmap inside rect, as a new bitmap (pixels outside the source are transparent).
 *
 * Examples:
 *   cropBitmap(makeBitmap(4, 4, [1, 2, 3, 255]), {x: 3, y: 3, w: 2, h: 1}).data // [1, 2, 3, 255, 0, 0, 0, 0]
 */
export function cropBitmap(bitmap, rect) {
  const out = makeBitmap(rect.w, rect.h), src = view(bitmap), dst = view(out);
  for (let y = 0; y < rect.h; y++) {
    const sy = rect.y + y;
    if (sy < 0 || sy >= bitmap.height) continue;
    for (let x = 0; x < rect.w; x++) {
      const sx = rect.x + x;
      if (sx >= 0 && sx < bitmap.width) dst[y * rect.w + x] = src[sy * bitmap.width + sx];
    }
  }
  return out;
}

/**
 * Command (mutates dst). Draws src onto dst with its top-left at (x, y). Pixels with alpha 0 are skipped, and so are
 * pixels equal to `skip` (RGBA, the transparent-paste colour) when given. Returns the changed box clipped to dst, or
 * null.
 *
 * Examples:
 *   const dst = makeBitmap(3, 1); blit(dst, makeBitmap(1, 1, [5, 5, 5, 255]), 1, 0) // {x: 1, y: 0, w: 1, h: 1}
 *   getPixel(dst, 1, 0) // [5, 5, 5, 255]
 */
export function blit(dst, src, x, y, skip = null) {
  const box = clipRect({x, y, w: src.width, h: src.height}, dst);
  if (!box) return null;
  const s = view(src), d = view(dst), skipValue = skip ? pack(skip) : null;
  for (let j = box.y; j < box.y + box.h; j++) for (let i = box.x; i < box.x + box.w; i++) {
    const v = s[(j - y) * src.width + (i - x)];
    if ((v >>> 24) === 0 || (skipValue !== null && (v | 0xff000000) >>> 0 === skipValue)) continue;
    d[j * dst.width + i] = v;
  }
  return box;
}

/**
 * Command (mutates bitmap). Fills a rect with a colour. Returns the clipped box, or null.
 *
 * Examples:
 *   const b = makeBitmap(2, 2); fillRect(b, {x: 1, y: 0, w: 5, h: 1}, [1, 1, 1, 255]) // {x: 1, y: 0, w: 1, h: 1}
 */
export function fillRect(bitmap, rect, rgba) {
  const box = clipRect(rect, bitmap);
  if (!box) return null;
  const d = view(bitmap), value = pack(rgba);
  for (let y = box.y; y < box.y + box.h; y++) d.fill(value, y * bitmap.width + box.x, y * bitmap.width + box.x + box.w);
  return box;
}

/**
 * Pure function. A bitmap of a new size holding the old one at its top-left; new area in `fill`.
 *
 * Examples:
 *   resizeBitmap(makeBitmap(1, 1, [1, 1, 1, 255]), 2, 1, [9, 9, 9, 255]).data // [1, 1, 1, 255, 9, 9, 9, 255]
 */
export function resizeBitmap(bitmap, width, height, fill) {
  const out = makeBitmap(width, height, fill);
  blit(out, bitmap, 0, 0);
  return out;
}

/**
 * Pure function. The smallest rect holding every pixel that differs between two same-size bitmaps, or null.
 *
 * Examples:
 *   const a = makeBitmap(4, 4), b = cloneBitmap(a); b.data[(2 * 4 + 1) * 4] = 9;
 *   diffRect(a, b) // {x: 1, y: 2, w: 1, h: 1}
 *   diffRect(a, a) // null
 */
export function diffRect(a, b) {
  const p = view(a), q = view(b), w = a.width;
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let y = 0; y < a.height; y++) {
    const row = y * w;
    let first = -1, last = -1;
    for (let x = 0; x < w; x++) if (p[row + x] !== q[row + x]) { first = x; break; }
    if (first < 0) continue;
    for (let x = w - 1; x >= first; x--) if (p[row + x] !== q[row + x]) { last = x; break; }
    if (y < y0) y0 = y;
    y1 = y;
    if (first < x0) x0 = first;
    if (last > x1) x1 = last;
  }
  return y1 < 0 ? null : {x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1};
}

/**
 * Pure function. A rect clipped to a bitmap's bounds, or null if nothing is left.
 *
 * Examples:
 *   clipRect({x: -2, y: 1, w: 5, h: 9}, {width: 4, height: 4}) // {x: 0, y: 1, w: 3, h: 3}
 *   clipRect({x: 9, y: 0, w: 2, h: 2}, {width: 4, height: 4})  // null
 */
export function clipRect(rect, bounds) {
  const x = Math.max(0, rect.x), y = Math.max(0, rect.y);
  const w = Math.min(bounds.width, rect.x + rect.w) - x, h = Math.min(bounds.height, rect.y + rect.h) - y;
  return w > 0 && h > 0 ? {x, y, w, h} : null;
}

/**
 * Pure function. The smallest rect holding two rects (either may be null).
 *
 * Examples:
 *   unionRect({x: 0, y: 0, w: 2, h: 2}, {x: 3, y: 1, w: 1, h: 1}) // {x: 0, y: 0, w: 4, h: 2}
 *   unionRect(null, {x: 1, y: 1, w: 1, h: 1})                     // {x: 1, y: 1, w: 1, h: 1}
 */
export function unionRect(a, b) {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return {x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y};
}

/**
 * Pure function. The rect spanned by two corner points (inclusive of both).
 *
 * Examples:
 *   rectFromPoints([5, 1], [2, 3]) // {x: 2, y: 1, w: 4, h: 3}
 */
export function rectFromPoints([x0, y0], [x1, y1]) {
  return {x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0) + 1, h: Math.abs(y1 - y0) + 1};
}

/** Pure function. A Uint32Array view of a bitmap's pixels (shares its memory). */
function view(bitmap) {
  return new Uint32Array(bitmap.data.buffer, bitmap.data.byteOffset, bitmap.width * bitmap.height);
}

// ---- whole-bitmap transforms ---------------------------------------------------------------------------------

/**
 * Pure function. Mirrored left to right.
 *
 * Examples:
 *   const b = makeBitmap(2, 1); b.data[3] = 255; flipH(b).data[7] // 255
 */
export function flipH(bitmap) {
  return remap(bitmap, bitmap.width, bitmap.height, (x, y) => [bitmap.width - 1 - x, y]);
}

/**
 * Pure function. Mirrored top to bottom.
 *
 * Examples:
 *   const b = makeBitmap(1, 2); b.data[3] = 255; flipV(b).data[7] // 255
 */
export function flipV(bitmap) {
  return remap(bitmap, bitmap.width, bitmap.height, (x, y) => [x, bitmap.height - 1 - y]);
}

/**
 * Pure function. Rotated clockwise by quarter turns (1 = 90°, 2 = 180°, 3 = 270°). Odd turns swap width and height.
 *
 * Examples:
 *   rotate(makeBitmap(3, 1), 1).width  // 1
 *   rotate(makeBitmap(3, 1), 1).height // 3
 *   const b = makeBitmap(2, 1); b.data[3] = 255; rotate(b, 1).data[3] // 255 (top-left goes to top-right of a 1-wide result)
 */
export function rotate(bitmap, turns) {
  const {width: w, height: h} = bitmap, t = ((turns % 4) + 4) % 4;
  if (t === 0) return cloneBitmap(bitmap);
  if (t === 2) return remap(bitmap, w, h, (x, y) => [w - 1 - x, h - 1 - y]);
  if (t === 1) return remap(bitmap, h, w, (x, y) => [y, h - 1 - x]);
  return remap(bitmap, h, w, (x, y) => [w - 1 - y, x]);
}

/**
 * Pure function. Scaled to a new size with nearest-neighbour sampling (crisp pixels).
 *
 * Examples:
 *   stretch(makeBitmap(2, 2), 4, 1).width // 4
 */
export function stretch(bitmap, width, height) {
  return remap(bitmap, width, height, (x, y) => [Math.floor((x + 0.5) * bitmap.width / width), Math.floor((y + 0.5) * bitmap.height / height)]);
}

/**
 * Pure function. Skewed by angles in degrees: horizontal skew slides rows sideways (lower rows to the right for a
 * positive angle), vertical skew slides columns down. The result grows to hold the slanted picture; the uncovered
 * corners are `fill`.
 *
 * Examples:
 *   skew(makeBitmap(10, 10), 45, 0, [0, 0, 0, 255]).width // 19
 *   skew(makeBitmap(10, 10), 0, 0, [0, 0, 0, 255]).width  // 10
 */
export function skew(bitmap, degX, degY, fill) {
  const {width: w, height: h} = bitmap;
  const tx = Math.tan(degX * Math.PI / 180), ty = Math.tan(degY * Math.PI / 180);
  const dx = Math.round(Math.abs(tx) * (h - 1)), dy = Math.round(Math.abs(ty) * (w - 1));
  const out = makeBitmap(w + dx, h + dy, fill), src = view(bitmap), dst = view(out);
  const ox = tx < 0 ? dx : 0, oy = ty < 0 ? dy : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = x + ox + Math.round(tx * y), ny = y + oy + Math.round(ty * x);
    dst[ny * out.width + nx] = src[y * w + x];
  }
  return out;
}

/**
 * Pure function. Colours inverted (alpha kept).
 *
 * Examples:
 *   invert(makeBitmap(1, 1, [255, 0, 10, 255])).data // [0, 255, 245, 255]
 */
export function invert(bitmap) {
  const out = cloneBitmap(bitmap), d = out.data;
  for (let i = 0; i < d.length; i += 4) { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; }
  return out;
}

/** Pure function. A bitmap of width x height whose pixel (x, y) is the source pixel at from(x, y). */
function remap(bitmap, width, height, from) {
  const out = makeBitmap(width, height), src = view(bitmap), dst = view(out);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const [sx, sy] = from(x, y);
    dst[y * width + x] = src[sy * bitmap.width + sx];
  }
  return out;
}

// ---- lines and curves ----------------------------------------------------------------------------------------

/**
 * Pure function. The pixels of a line between two points (Bresenham), both ends included.
 *
 * Examples:
 *   linePoints([0, 0], [3, 1]) // [[0, 0], [1, 0], [2, 1], [3, 1]]
 *   linePoints([2, 2], [2, 2]) // [[2, 2]]
 */
export function linePoints([x0, y0], [x1, y1]) {
  const points = [], dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, x = x0, y = y0;
  for (;;) {
    points.push([x, y]);
    if (x === x1 && y === y1) return points;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

/**
 * Pure function. The pixels along a polyline (consecutive points joined by lines, no repeated joints).
 *
 * Examples:
 *   pathPoints([[0, 0], [2, 0], [2, 1]]) // [[0, 0], [1, 0], [2, 0], [2, 1]]
 */
export function pathPoints(points) {
  if (points.length === 1) return [points[0]];
  const out = [];
  for (let i = 1; i < points.length; i++) out.push(...linePoints(points[i - 1], points[i]).slice(i > 1 ? 1 : 0));
  return out;
}

/**
 * Pure function. The end of a line from `start` towards `end`, snapped to the nearest multiple of 45° (Shift key).
 *
 * Examples:
 *   snapLine([0, 0], [10, 1])  // [10, 0]
 *   snapLine([0, 0], [9, -8])  // [9, -9]
 *   snapLine([0, 0], [1, 10])  // [0, 10]
 */
export function snapLine([x0, y0], [x1, y1]) {
  const dx = x1 - x0, dy = y1 - y0, adx = Math.abs(dx), ady = Math.abs(dy);
  if (adx > 2 * ady) return [x1, y0];
  if (ady > 2 * adx) return [x0, y1];
  const d = Math.max(adx, ady);
  return [x0 + Math.sign(dx) * d, y0 + Math.sign(dy) * d];
}

/**
 * Pure function. The far corner of a box from `start`, made square (Shift key: squares and circles), keeping the
 * direction of the drag.
 *
 * Examples:
 *   snapSquare([0, 0], [10, 4])  // [10, 10]
 *   snapSquare([5, 5], [2, 9])   // [1, 9]
 */
export function snapSquare([x0, y0], [x1, y1]) {
  const d = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  return [x0 + (x1 < x0 ? -d : d), y0 + (y1 < y0 ? -d : d)];
}

const CURVE_STEP_PX = 2;  // one bezier sample per this many pixels of control-polygon length: smooth, but cheap

/**
 * Pure function. The pixels of a cubic bezier curve from p0 to p3 with control points c1, c2.
 *
 * Examples:
 *   bezierPoints([0, 0], [0, 0], [4, 0], [4, 0]).at(-1) // [4, 0]
 *   bezierPoints([0, 0], [0, 0], [4, 0], [4, 0]).length // 5
 */
export function bezierPoints(p0, c1, c2, p3) {
  const length = Math.hypot(c1[0] - p0[0], c1[1] - p0[1]) + Math.hypot(c2[0] - c1[0], c2[1] - c1[1]) + Math.hypot(p3[0] - c2[0], p3[1] - c2[1]);
  const steps = Math.max(1, Math.ceil(length / CURVE_STEP_PX)), samples = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    samples.push([Math.round(a * p0[0] + b * c1[0] + c * c2[0] + d * p3[0]), Math.round(a * p0[1] + b * c1[1] + c * c2[1] + d * p3[1])]);
  }
  return pathPoints(samples.filter((p, i) => i === 0 || p[0] !== samples[i - 1][0] || p[1] !== samples[i - 1][1]));
}

// ---- masks ---------------------------------------------------------------------------------------------------

/** Pure function. An empty mask over a box. Example: emptyMask({x: 1, y: 1, w: 2, h: 3}).bits.length // 6 */
export function emptyMask({x, y, w, h}) {
  return {x, y, w, h, bits: new Uint8Array(Math.max(0, w) * Math.max(0, h))};
}

/**
 * Pure function. True if the mask covers picture pixel (px, py).
 *
 * Examples:
 *   maskHas(rectMask({x: 2, y: 2, w: 2, h: 2}), 3, 3) // true
 *   maskHas(rectMask({x: 2, y: 2, w: 2, h: 2}), 4, 3) // false
 */
export function maskHas(mask, px, py) {
  const x = px - mask.x, y = py - mask.y;
  return x >= 0 && y >= 0 && x < mask.w && y < mask.h && mask.bits[y * mask.w + x] === 1;
}

/**
 * Pure function. Number of pixels a mask covers.
 *
 * Examples:
 *   maskCount(rectMask({x: 0, y: 0, w: 3, h: 2})) // 6
 */
export function maskCount(mask) {
  let n = 0;
  for (const bit of mask.bits) n += bit;
  return n;
}

/**
 * Pure function. A filled rectangle.
 *
 * Examples:
 *   maskCount(rectMask({x: 5, y: 5, w: 4, h: 3})) // 12
 */
export function rectMask(rect) {
  const mask = emptyMask(rect);
  mask.bits.fill(1);
  return mask;
}

/**
 * Pure function. A filled ellipse inscribed in a rect.
 *
 * Examples:
 *   maskCount(ellipseMask({x: 0, y: 0, w: 1, h: 1}))   // 1
 *   maskHas(ellipseMask({x: 0, y: 0, w: 9, h: 9}), 0, 0) // false (corners are outside)
 *   maskHas(ellipseMask({x: 0, y: 0, w: 9, h: 9}), 4, 0) // true (top middle)
 */
export function ellipseMask(rect) {
  const mask = emptyMask(rect), cx = (rect.w - 1) / 2, cy = (rect.h - 1) / 2, rx = rect.w / 2, ry = rect.h / 2;
  for (let y = 0; y < rect.h; y++) {
    const ny = (y - cy) / ry, half = rx * Math.sqrt(Math.max(0, 1 - ny * ny));
    const from = Math.max(0, Math.ceil(cx - half)), to = Math.min(rect.w - 1, Math.floor(cx + half));
    mask.bits.fill(1, y * rect.w + from, y * rect.w + to + 1);
  }
  return mask;
}

/**
 * Pure function. A filled rectangle with rounded corners of the given radius (shrunk to fit small boxes).
 *
 * Examples:
 *   maskHas(roundRectMask({x: 0, y: 0, w: 20, h: 20}, 6), 0, 0)  // false (corner cut off)
 *   maskHas(roundRectMask({x: 0, y: 0, w: 20, h: 20}, 6), 10, 0) // true
 */
export function roundRectMask(rect, radius) {
  const mask = emptyMask(rect), r = Math.max(0, Math.min(radius, Math.floor(rect.w / 2), Math.floor(rect.h / 2)));
  for (let y = 0; y < rect.h; y++) {
    const dy = y < r ? r - y - 0.5 : y >= rect.h - r ? y - (rect.h - r) + 0.5 : 0;
    const cut = dy > 0 ? Math.round(r - Math.sqrt(Math.max(0, r * r - dy * dy))) : 0;
    mask.bits.fill(1, y * rect.w + cut, (y + 1) * rect.w - cut);
  }
  return mask;
}

/**
 * Pure function. A filled polygon (even-odd rule, sampled at pixel centres) plus its 1-pixel edges, so thin and
 * zero-area polygons still show.
 *
 * Examples:
 *   maskCount(polygonMask([[0, 0], [3, 0], [3, 3], [0, 3]])) // 16
 *   maskCount(polygonMask([[0, 0], [4, 0]]))                 // 5 (a flat polygon is its edge)
 */
export function polygonMask(points) {
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const box = {x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs) + 1, h: Math.max(...ys) - Math.min(...ys) + 1};
  const mask = emptyMask(box);
  for (let y = 0; y < box.h; y++) {
    const sy = box.y + y + 0.5, crossings = [];
    for (let i = 0; i < points.length; i++) {
      const [ax, ay] = points[i], [bx, by] = points[(i + 1) % points.length];
      if ((ay <= sy) !== (by <= sy)) crossings.push(ax + (sy - ay) / (by - ay) * (bx - ax));
    }
    crossings.sort((a, b) => a - b);
    for (let k = 0; k + 1 < crossings.length; k += 2) {
      const from = Math.max(0, Math.ceil(crossings[k] - 0.5 - box.x)), to = Math.min(box.w - 1, Math.floor(crossings[k + 1] - 0.5 - box.x));
      if (to >= from) mask.bits.fill(1, y * box.w + from, y * box.w + to + 1);
    }
  }
  for (const [x, y] of pathPoints([...points, points[0]])) mask.bits[(y - box.y) * box.w + (x - box.x)] = 1;
  return mask;
}

/**
 * Pure function. Pixel offsets of a brush tip. shape: "round" | "square" | "slash" (/) | "backslash" (\);
 * size: its width in pixels.
 *
 * Examples:
 *   brushOffsets("square", 2)      // [[0, 0], [1, 0], [0, 1], [1, 1]]
 *   brushOffsets("round", 1)       // [[0, 0]]
 *   brushOffsets("slash", 3)       // [[-1, 1], [0, 0], [1, -1]]
 *   brushOffsets("round", 5).length // 21 (a disc: the 5 x 5 square without its 4 corners)
 */
export function brushOffsets(shape, size) {
  if (!["round", "square", "slash", "backslash"].includes(shape)) throw new Error(`Unknown brush shape "${shape}"`);
  const half = Math.floor((size - 1) / 2), out = [];
  if (shape === "slash" || shape === "backslash") {
    for (let i = 0; i < size; i++) out.push([i - half, shape === "slash" ? size - 1 - i - half : i - half]);
    return out;
  }
  const c = (size - 1) / 2, r2 = (size / 2) ** 2 + (size > 3 ? 0 : 1);  // small round tips stay full squares
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (shape === "square" || (x - c) ** 2 + (y - c) ** 2 <= r2) out.push([x - half, y - half]);
  }
  return out;
}

/**
 * Pure function. The mask made by stamping a brush tip (offsets) at every point.
 *
 * Examples:
 *   maskCount(stampMask([[0, 0], [1, 0]], brushOffsets("square", 2))) // 6
 *   stampMask([[5, 5]], [[0, 0]])                                      // {x: 5, y: 5, w: 1, h: 1, bits: [1]}
 */
export function stampMask(points, offsets) {
  const ox = offsets.map(o => o[0]), oy = offsets.map(o => o[1]);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of points) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const box = {x: x0 + Math.min(...ox), y: y0 + Math.min(...oy)};
  box.w = x1 + Math.max(...ox) - box.x + 1; box.h = y1 + Math.max(...oy) - box.y + 1;
  const mask = emptyMask(box);
  for (const [x, y] of points) for (const [dx, dy] of offsets) mask.bits[(y + dy - box.y) * box.w + (x + dx - box.x)] = 1;
  return mask;
}

/**
 * Pure function. Pixels of `a` that are not in `b` (an outline: a shape minus the same shape inset).
 *
 * Examples:
 *   maskCount(subtractMask(rectMask({x: 0, y: 0, w: 4, h: 4}), rectMask({x: 1, y: 1, w: 2, h: 2}))) // 12
 */
export function subtractMask(a, b) {
  const out = {...a, bits: new Uint8Array(a.bits)};
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) if (out.bits[y * a.w + x] && maskHas(b, a.x + x, a.y + y)) out.bits[y * a.w + x] = 0;
  return out;
}

/**
 * Pure function. A rect shrunk by n pixels on every side (may become empty: w or h <= 0).
 *
 * Examples:
 *   insetRect({x: 0, y: 0, w: 10, h: 6}, 2) // {x: 2, y: 2, w: 6, h: 2}
 */
export function insetRect(rect, n) {
  return {x: rect.x + n, y: rect.y + n, w: rect.w - 2 * n, h: rect.h - 2 * n};
}

/**
 * Pure function. The outline (width px thick) and the inside of a closed shape in a rect.
 * kind: "rect" | "ellipse" | "round" (rounded rectangle with corner `radius`). Returns {outline, inside} masks.
 *
 * Examples:
 *   maskCount(shapeMasks("rect", {x: 0, y: 0, w: 5, h: 5}, 1).outline) // 16
 *   maskCount(shapeMasks("rect", {x: 0, y: 0, w: 5, h: 5}, 1).inside)  // 9
 */
export function shapeMasks(kind, rect, width, radius = 0) {
  const make = box => box.w <= 0 || box.h <= 0 ? emptyMask({x: box.x, y: box.y, w: 0, h: 0})
    : kind === "ellipse" ? ellipseMask(box) : kind === "round" ? roundRectMask(box, Math.max(0, radius - (rect.w - box.w) / 2)) : rectMask(box);
  const outer = make(rect), inner = make(insetRect(rect, width));
  return {outline: subtractMask(outer, inner), inside: inner};
}

/**
 * Pure function. The region a flood fill from (x, y) covers: the 4-connected pixels of exactly the start colour
 * (tolerance 0). Null if (x, y) is outside the bitmap.
 *
 * Examples:
 *   const b = makeBitmap(3, 3, [255, 255, 255, 255]); fillRect(b, {x: 1, y: 0, w: 1, h: 3}, [0, 0, 0, 255]);
 *   maskCount(floodMask(b, 0, 0)) // 3 (the left column; the black column walls it off)
 */
export function floodMask(bitmap, x, y) {
  const {width: w, height: h} = bitmap;
  if (x < 0 || y < 0 || x >= w || y >= h) return null;
  const px = view(bitmap), target = px[y * w + x], mask = emptyMask({x: 0, y: 0, w, h}), bits = mask.bits;
  const stack = [x, y];
  while (stack.length) {
    const sy = stack.pop(), sx = stack.pop();
    if (bits[sy * w + sx]) continue;
    let left = sx;
    while (left > 0 && px[sy * w + left - 1] === target && !bits[sy * w + left - 1]) left--;
    let right = sx;
    while (right < w - 1 && px[sy * w + right + 1] === target && !bits[sy * w + right + 1]) right++;
    for (let i = left; i <= right; i++) {
      bits[sy * w + i] = 1;
      for (const ny of [sy - 1, sy + 1]) {
        if (ny < 0 || ny >= h) continue;
        const k = ny * w + i;
        if (!bits[k] && px[k] === target && (i === left || bits[k - 1] || px[k - 1] !== target)) stack.push(i, ny);
      }
    }
  }
  return mask;
}

/**
 * Pure function. The mask of pixels whose alpha is at least `threshold` (text rendered on a transparent canvas becomes
 * crisp one-bit lettering).
 *
 * Examples:
 *   const b = makeBitmap(2, 1); b.data[3] = 200; b.data[7] = 20;
 *   alphaMask(b, 0, 0, 128).bits // Uint8Array [1, 0]
 */
export function alphaMask(bitmap, x, y, threshold) {
  const mask = emptyMask({x, y, w: bitmap.width, h: bitmap.height});
  for (let i = 0; i < mask.bits.length; i++) mask.bits[i] = bitmap.data[i * 4 + 3] >= threshold ? 1 : 0;
  return mask;
}

/**
 * Command (mutates bitmap). Paints a mask's pixels with a paint (colour or pattern). With `only` (RGBA) set, only
 * pixels of exactly that colour change (the colour eraser). Returns the changed box clipped to the bitmap, or null.
 *
 * Examples:
 *   const b = makeBitmap(4, 4); paintMask(b, rectMask({x: 3, y: 3, w: 5, h: 5}), {color: [1, 2, 3, 255]}) // {x: 3, y: 3, w: 1, h: 1}
 *   getPixel(b, 3, 3) // [1, 2, 3, 255]
 */
export function paintMask(bitmap, mask, paint, only = null) {
  const box = clipRect(mask, bitmap);
  if (!box) return null;
  const d = view(bitmap), fore = pack(paint.color), back = paint.pattern ? pack(paint.back) : fore, pattern = paint.pattern;
  const onlyValue = only ? pack(only) : null;
  for (let y = box.y; y < box.y + box.h; y++) {
    const row = (y - mask.y) * mask.w - mask.x;
    for (let x = box.x; x < box.x + box.w; x++) {
      if (!mask.bits[row + x]) continue;
      const k = y * bitmap.width + x;
      if (onlyValue !== null && d[k] !== onlyValue) continue;
      d[k] = pattern && !pattern[(y & 7) * 8 + (x & 7)] ? back : fore;
    }
  }
  return box;
}

/**
 * Command (mutates bitmap). Makes every pixel outside the mask transparent (a free-form selection's cut-out).
 * The mask is in the bitmap's own coordinates (its box may lie partly outside).
 *
 * Examples:
 *   const b = makeBitmap(2, 1, [9, 9, 9, 255]); clearOutside(b, rectMask({x: 0, y: 0, w: 1, h: 1})); b.data[7] // 0
 */
export function clearOutside(bitmap, mask) {
  const d = view(bitmap);
  for (let y = 0; y < bitmap.height; y++) for (let x = 0; x < bitmap.width; x++) if (!maskHas(mask, x, y)) d[y * bitmap.width + x] = 0;
  return bitmap;
}

/**
 * Near-pure function (uses Math.random). Random points inside a disc of the given diameter around (x, y): one tick
 * of the airbrush.
 *
 * Examples:
 *   sprayPoints(10, 10, 9, 5).length // 5
 *   // every point is within 4.5 px of (10, 10)
 */
export function sprayPoints(x, y, diameter, count) {
  const r = diameter / 2, out = [];
  while (out.length < count) {
    const dx = (Math.random() * 2 - 1) * r, dy = (Math.random() * 2 - 1) * r;
    if (dx * dx + dy * dy <= r * r) out.push([Math.round(x + dx), Math.round(y + dy)]);
  }
  return out;
}

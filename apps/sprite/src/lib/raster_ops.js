/**
 * Pixel geometry and raster algorithms for the drawing tools. Points are [x, y] integer pairs. Buffers are row-major
 * typed arrays of width w; values are pixels (0xAABBGGRR) or tile numbers, the algorithms do not care which.
 */
import {oklab, fromOklab} from "./color.js";

/**
 * Pure function. Integer points of a Bresenham line, both ends included.
 *
 * @example linePoints(0, 0, 3, 1) // [[0,0],[1,0],[2,1],[3,1]]
 * @example linePoints(2, 2, 2, 2) // [[2,2]]
 */
export function linePoints(x0, y0, x1, y1) {
  const points = [];
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    points.push([x0, y0]);
    if (x0 === x1 && y0 === y1) return points;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

/**
 * Pure function. Snap a line's end so the line is horizontal, vertical, 45° or a clean pixel-art slope (1:2, 2:1).
 *
 * @example snapLineEnd(0, 0, 10, 1) // [10, 0]
 * @example snapLineEnd(0, 0, 9, 4) // [8, 4] (2:1 slope)
 * @example snapLineEnd(0, 0, 5, 6) // [6, 6] (45°)
 */
export function snapLineEnd(x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const ratios = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]];  // the slopes that draw without jaggies
  let best = null;
  for (const [rx, ry] of ratios) {
    const steps = Math.round((Math.abs(dx) * rx + Math.abs(dy) * ry) / (rx * rx + ry * ry));
    const end = [x0 + Math.sign(dx || 1) * rx * steps, y0 + Math.sign(dy || 1) * ry * steps];
    const dist = (end[0] - x1) ** 2 + (end[1] - y1) ** 2;
    if (!best || dist < best.dist) best = {end, dist};
  }
  return best.end;
}

/**
 * Pure function. Normalise a drag from (x0, y0) to (x1, y1) into a box {x, y, w, h} covering both points; with
 * `square`, the box is square on the longer side, growing away from the start point.
 *
 * @example dragBox(5, 5, 2, 3) // {x: 2, y: 3, w: 4, h: 3}
 * @example dragBox(0, 0, 4, 1, true) // {x: 0, y: 0, w: 5, h: 5}
 */
export function dragBox(x0, y0, x1, y1, square = false) {
  if (square) {
    const side = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    x1 = x0 + (x1 < x0 ? -side : side);
    y1 = y0 + (y1 < y0 ? -side : side);
  }
  return {x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0) + 1, h: Math.abs(y1 - y0) + 1};
}

/**
 * Pure function. Points of a rectangle box, outline or filled.
 *
 * @example rectPoints({x: 0, y: 0, w: 3, h: 2}, false).length // 6 (every pixel of a 3x2 box is on its edge)
 * @example rectPoints({x: 0, y: 0, w: 3, h: 3}, false).length // 8 (the centre is left out)
 */
export function rectPoints({x, y, w, h}, filled) {
  const points = [];
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++)
    if (filled || j === y || j === y + h - 1 || i === x || i === x + w - 1) points.push([i, j]);
  return points;
}

/**
 * Pure function. Points of the ellipse that fits a box, outline (one pixel, 8-connected, no doubled corners) or filled.
 * Works on pixel centres, so even and odd sizes are both symmetric.
 *
 * @example ellipsePoints({x: 0, y: 0, w: 3, h: 3}, true).length // 5 (the plus shape of a 3x3 circle)
 * @example ellipsePoints({x: 0, y: 0, w: 5, h: 5}, true).length // 21 (a 5x5 disc without its corners)
 * @example ellipsePoints({x: 0, y: 0, w: 1, h: 1}, false) // [[0,0]]
 */
export function ellipsePoints({x, y, w, h}, filled) {
  const ROUNDING = 0.25;  // shrink the radii a little: small circles drop their corner pixels, the box edges are still reached
  const cx = x + (w - 1) / 2, cy = y + (h - 1) / 2, rx = w / 2 - ROUNDING, ry = h / 2 - ROUNDING;
  const inside = (i, j) => ((i - cx) / rx) ** 2 + ((j - cy) / ry) ** 2 <= 1 + 1e-9;  // tolerance keeps exact edge points
  const points = [];
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
    if (!inside(i, j)) continue;
    if (filled || !inside(i - 1, j) || !inside(i + 1, j) || !inside(i, j - 1) || !inside(i, j + 1)) points.push([i, j]);
  }
  return points;
}

/**
 * Pure function. Offsets of a brush footprint: a square for size <= 2, else a round dab of that diameter.
 *
 * @example brushOffsets(1) // [[0,0]]
 * @example brushOffsets(2).length // 4
 * @example brushOffsets(3).length // 5 (a round dab: a plus)
 */
export function brushOffsets(size) {
  const ROUND_FROM = 3;  // a 1 or 2 px brush is a square; from 3 px a round dab looks like a brush
  const start = -Math.floor((size - 1) / 2);
  if (size < ROUND_FROM) return rectPoints({x: start, y: start, w: size, h: size}, true);
  return ellipsePoints({x: start, y: start, w: size, h: size}, true);
}

/**
 * Pure function. Pixel-perfect stroke filter: given a freehand path (8-connected points), returns the index of the
 * middle point to drop when the last three points form an L corner, else -1. Dropping those corners keeps a one-pixel
 * line one pixel thin.
 *
 * @example pixelPerfectDrop([[0,0],[1,0],[1,1]]) // 1 (the corner pixel)
 * @example pixelPerfectDrop([[0,0],[1,0],[2,0]]) // -1
 */
export function pixelPerfectDrop(path) {
  const n = path.length;
  if (n < 3) return -1;
  const [a, b, c] = [path[n - 3], path[n - 2], path[n - 1]];
  const corner = (a[0] === b[0] || a[1] === b[1]) && (b[0] === c[0] || b[1] === c[1]) && a[0] !== c[0] && a[1] !== c[1];
  return corner ? n - 2 : -1;
}

/**
 * Pure function. Mirror copies of a point across the canvas's vertical axis (x) and/or horizontal axis (y), deduplicated.
 *
 * @example mirrorPoints(1, 2, 10, 10, {x: true}) // [[1,2],[8,2]]
 * @example mirrorPoints(1, 2, 10, 10, {x: true, y: true}).length // 4
 */
export function mirrorPoints(x, y, w, h, {x: mx = false, y: my = false} = {}) {
  const points = [[x, y]];
  if (mx) points.push([w - 1 - x, y]);
  if (my) points.push([x, h - 1 - y]);
  if (mx && my) points.push([w - 1 - x, h - 1 - y]);
  return points.filter(([px, py], i) => points.findIndex(([qx, qy]) => qx === px && qy === py) === i);
}

/** 4x4 ordered (Bayer) dither thresholds, 0..15: a level of k/16 paints the cells below k. */
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/**
 * Pure function. Whether an ordered-dither pattern picks the primary colour at (x, y). `level` is the primary's share
 * in sixteenths (0..16). Fixed to canvas coordinates, so strokes that overlap continue one pattern.
 *
 * @example ditherAt(0, 0, 8) // true (checkerboard: 8/16)
 * @example ditherAt(1, 0, 8) // false
 * @example ditherAt(3, 3, 16) // true
 */
export function ditherAt(x, y, level) {
  return BAYER4[(y & 3) * 4 + (x & 3)] < level;
}

/**
 * Pure function. Indices of the region filled from (x, y): its 4-connected same-value area (contiguous), or every
 * index with that value (global).
 *
 * @param {ArrayLike<number>} buf @param {number} w @param {number} h @param {number} x @param {number} y
 * @param {boolean} [contiguous=true]
 * @returns {Int32Array}
 *
 * @example floodIndices(Uint32Array.of(1, 1, 2, 1), 2, 2, 0, 0) // Int32Array [0, 1, 3] (grid 1 1 / 2 1: index 3 sits below index 1)
 * @example floodIndices(Uint32Array.of(1, 2, 1), 3, 1, 0, 0, false) // Int32Array [0, 2]
 */
export function floodIndices(buf, w, h, x, y, contiguous = true) {
  const target = buf[y * w + x];
  if (!contiguous) {
    const out = [];
    for (let i = 0; i < buf.length; i++) if (buf[i] === target) out.push(i);
    return Int32Array.from(out);
  }
  const seen = new Uint8Array(w * h), out = [], stack = [y * w + x];
  seen[y * w + x] = 1;
  while (stack.length) {
    const i = stack.pop();
    out.push(i);
    const px = i % w, py = (i - px) / w;
    for (const [nx, ny] of [[px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]]) {
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const n = ny * w + nx;
      if (!seen[n] && buf[n] === target) { seen[n] = 1; stack.push(n); }
    }
  }
  return Int32Array.from(out).sort();
}

/**
 * Pure function. The palette colour a shading stroke turns a pixel into: the nearest colour (by hue and chroma in
 * OKLab) that is lighter (direction +1) or darker (-1), preferring the smallest lightness step. Returns the pixel
 * unchanged when it is transparent or nothing in the palette is lighter/darker.
 *
 * @param {number} pixel - 0xAABBGGRR
 * @param {number[]} palette - pixels
 * @param {1|-1} direction
 * @returns {number}
 *
 * @example
 * // a grey ramp: darken mid-grey -> dark grey
 * shadeColor(0xff808080, [0xff202020, 0xff808080, 0xffe0e0e0], -1) // 0xff202020
 */
export function shadeColor(pixel, palette, direction) {
  if (!pixel) return pixel;
  const HUE_WEIGHT = 4;  // a hue/chroma change costs this much more than a lightness change: stay on the same ramp
  const [L, A, B] = oklab(pixel);
  let best = pixel, bestScore = Infinity;
  for (const c of palette) {
    const [l, a, b] = oklab(c);
    const dl = (l - L) * direction;
    if (dl <= 1e-4) continue;  // not lighter (or darker) at all
    const score = dl + HUE_WEIGHT * Math.hypot(a - A, b - B);
    if (score < bestScore) { bestScore = score; best = c; }
  }
  return best;
}

/**
 * Pure function. A colour ramp of `count` steps from `dark` to `light` through `mid`, blended in OKLab with a hue
 * shift: shadows lean toward blue-violet and highlights toward warm yellow, the way pixel artists hand-pick ramps.
 *
 * @param {number} mid - the base colour (pixel)
 * @param {number} count - steps (>= 2)
 * @param {{shift?: number, range?: number}} [options] - shift: hue lean 0..1; range: lightness spread 0..1
 * @returns {number[]} pixels, dark to light
 *
 * @example rampFrom(0xff4080c0, 5).length // 5
 */
export function rampFrom(mid, count, {shift = 0.5, range = 0.7} = {}) {
  const COOL = [-0.02, -0.08], WARM = [0.0, 0.07];  // OKLab a/b offsets of a blue-violet shadow and a warm highlight
  const [L, A, B] = oklab(mid);
  const out = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;  // -1 darkest .. 1 lightest
    const lean = t < 0 ? COOL : WARM, k = Math.abs(t) * shift;
    const chroma = 1 - 0.35 * Math.abs(t);  // ends of a ramp are less saturated
    const l = Math.min(0.98, Math.max(0.08, L + t * range * 0.5));
    out.push(fromOklab([l, A * chroma + lean[0] * k, B * chroma + lean[1] * k]));
  }
  return out;
}


/**
 * Pure function. Rotate a buffer 90° clockwise (dir 1) or counter-clockwise (dir -1).
 *
 * @example rotate90(Uint32Array.of(1, 2, 3, 4, 5, 6), 3, 2, 1) // {buf: Uint32Array [4, 1, 5, 2, 6, 3], w: 2, h: 3}
 */
export function rotate90(buf, w, h, dir) {
  const out = new buf.constructor(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [nx, ny] = dir > 0 ? [h - 1 - y, x] : [y, w - 1 - x];
    out[ny * h + nx] = buf[y * w + x];
  }
  return {buf: out, w: h, h: w};
}

/**
 * Pure function. Mirror a buffer left-right (axis "x") or top-bottom (axis "y").
 *
 * @example flipBuffer(Uint32Array.of(1, 2, 3, 4), 2, 2, "x") // [2, 1, 4, 3]
 * @example flipBuffer(Uint32Array.of(1, 2, 3, 4), 2, 2, "y") // [3, 4, 1, 2]
 */
export function flipBuffer(buf, w, h, axis) {
  const out = new buf.constructor(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    out[y * w + x] = axis === "x" ? buf[y * w + (w - 1 - x)] : buf[(h - 1 - y) * w + x];
  return out;
}

/**
 * Pure function. Copy of a buffer placed on a new canvas size with the old content offset by (dx, dy); what falls
 * outside is cut, new area is 0.
 *
 * @example placeBuffer(Uint32Array.of(1, 2, 3, 4), 2, 2, 3, 2, 1, 0) // [0, 1, 2, 0, 3, 4]
 */
export function placeBuffer(buf, w, h, nw, nh, dx, dy) {
  const out = new buf.constructor(nw * nh);
  for (let y = 0; y < h; y++) {
    const ty = y + dy;
    if (ty < 0 || ty >= nh) continue;
    for (let x = 0; x < w; x++) {
      const tx = x + dx;
      if (tx >= 0 && tx < nw) out[ty * nw + tx] = buf[y * w + x];
    }
  }
  return out;
}

/**
 * Pure function. Nearest-neighbour resample of a buffer to a new size.
 *
 * @example resampleBuffer(Uint32Array.of(1, 2), 2, 1, 4, 1) // [1, 1, 2, 2]
 */
export function resampleBuffer(buf, w, h, nw, nh) {
  const out = new buf.constructor(nw * nh);
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++)
    out[y * nw + x] = buf[Math.floor((y * h) / nh) * w + Math.floor((x * w) / nw)];
  return out;
}

/**
 * Pure function. Bounding box {x, y, w, h} of the non-zero cells of a mask or buffer, or null when all are zero.
 *
 * @example maskBounds(Uint8Array.of(0, 0, 0, 1, 1, 0), 3, 2) // {x: 0, y: 1, w: 2, h: 1}
 */
export function maskBounds(mask, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return x1 < 0 ? null : {x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1};
}

/**
 * Pure function. The outline of a mask as unit edge segments [x0, y0, x1, y1] in pixel-corner coordinates, for
 * drawing a selection's marching ants.
 *
 * @example maskEdges(Uint8Array.of(1), 1, 1).length // 4
 */
export function maskEdges(mask, w, h) {
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x];
  const edges = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!on(x, y)) continue;
    if (!on(x, y - 1)) edges.push([x, y, x + 1, y]);
    if (!on(x, y + 1)) edges.push([x, y + 1, x + 1, y + 1]);
    if (!on(x - 1, y)) edges.push([x, y, x, y + 1]);
    if (!on(x + 1, y)) edges.push([x + 1, y, x + 1, y + 1]);
  }
  return edges;
}

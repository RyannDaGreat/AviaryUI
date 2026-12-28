// Selection operations. A selection is an immutable Mask (document-sized coverage bytes, 0 = out, 255 = in); every
// function here returns a new one. Shapes come from rectangles, ellipses and paths; the wand and colour range read
// pixels; the rest refine a mask (invert, feather, grow, shrink, border) and combine two (add, subtract, intersect).
import {Mask} from "./mask.js";
import {makeCanvas, context2d} from "./surface.js";
import {rectIntersect} from "./rect.js";

/** How a new shape combines with the selection that is already there. */
export const SELECTION_MODES = [
  {value: "new", label: "New selection", icon: "mdi:selection"},
  {value: "add", label: "Add to selection", icon: "mdi:plus-box-outline"},
  {value: "subtract", label: "Subtract from selection", icon: "mdi:minus-box-outline"},
  {value: "intersect", label: "Intersect with selection", icon: "mdi:set-center"},
];

const BOX_PASSES = 3;  // three box blurs approximate a Gaussian within about 3%
const CHAMFER_AXIS = 1, CHAMFER_DIAGONAL = Math.SQRT2;  // distance steps of the two-pass distance transform

/**
 * Command. A mask covering a rectangle, with soft edges when the rectangle is not on whole pixels.
 *
 * @param {number} width - Document width
 * @param {number} height - Document height
 * @param {{x:number,y:number,w:number,h:number}} rect - Document pixels (may lie partly outside)
 * @returns {Mask}
 */
export function rectMask(width, height, rect) {
  const data = new Uint8Array(width * height);
  const x0 = Math.max(0, Math.floor(rect.x)), x1 = Math.min(width, Math.ceil(rect.x + rect.w));
  const y0 = Math.max(0, Math.floor(rect.y)), y1 = Math.min(height, Math.ceil(rect.y + rect.h));
  for (let y = y0; y < y1; y++) {
    const cy = Math.min(1, y + 1 - rect.y, rect.y + rect.h - y);
    for (let x = x0; x < x1; x++) {
      const cx = Math.min(1, x + 1 - rect.x, rect.x + rect.w - x);
      data[y * width + x] = Math.round(255 * Math.max(0, Math.min(cx, 1)) * Math.max(0, Math.min(cy, 1)));
    }
  }
  return new Mask(width, height, data);
}

/**
 * Command. A mask covering the ellipse that fills a rectangle, antialiased at the edge.
 *
 * @example ellipseMask(10, 10, {x: 0, y: 0, w: 10, h: 10}).at(5, 5) // 1
 * @example ellipseMask(10, 10, {x: 0, y: 0, w: 10, h: 10}).at(0, 0) // 0
 */
export function ellipseMask(width, height, rect) {
  const data = new Uint8Array(width * height);
  const rx = rect.w / 2, ry = rect.h / 2, cx = rect.x + rx, cy = rect.y + ry, soft = Math.min(rx, ry);
  const x0 = Math.max(0, Math.floor(rect.x)), x1 = Math.min(width, Math.ceil(rect.x + rect.w));
  const y0 = Math.max(0, Math.floor(rect.y)), y1 = Math.min(height, Math.ceil(rect.y + rect.h));
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
    data[y * width + x] = Math.round(255 * Math.max(0, Math.min(1, (1 - d) * soft + 0.5)));
  }
  return new Mask(width, height, data);
}

/**
 * Command. A mask covering a closed path of points (the lasso and polygon lasso).
 *
 * @param {number} width
 * @param {number} height
 * @param {{x:number,y:number}[]} points - At least 3 points, document pixels
 * @param {boolean} [antialias] - Soft one-pixel edge (default), or hard
 * @returns {Mask}
 */
export function pathMask(width, height, points, antialias = true) {
  const canvas = makeCanvas(width, height);
  const ctx = context2d(canvas);
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fill();
  const mask = Mask.fromCanvasAlpha(canvas);
  return antialias ? mask : thresholdMask(mask);
}

/**
 * Command. Every pixel at least half covered becomes fully covered; the rest become empty (hard edges).
 *
 * @example thresholdMask(new Mask(2, 1, new Uint8Array([100, 200]))).data // Uint8Array [0, 255]
 */
export function thresholdMask(mask) {
  return new Mask(mask.width, mask.height, mask.data.map(v => (v >= 128 ? 255 : 0)));
}

/**
 * Command. Combine a base selection with a new shape.
 *
 * @param {Mask|null} base - The current selection, or null for none
 * @param {Mask} shape - The new shape
 * @param {"new"|"add"|"subtract"|"intersect"} mode
 * @returns {Mask}
 *
 * @example combineMasks(new Mask(2, 1, new Uint8Array([255, 0])), new Mask(2, 1, new Uint8Array([0, 255])), "add").data // Uint8Array [255, 255]
 * @example combineMasks(new Mask(2, 1, new Uint8Array([255, 255])), new Mask(2, 1, new Uint8Array([0, 255])), "subtract").data // Uint8Array [255, 0]
 * @example combineMasks(new Mask(2, 1, new Uint8Array([255, 255])), new Mask(2, 1, new Uint8Array([0, 255])), "intersect").data // Uint8Array [0, 255]
 */
export function combineMasks(base, shape, mode) {
  if (!base || mode === "new") return shape;
  const out = new Uint8Array(shape.data.length);
  const a = base.data, b = shape.data;
  for (let i = 0; i < out.length; i++) {
    out[i] = mode === "add" ? Math.max(a[i], b[i]) : mode === "subtract" ? Math.round(a[i] * (255 - b[i]) / 255) : Math.min(a[i], b[i]);
  }
  return new Mask(shape.width, shape.height, out);
}

/**
 * Command. The selection turned inside out.
 *
 * @example invertMask(new Mask(2, 1, new Uint8Array([0, 255]))).data // Uint8Array [255, 0]
 */
export function invertMask(mask) {
  return new Mask(mask.width, mask.height, mask.data.map(v => 255 - v));
}

/**
 * Pure function. Widths of three box blurs that together approximate a Gaussian of a standard deviation.
 *
 * @example boxWidths(2).length // 3
 * @example boxWidths(0.3) // [1, 1, 1]
 */
export function boxWidths(sigma) {
  const ideal = Math.sqrt(12 * sigma * sigma / BOX_PASSES + 1);
  let lower = Math.floor(ideal);
  if (lower % 2 === 0) lower--;
  lower = Math.max(1, lower);
  const upper = lower + 2;
  const split = Math.round((12 * sigma * sigma - BOX_PASSES * lower * lower - 4 * BOX_PASSES * lower - 3 * BOX_PASSES) / (-4 * lower - 4));
  return Array.from({length: BOX_PASSES}, (_, i) => (i < split ? lower : upper)).map(width => Math.max(1, width));
}

/** Command. One box blur pass of a float image along rows (stride 1) or columns (stride = width), edges read as zero. */
function boxPass(src, dst, width, height, radius, alongRows) {
  const length = alongRows ? width : height, lines = alongRows ? height : width;
  const step = alongRows ? 1 : width, lineStep = alongRows ? width : 1;
  const scale = 1 / (2 * radius + 1);
  for (let line = 0; line < lines; line++) {
    const base = line * lineStep;
    let sum = 0;
    for (let i = 0; i <= Math.min(radius, length - 1); i++) sum += src[base + i * step];
    for (let i = 0; i < length; i++) {
      dst[base + i * step] = sum * scale;
      const add = i + radius + 1, drop = i - radius;
      if (add < length) sum += src[base + add * step];
      if (drop >= 0) sum -= src[base + drop * step];
    }
  }
}

/**
 * Command. Blur a mask's coverage with a Gaussian of a standard deviation (the feather).
 *
 * @param {Mask} mask
 * @param {number} sigma - Pixels; 0 returns the mask unchanged
 * @returns {Mask}
 */
export function blurMask(mask, sigma) {
  if (sigma <= 0) return mask;
  const {width, height} = mask;
  let a = Float32Array.from(mask.data), b = new Float32Array(a.length);
  for (const w of boxWidths(sigma)) {
    const radius = (w - 1) / 2;
    boxPass(a, b, width, height, radius, true);
    boxPass(b, a, width, height, radius, false);
  }
  return new Mask(width, height, Uint8Array.from(a, v => Math.max(0, Math.min(255, Math.round(v)))));
}

/**
 * Command. Distance (pixels) from every pixel to the nearest covered pixel (0 inside), by a two-pass chamfer transform.
 * Pixels farther than the document are Infinity when nothing is covered.
 */
function distanceToCovered(mask) {
  const {width, height, data} = mask;
  const dist = new Float32Array(width * height);
  for (let i = 0; i < dist.length; i++) dist[i] = data[i] >= 128 ? 0 : Infinity;
  const relax = (i, j, cost) => { if (dist[j] + cost < dist[i]) dist[i] = dist[j] + cost; };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x;
    if (x > 0) relax(i, i - 1, CHAMFER_AXIS);
    if (y > 0) {
      relax(i, i - width, CHAMFER_AXIS);
      if (x > 0) relax(i, i - width - 1, CHAMFER_DIAGONAL);
      if (x < width - 1) relax(i, i - width + 1, CHAMFER_DIAGONAL);
    }
  }
  for (let y = height - 1; y >= 0; y--) for (let x = width - 1; x >= 0; x--) {
    const i = y * width + x;
    if (x < width - 1) relax(i, i + 1, CHAMFER_AXIS);
    if (y < height - 1) {
      relax(i, i + width, CHAMFER_AXIS);
      if (x < width - 1) relax(i, i + width + 1, CHAMFER_DIAGONAL);
      if (x > 0) relax(i, i + width - 1, CHAMFER_DIAGONAL);
    }
  }
  return dist;
}

/**
 * Command. Grow a selection outward by `pixels` (negative shrinks it), with a soft one-pixel edge.
 *
 * @param {Mask} mask
 * @param {number} pixels
 * @returns {Mask}
 *
 * @example growMask(rectMask(20, 20, {x: 8, y: 8, w: 4, h: 4}), 3).at(6, 10) // 1
 * @example growMask(rectMask(20, 20, {x: 8, y: 8, w: 4, h: 4}), 3).at(3, 10) // 0
 */
export function growMask(mask, pixels) {
  if (!pixels) return mask;
  const source = pixels > 0 ? mask : invertMask(mask), radius = Math.abs(pixels);
  const dist = distanceToCovered(source);
  const grown = new Uint8Array(dist.length);
  for (let i = 0; i < grown.length; i++) grown[i] = source.data[i] >= 128 ? 255 : Math.round(255 * Math.max(0, Math.min(1, radius - dist[i] + 0.5)));
  const result = new Mask(mask.width, mask.height, grown);
  return pixels > 0 ? result : invertMask(result);
}

/**
 * Command. A band of `width` pixels centred on the selection's edge.
 *
 * @param {Mask} mask
 * @param {number} width
 */
export function borderMask(mask, width) {
  const outer = growMask(mask, width / 2), inner = growMask(mask, -width / 2);
  return combineMasks(outer, inner, "subtract");
}

/**
 * Command. Flood-fill selection from a pixel: every pixel whose colour (all four channels) is within `tolerance` of the
 * start pixel's colour and connected to it (or anywhere in the image when not contiguous).
 *
 * @param {ImageData} image - Document-sized straight RGBA
 * @param {number} x
 * @param {number} y
 * @param {number} tolerance - 0..255, the largest allowed difference in any channel
 * @param {boolean} contiguous
 * @returns {Mask}
 */
export function wandMask(image, x, y, tolerance, contiguous) {
  const {width, height, data} = image;
  x = Math.floor(x); y = Math.floor(y);
  const out = new Uint8Array(width * height);
  if (x < 0 || y < 0 || x >= width || y >= height) return new Mask(width, height, out);
  const seed = (y * width + x) * 4;
  const sr = data[seed], sg = data[seed + 1], sb = data[seed + 2], sa = data[seed + 3];
  const matches = i => {
    const p = i * 4;
    return Math.abs(data[p] - sr) <= tolerance && Math.abs(data[p + 1] - sg) <= tolerance && Math.abs(data[p + 2] - sb) <= tolerance && Math.abs(data[p + 3] - sa) <= tolerance;
  };
  if (!contiguous) {
    for (let i = 0; i < out.length; i++) if (matches(i)) out[i] = 255;
    return new Mask(width, height, out);
  }
  const stack = [x, y];
  while (stack.length) {
    const sy2 = stack.pop(), sx2 = stack.pop();
    let left = sx2;
    const row = sy2 * width;
    while (left >= 0 && !out[row + left] && matches(row + left)) left--;
    left++;
    let above = false, below = false;
    for (let px = left; px < width && !out[row + px] && matches(row + px); px++) {
      out[row + px] = 255;
      if (sy2 > 0) {
        const hit = !out[row - width + px] && matches(row - width + px);
        if (hit && !above) stack.push(px, sy2 - 1);
        above = hit;
      }
      if (sy2 < height - 1) {
        const hit = !out[row + width + px] && matches(row + width + px);
        if (hit && !below) stack.push(px, sy2 + 1);
        below = hit;
      }
    }
  }
  return new Mask(width, height, out);
}

/**
 * Command. Select by colour anywhere in the image, with a soft falloff: full inside `tolerance`, fading to nothing over `fuzziness`.
 *
 * @param {ImageData} image - Document-sized straight RGBA
 * @param {{r:number,g:number,b:number}} color
 * @param {number} tolerance - 0..255
 * @param {number} fuzziness - 0..255
 * @returns {Mask}
 */
export function colorRangeMask(image, color, tolerance, fuzziness) {
  const {width, height, data} = image;
  const out = new Uint8Array(width * height);
  for (let i = 0; i < out.length; i++) {
    const p = i * 4;
    const d = Math.max(Math.abs(data[p] - color.r), Math.abs(data[p + 1] - color.g), Math.abs(data[p + 2] - color.b));
    const cover = d <= tolerance ? 1 : fuzziness > 0 ? Math.max(0, 1 - (d - tolerance) / fuzziness) : 0;
    out[i] = Math.round(255 * cover * (data[p + 3] / 255));
  }
  return new Mask(width, height, out);
}

/**
 * Command. A mask of where a surface has paint (its alpha), placed in the document.
 *
 * @param {import("./surface.js").Surface} surface
 * @param {number} width - Document width
 * @param {number} height - Document height
 */
export function surfaceAlphaMask(surface, width, height) {
  const out = new Uint8Array(width * height);
  const area = rectIntersect(surface.rect, {x: 0, y: 0, w: width, h: height});
  if (!area) return new Mask(width, height, out);
  const pixels = surface.ctx.getImageData(area.x - surface.x, area.y - surface.y, area.w, area.h).data;
  for (let y = 0; y < area.h; y++) for (let x = 0; x < area.w; x++) out[(area.y + y) * width + area.x + x] = pixels[(y * area.w + x) * 4 + 3];
  return new Mask(width, height, out);
}

/**
 * Command. The selection mask fitted to a new document size, anchored at an offset (canvas resize, crop).
 *
 * @param {Mask|null} mask
 * @param {number} width - New width
 * @param {number} height - New height
 * @param {number} dx - Where the old top-left lands in the new document
 * @param {number} dy
 * @returns {Mask|null}
 */
export function refitMask(mask, width, height, dx, dy) {
  if (!mask) return null;
  const out = new Uint8Array(width * height);
  for (let y = Math.max(0, dy); y < Math.min(height, mask.height + dy); y++) {
    for (let x = Math.max(0, dx); x < Math.min(width, mask.width + dx); x++) out[y * width + x] = mask.data[(y - dy) * mask.width + x - dx];
  }
  return new Mask(width, height, out);
}

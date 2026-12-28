// Clone stamp and healing brush. Both paint soft dabs copied from a source point (set with Alt+click); the pointer's offset
// from the source is kept for the whole stroke (and, when "Aligned" is on, between strokes). Healing also moves each dab's
// colours toward the destination's, so a patch of sky from a lighter place blends in instead of showing its edge.
import {app, notify} from "../state/app.svelte.js";
import {brushTip} from "../engine/brush.js";
import {makeCanvas, context2d} from "../engine/surface.js";
import {imageToCanvas} from "../engine/io.js";
import {compositeImage} from "../state/render.js";
import {paintTool} from "./brush.svelte.js";
import {dab} from "./stroke.js";
import {cloneSource} from "./cloneSource.svelte.js";

const TONE_CELLS = 3;  // healing matches the colour offset on a 3 x 3 grid per dab, so gradients (sky, skin) carry over
const BYTE = 255;

/**
 * Pure function. Move the colours of `source` toward `destination`: per grid cell, the difference of the weighted mean
 * colours is added, interpolated smoothly between cell centres. Only pixels opaque in both count. Changes `source` in place.
 *
 * @param {Uint8ClampedArray} source - size*size RGBA, straight alpha
 * @param {Uint8ClampedArray} destination - same size
 * @param {Uint8ClampedArray} weights - size*size RGBA whose alpha is the brush weight (0..255)
 * @param {number} size
 * @param {number} cells - Grid cells per side (1 = one offset for the whole dab)
 *
 * @example // a grey 2x2 patch (100) matched to a lighter destination (150): every channel becomes 150
 * const s = new Uint8ClampedArray(16).fill(100); const d = new Uint8ClampedArray(16).fill(150); const w = new Uint8ClampedArray(16).fill(255);
 * matchTone(s, d, w, 2, 1); s[0] // 150
 */
export function matchTone(source, destination, weights, size, cells) {
  const sums = new Float64Array(cells * cells * 4);  // per cell: weighted difference r, g, b and weight
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    if (source[i + 3] === 0 || destination[i + 3] === 0) continue;
    const w = weights[i + 3] / BYTE, cell = (Math.min(cells - 1, Math.floor(y * cells / size)) * cells + Math.min(cells - 1, Math.floor(x * cells / size))) * 4;
    for (let c = 0; c < 3; c++) sums[cell + c] += w * (destination[i + c] - source[i + c]);
    sums[cell + 3] += w;
  }
  const offset = (cx, cy, c) => {
    const cell = (Math.min(cells - 1, Math.max(0, cy)) * cells + Math.min(cells - 1, Math.max(0, cx))) * 4;
    return sums[cell + 3] > 0 ? sums[cell + c] / sums[cell + 3] : 0;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    const gx = (x + 0.5) * cells / size - 0.5, gy = (y + 0.5) * cells / size - 0.5;  // position in cell-centre units
    const x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
    for (let c = 0; c < 3; c++) {
      const top = offset(x0, y0, c) * (1 - fx) + offset(x0 + 1, y0, c) * fx, bottom = offset(x0, y0 + 1, c) * (1 - fx) + offset(x0 + 1, y0 + 1, c) * fx;
      source[i + c] += top * (1 - fy) + bottom * fy;
    }
  }
}

/** Command (reads pixels). Where this stroke reads from: the active layer, or the whole picture when "Sample all layers" is on. */
function sourceOf(editor, options) {
  if (options.sampleAll) return {canvas: imageToCanvas(compositeImage(editor)), x: 0, y: 0};
  const surface = editor.active.surface;
  return {canvas: surface.canvas, x: surface.x, y: surface.y};
}

/** Command. Start a stroke: needs a source; fixes the offset from the pointer to the source. Returns false when it cannot start. */
function startStroke(ctx) {
  if (ctx.alt) {
    Object.assign(cloneSource, {set: true, x: ctx.p.x, y: ctx.p.y, offset: null});
    return false;
  }
  if (!cloneSource.set) { notify("Alt+click on the picture first to choose what to copy from.", "error"); return false; }
  if (!ctx.editor.active?.surface) { notify("Select a pixel layer to paint on.", "error"); return false; }
  return true;
}

/** Command. Remember the source canvas for the stroke and, unless aligned, measure the offset anew. */
function beginStroke(options) {
  return (ctx, stroke) => {
    if (!cloneSource.offset || !options().aligned) cloneSource.offset = {dx: cloneSource.x - ctx.p.x, dy: cloneSource.y - ctx.p.y};
    stroke.from = sourceOf(ctx.editor, options());
    stroke.scratch = makeCanvas(1, 1);
  };
}

/**
 * Command (draws into the stroke buffer). One dab: the source pixels under the dab, optionally colour-matched, cut to the soft tip.
 *
 * @param {boolean} heal - Match the colours to the destination
 */
function copyDab(heal) {
  return (editor, stroke, d, shape, options) => {
    const size = Math.max(1, Math.round(shape.diameter)), r = size / 2, {from} = stroke;
    const patch = stroke.scratch;
    patch.width = size; patch.height = size;  // resizing clears it
    const ctx = context2d(patch), tip = brushTip(size, options.hardness, "#000000");
    ctx.drawImage(from.canvas, d.x + cloneSource.offset.dx - r - from.x, d.y + cloneSource.offset.dy - r - from.y, size, size, 0, 0, size, size);
    if (heal) {
      const picture = ctx.getImageData(0, 0, size, size);
      const there = from.canvas.getContext("2d", {willReadFrequently: true}).getImageData(Math.round(d.x - r - from.x), Math.round(d.y - r - from.y), size, size);
      const weights = context2d(tip).getImageData(0, 0, tip.width, tip.height);
      matchTone(picture.data, there.data, weights.data, size, TONE_CELLS);
      ctx.putImageData(picture, 0, 0);
    }
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(tip, 0, 0, size, size);
    ctx.globalCompositeOperation = "source-over";
    dab(editor, stroke, patch, d.x - r, d.y - r, size, size, shape.alpha);
  };
}

const spec = (id, label, icon, heal) => paintTool({id, mode: "paint", label, icon, start: startStroke, begin: beginStroke(() => app.options[id]), paintDab: copyDab(heal)});

export const clone = spec("clone", "Clone stamp", "mdi:stamper", false);
export const heal = spec("heal", "Healing brush", "mdi:bandage", true);

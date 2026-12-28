/**
 * Sprite sheets: laying frames out on one image, the game-engine JSON that describes it (the Aseprite / TexturePacker
 * "array" style), integer upscaling, and cutting a sheet back into frames.
 */
import {flattenFrame} from "../composite.js";

const APP_NAME = "Penguin Sprite";
const OPACITY_MAX = 255; // the JSON stores layer opacity 0..255, as Aseprite's sheet JSON does

/**
 * Pure function. Throw unless n is a whole number >= min.
 *
 * @param {string} what @param {number} n @param {number} min
 * @returns {number} n
 *
 * @example requireInteger("scale", 2, 1) // 2
 */
function requireInteger(what, n, min) {
  if (!Number.isInteger(n) || n < min) throw new Error(`${what} must be a whole number >= ${min}, got ${n}`);
  return n;
}

/**
 * Pure function. Where frames go on a sprite sheet.
 *
 * @param {number} count - number of frames
 * @param {number} frameWidth @param {number} frameHeight
 * @param {{layout?: "row"|"column"|"grid", columns?: number, padding?: number, border?: number}} [options]
 *   layout (default "row"); columns (grid only, default ceil(sqrt(count))); padding: pixels between cells; border: pixels around the sheet
 * @returns {{width: number, height: number, columns: number, rows: number, cells: {x: number, y: number}[]}} cells in frame order (row-major)
 *
 * @example sheetLayout(3, 16, 16, {layout: "row"}) // {width: 48, height: 16, columns: 3, rows: 1, cells: [{x: 0, y: 0}, {x: 16, y: 0}, {x: 32, y: 0}]}
 * @example sheetLayout(5, 8, 8, {layout: "grid", padding: 1, border: 2}).cells[4] // {x: 11, y: 11} (3 columns: sheet 30x21)
 */
export function sheetLayout(count, frameWidth, frameHeight, {layout = "row", columns, padding = 0, border = 0} = {}) {
  requireInteger("Frame count", count, 0);
  requireInteger("Padding", padding, 0);
  requireInteger("Border", border, 0);
  const layouts = {row: count, column: 1, grid: columns ?? Math.ceil(Math.sqrt(count))};
  if (!(layout in layouts)) throw new Error(`Unknown sheet layout "${layout}": expected row, column or grid`);
  const cols = count ? requireInteger("Columns", layouts[layout], 1) : 0;
  const rows = count ? Math.ceil(count / cols) : 0;
  const span = (n, size) => 2 * border + n * size + Math.max(0, n - 1) * padding;
  const cells = Array.from({length: count}, (_, i) => ({
    x: border + (i % cols) * (frameWidth + padding),
    y: border + Math.floor(i / cols) * (frameHeight + padding),
  }));
  return {width: span(cols, frameWidth), height: span(rows, frameHeight), columns: cols, rows, cells};
}

/**
 * Pure function. Nearest-neighbour integer upscale.
 *
 * @param {Uint32Array} pixels - (h*w) @param {number} w @param {number} h @param {number} scale - whole number >= 1
 * @returns {Uint32Array} (h*scale * w*scale), always a new array
 *
 * @example scalePixels(Uint32Array.of(1, 2), 2, 1, 2) // Uint32Array [1, 1, 2, 2, 1, 1, 2, 2]
 */
export function scalePixels(pixels, w, h, scale) {
  requireInteger("Scale", scale, 1);
  const outW = w * scale;
  const out = new Uint32Array(outW * h * scale);
  for (let y = 0; y < h; y++) {
    const row = out.subarray(y * scale * outW, (y * scale + 1) * outW);
    for (let x = 0; x < w; x++) row.fill(pixels[y * w + x], x * scale, (x + 1) * scale);
    for (let k = 1; k < scale; k++) out.set(row, (y * scale + k) * outW);
  }
  return out;
}

/**
 * Pure function. Copy a w*h block into a larger image at (x, y).
 *
 * @param {Uint32Array} dest - (destW*destH) @param {number} destW
 * @param {Uint32Array} src - (h*w) @param {number} w @param {number} h @param {number} x @param {number} y
 * @returns {Uint32Array} dest (mutated: callers pass a fresh buffer)
 *
 * @example blit(new Uint32Array(4), 2, Uint32Array.of(7), 1, 1, 1, 1) // Uint32Array [0, 0, 0, 7]
 */
function blit(dest, destW, src, w, h, x, y) {
  for (let row = 0; row < h; row++) dest.set(src.subarray(row * w, (row + 1) * w), (y + row) * destW + x);
  return dest;
}

/**
 * Pure function. Render frames of a project onto one sprite sheet image. The sheet is laid out at 1x and then
 * upscaled, so `scale` multiplies frames, padding and border alike.
 *
 * @param {object} project - ProjectData (see ../composite.js)
 * @param {number[]} frameIndices - frames to export, in sheet order
 * @param {{layout?, columns?, padding?, border?, scale?: number}} [options] - see sheetLayout; scale (default 1) whole number
 * @returns {{width: number, height: number, pixels: Uint32Array, layout: object}} width/height/pixels are scaled;
 *   layout is the unscaled sheetLayout result (pass it to sheetJson with the same scale)
 *
 * @example buildSheet(project16x16, [0, 1, 2], {layout: "row", scale: 2}) // {width: 96, height: 32, pixels: Uint32Array(3072), layout: {...}}
 */
export function buildSheet(project, frameIndices, options = {}) {
  const {width: fw, height: fh} = project;
  const layout = sheetLayout(frameIndices.length, fw, fh, options);
  const sheet = new Uint32Array(layout.width * layout.height);
  frameIndices.forEach((frame, i) => blit(sheet, layout.width, flattenFrame(project, frame), fw, fh, layout.cells[i].x, layout.cells[i].y));
  const scale = options.scale ?? 1;
  return {width: layout.width * scale, height: layout.height * scale, pixels: scalePixels(sheet, layout.width, layout.height, scale), layout};
}

/**
 * Pure function. Frame tags re-indexed to positions within the exported frames. A tag keeps the first and last export
 * positions whose frame lies inside it; tags with no exported frame are dropped.
 *
 * @param {object[]} tags - [{name, from, to, color, direction}] inclusive project frame indices
 * @param {number[]} frameIndices
 * @returns {{name: string, from: number, to: number, direction: string, color: string}[]}
 *
 * @example exportedTags([{name: "walk", from: 2, to: 3, direction: "forward", color: "#ff0000"}], [2, 3, 4])
 * // [{name: "walk", from: 0, to: 1, direction: "forward", color: "#ff0000"}]
 */
function exportedTags(tags, frameIndices) {
  return tags.flatMap(({name, from, to, direction, color}) => {
    const positions = frameIndices.flatMap((frame, i) => (frame >= from && frame <= to ? [i] : []));
    return positions.length ? [{name, from: positions[0], to: positions.at(-1), direction, color}] : [];
  });
}

/**
 * Pure function. Sheet JSON in the common game-engine format (Aseprite "array" style; Phaser, Godot and Unity
 * importers read it). Frames in a tag are named "<tag> <n>" (n counts from 0 within the tag), others "<name> <i>.png"
 * (i = project frame index). Layer opacity is 0..255 as in Aseprite's JSON.
 *
 * @param {object} project - ProjectData
 * @param {number[]} frameIndices - the frames on the sheet, in sheet order
 * @param {{width: number, height: number, cells: {x, y}[]}} layout - the unscaled sheetLayout (buildSheet(...).layout)
 * @param {{imageName: string, scale?: number}} options - imageName: the sheet PNG's file name; scale (default 1) as given to buildSheet
 * @returns {object}
 *
 * @example
 * sheetJson(project16x16, [0], sheetLayout(1, 16, 16), {imageName: "hero.png", scale: 2})
 * // {frames: [{filename: "hero 0.png", frame: {x: 0, y: 0, w: 32, h: 32}, rotated: false, trimmed: false,
 * //   spriteSourceSize: {x: 0, y: 0, w: 32, h: 32}, sourceSize: {w: 32, h: 32}, duration: 100}],
 * //  meta: {app: "Penguin Sprite", version: "1", image: "hero.png", format: "RGBA8888", size: {w: 32, h: 32}, scale: "1",
 * //   frameTags: [], layers: [{name: "Layer 1", opacity: 255}]}}
 */
export function sheetJson(project, frameIndices, layout, {imageName, scale = 1}) {
  requireInteger("Scale", scale, 1);
  const [w, h] = [project.width * scale, project.height * scale];
  const frames = frameIndices.map((frame, i) => {
    const tag = project.tags.find(t => frame >= t.from && frame <= t.to);
    return {
      filename: tag ? `${tag.name} ${frame - tag.from}` : `${project.name} ${frame}.png`,
      frame: {x: layout.cells[i].x * scale, y: layout.cells[i].y * scale, w, h},
      rotated: false, trimmed: false,
      spriteSourceSize: {x: 0, y: 0, w, h},
      sourceSize: {w, h},
      duration: project.frames[frame].duration,
    };
  });
  return {
    frames,
    meta: {
      app: APP_NAME, version: "1", image: imageName, format: "RGBA8888",
      size: {w: layout.width * scale, h: layout.height * scale},
      scale: "1", // the image is already scaled; engines should not scale again
      frameTags: exportedTags(project.tags, frameIndices),
      layers: project.layers.map(l => ({name: l.name, opacity: Math.round((l.opacity ?? 1) * OPACITY_MAX)})),
    },
  };
}

/**
 * Pure function. Cut a sprite sheet into frames, row-major. Cells that do not fit fully are ignored.
 *
 * @param {Uint32Array} pixels - (h*w) sheet @param {number} w @param {number} h
 * @param {number} cellW @param {number} cellH - frame size
 * @param {{padding?: number, border?: number, skipEmpty?: boolean}} [options] - padding between cells, border around
 *   the sheet (both default 0); skipEmpty (default true) drops fully transparent cells
 * @returns {Uint32Array[]} each (cellH*cellW)
 *
 * @example sliceSheet(Uint32Array.of(0xff0000ff, 0, 0xffff0000, 0), 4, 1, 1, 1) // [Uint32Array [0xff0000ff], Uint32Array [0xffff0000]] (empty = all alpha 0)
 * @example sliceSheet(Uint32Array.of(0xff0000ff, 0, 0xffff0000, 0), 4, 1, 1, 1, {skipEmpty: false}).length // 4
 */
export function sliceSheet(pixels, w, h, cellW, cellH, {padding = 0, border = 0, skipEmpty = true} = {}) {
  requireInteger("Cell width", cellW, 1);
  requireInteger("Cell height", cellH, 1);
  const fit = (size, cell) => Math.max(0, Math.floor((size - 2 * border + padding) / (cell + padding)));
  const [cols, rows] = [fit(w, cellW), fit(h, cellH)];
  const cells = [];
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const [x0, y0] = [border + col * (cellW + padding), border + row * (cellH + padding)];
    const cell = new Uint32Array(cellW * cellH);
    for (let y = 0; y < cellH; y++) cell.set(pixels.subarray((y0 + y) * w + x0, (y0 + y) * w + x0 + cellW), y * cellW);
    if (!skipEmpty || cell.some(p => p >>> 24)) cells.push(cell);
  }
  return cells;
}

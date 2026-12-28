/**
 * Flattening a project's layers into pixels. Shared by the editor, the exporters and the demo preview script, so every
 * output shows the same picture.
 *
 * ProjectData (the plain form of a project; demos build it, files store it, the editor loads it):
 *   {
 *     name: string, width: number, height: number,          // canvas size in pixels
 *     palette: string[],                                     // "#rrggbb" swatches
 *     layers: [{name, kind: "pixels"|"tiles", visible, opacity}],   // bottom to top; opacity 0..1
 *     frames: [{duration}],                                  // milliseconds per frame
 *     tags: [{name, from, to, color, direction}],            // inclusive frame indices; direction forward|reverse|pingpong
 *     cels: {"<layerIndex>:<frameIndex>": Uint32Array | Int32Array},
 *         // pixels layer: Uint32Array(width*height) of 0xAABBGGRR pixels
 *         // tiles layer:  Int32Array(cols*rows), 0 = empty, n = tileset.tiles[n - 1]; cols = ceil(width / tileWidth)
 *     tileset: {tileWidth, tileHeight, tiles: Uint32Array[]} | null   // each tile: Uint32Array(tileWidth*tileHeight)
 *   }
 */
import {over} from "./color.js";

/**
 * Pure function. Columns and rows of a tile grid that covers a canvas.
 *
 * @param {number} width @param {number} height @param {{tileWidth:number, tileHeight:number}} tileset
 * @returns {{cols:number, rows:number}}
 *
 * @example gridSize(100, 64, {tileWidth: 16, tileHeight: 16}) // {cols: 7, rows: 4}
 */
export function gridSize(width, height, tileset) {
  return {cols: Math.ceil(width / tileset.tileWidth), rows: Math.ceil(height / tileset.tileHeight)};
}

/**
 * Pure function. Render a tile-index grid into a pixel buffer of the canvas size.
 *
 * @param {Int32Array} map - (rows*cols) tile numbers, 0 empty
 * @param {number} width @param {number} height
 * @param {{tileWidth:number, tileHeight:number, tiles:Uint32Array[]}} tileset
 * @returns {Uint32Array} (height*width) pixels
 *
 * @example
 * // 2x1 tiles of 1x1 px: tile 1 red, map [1, 0] -> [red, transparent]
 * tilesToPixels(Int32Array.of(1, 0), 2, 1, {tileWidth: 1, tileHeight: 1, tiles: [Uint32Array.of(0xff0000ff)]}) // Uint32Array [0xff0000ff, 0]
 */
export function tilesToPixels(map, width, height, tileset) {
  const out = new Uint32Array(width * height);
  const {tileWidth: tw, tileHeight: th, tiles} = tileset;
  const {cols, rows} = gridSize(width, height, tileset);
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const tile = tiles[map[row * cols + col] - 1];
    if (!tile) continue;
    for (let y = 0; y < th; y++) {
      const py = row * th + y;
      if (py >= height) break;
      for (let x = 0; x < tw; x++) {
        const px = col * tw + x;
        if (px < width) out[py * width + px] = tile[y * tw + x];
      }
    }
  }
  return out;
}

/**
 * Pure function. The pixels a layer shows in one frame (a tiles layer rendered through the tileset), or null when empty.
 *
 * @param {object} project - ProjectData (see top of file)
 * @param {number} layer - layer index @param {number} frame - frame index
 * @returns {Uint32Array|null} (height*width) pixels
 *
 * @example layerPixels({width: 1, height: 1, layers: [{kind: "pixels"}], cels: {"0:0": Uint32Array.of(5)}}, 0, 0) // Uint32Array [5]
 */
export function layerPixels(project, layer, frame) {
  const cel = project.cels[`${layer}:${frame}`];
  if (!cel) return null;
  return project.layers[layer].kind === "tiles" ? tilesToPixels(cel, project.width, project.height, project.tileset) : cel;
}

/**
 * Pure function. Composite source pixels over a destination buffer of the same size, in place on a copy.
 *
 * @param {Uint32Array} dest @param {Uint32Array} src @param {number} [opacity=1]
 * @returns {Uint32Array} dest (mutated: it is the caller's fresh buffer)
 *
 * @example blendInto(Uint32Array.of(0xff0000ff), Uint32Array.of(0)) // Uint32Array [0xff0000ff]
 */
export function blendInto(dest, src, opacity = 1) {
  for (let i = 0; i < dest.length; i++) {
    const s = src[i];
    if (!s) continue;
    dest[i] = opacity >= 1 && s >>> 24 === 255 ? s : over(dest[i], s, opacity);
  }
  return dest;
}

/**
 * Pure function. Flatten the visible layers of one frame, bottom to top.
 *
 * @param {object} project - ProjectData (see top of file)
 * @param {number} frame - frame index
 * @param {{skipHidden?: boolean}} [options] - skipHidden (default true): leave out hidden layers
 * @returns {Uint32Array} (height*width) pixels
 *
 * @example
 * const p = {width: 1, height: 1, layers: [{kind: "pixels", visible: true, opacity: 1}, {kind: "pixels", visible: true, opacity: 1}],
 *   cels: {"0:0": Uint32Array.of(0xff0000ff), "1:0": Uint32Array.of(0xffff0000)}};
 * flattenFrame(p, 0) // Uint32Array [0xffff0000] (the top layer's opaque blue)
 */
export function flattenFrame(project, frame, {skipHidden = true} = {}) {
  const out = new Uint32Array(project.width * project.height);
  project.layers.forEach((layer, index) => {
    if (skipHidden && !layer.visible) return;
    const pixels = layerPixels(project, index, frame);
    if (pixels) blendInto(out, pixels, layer.opacity ?? 1);
  });
  return out;
}

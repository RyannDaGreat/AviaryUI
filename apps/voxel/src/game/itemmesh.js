/**
 * Item models, shared by the held item (first and third person) and dropped items. A block item is a small copy of its block
 * (its boxes: a cube, a slab, stairs, furniture). Every other item is its 16 x 16 icon pushed out into voxels: each opaque icon
 * pixel is one cube, a sixteenth of the item wide and one such cube thick. The front and back are greedy-merged into as few
 * rectangles as possible; side faces exist only where a pixel borders an empty one, so there are no faces inside the model and no
 * two faces in the same place (no z-fighting). Sides take the colour of the edge pixel they close.
 *
 * Models are cached per item id (and thickness) in one cache per tile set, so the hand, the avatars and the drops share them.
 */
import * as THREE from "three";
import {blocks} from "./blocks.js";
import {items} from "./items.js";
import {iconPixels, isOutlinePixel, WALL_BOXES} from "./icons.js";
import {TILE_SIZE} from "./textures.js";
import {closedQuads, SIZE as BOOK_SIZE} from "./ages/bookmodel.js";
import {paintBookAtlas, ATLAS_SIZE} from "./ages/bookart.js";
import {bookArt} from "./ages/bookinfo.js";

/** Icon pixels per side: the icon grid the voxels come from. */
export const ICON_CELLS = 16;
/** Icon pixels with alpha below this are empty (no voxel). */
const ALPHA_CUT = 100;
/** Blend (translucent) blocks show texels down to this alpha; solid cutouts use the higher one. */
const GLASS_ALPHA_TEST = 0.02, CUTOUT_ALPHA_TEST = 0.4;
/** Face shade, in face order +x -x +y -y +z -z (the block registry's order): the top is brightest, the bottom darkest. */
export const FACE_SHADE = [0.78, 0.7, 1, 0.5, 0.88, 0.62];
/** A block unit in 16ths. */
const BLOCK_UNITS = 16;
/** Boxes of a full cube. */
const FULL_CUBE = [[0, 0, 0, 16, 16, 16]];
/** Block shapes drawn as their real boxes. */
const BOX_SHAPES = new Set(["cube", "slab", "stair", "box", "plate", "layer"]);
/** Block items held and dropped as their extruded icon even though the block has boxes (a thin torch box reads worse than its sprite). */
const SPRITE_BLOCKS = new Set(["torch", "frost_torch", "lantern"]);
/** Fence-shaped block items whose icon is a hand-drawn sprite (two posts and rails, bars), extruded like it. */
const FENCE_SPRITES = new Set(["fence", "rope_rail", "bamboo", "cage_bars"]);
/**
 * Texture coordinates are pulled this far (in texels) inside a face's pixels, so a nearest-filter lookup at the very edge of a face
 * never lands on the empty pixel next to it (a dark seam).
 */
const UV_INSET = 1 / 64;

/* ---------------------------------------------------------------------------------------------------------- extrusion */

/**
 * Pure function. Which icon pixels become voxels: opaque enough and not the one-pixel dark outline every sprite gets (a solid model
 * needs no outline, and it would turn a thin handle black).
 *
 * @param {Uint8ClampedArray|Uint8Array} px - size * size RGBA, row 0 at the top
 * @param {number} size - pixels per side
 * @returns {Uint8Array} size * size, 1 where a voxel goes
 *
 * @example
 *   // a 2 x 2 icon: one opaque red pixel, one outline pixel, two clear
 *   iconMask(new Uint8Array([255, 0, 0, 255, 24, 20, 34, 215, 0, 0, 0, 0, 0, 0, 0, 0]), 2) // Uint8Array [1, 0, 0, 0]
 */
export function iconMask(px, size) {
  const mask = new Uint8Array(size * size);
  for (let i = 0; i < size * size; i++) {
    const o = i * 4;
    mask[i] = px[o + 3] >= ALPHA_CUT && !isOutlinePixel(px[o], px[o + 1], px[o + 2], px[o + 3]) ? 1 : 0;
  }
  return mask;
}

/**
 * Pure function. Greedy rectangles that cover the set cells of a mask exactly once: each grows right as far as it can, then down while
 * the whole row below is set and unused.
 *
 * @param {Uint8Array} mask - w * h, row 0 at the top
 * @param {number} w
 * @param {number} h
 * @returns {number[][]} [x0, y0, x1, y1] with x1, y1 exclusive
 *
 * @example greedyRects(new Uint8Array([1, 1, 1, 1]), 2, 2) // [[0, 0, 2, 2]]
 * @example greedyRects(new Uint8Array([1, 1, 1, 0]), 2, 2) // [[0, 0, 2, 1], [0, 1, 1, 2]]
 * @example greedyRects(new Uint8Array([1, 0, 1, 1, 1, 1]), 3, 2) // [[0, 0, 1, 2], [2, 0, 3, 2], [1, 1, 2, 2]]
 */
export function greedyRects(mask, w, h) {
  const used = new Uint8Array(w * h), rects = [];
  const free = (x, y) => mask[y * w + x] && !used[y * w + x];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!free(x, y)) continue;
    let x1 = x + 1;
    while (x1 < w && free(x1, y)) x1++;
    let y1 = y + 1;
    while (y1 < h && Array.from({length: x1 - x}, (_, k) => free(x + k, y1)).every(Boolean)) y1++;
    for (let yy = y; yy < y1; yy++) used.fill(1, yy * w + x, yy * w + x1);
    rects.push([x, y, x1, y1]);
  }
  return rects;
}

/**
 * Pure function. The side faces of an extruded mask: where a set cell borders an empty cell (or the edge of the grid), merged into
 * runs along the edge. Face index in the order +x -x +y -y (+y is up: the top of the icon). `line` is the grid line the face lies on
 * (x for +x/-x, y for +y/-y, icon coordinates), `a0`..`a1` the cells it spans along that line (exclusive end).
 *
 * @param {Uint8Array} mask - w * h, row 0 at the top
 * @param {number} w
 * @param {number} h
 * @returns {{face: number, line: number, a0: number, a1: number}[]}
 *
 * @example edgeRuns(new Uint8Array([1]), 1, 1) // [{face: 2, line: 0, a0: 0, a1: 1}, {face: 3, line: 1, a0: 0, a1: 1}, {face: 0, line: 1, a0: 0, a1: 1}, {face: 1, line: 0, a0: 0, a1: 1}]
 * @example edgeRuns(new Uint8Array([1, 1]), 2, 1).length // 4: one run along the top, one along the bottom, one end each side
 */
export function edgeRuns(mask, w, h) {
  const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1;
  const runs = [];
  // a run of exposed cells along a line: `exposed(i)` for i in 0..n
  const collect = (face, line, n, exposed) => {
    for (let i = 0; i < n; i++) {
      if (!exposed(i)) continue;
      let j = i + 1;
      while (j < n && exposed(j)) j++;
      runs.push({face, line, a0: i, a1: j});
      i = j;
    }
  };
  for (let y = 0; y < h; y++) {
    collect(2, y, w, x => at(x, y) && !at(x, y - 1));     // +y: the row above is empty; the face is on the row's top line
    collect(3, y + 1, w, x => at(x, y) && !at(x, y + 1)); // -y: the row below is empty
  }
  for (let x = 0; x < w; x++) {
    collect(0, x + 1, h, y => at(x, y) && !at(x + 1, y)); // +x: the column to the right is empty
    collect(1, x, h, y => at(x, y) && !at(x - 1, y));     // -x
  }
  return runs;
}

/**
 * Pure function. The quads of an extruded mask, in model units: the whole grid spans 1 (x -0.5..0.5 left to right, y 0.5..-0.5 top
 * to bottom), and the model is `depth` cells thick, centred on z = 0. Corners run counter-clockwise seen from outside. Texture
 * coordinates address the icon itself (u = x / w, v = y / h, row 0 at v = 0); a side face samples the middle of its edge pixels, so
 * it shows their colour.
 *
 * @param {Uint8Array} mask - w * h, row 0 at the top
 * @param {number} w
 * @param {number} h
 * @param {number} [depth] - thickness in cells
 * @returns {{face: number, corners: number[][], uv: number[][]}[]} face in the order +x -x +y -y +z -z
 *
 * @example extrudeQuads(new Uint8Array([1]), 1, 1).length // 6: a single voxel is a cube
 * @example extrudeQuads(new Uint8Array(16 * 16).fill(1), 16, 16).length // 6: a full icon is one box
 * @example extrudeQuads(new Uint8Array([1, 0, 1, 1, 1, 1]), 3, 2).length // 14: a U of 5 cells, 3 rects front and back, 8 side runs
 */
export function extrudeQuads(mask, w, h, depth = 1) {
  const cell = 1 / w, half = depth * cell / 2, X = x => x / w - 0.5, Y = y => 0.5 - y / h;
  const U = (x, inward) => (x + inward * UV_INSET) / w, V = (y, inward) => (y + inward * UV_INSET) / h;
  const quads = [];
  for (const [x0, y0, x1, y1] of greedyRects(mask, w, h)) {
    const uv = {l: U(x0, 1), r: U(x1, -1), t: V(y0, 1), b: V(y1, -1)};
    quads.push({face: 4, corners: [[X(x0), Y(y1), half], [X(x1), Y(y1), half], [X(x1), Y(y0), half], [X(x0), Y(y0), half]],
      uv: [[uv.l, uv.b], [uv.r, uv.b], [uv.r, uv.t], [uv.l, uv.t]]});
    quads.push({face: 5, corners: [[X(x1), Y(y1), -half], [X(x0), Y(y1), -half], [X(x0), Y(y0), -half], [X(x1), Y(y0), -half]],
      uv: [[uv.r, uv.b], [uv.l, uv.b], [uv.l, uv.t], [uv.r, uv.t]]});
  }
  for (const {face, line, a0, a1} of edgeRuns(mask, w, h)) {
    if (face >= 2) { // a run along x on a horizontal line; v is the middle of the edge row
      const row = face === 2 ? line : line - 1, v = (row + 0.5) / h, e = Y(line), l = U(a0, 1), r = U(a1, -1);
      const z = face === 2 ? [half, half, -half, -half] : [-half, -half, half, half];
      quads.push({face, corners: [[X(a0), e, z[0]], [X(a1), e, z[1]], [X(a1), e, z[2]], [X(a0), e, z[3]]], uv: [[l, v], [r, v], [r, v], [l, v]]});
    } else { // a run along y on a vertical line; u is the middle of the edge column
      const col = face === 0 ? line - 1 : line, u = (col + 0.5) / w, e = X(line), bottom = Y(a1), top = Y(a0), vb = V(a1, -1), vt = V(a0, 1);
      const z = face === 0 ? [half, -half, -half, half] : [-half, half, half, -half];
      quads.push({face, corners: [[e, bottom, z[0]], [e, bottom, z[1]], [e, top, z[2]], [e, top, z[3]]], uv: [[u, vb], [u, vb], [u, vt], [u, vt]]});
    }
  }
  return quads;
}

/**
 * Pure function. Flat arrays for a list of quads: positions, texture coordinates, a grey vertex colour from the face shade, and two
 * triangles per quad.
 *
 * @param {{face: number, corners: number[][], uv: number[][]}[]} quads
 * @param {number[]} [shade] - shade per face index (FACE_SHADE)
 * @returns {{position: Float32Array, uv: Float32Array, color: Float32Array, index: Uint32Array}}
 *
 * @example quadArrays([{face: 2, corners: [[0, 0, 0], [1, 0, 0], [1, 0, -1], [0, 0, -1]], uv: [[0, 0], [1, 0], [1, 1], [0, 1]]}]).index // Uint32Array [0, 1, 2, 0, 2, 3]
 */
export function quadArrays(quads, shade = FACE_SHADE) {
  const n = quads.length, position = new Float32Array(n * 12), uv = new Float32Array(n * 8), color = new Float32Array(n * 12), index = new Uint32Array(n * 6);
  quads.forEach((q, i) => {
    for (let k = 0; k < 4; k++) {
      position.set(q.corners[k], i * 12 + k * 3); uv.set(q.uv[k], i * 8 + k * 2);
      color.fill(shade[q.face], i * 12 + k * 3, i * 12 + k * 3 + 3);
    }
    index.set([0, 1, 2, 0, 2, 3].map(v => v + i * 4), i * 6);
  });
  return {position, uv, color, index};
}

/* --------------------------------------------------------------------------------------------------------------- blocks */

/**
 * Pure function. The boxes (16ths of a block) a block item is built from, or null when it is shown as its extruded icon.
 *
 * @param {{kind: string, key: string, block?: number}} it
 * @returns {number[][]|null} [x0, y0, z0, x1, y1, z1] boxes (furniture boxes carry their own tile layers at index 6)
 *
 * @example boxesOf({kind: "block", key: "stone", block: 1}) // [[0, 0, 0, 16, 16, 16]]
 * @example boxesOf({kind: "food", key: "berries"}) // null
 */
export function boxesOf(it) {
  if (it.kind !== "block" || SPRITE_BLOCKS.has(it.key)) return null;
  const def = blocks[it.block];
  if (it.key === "stone_wall") return WALL_BOXES;
  if (def.shape === "fence") { // as the icon (icons.js blockIcon): fences and bars are sprites, the walls and panes of shapes/ a short run of boxes
    const sprite = FENCE_SPRITES.has(def.item) || def.connect?.style === "fence" || !def.shaped;
    return sprite ? null : def.boxes;
  }
  if (!BOX_SHAPES.has(def.shape)) return null;
  return def.shape === "cube" ? FULL_CUBE : def.boxes;
}

/**
 * Pure function. The middle of the bounding box of a list of boxes.
 *
 * @param {number[][]} boxes - [x0, y0, z0, x1, y1, z1] in 16ths
 * @returns {number[]} [x, y, z]
 *
 * @example boxesCenter([[0, 0, 0, 16, 8, 16]]) // [8, 4, 8]
 * @example boxesCenter([[0, 0, 0, 16, 8, 16], [0, 8, 0, 16, 16, 8]]) // [8, 8, 8]
 */
export const boxesCenter = boxes => [0, 1, 2].map(a => (Math.min(...boxes.map(b => b[a])) + Math.max(...boxes.map(b => b[a + 3]))) / 2);

/**
 * Pure function. The six quads of one box (16ths of a block), `scale` blocks per block, centred so `center` is the origin. Texture
 * coordinates are cut from the tile by the box's extent (0..1 of the tile, v = 1 at the top of the tile), so a slab shows a
 * half-height side and a post a thin one. Face order +x -x +y -y +z -z, corners counter-clockwise from outside.
 *
 * @param {number[]} box - [x0, y0, z0, x1, y1, z1] in 16ths
 * @param {number} scale - blocks per 16 units
 * @param {number[]} [center] - [x, y, z] in 16ths that becomes the origin (default: the middle of a block)
 * @returns {{face: number, corners: number[][], uv: number[][]}[]}
 *
 * @example boxQuads([0, 0, 0, 16, 8, 16], 1).length // 6
 * @example boxQuads([0, 0, 0, 16, 16, 16], 1)[2].corners[0] // [-0.5, 0.5, 0.5]: the top face's first corner
 */
export function boxQuads(box, scale, center = [BLOCK_UNITS / 2, BLOCK_UNITS / 2, BLOCK_UNITS / 2]) {
  const [x0, y0, z0, x1, y1, z1] = box, S = scale / BLOCK_UNITS;
  const P = (x, y, z) => [(x - center[0]) * S, (y - center[1]) * S, (z - center[2]) * S];
  // corners seen from outside: top-left, top-right, bottom-right, bottom-left; reversed below into counter-clockwise order
  const faces = [
    {c: [P(x1, y1, z1), P(x1, y1, z0), P(x1, y0, z0), P(x1, y0, z1)], uv: [[1 - z1 / 16, y1 / 16], [1 - z0 / 16, y1 / 16], [1 - z0 / 16, y0 / 16], [1 - z1 / 16, y0 / 16]]},
    {c: [P(x0, y1, z0), P(x0, y1, z1), P(x0, y0, z1), P(x0, y0, z0)], uv: [[z0 / 16, y1 / 16], [z1 / 16, y1 / 16], [z1 / 16, y0 / 16], [z0 / 16, y0 / 16]]},
    {c: [P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], uv: [[x0 / 16, 1 - z0 / 16], [x1 / 16, 1 - z0 / 16], [x1 / 16, 1 - z1 / 16], [x0 / 16, 1 - z1 / 16]]},
    {c: [P(x0, y0, z1), P(x1, y0, z1), P(x1, y0, z0), P(x0, y0, z0)], uv: [[x0 / 16, z1 / 16], [x1 / 16, z1 / 16], [x1 / 16, z0 / 16], [x0 / 16, z0 / 16]]},
    {c: [P(x0, y1, z1), P(x1, y1, z1), P(x1, y0, z1), P(x0, y0, z1)], uv: [[x0 / 16, y1 / 16], [x1 / 16, y1 / 16], [x1 / 16, y0 / 16], [x0 / 16, y0 / 16]]},
    {c: [P(x1, y1, z0), P(x0, y1, z0), P(x0, y0, z0), P(x1, y0, z0)], uv: [[1 - x1 / 16, y1 / 16], [1 - x0 / 16, y1 / 16], [1 - x0 / 16, y0 / 16], [1 - x1 / 16, y0 / 16]]},
  ];
  return faces.map((f, face) => ({face, corners: [f.c[0], f.c[3], f.c[2], f.c[1]], uv: [f.uv[0], f.uv[3], f.uv[2], f.uv[1]]}));
}

/**
 * Pure function. The quads of a block item's boxes in one tile atlas: the distinct tile layers the faces use, side by side in one row.
 * Each face's texture coordinates are moved into its tile's slot (and flipped to row 0 at v = 0, the atlas's row order).
 *
 * @param {number[][]} boxes - [x0, y0, z0, x1, y1, z1, tiles?] in 16ths; tiles (furniture) is this box's own six layers
 * @param {number[]} faceTiles - the block's six tile layers, +x -x +y -y +z -z
 * @returns {{quads: object[], layers: number[]}} quads in a 1-block model centred on the boxes, and the atlas's tile layers in order
 *
 * @example boxAtlasQuads([[0, 0, 0, 16, 16, 16]], [3, 3, 1, 2, 3, 3]).layers // [3, 1, 2]
 */
export function boxAtlasQuads(boxes, faceTiles) {
  const center = boxesCenter(boxes), layers = [], quads = [];
  for (const box of boxes) for (const q of boxQuads(box, 1, center)) {
    const layer = (box[6] ?? faceTiles)[q.face];
    if (!layers.includes(layer)) layers.push(layer);
    quads.push({...q, layer});
  }
  const n = layers.length, inset = UV_INSET / TILE_SIZE;
  for (const q of quads) {
    const slot = layers.indexOf(q.layer);
    q.uv = q.uv.map(([u, v]) => [(slot + Math.min(1 - inset, Math.max(inset, u))) / n, 1 - Math.min(1 - inset, Math.max(inset, v))]);
  }
  return {quads, layers};
}

/* ---------------------------------------------------------------------------------------------------------------- cache */

/** @type {WeakMap<Uint8Array, Map<string, object>>} one model cache per tile set */
const CACHES = new WeakMap();

/**
 * Command (allocates GPU-side objects). A nearest-filtered texture of RGBA rows (row 0 first, at v = 0).
 *
 * @param {Uint8Array|Uint8ClampedArray} rgba - w * h * 4
 * @param {number} w
 * @param {number} h
 * @returns {THREE.DataTexture}
 */
export function pixelTexture(rgba, w, h) {
  const t = new THREE.DataTexture(new Uint8Array(rgba), w, h, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Command (allocates). A geometry from quadArrays output. */
export function quadGeometry(quads) {
  const a = quadArrays(quads), g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(a.position, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(a.uv, 2));
  g.setAttribute("color", new THREE.BufferAttribute(a.color, 3));
  g.setIndex(new THREE.BufferAttribute(a.index, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

/**
 * Query (fills a cache on first use). The model of an item, made once per tile set, item id and thickness.
 * A block item with boxes is its boxes at 1 block wide, centred; any other item is its icon extruded `depth` pixels thick, 1 wide,
 * centred on the icon's middle. One geometry, one texture: draw it with `itemMaterial(model)`.
 *
 * @param {Uint8Array} tileData - RGBA of every tile layer (the renderer's), TILE_SIZE x TILE_SIZE each
 * @param {number} itemId
 * @param {number} [depth] - thickness of an extruded item in icon pixels
 * @returns {{kind: "boxes"|"icon", geometry: THREE.BufferGeometry, texture: THREE.DataTexture, alpha: string, faces: number, height: number}}
 *   alpha: "opaque", "cutout" or "blend"; faces: quads in the model; height: model height (bottom to top) in model units
 */
export function itemModel(tileData, itemId, depth = 1) {
  if (!CACHES.has(tileData)) CACHES.set(tileData, new Map());
  const cache = CACHES.get(tileData), it = items[itemId], boxes = boxesOf(it), id = boxes ? `${itemId}` : `${itemId}:${depth}`;
  if (cache.has(id)) return cache.get(id);
  let model;
  if (it.kind === "book") { // a linking book or a tome (a tome has an `emblem` and its own cover colours, as in hand.js): the closed book of ages/bookmodel.js, its longest side one unit wide, in its own atlas (ages/bookart.js)
    const quads = closedQuads().map(q => ({...q, corners: q.corners.map(c => c.map(v => v / BOOK_SIZE.l))}));
    model = {kind: "icon", geometry: quadGeometry(quads), texture: pixelTexture(paintBookAtlas(bookArt(it.age ?? it.emblem, {cover: it.icon.c1, trim: it.icon.c2})), ATLAS_SIZE, ATLAS_SIZE), alpha: "opaque", faces: quads.length, height: BOOK_SIZE.h / BOOK_SIZE.l};
  } else if (boxes) {
    const def = blocks[it.block], {quads, layers} = boxAtlasQuads(boxes, def.faceTiles), bytes = TILE_SIZE * TILE_SIZE * 4;
    const atlas = new Uint8Array(layers.length * bytes), rowBytes = TILE_SIZE * 4;
    layers.forEach((layer, slot) => {
      for (let y = 0; y < TILE_SIZE; y++) atlas.set(tileData.subarray(layer * bytes + y * rowBytes, layer * bytes + (y + 1) * rowBytes), (y * layers.length + slot) * rowBytes);
    });
    const height = (Math.max(...boxes.map(b => b[4])) - Math.min(...boxes.map(b => b[1]))) / BLOCK_UNITS;
    model = {kind: "boxes", geometry: quadGeometry(quads), texture: pixelTexture(atlas, TILE_SIZE * layers.length, TILE_SIZE),
      alpha: def.alpha === "blend" ? "blend" : "cutout", faces: quads.length, height};
  } else {
    const px = iconPixels(it, ICON_CELLS), mask = iconMask(px, ICON_CELLS), quads = extrudeQuads(mask, ICON_CELLS, ICON_CELLS, depth);
    model = {kind: "icon", geometry: quadGeometry(quads), texture: pixelTexture(px, ICON_CELLS, ICON_CELLS), alpha: "opaque", faces: quads.length, height: 1};
  }
  cache.set(id, model);
  return model;
}

/**
 * Command (allocates). A new material for a model: its texture, the face shade from the vertex colours, alpha cut for cutout blocks,
 * blending for glass. A material of its own lets the caller tint it (the hand's light) without touching other users of the model.
 *
 * @param {{texture: THREE.Texture, alpha: string}} model - from itemModel
 * @returns {THREE.MeshBasicMaterial}
 */
export function itemMaterial(model) {
  if (model.alpha === "opaque") return new THREE.MeshBasicMaterial({map: model.texture, vertexColors: true});
  const blend = model.alpha === "blend";
  return new THREE.MeshBasicMaterial({map: model.texture, vertexColors: true, transparent: blend, alphaTest: blend ? GLASS_ALPHA_TEST : CUTOUT_ALPHA_TEST});
}

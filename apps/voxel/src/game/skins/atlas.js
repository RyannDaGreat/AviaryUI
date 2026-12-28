/**
 * The skin atlas: one RGBA8 texture that holds every painted creature box, shared by every creature material (shaders/mob.js reads it
 * with texelFetch at integer texel coordinates, so there is no filtering, no bleeding between neighbours and no mipmaps to build).
 *
 * Each face of each box is a rectangle placed by a skyline packer (lowest spot first, then leftmost), so small faces fill the gaps
 * next to big ones. The atlas starts small and doubles its height when full; texel coordinates never change, so geometry made earlier
 * stays right. The texture is uploaded again whole after new boxes are painted (three.js uploads a changed DataTexture once, on its next use).
 */
import * as THREE from "three";

/** Atlas width in texels. */
const WIDTH = 1024;
/** First height; the atlas doubles up to MAX_HEIGHT. 2048 is the largest texture size WebGL 2 promises on every device (MAX_TEXTURE_SIZE >= 2048). */
const FIRST_HEIGHT = 128, MAX_HEIGHT = 2048;

/** The shared uniform every skinned material reads (its value is replaced when the atlas grows). */
export const SKIN_UNIFORM = {value: null};

const atlas = {height: 0, data: null, skyline: [{x: 0, w: WIDTH, y: 0}], texture: null, boxes: 0};

/**
 * Pure function. The best spot for a w x h rectangle on a skyline (segments {x, w, y} side by side, y the filled height there): the
 * lowest top, then the leftmost.
 *
 * @param {Array<{x: number, w: number, y: number}>} sky
 * @param {number} w - rectangle width
 * @param {number} width - atlas width
 * @returns {{x: number, y: number, i: number}} i = the first segment it covers
 *
 * @example skylineFit([{x: 0, w: 4, y: 3}, {x: 4, w: 6, y: 1}], 5, 10) // {x: 4, y: 1, i: 1}
 * @example skylineFit([{x: 0, w: 4, y: 3}, {x: 4, w: 6, y: 1}], 8, 10) // {x: 0, y: 3, i: 0} (too wide for the low part alone)
 */
export function skylineFit(sky, w, width) {
  let best = null;
  for (let i = 0; i < sky.length; i++) {
    const x = sky[i].x;
    if (x + w > width) break;
    let y = 0;
    for (let j = i, covered = 0; covered < w; j++) { y = Math.max(y, sky[j].y); covered = sky[j].x + sky[j].w - x; }
    if (!best || y < best.y) best = {x, y, i};
  }
  return best;
}

/**
 * Pure function. The skyline after a w x h rectangle is placed at a fit (skylineFit): the covered span is raised to y + h.
 * @example skylineAdd([{x: 0, w: 10, y: 0}], {x: 0, y: 0, i: 0}, 4, 2) // [{x: 0, w: 4, y: 2}, {x: 4, w: 6, y: 0}]
 */
export function skylineAdd(sky, {x, y, i}, w, h) {
  const out = sky.slice(0, i), end = x + w;
  out.push({x, w, y: y + h});
  for (let j = i; j < sky.length; j++) {
    const s = sky[j], sEnd = s.x + s.w;
    if (sEnd <= end) continue;
    out.push(s.x >= end ? s : {x: end, w: sEnd - end, y: s.y});
  }
  const merged = []; // neighbours at one height become one segment
  for (const s of out) { const last = merged[merged.length - 1]; if (last?.y === s.y) merged[merged.length - 1] = {...last, w: last.w + s.w}; else merged.push(s); }
  return merged;
}

/** Command. Makes (or remakes, taller) the texture around `atlas.data`. */
function makeTexture() {
  const old = atlas.texture;
  const t = new THREE.DataTexture(atlas.data, WIDTH, atlas.height, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.flipY = false; t.colorSpace = THREE.NoColorSpace; // the shader decodes sRGB itself
  t.needsUpdate = true;
  atlas.texture = t; SKIN_UNIFORM.value = t;
  old?.dispose();
}

/** Command. Doubles the atlas height, keeping what is painted. Throws when it would pass MAX_HEIGHT. */
function grow() {
  const height = atlas.height ? atlas.height * 2 : FIRST_HEIGHT;
  if (height > MAX_HEIGHT) throw new Error(`skins: the atlas is full (${WIDTH} x ${MAX_HEIGHT} texels, ${atlas.boxes} boxes); some creature makes new colours every time it spawns`);
  const data = new Uint8Array(WIDTH * height * 4);
  if (atlas.data) data.set(atlas.data);
  atlas.data = data; atlas.height = height;
  makeTexture();
}

/**
 * Command. Reserves a w x h rectangle in the atlas (growing it if needed).
 * @returns {number[]} [x, y] of its corner
 */
function reserve(w, h) {
  if (w > WIDTH) throw new Error(`skins: a face ${w} texels wide does not fit the ${WIDTH}-texel atlas`);
  if (!atlas.data) grow();
  const fit = skylineFit(atlas.skyline, w, WIDTH);
  while (fit.y + h > atlas.height) grow();
  atlas.skyline = skylineAdd(atlas.skyline, fit, w, h);
  return [fit.x, fit.y];
}

/** Rectangles already in the atlas by content hash: hash -> [{x, y, w, h}]. A face painted twice (the same boots on every look of a soldier) is stored once. */
const placed = new Map();

/** FNV-1a offset basis and prime (32 bit). */
const FNV_BASIS = 0x811c9dc5, FNV_PRIME = 0x01000193;

/**
 * Pure function. A 32 bit FNV-1a hash of a face's size and bytes; equal faces hash equal (different faces may too: placeBox compares the texels).
 * @param {{w: number, h: number, rgba: Uint8Array}} face
 * @example faceHash({w: 1, h: 1, rgba: Uint8Array.of(1, 2, 3, 255)}) === faceHash({w: 1, h: 1, rgba: Uint8Array.of(1, 2, 3, 255)}) // true
 * @example faceHash({w: 1, h: 1, rgba: Uint8Array.of(1, 2, 3, 255)}) === faceHash({w: 1, h: 1, rgba: Uint8Array.of(1, 2, 4, 255)}) // false
 */
export function faceHash({w, h, rgba}) {
  let hash = Math.imul(FNV_BASIS ^ w, FNV_PRIME) ^ h;
  for (let i = 0; i < rgba.length; i++) hash = Math.imul(hash ^ rgba[i], FNV_PRIME);
  return hash >>> 0;
}

/** Query. Whether the atlas holds exactly this face's texels at (x, y). */
function sameTexels(f, x, y) {
  for (let row = 0; row < f.h; row++) {
    const at = ((y + row) * WIDTH + x) * 4;
    for (let i = 0; i < f.w * 4; i++) if (atlas.data[at + i] !== f.rgba[row * f.w * 4 + i]) return false;
  }
  return true;
}

/**
 * Command. Copies a painted box (skins/paint.js `paintBox`) into the atlas, face by face, and marks the texture for upload. A face with the
 * same size and texels as one already placed (the same boots on every look of a soldier, a flat eye) takes that face's place and no new texels.
 *
 * @param {Array<{w: number, h: number, rgba: Uint8Array}>} faces - FACE_NAMES order
 * @returns {number[][]} the corner [x, y] of each face in atlas texels
 */
export function placeBox(faces) {
  const corners = faces.map(f => {
    const hash = faceHash(f), bucket = placed.get(hash) ?? [];
    const known = bucket.find(p => p.w === f.w && p.h === f.h && sameTexels(f, p.x, p.y));
    if (known) return [known.x, known.y];
    const [x0, y0] = reserve(f.w, f.h);
    for (let row = 0; row < f.h; row++) atlas.data.set(f.rgba.subarray(row * f.w * 4, (row + 1) * f.w * 4), ((y0 + row) * WIDTH + x0) * 4);
    bucket.push({x: x0, y: y0, w: f.w, h: f.h}); placed.set(hash, bucket);
    return [x0, y0];
  });
  atlas.boxes++;
  atlas.texture.needsUpdate = true;
  return corners;
}

/** Query. Atlas size and use, for the memory report: {width, height, boxes, bytes, used} (used: the tallest filled row; the room left is MAX_HEIGHT - used). */
export const atlasStats = () => ({width: WIDTH, height: atlas.height, boxes: atlas.boxes, bytes: WIDTH * atlas.height * 4, used: Math.max(...atlas.skyline.map(s => s.y))});

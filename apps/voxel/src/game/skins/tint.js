/**
 * Tinted skins: texture for geometry whose COLOUR comes from vertex colours (the designer's people, people/designer.js).
 *
 * A normal skin (skins/index.js) paints the real colour into the atlas, so every new colour costs atlas texels. A person wears hundreds of colour sets, so
 * here the atlas holds only a NEUTRAL grey painted with the same coats and marks (cloth weave, hair strands, skin shading, scuffs), and the shader multiplies the
 * vertex colour by it (flag TINT_FLAG in skins/index.js `skinAlbedo`). Cost in the atlas: one box per body part SIZE (a bounded handful: age x build x template)
 * and one 16 x 16 patch per material; the same for a village of 1000 different looks. Cost in memory: one `skin` attribute of 3 floats per vertex (the `uv` it
 * replaces is deleted).
 *
 * Nothing here touches the GPU; it paints into the shared atlas (skins/atlas.js).
 */
import {paintBox, faceSizes, texels, TEXELS_PER_BLOCK, hash4, hashText, toLinear} from "./paint.js";
import {hex as hexRgb} from "../textures/color.js";
import {placeBox} from "./atlas.js";
import * as THREE from "three";

/** The shader flag of a tinted texel (skins/index.js reads: albedo = vertex colour x texel / NEUTRAL_LINEAR). */
export const TINT_FLAG = 2;
/** The grey every tinted texel is painted on, sRGB. Its linear value (0.5025) is NEUTRAL_LINEAR in the shader, so a texel at the base grey multiplies by exactly 1. */
export const NEUTRAL_RGB = [188, 188, 188];
export const NEUTRAL_LINEAR = 0.5025;
/** Texels along one edge of a material patch: one block, so a deco (at most 0.8 blocks) lies inside it. A face bigger than this is stretched to it (the patch is the whole texture there). */
export const PATCH = TEXELS_PER_BLOCK;
/** Inset (texels) of a face's corner coordinates from its edges, as skins/index.js EDGE_INSET: keeps the interpolated coordinate inside the face's own texels. */
const EDGE_INSET = 0.01;
/** Vertices of one three.js BoxGeometry (6 faces x 4 corners). */
const BOX_VERTS = 24;

/**
 * Pure function. The sRGB colour (as "#rrggbb") a neutral texel must have for a tinted box of colour `base` to show colour `target` there: the shader draws
 * albedo = base x texel / NEUTRAL_LINEAR in linear light, so texel = NEUTRAL_LINEAR x target / base per channel. A target more than twice as bright as the base in a channel
 * cannot be reached (the texel tops out at 1) and is clipped there.
 *
 * @param {string} target - the colour wanted, "#rrggbb" @param {string} base - the vertex colour of the box, "#rrggbb"
 * @returns {string}
 * @example tintRatio("#e8c8a0", "#e8c8a0") // "#bcbcbc" (the neutral grey: no change)
 * @example tintRatio("#2a2a2a", "#e8c8a0") // a dark, warm texel (an eye on skin)
 */
export function tintRatio(target, base) {
  const t = hexRgb(target).map(toLinear), b = hexRgb(base).map(toLinear);
  return "#" + t.map((v, i) => {
    const lin = Math.min(1, NEUTRAL_LINEAR * v / Math.max(b[i], 1e-4));
    const s = lin <= 0.0031308 ? lin * 12.92 : 1.055 * lin ** (1 / 2.4) - 0.055;
    return Math.round(255 * s).toString(16).padStart(2, "0");
  }).join("");
}

/** Placed boxes and patches by key: {corners: [[x, y] x 6], sizes: [[w, h] x 6]}. */
const PLACED = new Map();

/**
 * Command (cached; paints into the atlas the first time). The atlas place of a neutral box of `dims` texels painted with `skin`, keyed by `key` (the caller makes it unique per skin and dims).
 * @param {string} key @param {number[]} dims - [nx, ny, nz] texels @param {{coat: string, amount: number, marks: object[]}} skin
 * @param {string} seedKey - seeds the coat's noise: the same for boxes that differ only in a mark, so their faces without the mark come out the same and the atlas stores them once
 * @returns {{corners: number[][], sizes: number[][]}} per face in FACE_NAMES order
 */
function neutralBox(key, dims, skin, seedKey) {
  let hit = PLACED.get(key);
  if (!hit) {
    const faces = paintBox(NEUTRAL_RGB, dims, skin, hashText(seedKey));
    hit = {corners: placeBox(faces), sizes: faces.map(f => [f.w, f.h])};
    PLACED.set(key, hit);
  }
  return hit;
}

/**
 * Command (cached; paints into the atlas the first time). The material patch: one PATCH x PATCH face of a neutral cube painted with `skin`.
 * @returns {{corner: number[]}} atlas corner of the patch
 */
function neutralPatch(key, skin) {
  let hit = PLACED.get(key);
  if (!hit) {
    const front = 5, face = paintBox(NEUTRAL_RGB, [PATCH, PATCH, PATCH], skin, hashText(key))[front];
    hit = {corner: placeBox([face])[0]};
    PLACED.set(key, hit);
  }
  return hit;
}

/**
 * Command. Gives one box geometry (a three.js BoxGeometry with vertex colours) a `skin` attribute of tint flag texels, and drops its `uv`.
 *
 * Two modes. A BASE box (`patch` false) gets its own neutral faces, painted for its size, so hems, shoulders and marks sit where the part's edges are.
 * A DECO box (`patch` true: hair, a hat, a belt) shows a window of its material's patch, the window placed by `variety` so two boxes of one material differ.
 *
 * @param {THREE.BufferGeometry} g - one box, 24 vertices (BoxGeometry order), changed in place
 * @param {number[]} size - [w, h, d] blocks
 * @param {{coat: string, amount: number, marks: object[]}} skin - the resolved part skin (skins/index.js partSkin)
 * @param {{key: string, patch: boolean, variety?: number, seedKey?: string}} o - key: names the skin (same key, same texels); variety: integer that moves the patch window; seedKey: the key the coat noise is seeded from (default: key)
 * @returns {THREE.BufferGeometry} g
 */
export function tintBox(g, size, skin, {key, patch, variety = 0, seedKey = key}) {
  const pos = g.getAttribute("position"), uv = g.getAttribute("uv");
  if (pos.count !== BOX_VERTS || !uv) throw new Error(`skins/tint: expected one box with uv (24 vertices), got ${pos.count}`);
  const dims = size.map(l => texels(l, TEXELS_PER_BLOCK)), sizes = faceSizes(...dims), out = new Float32Array(BOX_VERTS * 3);
  const base = patch ? neutralPatch(`${key}|patch`, skin) : neutralBox(`${key}|${dims}`, dims, skin, `${seedKey}|${dims}`);
  for (let f = 0; f < 6; f++) {
    let w, h, x0, y0;
    if (patch) {
      [w, h] = sizes[f].map(n => Math.min(n, PATCH));
      x0 = base.corner[0] + Math.floor(hash4(variety, f, 1, 0) * (PATCH - w + 1));
      y0 = base.corner[1] + Math.floor(hash4(variety, f, 2, 0) * (PATCH - h + 1));
    } else [w, h] = base.sizes[f], [x0, y0] = base.corners[f];
    for (let c = 0; c < 4; c++) {
      const i = f * 4 + c;
      out.set([x0 + EDGE_INSET + uv.getX(i) * (w - 2 * EDGE_INSET), y0 + EDGE_INSET + (1 - uv.getY(i)) * (h - 2 * EDGE_INSET), TINT_FLAG], i * 3);
    }
  }
  g.setAttribute("skin", new THREE.Float32BufferAttribute(out, 3));
  g.deleteAttribute("uv");
  return g;
}

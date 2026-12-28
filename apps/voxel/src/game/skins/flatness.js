/**
 * Flatness: how much visible texture a box model has, measured on the texels the painter really makes (skins/paint.js `paintBox`), with no
 * browser. A part is "flat" when almost none of its texels differ visibly from the part's mean brightness (a blank slate); an entity is flat
 * when most of its surface is flat parts or it has too few colours. tests/entity_texture.mjs fails when a kind is flat, so a new creature
 * cannot ship as a blank slate; agents/.scratchpad/entities295/audit.mjs ranks every kind with it.
 */
import {paintBox, texels, TEXELS_PER_BLOCK, toLinear} from "./paint.js";
import {hex as hexRgb} from "../textures/color.js";

/** A texel is "visible detail" when its lightness (cube root of linear luminance, 0..1, about OKLab L) is this far from the part's mean: 4 percent, the smallest step that shows at play distance (a coat's own grain stays under it). */
export const DETAIL_STEP = 0.04;
/** A part is textured when at least this share of its texels are visible detail (below it, the part reads as one colour). */
export const PART_DETAIL_SHARE = 0.06;
/** An entity is flat when less than this share of its (lit) surface texels lie in textured parts: a majority blank means a blank slate. */
export const MIN_TEXTURED_SHARE = 0.6;
/** An entity is flat when its surface holds fewer colours than this (9-bit buckets, each at least PALETTE_SHARE of the surface): one or two colours is a toy, not a creature. */
export const MIN_PALETTE = 4;
/** A colour bucket counts toward the palette when it covers at least this share of the entity's texels (a +-2 percent coat does not make a new colour). */
export const PALETTE_SHARE = 0.005;
/** Entities with fewer surface texels than this are exempt (a firefly is a glow dot): the painter cannot show detail on them. */
export const MIN_TEXELS = 160;

/** Pure function. Lightness 0..1 of an sRGB texel. @example lightOf(255, 255, 255) // 1 */
export const lightOf = (r, g, b) => Math.cbrt(0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b));
/** 9-bit colour bucket of an sRGB texel (8 levels per channel). */
const bucketOf = (r, g, b) => (r >> 5) << 6 | (g >> 5) << 3 | (b >> 5);

/**
 * Pure function. The detail of one painted box: texel count, share of visible-detail texels and the colour buckets it holds.
 *
 * @param {Array<{w: number, h: number, rgba: Uint8Array}>} faces - from paintBox
 * @returns {{texels: number, detail: number, buckets: Map<number, number>}} detail: 0..1
 *
 * @example const f = paintBox([200, 150, 100], [4, 4, 4], {coat: "flat", amount: 1, marks: []}, 1); boxDetail(f).detail // 0
 */
export function boxDetail(faces) {
  let n = 0, sum = 0;
  const buckets = new Map(), lumas = [];
  for (const f of faces) for (let i = 0; i < f.w * f.h; i++) {
    const r = f.rgba[i * 4], g = f.rgba[i * 4 + 1], b = f.rgba[i * 4 + 2], l = lightOf(r, g, b);
    lumas.push(l); sum += l; n++;
    const k = bucketOf(r, g, b); buckets.set(k, (buckets.get(k) ?? 0) + 1);
  }
  const mean = sum / n;
  return {texels: n, detail: lumas.filter(l => Math.abs(l - mean) >= DETAIL_STEP).length / n, buckets};
}

/**
 * Pure function (paints). Measures a part list the way the game paints it.
 *
 * @param {Array<{name: string, size: number[], hex: string, glow?: boolean}>} parts - box parts (animals.js `part`), size [w, h, d] in blocks
 * @param {(part: object) => {coat: string, amount: number, marks: object[]}} skinFor - the resolved skin of a part
 * @param {number} seed - paint seed
 * @returns {{texels: number, palette: number, texturedShare: number, flatParts: string[], parts: object[], flat: boolean, exempt: boolean}}
 *   exempt: nothing to paint (all glow) or fewer than MIN_TEXELS texels; flat: a failure of the stated thresholds
 */
export function measureParts(parts, skinFor, seed = 1) {
  const all = new Map(), rows = [];
  let total = 0, textured = 0;
  for (const p of parts) {
    if (p.glow) continue;
    const faces = paintBox(hexRgb(p.hex), p.size.map(l => texels(l, TEXELS_PER_BLOCK)), skinFor(p), seed);
    const d = boxDetail(faces), isTextured = d.detail >= PART_DETAIL_SHARE;
    for (const [k, c] of d.buckets) all.set(k, (all.get(k) ?? 0) + c);
    total += d.texels; if (isTextured) textured += d.texels;
    rows.push({name: p.name, texels: d.texels, detail: +d.detail.toFixed(3), textured: isTextured});
  }
  const palette = [...all.values()].filter(c => c >= PALETTE_SHARE * total).length;
  const texturedShare = total ? textured / total : 1, exempt = total < MIN_TEXELS;
  return {texels: total, palette, texturedShare: +texturedShare.toFixed(3), flatParts: rows.filter(r => !r.textured).map(r => r.name), parts: rows, exempt, flat: !exempt && (texturedShare < MIN_TEXTURED_SHARE || palette < MIN_PALETTE)};
}

/** Pure function. The sort key of an audit row: worst first (least textured surface, then fewest colours). */
export const flatnessRank = m => m.texturedShare + m.palette / 100;

/**
 * Support planning. Works on the per-layer model regions only (no toolpaths).
 *
 * 1. Overhang of layer i = region of layer i that is not within `tan(angle) * layerHeight` of layer i-1.
 * 2. Walking down from the top, the "need" at layer k is (need above  +  overhang of layer k + 1 + zGap)  minus the model grown
 *    by the XY gap (and minus the model layers inside the Z gap). The Z gap leaves `zGap` empty layers between support and overhang.
 * 3. buildplate mode: a bottom-up pass keeps only the islands of each layer that overlap kept support of the layer below,
 *    so support never floats on the model.
 * 4. Thin slivers are removed by an opening; the top `roofLayers` support layers under the model become interface layers.
 */
import {areaMm2, difference, dropSmall, intersection, islandsOf, offset, opening, union} from "./clip.js";

const DEG = Math.PI / 180;
/** The overhang allowance is clamped so a 90 degree angle ("support nothing") cannot overflow Clipper's integer range. */
const MAX_OVERHANG_ALLOWANCE_MM = 1e5;
/** Support islands that overlap the kept support below by less than this area (mm2) count as not connected. */
const MIN_CONNECT_AREA_MM2 = 0.05;

/**
 * Near-pure function. Per-layer overhang regions.
 * @param {object[][][]} layers model region per layer
 * @param {number} angleDeg overhang angle from vertical
 * @param {number} layerHeight mm
 * @param {number} minWidth parts of the overhang narrower than this (mm) are ignored (mesh noise)
 * @returns {object[][][]} overhang region per layer (layer 0 never overhangs: it sits on the bed)
 */
export function overhangRegions(layers, angleDeg, layerHeight, minWidth) {
  const allowance = Math.min(Math.tan(angleDeg * DEG) * layerHeight, MAX_OVERHANG_ALLOWANCE_MM);
  return layers.map((region, i) => {
    if (i === 0 || !region.length) return [];
    const raw = difference(region, offset(layers[i - 1], allowance));
    return raw.length ? opening(raw, minWidth / 2) : [];
  });
}

/**
 * Near-pure function. Plans support body and interface regions for every layer.
 * @param {object[][][]} layers model region per layer
 * @param {object} s settings (supportAngle, supportType, supportXYGap, supportZGap, supportRoofLayers, layerHeight, lineWidth)
 * @returns {{body: object[][][], roof: object[][][], any: boolean}} regions per layer; `any` is false when no support is needed
 */
export function planSupport(layers, s) {
  const n = layers.length;
  const empty = () => layers.map(() => []);
  const overhang = overhangRegions(layers, s.supportAngle, s.layerHeight, s.lineWidth);
  if (!overhang.some(o => o.length)) return {body: empty(), roof: empty(), any: false};

  const zGap = Math.max(0, Math.round(s.supportZGap));
  const roofLayers = Math.max(0, Math.round(s.supportRoofLayers));
  const need = empty();
  let carried = [];
  for (let k = n - 2; k >= 0; k--) {
    const src = k + 1 + zGap < n ? overhang[k + 1 + zGap] : [];
    const candidate = src.length ? union(carried, src) : carried;
    if (!candidate.length) { carried = []; continue; }
    let blocked = layers[k].length ? offset(layers[k], s.supportXYGap) : [];
    for (let g = 1; g <= zGap && k - g >= 0; g++) if (layers[k - g].length) blocked = union(blocked, layers[k - g]);
    carried = difference(candidate, blocked);
    need[k] = carried;
  }

  const kept = s.supportType === "buildplate" ? connectToBed(need) : need;
  const openRadius = s.lineWidth;
  const body = kept.map(r => (r.length ? dropSmall(opening(r, openRadius), s.lineWidth ** 2) : []));
  const roof = empty();
  for (let k = 0; k < n; k++) {
    if (!body[k].length || roofLayers === 0) continue;
    let under = [];
    for (let j = 0; j < roofLayers; j++) {
      const above = layers[k + 1 + zGap + j];
      if (above && above.length) under = union(under, above);
    }
    roof[k] = under.length ? dropSmall(intersection(body[k], under), s.lineWidth ** 2) : [];
  }
  return {body, roof, any: body.some(r => r.length)};
}

/**
 * Near-pure function. Keeps only the islands of each layer that touch kept support of the layer below (layer 0 touches the bed).
 * @param {object[][][]} need support region per layer
 * @returns {object[][][]} the connected subset
 */
export function connectToBed(need) {
  const kept = need.map(() => []);
  for (let k = 0; k < need.length; k++) {
    if (!need[k].length) continue;
    if (k === 0) { kept[0] = need[0]; continue; }
    if (!kept[k - 1].length) continue;
    const touching = [];
    for (const island of islandsOf(need[k])) {
      if (areaMm2(intersection(island, kept[k - 1])) > MIN_CONNECT_AREA_MM2) touching.push(...island);
    }
    kept[k] = touching;
  }
  return kept;
}

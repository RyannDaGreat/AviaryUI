/**
 * Region logic per layer: wall loops (as regions), the interior left for infill, solid top/bottom skin, bridges and sparse infill.
 *
 * Skin rule: the solid part of layer i is its interior minus the intersection of the interiors of the next N layers above
 * (top skin) or below (bottom skin). Beyond the first or last layer the neighbours are empty, so those layers are fully solid.
 * Bridge rule: bottom skin that has neither model nor support underneath, wide enough to span (opening by BRIDGE_MIN_HALF_WIDTH).
 */
import {difference, dropSmall, intersection, offset, opening, regionKey, union} from "./clip.js";

/** Bridges must be at least this many line widths wide (twice the opening radius), narrower overhangs are slopes. */
const BRIDGE_MIN_HALF_WIDTH_LINES = 2;
/** Skin pieces smaller than this fraction of a square line width cannot be printed and are given back to the infill. */
const MIN_SKIN_AREA_LINE_SQUARES = 0.5;

/**
 * Near-pure function. Wall centre-line regions and the interior region left for infill.
 * @param {object[][]} layerRegion the sliced region of one layer
 * @param {number} wallCount number of walls
 * @param {number} lineWidth mm
 * @returns {{walls: object[][][], inner: object[][]}} `walls[0]` is the outer wall (centre lines), `inner` the region inside the innermost wall's inner edge
 */
export function computeWalls(layerRegion, wallCount, lineWidth) {
  const walls = [];
  let current = layerRegion;
  for (let i = 0; i < wallCount && current.length; i++) {
    current = offset(current, i === 0 ? -lineWidth / 2 : -lineWidth);
    if (current.length) walls.push(current);
  }
  let inner;
  if (wallCount === 0) inner = layerRegion;
  else if (walls.length === wallCount) inner = offset(walls[walls.length - 1], -lineWidth / 2);
  else inner = [];
  return {walls, inner};
}

/**
 * Near-pure function. Region of layer `i` that is covered by all `count` neighbouring layers in direction `dir`
 * (empty when a neighbour is missing or empty).
 * @param {object[][][]} inner interior region per layer
 * @param {number} i layer index
 * @param {number} dir +1 above, -1 below
 * @param {number} count how many layers
 * @returns {object[][]} region
 */
function coveredByNeighbours(inner, i, dir, count) {
  let acc = null;
  for (let j = 1; j <= count; j++) {
    const idx = i + dir * j;
    if (idx < 0 || idx >= inner.length || !inner[idx].length) return [];
    acc = acc === null ? inner[idx] : intersection(acc, inner[idx]);
    if (!acc.length) return [];
  }
  return acc === null ? inner[i] : acc;
}

/**
 * Near-pure function. Solid part of layer `i` in one direction, skipping the clipping when all neighbouring interiors are identical.
 * @param {object[][][]} inner interior region per layer
 * @param {number[]} keys regionKey of each interior
 * @param {number} i layer index
 * @param {number} dir +1 for top skin (layers above), -1 for bottom skin
 * @param {number} count number of skin layers in that direction
 * @returns {object[][]} solid region
 */
function solidPart(inner, keys, i, dir, count) {
  if (count <= 0) return [];
  let identical = true;
  for (let j = 1; j <= count && identical; j++) {
    const idx = i + dir * j;
    identical = idx >= 0 && idx < inner.length && keys[idx] === keys[i];
  }
  if (identical) return [];
  return difference(inner[i], coveredByNeighbours(inner, i, dir, count));
}

/**
 * Near-pure function. Splits every layer interior into skin, bridge and sparse regions.
 * @param {object[][][]} inner interior region per layer (from computeWalls)
 * @param {object[][][]} full sliced region per layer (what the layer below offers as support)
 * @param {object[][][]} supportBody support region per layer (also holds up bridges)
 * @param {object} s settings (topLayers, bottomLayers, lineWidth, vaseMode)
 * @returns {{skin: object[][], bridge: object[][], sparse: object[][]}[]} per layer: `skin` = solid top/bottom (without bridges), `bridge` = unsupported bottom skin, `sparse` = the rest of the interior
 */
export function planSkin(inner, full, supportBody, s) {
  const keys = inner.map(regionKey);
  const minArea = MIN_SKIN_AREA_LINE_SQUARES * s.lineWidth ** 2;
  const bottomCount = Math.max(0, Math.round(s.bottomLayers));
  const topCount = Math.max(0, Math.round(s.topLayers));
  return inner.map((interior, i) => {
    if (!interior.length) return {skin: [], bridge: [], sparse: []};
    if (s.vaseMode) return {skin: i < bottomCount ? interior : [], bridge: [], sparse: []};
    const top = solidPart(inner, keys, i, +1, topCount);
    const bottom = solidPart(inner, keys, i, -1, bottomCount);
    let skinAll = top.length && bottom.length ? union(top, bottom) : top.length ? top : bottom;
    skinAll = dropSmall(skinAll, minArea);
    const sparse = skinAll.length ? dropSmall(difference(interior, skinAll), minArea) : interior;
    let bridge = [];
    if (i > 0 && bottom.length) {
      const below = supportBody[i - 1].length ? union(full[i - 1], supportBody[i - 1]) : full[i - 1];
      const unsupported = dropSmall(difference(dropSmall(bottom, minArea), below), minArea);
      if (unsupported.length) bridge = dropSmall(opening(unsupported, BRIDGE_MIN_HALF_WIDTH_LINES * s.lineWidth), minArea);
    }
    const skin = bridge.length ? dropSmall(difference(skinAll, bridge), minArea) : skinAll;
    return {skin, bridge, sparse};
  });
}

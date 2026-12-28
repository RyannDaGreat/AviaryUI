/**
 * Face lifts for block box models. A block model is a list of boxes in 16ths of a block (`[x0, y0, z0, x1, y1, z1, layers?]`, shapes/boxes.js); the mesher draws each box's six faces. When
 * two boxes of one block have a face in the same plane facing the same way and overlapping, drawn with different tiles, the two quads get the same depth and flicker (z-fighting).
 * `faceLifts` says how far each such face must stand out: the later box in the list is the outer layer and is drawn LIFT proud of the earlier one. Only the drawn quad moves; the
 * box (collision, outline, light, ambient occlusion, the tests that leave out a face another box touches) stays as authored.
 */

/** How far (16ths of a block) a lifted face stands out: 0.16 sixteenths = 0.01 block, the same layer as zfight/separate.js LAYER (24 bit depth keeps two planes this far apart apart up to about 100 blocks). */
export const LIFT = 0.16;
/** Two planes closer than this (16ths) count as one: 0.064 = 0.004 block, detect.js EPS. */
const SAME_PLANE = 0.064;
/** Smallest overlap (16ths squared) that fights: one texel of a 16 texel per block tile, detect.js MIN_AREA. */
const MIN_OVERLAP = 1;

/** Pure function. Overlap length of two ranges (negative when apart). @example overlap1(0, 8, 4, 16) // 4 */
export const overlap1 = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);

/**
 * Pure function. For every face of every box: how far it stands out (16ths, 0 = not at all).
 *
 * @param {number[][]} boxes - `[x0, y0, z0, x1, y1, z1, layers?]` in 16ths
 * @param {(box: number[], face: number) => number|string} layerOf - the tile a face is drawn with (face order +x -x +y -y +z -z)
 * @returns {number[][]} per box, six lifts
 * @example faceLifts([[0, 0, 0, 16, 16, 16], [0, 4, 0, 16, 8, 16]], b => b[4]).map(l => l.map(v => +v.toFixed(2))) // [[0, 0, 0, 0, 0, 0], [0.16, 0.16, 0, 0, 0.16, 0.16]]
 * @example faceLifts([[0, 0, 0, 16, 16, 16], [0, 4, 0, 16, 8, 16]], () => 1).flat().every(v => v === 0) // true
 */
export function faceLifts(boxes, layerOf) {
  const lifts = boxes.map(() => [0, 0, 0, 0, 0, 0]);
  for (let j = 1; j < boxes.length; j++) for (let f = 0; f < 6; f++) {
    const axis = f >> 1, positive = (f & 1) === 0, u = (axis + 1) % 3, v = (axis + 2) % 3, B = boxes[j], plane = positive ? B[axis + 3] : B[axis];
    for (let i = 0; i < j; i++) {
      const A = boxes[i];
      if (Math.abs((positive ? A[axis + 3] : A[axis]) - plane) > SAME_PLANE || layerOf(A, f) === layerOf(B, f)) continue;
      const ou = overlap1(A[u], A[u + 3], B[u], B[u + 3]), ov = overlap1(A[v], A[v + 3], B[v], B[v + 3]);
      if (ou <= 0 || ov <= 0 || ou * ov < MIN_OVERLAP) continue; // boxes that only touch have no overlap (two negative lengths must not multiply to a positive)
      lifts[j][f] = Math.max(lifts[j][f], lifts[i][f] + LIFT);
    }
  }
  return lifts;
}

/** Lifts by box list, then by block id (a list may be shared, the tile of a face with no `layers` is the block's own). */
const CACHE = new WeakMap();

/**
 * Command (fills a cache keyed by the list object, so a fixed model costs one search). `faceLifts` for the boxes of a block, with the tile of a face taken from the box's own `layers` or the
 * block's (`faceTile(face)`).
 *
 * @param {number[][]} boxes - the same array object every time for the same model (a cached shape), or the search runs again
 * @param {number} id - block id
 * @param {(face: number) => number} faceTile - the block's tile for a face
 * @returns {number[][]|null} per box six lifts, or null when nothing lifts (the common case)
 */
export function liftsOf(boxes, id, faceTile) {
  if (boxes.length < 2) return null;
  let byId = CACHE.get(boxes);
  if (!byId) CACHE.set(boxes, byId = new Map());
  if (!byId.has(id)) {
    const lifts = faceLifts(boxes, (b, f) => b[6]?.[f] ?? faceTile(f));
    byId.set(id, lifts.some(l => l.some(v => v > 0)) ? lifts : null);
  }
  return byId.get(id);
}

/** Lifted copies of box lists (see liftedBoxes), by the list object. */
const LIFTED = new WeakMap();

/**
 * Command (fills a cache keyed by the list object). For models built as geometry from their boxes (held guns): the same boxes with every lifted face moved out by its lift, so the geometry made from them
 * has no two faces in one plane. Where nothing lifts it returns the list itself. The box format is `faceLifts`' (any extra element, such as a colour, is kept).
 *
 * @param {number[][]} boxes - `[x0, y0, z0, x1, y1, z1, ...]`, the same array object each time
 * @param {(box: number[], face: number) => number|string} layerOf - what a face is drawn with: boxes that agree draw alike and are not lifted apart
 * @returns {number[][]}
 * @example liftedBoxes([[0, 0, 0, 8, 8, 8, "#aaa"], [0, 2, 0, 8, 4, 8, "#333"]], b => b[6])[1].slice(0, 6) // [-0.16, 2, -0.16, 8.16, 4, 8.16]
 */
export function liftedBoxes(boxes, layerOf) {
  if (LIFTED.has(boxes)) return LIFTED.get(boxes);
  const lifts = faceLifts(boxes, layerOf);
  const out = lifts.some(l => l.some(v => v > 0)) ? boxes.map((b, i) => { const n = [...b]; for (let f = 0; f < 6; f++) if (lifts[i][f]) n[(f >> 1) + ((f & 1) === 0 ? 3 : 0)] += (f & 1) === 0 ? lifts[i][f] : -lifts[i][f]; return n; }) : boxes;
  LIFTED.set(boxes, out);
  return out;
}

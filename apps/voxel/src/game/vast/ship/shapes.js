/**
 * The cell grid of the ship model and the solid forms it is built from (NO ROUND THINGS: every round-ish form is a stepped octagon,
 * kit.js `d8`), plus the window pass that cuts glass where a one-cell wall stands between a room and the sky.
 */
import {ID} from "../../blocks.js";
import {kindOf, partsOf} from "../../multiblock/define.js";
import {d8} from "../kit.js";
import {U, V0, V1, NH, NU, NV} from "./layout.js";

/** Windows: rows one and two above a floor; every WINDOW_FRAME-th cell along a wall stays solid as a frame. */
const WINDOW_ROWS = [2, 3], WINDOW_FRAME = 4;
/** Sideways steps of the window test: [du, dv]. */
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Pure function. Index of a model cell in the flat array (h outermost, then v, then u: one (u, v) column is a stride of NU * NV).
 *
 * @example cellIndex(-U, 0, V0) // 0
 * @example cellIndex(-U + 1, 0, V0) // 1
 */
export const cellIndex = (u, h, v) => (h * NV + (v - V0)) * NU + (u + U);

/**
 * Pure function. Whether a cell lies in the model.
 *
 * @example inModel(0, 0, 0) // true
 * @example inModel(U + 1, 0, 0) // false
 */
export const inModel = (u, h, v) => u >= -U && u <= U && v >= V0 && v <= V1 && h >= 0 && h < NH;

/**
 * Query. An empty model grid with writers. A write outside the model throws: the layout numbers are wrong, and a dropped block would hide it.
 *
 * @returns {{cells: Uint16Array, set: Function, get: Function, fill: Function, mb: Function}}
 * @example // const g = makeGrid(); g.set(0, 5, 0, 7); g.get(0, 5, 0) // 7
 */
export function makeGrid() {
  const cells = new Uint16Array(NU * NV * NH);
  const set = (u, h, v, id) => { if (!inModel(u, h, v)) throw new Error(`ship model: cell ${u}, ${h}, ${v} is outside the model`); cells[cellIndex(u, h, v)] = id; };
  const get = (u, h, v) => inModel(u, h, v) ? cells[cellIndex(u, h, v)] : 0;
  /** Command. Fills an inclusive box (corners in order). */
  const fill = (u0, h0, v0, u1, h1, v1, id) => { for (let h = h0; h <= h1; h++) for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) set(u, h, v, id); };
  /** Command. A multi-cell kind (doors/kinds.js) whose footprint's lowest corner is (u, h, v), facing `facing`. */
  const mb = (key, u, h, v, facing) => {
    const at0 = partsOf(kindOf(key), 0, 0, 0, facing);
    const du = u - Math.min(...at0.map(p => p[0])), dh = h - Math.min(...at0.map(p => p[1])), dv = v - Math.min(...at0.map(p => p[2]));
    for (const [pu, ph, pv, id] of at0) set(pu + du, ph + dh, pv + dv, id);
  };
  return {cells, set, get, fill, mb};
}

/**
 * Command. A solid octagon slab (flat sides on the axes and the diagonals) round (cu, cv), rows h0..h1.
 *
 * @param {object} g - grid @param {number} r - outer radius (kit.js d8)
 */
export function octSlab(g, cu, cv, r, h0, h1, id) {
  const R = Math.floor(r);
  for (let v = cv - R; v <= cv + R; v++) for (let u = cu - R; u <= cu + R; u++) if (d8(u - cu, v - cv) <= r) g.fill(u, h0, v, u, h1, v, id);
}

/**
 * Command. A solid tube along v with an octagonal cross-section round (cu, ch) whose radius may change along it (radiusAt(v), 0 for none).
 *
 * @param {object} g - grid @param {Function} radiusAt - v -> radius
 */
export function octTube(g, cu, ch, radiusAt, v0, v1, id) {
  for (let v = v0; v <= v1; v++) {
    const r = radiusAt(v), R = Math.floor(r);
    for (let h = ch - R; h <= ch + R; h++) for (let u = cu - R; u <= cu + R; u++) if (d8(u - cu, h - ch) <= r) g.set(u, h, v, id);
  }
}

/**
 * Query. The cells of air connected to the edge of the model through air (the sky round the ship), as a mask.
 *
 * @param {Uint16Array} cells
 * @returns {Uint8Array} 1 for outside air
 */
export function outsideAir(cells) {
  const out = new Uint8Array(cells.length), queue = new Int32Array(cells.length);
  let head = 0, tail = 0;
  const push = i => { if (!out[i] && cells[i] === 0) { out[i] = 1; queue[tail++] = i; } };
  for (let h = 0; h < NH; h++) for (let v = V0; v <= V1; v++) for (let u = -U; u <= U; u++)
    if (h === 0 || h === NH - 1 || v === V0 || v === V1 || u === -U || u === U) push(cellIndex(u, h, v));
  const plane = NU * NV;
  while (head < tail) {
    const i = queue[head++], u = i % NU, r = Math.floor(i / NU), v = r % NV, h = Math.floor(r / NV);
    if (u > 0) push(i - 1); if (u < NU - 1) push(i + 1);
    if (v > 0) push(i - NU); if (v < NV - 1) push(i + NU);
    if (h > 0) push(i - plane); if (h < NH - 1) push(i + plane);
  }
  return out;
}

/**
 * Command. Cuts windows: a hull cell (one of `wallIds`) with inside air on one side and the sky on the other, one or two rows over the floor
 * of that inside air, becomes glass (every WINDOW_FRAME-th cell along the wall stays as a frame).
 *
 * @param {object} g - grid @param {Set<number>} wallIds @param {Uint8Array} sky - outsideAir of the grid as it is
 * @returns {number} windows cut
 */
export function cutWindows(g, wallIds, sky) {
  const isSky = (u, h, v) => inModel(u, h, v) && sky[cellIndex(u, h, v)] === 1;
  const inside = (u, h, v) => inModel(u, h, v) && g.get(u, h, v) === 0 && sky[cellIndex(u, h, v)] === 0;
  const overFloor = (u, h, v) => WINDOW_ROWS.some(k => g.get(u, h - k, v) !== 0 && Array.from({length: k}, (_, i) => inside(u, h - i, v)).every(Boolean));
  const glass = [];
  for (let h = 1; h < NH; h++) for (let v = V0 + 1; v < V1; v++) for (let u = -U + 1; u < U; u++) {
    if (!wallIds.has(g.get(u, h, v))) continue;
    for (const [du, dv] of SIDES) {
      if (!inside(u - du, h, v - dv) || !isSky(u + du, h, v + dv) || !overFloor(u - du, h, v - dv)) continue;
      if ((du !== 0 ? v : u) % WINDOW_FRAME === 0) break;
      glass.push([u, h, v]); break;
    }
  }
  for (const [u, h, v] of glass) g.set(u, h, v, ID.glass);
  return glass.length;
}

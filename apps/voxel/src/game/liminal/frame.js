/**
 * Local drawing frame of a set piece: a piece is drawn in its own (u, v) coordinates, u across its width and v down its depth, and a quarter
 * turn `rot` (clockwise seen from above) places it in the world. Facings and axes turn with it, so a piece drawn once can face any way.
 * Every write goes through the Age column kit (ages/kit.js makeColumn), which clips it to the column being generated.
 */
import {ID} from "../blocks.js";
import {furnKey} from "../furniture/blockdefs.js";
import {kindOf, partsOf} from "../multiblock/define.js";
import {FLOOR} from "./layout.js";

const LETTER = ["n", "e", "s", "w"];

/** Query. Block id by key; throws on an unknown key so a typo fails at generation time, not as a hole in the world. */
export function B(key) {
  const id = ID[key];
  if (id === undefined) throw new Error(`liminal: unknown block "${key}"`);
  return id;
}

/**
 * Pure function. World (x, z) of a local (u, v) in a rectangle [x0, z0, x1, z1] turned by `rot` quarter turns.
 *
 * @example toWorld([10, 20, 19, 24], 0, 1, 2) // [11, 22]
 * @example toWorld([10, 20, 14, 29], 1, 1, 2) // [12, 21]
 * @example toWorld([10, 20, 19, 24], 2, 0, 0) // [19, 24]
 */
export function toWorld(r, rot, u, v) {
  switch (rot & 3) {
    case 0: return [r[0] + u, r[1] + v];
    case 1: return [r[2] - v, r[1] + u];
    case 2: return [r[2] - u, r[3] - v];
    default: return [r[0] + v, r[3] - u];
  }
}

/** Pure function. Local width and depth of a world rectangle seen through a turn. @example localSize([0, 0, 9, 4], 1) // [5, 10] */
export const localSize = (r, rot) => (rot & 1 ? [r[3] - r[1] + 1, r[2] - r[0] + 1] : [r[2] - r[0] + 1, r[3] - r[1] + 1]);

/**
 * Query. The frame of a piece over a column.
 *
 * @param {object} c - the column (ages/kit.js makeColumn)
 * @param {number[]} r - the piece's world rectangle [x0, z0, x1, z1]
 * @param {number} rot - quarter turns
 * @returns {object} W, D (local size), box, set, get, face, axis, stair, door, furn, room
 */
export function frame(c, r, rot) {
  const [W, D] = localSize(r, rot);
  const L = {W, D, rot, r, c};
  /** Command. A box in local coordinates (corners in any order). */
  L.box = (u0, y0, v0, u1, y1, v1, id) => { const [xa, za] = toWorld(r, rot, u0, v0), [xb, zb] = toWorld(r, rot, u1, v1); c.box(Math.min(xa, xb), y0, Math.min(za, zb), Math.max(xa, xb), y1, Math.max(za, zb), id); };
  /** Command. One block in local coordinates. */
  L.set = (u, y, v, id) => { const [x, z] = toWorld(r, rot, u, v); c.set(x, y, z, id); };
  /** Query. One block in local coordinates (-1 outside the column). */
  L.get = (u, y, v) => { const [x, z] = toWorld(r, rot, u, v); return c.get(x, y, z); };
  /** Query. Id of a four-facing block `<key>_<n|e|s|w>` for a local facing (0 toward -v). */
  L.face = (key, f) => B(`${key}_${LETTER[(f + rot) & 3]}`);
  /** Query. Id of a two-axis block `<key>_<x|z>` for a local axis (0 along u). */
  L.axis = (key, a) => B(`${key}_${(a ^ rot) & 1 ? "z" : "x"}`);
  /** Query. Id of a stair of a family climbing toward a local facing. */
  L.stair = (family, f) => B(`${family}_stair_${LETTER[(f + rot) & 3]}`);
  /** Command. A multi-cell kind (a door) with its first part at a local cell, facing a local facing. */
  L.door = (key, u, y, v, f) => { const [x, z] = toWorld(r, rot, u, v); for (const [px, py, pz, id] of partsOf(kindOf(key), x, y, z, (f + rot) & 3)) c.set(px, py, pz, id); };
  /** Command. A furniture piece whose front looks toward a local facing (pieces that look the same from every side, rugs and plants, have one id). */
  L.furn = (key, u, y, v, f) => L.set(u, y, v, B(ID[`${key}@1`] === undefined ? key : furnKey(key, (f + rot) & 3)));
  /**
   * Command. A room over the whole local rectangle: floor at FLOOR, `h` open rows, a ceiling with two-cell light panels every `every`
   * blocks, walls round the edge with doorways [[side, at, width], ...] (side 0 v = 0, 1 u = W - 1, 2 v = D - 1, 3 u = 0; doorways are 3 high).
   */
  L.room = ({h = 3, floor = "lim_carpet", wall = "lim_wallpaper", ceiling = "lim_ceiling", light = "lim_fluoro", every = 5, doors = [], fill = 0} = {}) => {
    const top = FLOOR + h + 1;
    L.box(0, FLOOR, 0, W - 1, FLOOR, D - 1, B(floor));
    L.box(0, FLOOR + 1, 0, W - 1, top - 1, D - 1, fill);
    L.box(0, top, 0, W - 1, top, D - 1, B(ceiling));
    if (light) for (let v = Math.floor(every / 2); v < D - 1; v += every) for (let u = Math.max(1, Math.floor(every / 2)); u < W - 2; u += every) { L.set(u, top, v, B(light)); L.set(u + 1, top, v, B(light)); }
    const w = B(wall);
    L.box(0, FLOOR + 1, 0, W - 1, top - 1, 0, w); L.box(0, FLOOR + 1, D - 1, W - 1, top - 1, D - 1, w);
    L.box(0, FLOOR + 1, 0, 0, top - 1, D - 1, w); L.box(W - 1, FLOOR + 1, 0, W - 1, top - 1, D - 1, w);
    for (const [side, at, width] of doors) L.opening(side, at, width);
    return top;
  };
  /** Command. A 3-high doorway in the edge wall of a side (see room). */
  L.opening = (side, at, width = 2) => {
    const a = at, b = at + width - 1, y0 = FLOOR + 1, y1 = FLOOR + 3;
    if (side === 0) L.box(a, y0, 0, b, y1, 0, 0);
    else if (side === 2) L.box(a, y0, D - 1, b, y1, D - 1, 0);
    else if (side === 1) L.box(W - 1, y0, a, W - 1, y1, b, 0);
    else L.box(0, y0, a, 0, y1, b, 0);
  };
  return L;
}

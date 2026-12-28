/**
 * A drawing list for the giants' buildings. A builder writes boxes and single blocks in a local frame (u east, v south, y world height) and
 * the frame turns them into world boxes; `drawOps` then draws the ones that touch a column, in the order they were written (a later box
 * overwrites an earlier one: carve a window after the wall). Creature spawn points ride along. Everything is plain data, so a plan is a pure
 * function of its site and a column only runs the boxes that touch it.
 */
import {rotateOffset, turnFacing} from "../structures/kit.js";

/**
 * Pure function. An empty drawing list.
 *
 * @example makeOps().list.length // 0
 */
export const makeOps = () => ({list: [], spawns: []});

/**
 * Pure function. A local frame over a drawing list: its origin (ox, oz) is a world cell and `rot` quarter turns clockwise turn local north (-v)
 * toward world facing `rot` (structures/kit.js rotateOffset). `id` is a block id, or a function (x, y, z) => id for a varied wall.
 *
 * @param {{list: Array, spawns: Array}} ops
 * @param {number} ox @param {number} oz - world cell of local (0, 0)
 * @param {number} rot - quarter turns 0..3
 * @returns {{rot: number, at: Function, box: Function, put: Function, spawn: Function, sub: Function, face: Function}}
 * @example const ops = makeOps(); frame(ops, 10, 10, 1).box(0, 5, 0, 0, 6, 2, 1); ops.list[0].slice(0, 6) // [8, 5, 10, 10, 6, 10]
 */
export function frame(ops, ox, oz, rot) {
  const at = (u, v) => { const [du, dv] = rotateOffset(u, v, rot); return [ox + du, oz + dv]; };
  const box = (u0, y0, v0, u1, y1, v1, id) => {
    const [xa, za] = at(u0, v0), [xb, zb] = at(u1, v1);
    ops.list.push([Math.min(xa, xb), Math.min(y0, y1), Math.min(za, zb), Math.max(xa, xb), Math.max(y0, y1), Math.max(za, zb), id]);
  };
  const put = (u, y, v, id) => box(u, y, v, u, y, v, id);
  const spawn = (kind, u, y, v, extra = {}) => { const [x, z] = at(u, v); ops.spawns.push({kind, x, y, z, ...extra}); };
  return {rot, at, box, put, spawn, sub: (u, v, turns) => frame(ops, ...at(u, v), (rot + turns) & 3), face: f => turnFacing(f, rot)};
}

/**
 * Pure function. The world rectangle [x0, z0, x1, z1] that holds every box of a list, or null for an empty one.
 *
 * @example const ops = makeOps(); frame(ops, 0, 0, 0).box(-3, 0, -4, 5, 2, 6, 1); boundsOf(ops) // [-3, -4, 5, 6]
 */
export function boundsOf(ops) {
  if (!ops.list.length) return null;
  return ops.list.reduce((r, [x0, , z0, x1, , z1]) => [Math.min(r[0], x0), Math.min(r[1], z0), Math.max(r[2], x1), Math.max(r[3], z1)], [Infinity, Infinity, -Infinity, -Infinity]);
}

/**
 * Command. Draws every box of the list that touches the column builder `b` (structures/kit.js makeBuilder or vast/kit.js columnWriter), in
 * order, and the spawn points inside it. Writes blocks into the column; `b.spawn` records creature spawn points of the column.
 *
 * @param {object} b - column builder: x0, z0, x1, z1, fill, set, spawn
 * @param {{list: Array, spawns: Array}} ops
 */
export function drawOps(b, ops) {
  for (const [x0, y0, z0, x1, y1, z1, id] of ops.list) {
    if (x0 > b.x1 || x1 < b.x0 || z0 > b.z1 || z1 < b.z0) continue;
    if (typeof id !== "function") { b.fill(x0, y0, z0, x1, y1, z1, id); continue; }
    for (let z = Math.max(z0, b.z0); z <= Math.min(z1, b.z1); z++) for (let x = Math.max(x0, b.x0); x <= Math.min(x1, b.x1); x++) for (let y = y0; y <= y1; y++) b.set(x, y, z, id(x, y, z));
  }
  if (b.spawn) for (const {kind, x, y, z, ...extra} of ops.spawns) b.spawn(kind, x, y, z, extra);
}

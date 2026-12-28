/**
 * The horizon of a ring gate as a portal frame (portals.js makePortal, the same frames the Portal Gun and the shrines use), and the cells a gate adds to a
 * world's saved edits. A gate horizon is 3 by 5, carries `gate: true` (shaders/portal.js draws it as water, without a frame, on both faces) and a `back`
 * frame, the same opening seen from behind, so a walker may go in from either side (portals.js update).
 */
import {makePortal} from "../portals.js";
import {CS, colIndex} from "../constants.js";
import {columnKey} from "../world.js";
import {GATE_W, GATE_H, gateCentre, gateNormal, stampCells, dialerCell} from "./frame.js";

/**
 * Pure function. A gate's horizon on one side.
 *
 * @param {{axis: string, origin: number[]}} gate
 * @param {number} side - 1 or -1: the side of the plane the horizon's normal (the way a walker leaves it) points to
 * @returns {object} portal frame {c, n, u, r, w: 3, h: 5, gate: true, back}
 * @example gatePortal({axis: "x", origin: [10, 64, 20]}, 1).n // [0, 0, 1]
 * @example gatePortal({axis: "x", origin: [10, 64, 20]}, 1).back.n // [0, 0, -1]
 * @example gatePortal({axis: "z", origin: [10, 64, 20]}, -1).c // [10.5, 67.5, 20.5]
 */
export function gatePortal(gate, side) {
  const c = gateCentre(gate), up = [0, 1, 0], frame = n => ({...makePortal(c, n, up), w: GATE_W, h: GATE_H, gate: true});
  return {...frame(gateNormal(gate.axis, side)), back: frame(gateNormal(gate.axis, -side))};
}

/**
 * Pure function. A copy of a world's saved edits with a gate (and its dialer) added: the Gate Ring blocks of `stampCells` and a Gate Dialer beside them.
 * Columns the gate does not touch are shared with the original, touched columns are copied: the original is not changed.
 *
 * @param {Map<number, Map<number, number>>} edits - column key -> cell index -> block id (world.js `edits`)
 * @param {{axis: string, origin: number[]}} gate
 * @param {{ring: number, dialer: number}} ids - block ids
 * @returns {Map<number, Map<number, number>>}
 * @example gateEdits(new Map(), {axis: "x", origin: [0, 10, 0]}, {ring: 5, dialer: 6}).size // 1
 */
export function gateEdits(edits, gate, ids) {
  const out = new Map(edits), copied = new Set();
  const put = ([x, y, z], id) => {
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS), key = columnKey(cx, cz);
    if (!copied.has(key)) { out.set(key, new Map(out.get(key))); copied.add(key); }
    out.get(key).set(colIndex(x - cx * CS, y, z - cz * CS), id);
  };
  for (const cell of stampCells(gate)) put(cell, ids.ring);
  put(dialerCell(gate), ids.dialer);
  return out;
}

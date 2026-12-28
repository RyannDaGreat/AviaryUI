/**
 * Pure shapes of Noonwatch: the plaza floor pattern, where each needle's shadow falls at a time step, and where the three notches
 * are cut. The generator draws step `startStep`; the runtime redraws the shadows when the crank turns.
 */
import {NOON} from "../layouts.js";

/** Largest shadow drawn: shadows of low sun run off the dial; cells beyond the plaza edge are left out. */
const EDGE_MARGIN = 0.5;
/** The needle's shadow is drawn this many cells per block of length (denser than 1 so no gaps appear on diagonals). */
const SAMPLES_PER_BLOCK = 2;

/**
 * Pure function. Sun angle in radians for a step (0 sunrise, steps/4 noon, steps/2 sunset).
 *
 * @example stepAngle(24) // Math.PI / 2
 */
export const stepAngle = step => (step / NOON.steps) * Math.PI * 2;

/**
 * Pure function. Where the tip of a needle's shadow lies on the floor for a step: the base moved away from the sun by
 * height / tan(elevation). The sun's path leans toward +z by `NOON.tilt` (as in the Age's sky).
 *
 * @param {{x: number, z: number, h: number}} g - needle
 * @param {number} step
 * @returns {[number, number]} [x, z] (floats)
 *
 * @example shadowTip({x: 0, z: 0, h: 10}, 24) // [-0, -3] (noon: the shadow points away from the sun, toward -z)
 */
export function shadowTip(g, step) {
  const a = stepAngle(step), s = Math.sin(a);
  return [g.x - (g.h * Math.cos(a)) / s, g.z - (g.h * NOON.tilt) / s];
}

/**
 * Pure function. The cell of a shadow tip.
 *
 * @example tipCell({x: 0, z: 0, h: 10}, 24) // [0, -3]
 */
export const tipCell = (g, step) => shadowTip(g, step).map(v => Math.round(v));

/**
 * Pure function. Cells the shadow covers at a step, from the needle's base toward its tip, kept inside the plaza (the last cell is
 * the tip cell when the tip is inside).
 *
 * @returns {Array<[number, number]>}
 */
export function shadowCells(g, step) {
  const [tx, tz] = shadowTip(g, step), len = Math.hypot(tx - g.x, tz - g.z), n = Math.ceil(len * SAMPLES_PER_BLOCK), out = [], seen = new Set();
  for (let i = 1; i <= n; i++) {
    const k = i / n, x = Math.round(g.x + (tx - g.x) * k), z = Math.round(g.z + (tz - g.z) * k);
    if (Math.hypot(x, z) > NOON.plaza - EDGE_MARGIN) break;
    const key = `${x},${z}`;
    if (!seen.has(key)) { seen.add(key); out.push([x, z]); }
  }
  return out;
}

/** Pure function. The three notch cells: where each needle's shadow tip lies at the target step. */
export const notchCells = () => NOON.gnomons.map(g => tipCell(g, NOON.target));

/**
 * Pure function. Which block key the plaza has at a cell (never a shadow or a notch): marble with rings of dark inlay, hour marks and
 * the iris door in the middle.
 *
 * @example plazaBlock(0, 0) // "dial_door"
 * @example plazaBlock(5, 5) // "marble"
 */
export function plazaBlock(x, z) {
  const d = Math.hypot(x, z);
  if (d <= NOON.door) return "dial_door";
  if (d > NOON.plaza) return null;
  if ((d >= 10 && d < 11) || (d >= 19.5 && d < 20.5) || d >= NOON.plaza - 1.2) return "marble_dial";
  const hour = Math.round((Math.atan2(z, x) / (Math.PI * 2)) * 24);
  if (d >= 22 && d < 24 && Math.abs(Math.atan2(z, x) - (hour * Math.PI * 2) / 24) < 0.04) return "marble_dial";
  return "marble";
}

/**
 * Pure function. The block key for a floor cell given the needles' bases, a set of shadow cells and the notches.
 *
 * @param {number} x @param {number} z
 * @param {Set<string>} shadow - "x,z" keys of shadow cells
 * @param {Array<{cell: [number, number], lit: boolean}>} notches
 * @returns {string|null}
 */
export function floorBlock(x, z, shadow, notches) {
  const notch = notches.find(n => n.cell[0] === x && n.cell[1] === z);
  if (notch) return notch.lit ? "marble_notch_lit" : "marble_notch";
  if (NOON.gnomons.some(g => g.x === x && g.z === z)) return "gold_plate";
  if (shadow.has(`${x},${z}`) && Math.hypot(x, z) > NOON.door) return "marble_shadow";
  return plazaBlock(x, z);
}

/**
 * Pure function. Whether each notch is lit for a step: its needle's tip cell is the notch cell.
 *
 * @returns {boolean[]}
 *
 * @example litNotches(NOON.target) // [true, true, true]
 */
export const litNotches = step => NOON.gnomons.map((g, i) => { const [x, z] = tipCell(g, step), n = notchCells()[i]; return x === n[0] && z === n[1]; });

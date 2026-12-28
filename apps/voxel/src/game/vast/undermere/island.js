/**
 * The island of Undermere: the Moot Hall round the Spindle (its eight painted walls, the two bowls of the vote, the stair down) and, under
 * it, the Heart: a chamber round the Spindle's root with the core band, pipes, vent pits over the deep fire and the desk with the dials and
 * the lever. The chamber and the stair below the water line are flooded until the water gate at the Harbor empties the sump (runtime.js).
 *
 * Island frame: origin at the site's middle, turned site.rot, so local +v points along the Stacks axis (the Stacks' causeway) and -v along
 * the entrance axis (the Hearth Quarter's causeway). Drawing walks only the writer's own cells and maps each to the frame (toLocal).
 */
import {ID} from "../../blocks.js";
import {d8} from "../kit.js";
import {rotateOffset} from "../../structures/kit.js";
import {FLOOR, SPINDLE, MOOT_R, MOOT_WALL, BOWL_AT, BOWL_R, HEART_R, HEART_DOWN, HEART_TALL, HEART_STAIR, HEART_CONSOLE, FOUNDATION} from "./plan.js";
import {MURAL_W, MURAL_H, muralCells, MURALS} from "./murals.js";
import {toEights} from "./script.js";

/** The Moot Hall's doors (on the two causeway walls): half width and height. */
const DOOR_HALF = 1, DOOR_TALL = 4;
/** The stepped roof: each ring is one higher than the one outside it and shrinks ROOF_STEP blocks; ROOF_RING deep, so each ring rests on the one under it (they share a block) and the roof is one piece. */
const ROOF_RING = 3, ROOF_STEP = 2;
/** Mural panels: the lowest picture row over the floor; the tangent start of the left and right panel on a wall (each MURAL_W wide). */
const MURAL_LIFT = 3, PANEL_START = {left: -11, right: 2};
/** The walls in reading order by their outward normal (u, v): the next wall is always to the right of the one you face. */
const WALLS = [[0, 1], [-1, 0], [0, -1], [1, 0]];
/** The Heart: core band rows over its floor, the pipe row, the stair's water line under the quay, the vent pits (local u, v of their middles). */
const CORE_ROWS = [2, 7], PIPE_ROW = 9, WATER_LINE = 3, PITS = [[0, 12], [-12, 2], [12, 4]];
/** Shell of solid rock round the Heart's chamber (blocks), so no cave of the deep layers opens into it and the sump holds its water. */
const SHELL = 2;
/** The code the Heart's lock was set to (story.js: the number of the lost, in eights, eights on top). */
export const HEART_CODE = [3, 5];

/** Pure function. Local (u, v) of a world offset (dx, dz) in a frame turned rot (inverse of rotateOffset). @example toLocal(1, 0, 1) // [1, -0] */
export const toLocal = (rot, dx, dz) => { switch (rot & 3) { case 0: return [dx, dz]; case 1: return [dz, -dx]; case 2: return [-dx, -dz]; default: return [-dz, dx]; } };

/** Pure function. The Heart chamber's floor y and ceiling y. @example heartRows() // {floor: -454, ceil: -442} */
export const heartRows = () => ({floor: FLOOR - HEART_DOWN, ceil: FLOOR - HEART_DOWN + HEART_TALL});

/**
 * Pure function. Which mural slot (0..7) and picture column a cell of a wall's inner face belongs to, or null.
 *
 * @param {number} wall - 0..3 (WALLS) @param {number} tan - the offset along the wall, to the right as you face it
 * @returns {{panel: number, col: number}|null}
 * @example muralSlot(0, -11) // {panel: 0, col: 0}
 * @example muralSlot(3, 11) // {panel: 7, col: 9}
 * @example muralSlot(0, 0) // null (the door)
 */
export function muralSlot(wall, tan) {
  for (const [side, start] of [[0, PANEL_START.left], [1, PANEL_START.right]]) if (tan >= start && tan < start + MURAL_W) return {panel: wall * 2 + side, col: tan - start};
  return null;
}

/**
 * Pure function. The wall (0..3) and the offset along it of a cell on the inner face (d8 radius MOOT_R - 1) of an axis side, or null.
 *
 * @example innerWall(0, 29) // {wall: 0, tan: 0}
 * @example innerWall(-29, 4) // {wall: 1, tan: -4}
 */
export function innerWall(u, v) {
  for (let k = 0; k < WALLS.length; k++) {
    const [nu, nv] = WALLS[k], out = u * nu + v * nv, tan = u * -nv + v * nu;
    if (out === MOOT_R - 1 && Math.abs(tan) <= INNER_TAN) return {wall: k, tan};
  }
  return null;
}

/** Half length of the straight inner face of an axis side: past it the octagon's slant sides begin. */
const INNER_TAN = Math.floor((MOOT_R - 1) / Math.SQRT1_2) - (MOOT_R - 1);

/**
 * Pure function. The cells of the Heart's sump in the island frame: every open cell of the chamber and of the stair under the water line, as
 * [u, y, v]. The drawing fills them with water; the water gate empties them (runtime.js).
 *
 * @returns {Array<[number, number, number]>}
 * @example sumpCells().length > 8000 // true
 */
export function sumpCells() {
  const {floor, ceil} = heartRows(), out = [];
  for (let v = -HEART_R; v <= HEART_R; v++) for (let u = -HEART_R; u <= HEART_R; u++) {
    const d = d8(u, v);
    if (d > HEART_R - 1 || d <= SPINDLE) continue;
    for (let y = floor + 1; y < ceil; y++) if (!machineAt(u, y, v) && !stairSolidAt(u, y, v) && !stairWallAt(u, y, v) && !(y0Pipe(u, v) && y >= floor + PIPE_ROW)) out.push([u, y, v]);
  }
  for (let y = ceil; y <= FLOOR - WATER_LINE; y++) for (const [du, dv] of STAIR_OPEN) {
    const u = HEART_STAIR[0] + du, v = HEART_STAIR[1] + dv;
    if (!stairStepAt(du, dv, y)) out.push([u, y, v]);
  }
  return out;
}

/** Ring of open cells round the Heart stair's newel (the newel itself is stone). */
const STAIR_OPEN = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];

/** Pure function. Whether a cell (island frame) is the Heart stair's newel or one of its steps. @example stairSolidAt(10, -430, -10) // true (the newel) */
export const stairSolidAt = (u, y, v) => { const du = u - HEART_STAIR[0], dv = v - HEART_STAIR[1], ring = Math.max(Math.abs(du), Math.abs(dv)); return ring === 0 || (ring === 1 && stairStepAt(du, dv, y)); };

/**
 * Pure function. Whether a cell (island frame) is the wall round the Heart stair inside the chamber (the stair comes down in its own little
 * tower, so every step rests on stone), with a doorway at the bottom beside the last step.
 *
 * @example stairWallAt(12, -450, -10) // true
 * @example stairWallAt(10, -453, -12) // false (the doorway)
 */
export const stairWallAt = (u, y, v) => {
  const {floor, ceil} = heartRows(), du = u - HEART_STAIR[0], dv = v - HEART_STAIR[1];
  if (Math.max(Math.abs(du), Math.abs(dv)) !== 2 || y <= floor || y >= ceil) return false;
  return !(du === 0 && dv === -2 && y <= floor + STAIR_DOOR_TALL);
};
/** The doorway out of the Heart stair's tower: its height over the chamber's floor. */
const STAIR_DOOR_TALL = 3;

/** Pure function. Whether a cell of the stair ring (offset from the newel) holds a step at row y: one step down per cell, round and round. @example stairStepAt(-1, -1, -428) === stairStepAt(-1, -1, -428) // true */
export const stairStepAt = (du, dv, y) => { const i = FLOOR - y; return i >= 1 && STAIR_OPEN[i % STAIR_OPEN.length][0] === du && STAIR_OPEN[i % STAIR_OPEN.length][1] === dv; };

/**
 * Pure function. The machine block of the Heart at a local cell, or 0: the desk, the dials and the lever, the pipes, the pit grates.
 *
 * @returns {string|0} block key
 * @example machineAt(-4, -452, -12) // "um_dial_0" (the lower dial, on the desk)
 */
export function machineAt(u, y, v) {
  const {floor} = heartRows(), [cu, cv] = HEART_CONSOLE;
  if (v === cv && u >= cu - 1 && u <= cu + 1 && y === floor + 1) return "polished";
  if (v === cv && u === cu && (y === floor + 2 || y === floor + 3)) return "um_dial_0";
  if (v === cv && u === cu - 1 && y === floor + 2) return "um_lever_off";
  if (v === cv && u === cu + 1 && y === floor + 2) return "um_letter"; // the card on the desk (plan.js letters: heart_card)
  if (y === floor + PIPE_ROW) {
    const d = d8(u, v), onRay = u === 0 || v === 0; // four pipes on the axes: a diagonal run of blocks would touch only at their edges
    if (onRay && d > SPINDLE && d <= HEART_R - 1) return "brass_pipe";
  }
  return 0;
}

/** Pure function. The cells of the Heart's core band on the Spindle's faces, as [u, y, v]. @example coreCells().length > 50 // true */
export function coreCells() {
  const {floor} = heartRows(), out = [];
  for (let v = -SPINDLE; v <= SPINDLE; v++) for (let u = -SPINDLE; u <= SPINDLE; u++) {
    const d = d8(u, v);
    if (d > SPINDLE || d <= SPINDLE - 1) continue;
    for (let y = floor + CORE_ROWS[0]; y <= floor + CORE_ROWS[1]; y++) out.push([u, y, v]);
  }
  return out;
}

/** Pure function. World cell of island-frame (u, v). @example islandCell({x: 10, z: 10, rot: 0}, 1, 2) // [11, 12] */
export const islandCell = (site, u, v) => { const [dx, dz] = rotateOffset(u, v, site.rot); return [site.x + dx, site.z + dz]; };

/**
 * Command. Draws the island's parts that fall in the writer: the Moot Hall, the bowls, the stair, and the Heart below.
 *
 * @param {object} site @param {object} w - column writer
 */
export function drawIsland(site, w) {
  const {floor, ceil} = heartRows(), plaques = muralNumbers();
  for (let z = w.z0; z <= w.z1; z++) for (let x = w.x0; x <= w.x1; x++) {
    const [u, v] = toLocal(site.rot, x - site.x, z - site.z), d = d8(u, v);
    if (d <= SPINDLE) { if (d > SPINDLE - 1) for (const [, y] of coreAt(u, v)) w.set(x, y, z, ID.um_heart_cold); continue; }
    if (d <= HEART_R + SHELL) heartCell(w, x, z, u, v, d, floor, ceil);
    if (d <= MOOT_R) mootCell(w, x, z, u, v, d, plaques);
  }
}

/** Pure function. The core rows of a Spindle face cell. @example coreAt(7, 0).length // 6 */
const coreAt = (u, v) => { const {floor} = heartRows(), out = []; for (let y = floor + CORE_ROWS[0]; y <= floor + CORE_ROWS[1]; y++) out.push([u, y, v]); return out; };

/** Command. One column of the Heart's chamber: solid shell, floor, flooded air, machine, vent pits, the stair coming down. */
function heartCell(w, x, z, u, v, d, floor, ceil) {
  w.run(x, floor - SHELL - 1, FLOOR - FOUNDATION - 1, z, ID.deepstone);
  if (d > HEART_R - 1) return;
  w.set(x, floor, z, ID.polished);
  const du = u - HEART_STAIR[0], dv = v - HEART_STAIR[1], onStair = Math.max(Math.abs(du), Math.abs(dv)) <= 1;
  for (let y = floor + 1; y < ceil; y++) {
    const m = machineAt(u, y, v);
    w.set(x, y, z, stairWallAt(u, y, v) ? ID.deep_brick : onStair && stairSolidAt(u, y, v) ? (du === 0 && dv === 0 ? ID.pillar : ID.polished) : m ? ID[m] : ID.water_8);
  }
  if (PITS.some(([pu, pv]) => Math.max(Math.abs(u - pu), Math.abs(v - pv)) <= 1)) {
    w.set(x, floor, z, ID.iron_grating); w.set(x, floor - 1, z, 0); w.set(x, floor - 2, z, ID.magmarock);
  }
  if (y0Pipe(u, v)) w.run(x, floor + PIPE_ROW, ceil + 1, z, ID.brass_pipe); // the pipes rise into the rock at the chamber's rim, toward the city's lamps
}

/** Pure function. Whether a cell is where a pipe turns up into the ceiling (the outer end of each ray). @example y0Pipe(17, 0) // true */
const y0Pipe = (u, v) => (u === 0 || v === 0) && Math.floor(d8(u, v)) === HEART_R - 1;

/** Command. One column of the Moot Hall: walls with the murals and their numbers, the doors and the creed over them, the stepped roof, the bowls, the stair down. */
function mootCell(w, x, z, u, v, d, plaques) {
  const top = FLOOR + MOOT_WALL;
  if (d > MOOT_R - 2) { // the wall, two thick: deep brick outside, the pictures on the inner face
    const door = Math.abs(u) <= DOOR_HALF && Math.abs(v) >= MOOT_R - 2;
    w.run(x, FLOOR + 1, top, z, ID.deep_brick);
    if (door) { w.run(x, FLOOR + 1, FLOOR + DOOR_TALL, z, 0); if (u !== 0) w.set(x, FLOOR + DOOR_TALL + 1, z, u < 0 ? ID.um_word_flame : ID.um_word_shut); }
    const inner = innerWall(u, v);
    if (inner) {
      const slot = muralSlot(inner.wall, inner.tan);
      if (slot) for (const [col, row, key] of PANEL_CELLS[slot.panel]) if (col === slot.col) w.set(x, FLOOR + MURAL_LIFT + MURAL_H - 1 - row, z, ID[key]);
      const p = plaques.get(`${inner.wall},${inner.tan}`);
      if (p) p.forEach((digit, i) => w.set(x, FLOOR + p.length - i, z, ID[`um_num_${digit}`]));
    }
  }
  for (let i = 0; ; i++) { // the stepped roof
    const r = MOOT_R - ROOF_STEP * i;
    if (r <= SPINDLE) break;
    if (d <= r && d > r - ROOF_RING) w.set(x, top + 1 + i, z, ID.slate_tile);
  }
  for (const [side, glyph] of [[1, "up"], [-1, "flame"]]) bowlCell(w, x, z, u - side * BOWL_AT, v, side > 0, glyph);
  stairCell(w, x, z, u - HEART_STAIR[0], v - HEART_STAIR[1]);
}

/** The cells of each panel, by panel. */
const PANEL_CELLS = MURALS.map((_, i) => muralCells(i));

/**
 * Pure function. The number plaques under the panels: "wall,tan" -> digits (eights on top), under each panel's fifth column.
 *
 * @returns {Map<string, number[]>}
 * @example muralNumbers().get("3,6") // [1, 0] (the eighth panel)
 */
export function muralNumbers() {
  const out = new Map();
  for (let p = 0; p < MURALS.length; p++) out.set(`${Math.floor(p / 2)},${(p % 2 ? PANEL_START.right : PANEL_START.left) + 4}`, toEights(p + 1));
  return out;
}

/**
 * Command. One cell of a vote bowl (offset from its middle): a polished rim, tokens heaped high and spilling over in the UP bowl, a handful in
 * the STAY bowl, and a post with the bowl's glyph.
 */
function bowlCell(w, x, z, bu, bv, up, glyph) {
  const d = d8(bu, bv);
  if (d <= BOWL_R && d > BOWL_R - 1) w.set(x, FLOOR + 1, z, ID.polished);
  else if (d <= BOWL_R - 1) {
    if (up) { w.set(x, FLOOR + 1, z, ID.um_token); if (d <= 1) w.set(x, FLOOR + 2, z, ID.um_token); }
    else if ((bu === 0 && bv === 0) || (bu === 1 && bv === -1)) w.set(x, FLOOR + 1, z, ID.um_token);
  }
  if (up && SPILL.some(([a, b]) => a === bu && b === bv)) w.set(x, FLOOR + 1, z, ID.um_token);
  if (bu === 0 && bv === -BOWL_R - 2) { w.set(x, FLOOR + 1, z, ID.pillar); w.set(x, FLOOR + 2, z, ID[`um_word_${glyph}`]); }
}

/** Tokens spilt over the UP bowl's rim onto the floor (offsets from its middle). */
const SPILL = [[4, 0], [4, 1], [3, 3], [5, -1], [-4, 2], [0, 4]];

/** Command. One cell of the stair down to the Heart (offset from its newel): the hole in the floor with a low wall round it, the newel, the steps, the shaft wall down to the chamber's ceiling. */
function stairCell(w, x, z, du, dv) {
  const ring = Math.max(Math.abs(du), Math.abs(dv)), {ceil} = heartRows();
  if (ring > 2) return;
  if (ring === 2) {
    w.run(x, ceil, FLOOR - 1, z, ID.deep_brick);
    if (!(dv === -2 && du === 0)) w.set(x, FLOOR + 1, z, ID.wall_deep_brick); // a low wall round the hole, open on one side
    return;
  }
  for (let y = ceil; y <= FLOOR; y++) w.set(x, y, z, ring === 0 ? ID.pillar : stairStepAt(du, dv, y) ? ID.polished : y <= FLOOR - WATER_LINE ? ID.water_8 : 0);
}

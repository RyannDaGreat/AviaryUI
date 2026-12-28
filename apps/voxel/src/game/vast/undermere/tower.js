/**
 * Pell's Listening Tower (agents/plans/undermere2.md): an octagonal tower against the cavern wall in the Measure Hall's district, a stair round
 * a newel up to the Skyglass, a room under the roof with windows over the city, the sealed iron hatch in its ceiling, and over the hatch Pell's
 * shaft through the rock to the surface (a ladder up one side, a little glass-roofed cap on the ground above). When the Skyglass is opened
 * (runtime.js) the hatch goes and daylight fills the shaft and falls into the room (daylightCells).
 *
 * Tower frame: plan.js frameAt at TOWER_D (front v < 0 faces the middle of the city).
 */
import {ID} from "../../blocks.js";
import {makeFrame, turnFacing, rotateOffset} from "../../structures/kit.js";
import {SEA} from "../../constants.js";
import {d8} from "../kit.js";
import {skyglassFloor} from "./plan.js";

/** Octagon radii: the tower's outer wall, the Skyglass room's outer wall; the room's height inside; the shaft's ring (walls) round its 3 x 3 inside. */
const BODY_R = 4.5, ROOM_R = 7, ROOM_TALL = 6, SHAFT_WALL = 2;
/** The stair round the newel: the eight cells, one block up per step. */
const RING = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
/** Windows of the Skyglass room: rows over its floor, and how far across the front they reach. */
const WINDOW_ROWS = [2, 4], WINDOW_HALF = 2;
/** The cap over the shaft on the surface: its octagon radius and wall height. */
const CAP_R = 3, CAP_TALL = 3;
/** The Skyglass lever and the sky glyph over it (local u, v). */
export const SKY_LEVER = [-3, 1];

/** Pure function. Rows of the tower: base floor L, the room's floor and its ceiling (where the hatch is). */
export const towerRows = (site, tower) => { const floor = skyglassFloor(site); return {base: tower.L, floor, ceil: floor + ROOM_TALL + 1}; };

/**
 * Pure function. The hatch's cells (world [x, y, z]): the 3 x 3 in the room's ceiling under the shaft.
 *
 * @param {object} site @param {object} tower - plan.js layout `tower`
 * @returns {Array<[number, number, number]>}
 */
export function hatchCells(site, tower) {
  const {ceil} = towerRows(site, tower), out = [];
  for (let du = -1; du <= 1; du++) for (let dv = -1; dv <= 1; dv++) { const [x, z] = cellOf(tower, du, dv); out.push([x, ceil, z]); }
  return out;
}

/**
 * Pure function. The daylight's cells once the Skyglass is open (world [x, y, z]): the middle of the shaft from the cap down, through the
 * open hatch, to the room's floor.
 *
 * @param {object} site @param {object} tower
 * @returns {Array<[number, number, number]>}
 */
export function daylightCells(site, tower) {
  const {floor} = towerRows(site, tower), [x, z] = cellOf(tower, 0, 0), out = [];
  for (let y = floor + 1; y < site.shaftTop; y++) out.push([x, y, z]);
  return out;
}

/** Pure function. World cell of local (u, v) in the tower's frame. @example cellOf({x: 5, z: 5, rot: 0}, 1, 0) // [6, 5] */
const cellOf = (t, u, v) => { const [dx, dz] = rotateOffset(u, v, t.rot); return [t.x + dx, t.z + dz]; };

/** Command. Draws the tower, the room, the hatch, the shaft and the cap where they meet the writer. */
export function drawTower(site, w, tower) {
  const f = makeFrame(w, tower.x, tower.z, tower.rot), {base, floor, ceil} = towerRows(site, tower), R = Math.ceil(ROOM_R);
  for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) {
    const d = d8(u, v), ring = Math.max(Math.abs(u), Math.abs(v));
    if (d <= BODY_R) { // the body: thick walls round the newel and its ring of steps (every step rests on the newel or the wall)
      f.set(u, base, v, ID.polished);
      if (ring > 1) f.fill(u, base + 1, v, u, floor - 1, v, ID.deep_brick);
      else for (let y = base + 1; y < floor; y++) f.set(u, y, v, ring === 0 ? ID.pillar : stepAt(u, v, y - base) ? ID.polished : 0);
    }
    if (d <= ROOM_R) { // the Skyglass room, corbelled out over the body
      if (d > BODY_R) for (let k = 1; k <= 2; k++) if (d <= ROOM_R - k + 1) f.set(u, floor - k, v, ID.deep_brick);
      f.set(u, floor, v, ring <= 1 ? (ring === 0 ? ID.pillar : stepAt(u, v, floor - base) ? ID.polished : 0) : ID.polished);
      const wall = d > ROOM_R - 1, window = v <= -(ROOM_R - 1) && Math.abs(u) <= WINDOW_HALF;
      for (let y = floor + 1; y <= floor + ROOM_TALL; y++) f.set(u, y, v, wall ? (window && y - floor >= WINDOW_ROWS[0] && y - floor <= WINDOW_ROWS[1] ? ID.glass : ID.deep_brick) : 0);
      f.set(u, ceil, v, ring <= 1 ? ID.um_hatch : ID.deep_brick);
    }
    if (ring <= SHAFT_WALL) for (let y = ceil + 1; y <= site.shaftTop + CAP_TALL; y++) f.set(u, y, v, ring === SHAFT_WALL ? (y > site.shaftTop ? 0 : ID.deep_brick) : 0);
  }
  for (let y = ceil + 1; y < site.shaftTop; y++) f.set(0, y, 1, ID[`ladder_${"nesw"[turnFacing(0, f.rot)]}`]); // Pell's ladder, on the shaft's back wall
  f.fill(0, base + 1, -Math.floor(BODY_R), 0, base + 3, -2, 0); // the door, toward the city, through the thick wall to the first step
  f.set(SKY_LEVER[0], floor + 1, SKY_LEVER[1], ID.um_lever_off);
  f.set(-(ROOM_R - 1), floor + 3, SKY_LEVER[1], ID.um_word_sky);
  f.set(-1, floor + ROOM_TALL, -(ROOM_R - 1), ID.um_word_flame); f.set(0, floor + ROOM_TALL, -(ROOM_R - 1), ID.um_word_shut); // the Court's creed, over Pell's windows
  drawCap(f, site.shaftTop, site.shaftTop > SEA);
}

/** Pure function. Whether a stair ring cell (u, v) holds the step i blocks over the tower's floor. @example stepAt(-1, -1, 8) // true */
const stepAt = (u, v, i) => { const [ru, rv] = RING[i % RING.length]; return ru === u && rv === v; };

/** Command. The cap over Pell's shaft on the surface: a little octagon of deep brick round the shaft's mouth with a glass roof, and a door when it stands on dry land (at sea it stays shut, so the sea stays out of the shaft). */
function drawCap(f, top, dry) {
  for (let v = -CAP_R; v <= CAP_R; v++) for (let u = -CAP_R; u <= CAP_R; u++) {
    const d = d8(u, v);
    if (d > CAP_R) continue;
    if (Math.max(Math.abs(u), Math.abs(v)) > 1) f.set(u, top, v, ID.polished);
    f.fill(u, top + 1, v, u, top + CAP_TALL, v, d > CAP_R - 1 ? ID.deep_brick : 0);
    f.set(u, top + CAP_TALL + 1, v, ID.glass);
  }
  if (dry) f.fill(0, top + 1, -CAP_R, 0, top + 2, -CAP_R, 0);
}

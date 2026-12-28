/**
 * The landing station in the middle of each cube world's arrival face: a square pad a ship can set down on, a paved plaza round it, a small
 * kiosk with a lectern for every other world of the belt and one for home (so a visitor without a ship can always go home), a crate and a mast
 * with a light. Pure functions of the cell's offset from the pad's middle (pu, pv), in the face's canonical frame.
 */
import {CUBE_BOOKS} from "./worlds.js";

/** Half width of the pad (blocks): wide enough for the spaceship's landing feet (space/ship.js, about 9 by 19) with room to walk round. */
export const PAD_HALF = 12;
/** Paved ground beyond the pad, holding the kiosk (blocks). */
export const PAD_CLEAR = 10;
/** The kiosk: its walls (inclusive offsets from the pad middle), wall height. */
const KIOSK = {u0: -6, u1: 6, v0: -PAD_HALF - PAD_CLEAR + 1, v1: -PAD_HALF - 3}, KIOSK_WALL = 4;
/** The mast: offset from the pad middle and height. */
const MAST = [PAD_HALF + 4, -PAD_HALF - 4], MAST_HEIGHT = 12;

/**
 * Pure function. The next world of the belt after a world, round the ring (the Orbital Station and any id not in the belt lead to the first).
 * @example nextCube("moon") // "garden"
 * @example nextCube("titan") // "moon"
 * @example nextCube("station") // "moon"
 */
export const nextCube = id => CUBE_BOOKS[(CUBE_BOOKS.indexOf(id) + 1) % CUBE_BOOKS.length];

/**
 * Pure function. The pedestals of a world's kiosk: the book on to the next world of the belt, and home (so a visitor without a ship can always
 * go home). Linking books are rare, so a kiosk keeps two; every world of the belt is reached by going round.
 * @example kioskBooks("moon") // ["garden", "home"]
 * @example kioskBooks("station") // ["moon", "home"]
 */
export const kioskBooks = id => [nextCube(id), "home"];

/**
 * Pure function. What the station puts in one cell: a list of [height above the ground block, block key] (0 replaces the ground block).
 *
 * @param {number} pu @param {number} pv - integer offset of the cell from the pad middle
 * @param {string} id - cube world id
 * @returns {Array<[number, string]>}
 * @example padCell(5, 5, "moon")[0] // [0, "concrete_dark"]
 * @example padCell(PAD_HALF - 1, 0, "moon")[0] // [0, "hull_lit"]
 */
export function padCell(pu, pv, id) {
  const d = Math.max(Math.abs(pu), Math.abs(pv)), out = [];
  if (d <= PAD_HALF) {
    const ring = d === PAD_HALF - 1, light = ring && (pu === 0 || pv === 0 || Math.abs(pu) === Math.abs(pv));
    out.push([0, light ? "hull_lit" : ring || (d <= 2 && (pu === 0 || pv === 0)) ? "concrete" : "concrete_dark"]);
    for (let y = 1; y <= 4; y++) out.push([y, "air"]);
    return out;
  }
  const inKiosk = pu >= KIOSK.u0 && pu <= KIOSK.u1 && pv >= KIOSK.v0 && pv <= KIOSK.v1;
  out.push([0, inKiosk ? "hull_floor" : "pavers"]);
  for (let y = 1; y <= KIOSK_WALL + 3; y++) out.push([y, "air"]);
  if (pu === MAST[0] && pv === MAST[1]) { for (let y = 1; y < MAST_HEIGHT; y++) out.push([y, "fence"]); out.push([MAST_HEIGHT, "hull_lit"]); }
  if (!inKiosk) return out;
  const wall = pu === KIOSK.u0 || pu === KIOSK.u1 || pv === KIOSK.v0 || pv === KIOSK.v1;
  const door = pv === KIOSK.v1 && (pu === 0 || pu === -1);
  for (let y = 1; y <= KIOSK_WALL; y++) {
    if (wall && !(door && y <= 2)) out.push([y, y === 2 && !door && (pu % 3 === 0 || pv % 3 === 0) && !(pu === KIOSK.u0 && pv === KIOSK.v0) ? "glass" : "concrete_panel"]);
  }
  out.push([KIOSK_WALL + 1, Math.abs(pu - KIOSK.u0) <= 0 || Math.abs(pu - KIOSK.u1) <= 0 ? "hull_dark" : "concrete"]);
  // lecterns along the back wall
  const books = kioskBooks(id), back = KIOSK.v0 + 1;
  books.forEach((b, i) => { const u = -2 + i * 4; if (pu === u && pv === back) out.push([1, `link_book_${b}`]); });
  if (pu === KIOSK.u1 - 1 && pv === KIOSK.v1 - 1) out.push([1, "crate"]);
  if (pu === KIOSK.u0 + 1 && pv === KIOSK.v1 - 1) out.push([1, "hull_console"]);
  if (pu === 0 && pv === Math.round((KIOSK.v0 + KIOSK.v1) / 2)) out.push([KIOSK_WALL, "lamp_pendant_white"]);
  return out;
}

/** Pure function. Spawn spot on the pad (feet, chart cell of the default chart) for a floor height. @example padSpawn(46) // [0.5, 47, 4.5] */
export const padSpawn = y => [0.5, y + 1, 4.5];

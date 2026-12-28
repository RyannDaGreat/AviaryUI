/**
 * The beam station: a small building on the ground under the ship's saucer, with a three by three beam pad in its floor (standing on it
 * sends you up to the ship's beam room; ship/runtime.js), a console, a skylight over the pad to see the ship through, and a mast with a
 * light so it can be found from far off. Drawn into the surface columns with the column writer, in world cells, from the site alone.
 */
import {ID} from "../../blocks.js";

/** Half width of the building (walls at +-HALF), wall height, and how high the mast reaches over the roof. */
export const STATION = {half: 5, walls: 4, mast: 5};
/** Cells round the building cleared of trees and plants, and how high over the floor they are cleared. */
const CLEAR_MARGIN = 2, CLEAR_HEIGHT = 12;
/** The path in front of the door: its length (cells south of the wall). */
const PATH_LENGTH = 3;

/**
 * Pure function. The highest y the station uses, for the column heights (terrain.js) and the site box.
 *
 * @param {{y: number}} st - the site's station
 * @example stationTop({y: 60}) // 70
 */
export const stationTop = st => st.y + STATION.walls + 1 + STATION.mast;

/**
 * Pure function. The world rectangle [x0, z0, x1, z1] the station draws in (with its cleared margin and the path).
 *
 * @example stationRect({x: 100, z: 200}) // [93, 193, 107, 210]
 */
export const stationRect = st => [st.x - STATION.half - CLEAR_MARGIN, st.z - STATION.half - CLEAR_MARGIN, st.x + STATION.half + CLEAR_MARGIN, st.z + STATION.half + PATH_LENGTH + CLEAR_MARGIN];

/**
 * Pure function. Where a visitor stands in the station: feet cell south of the pad, looking north at it, and the pad's middle.
 *
 * @example stationSpots({x: 100, y: 60, z: 200}).pad // [100, 61, 200]
 */
export const stationSpots = st => ({pad: [st.x, st.y + 1, st.z], stand: [st.x, st.y + 1, st.z + 3], door: [st.x, st.y + 1, st.z + STATION.half + 1]});

/**
 * Command. Draws the station into a column writer.
 *
 * @param {{x: number, y: number, z: number, base: number}} st - the site's station: middle, floor y, lowest ground under it
 * @param {object} w - vast/kit.js columnWriter
 */
export function drawStation(st, w) {
  const {x, y, z, base} = st, {half, walls, mast} = STATION, roof = y + walls + 1;
  const [rx0, rz0, rx1, rz1] = stationRect(st);
  w.fill(rx0, y + 1, rz0, rx1, y + CLEAR_HEIGHT, rz1, 0);
  w.fill(x - half, base, z - half, x + half, y - 1, z + half, ID.hull_dark);
  w.fill(x - 1, base, z + half + 1, x + 2, y, z + half + PATH_LENGTH, ID.hull_dark);
  w.fill(x - 1, y, z + half + 1, x + 2, y, z + half + PATH_LENGTH, ID.hull_floor);
  w.fill(x - half, y, z - half, x + half, y, z + half, ID.hull_floor);
  w.fill(x - half, y + 1, z - half, x + half, roof - 1, z + half, ID.hull_plate);
  w.fill(x - half + 1, y + 1, z - half + 1, x + half - 1, roof - 1, z + half - 1, 0);
  for (const sx of [-half, half]) for (const sz of [-half, half]) w.fill(x + sx, y, z + sz, x + sx, roof, z + sz, ID.hull_dark);
  w.fill(x - half, roof, z - half, x + half, roof, z + half, ID.hull_plate);
  w.fill(x - 1, roof, z - 1, x + 1, roof, z + 1, ID.glass);
  for (const s of [-1, 1]) {
    w.fill(x + s * half, y + 2, z - 2, x + s * half, y + 3, z + 2, ID.glass);
    w.set(x + s * (half - 2), roof, z - (half - 2), ID.hull_lit); w.set(x + s * (half - 2), roof, z + half - 2, ID.hull_lit);
  }
  w.fill(x - 1, y, z - 1, x + 1, y, z + 1, ID.ship_beam_pad);
  w.fill(x - 1, y + 1, z - half + 1, x + 1, y + 1, z - half + 1, ID.hull_console);
  w.mb("door_auto", x, y + 1, z + half, 2);
  w.fill(x + half, roof + 1, z - half, x + half, roof + mast - 1, z - half, ID.hull_dark);
  w.set(x + half, roof + mast, z - half, ID.hull_lit);
}

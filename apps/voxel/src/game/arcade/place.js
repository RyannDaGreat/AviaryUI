/**
 * Where the generators stand arcade cabinets: a row of them with gaps between (the Galleria mall's upper gallery, the theme park's arcade stall). The
 * rows are written through a frame (structures/kit.js `makeFrame`), so they turn with the building.
 */
import {ID} from "../blocks.js";
import {cabinetKey, pickCabinets} from "./cabinets.js";

/** Pure function. The block id of a cabinet in a facing. @example cabinetId("pinball", 0) === ID.arcade_cab_pinball */
export const cabinetId = (gameId, facing) => ID[cabinetKey(gameId, facing)];

/**
 * Pure function. The cells of a straight row: `count` cabinets `step` cells apart along one axis, starting at `from`. A step of 2 leaves a cell between each.
 *
 * @param {number[]} from - [u, v] of the first cabinet
 * @param {number[]} along - [du, dv] unit step of the axis
 * @param {number} count
 * @param {number} step - cells from one cabinet to the next
 * @returns {number[][]} [[u, v], ...]
 *
 * @example rowCells([7, -3], [0, 1], 4, 2) // [[7, -3], [7, -1], [7, 1], [7, 3]]
 * @example rowCells([0, 0], [1, 0], 2, 1) // [[0, 0], [1, 0]]
 */
export const rowCells = (from, along, count, step) => Array.from({length: count}, (_, i) => [from[0] + along[0] * step * i, from[1] + along[1] * step * i]);

/**
 * Command. Stands a row of cabinets on the floor at height y (the cell the cabinet fills), every front looking along local facing `facing`.
 *
 * @param {object} f - frame (structures/kit.js makeFrame)
 * @param {number} y - world y of the cabinet cells
 * @param {number[][]} cells - local [u, v] of each cabinet
 * @param {number} facing - local facing of the fronts (0 north, 1 east, 2 south, 3 west)
 * @param {number} seed - chooses which games stand here
 */
export function drawCabinetRow(f, y, cells, facing, seed) {
  pickCabinets(seed, cells.length).forEach((cabinet, i) => f.set(cells[i][0], y, cells[i][1], cabinetId(cabinet.id, f.face(facing))));
}

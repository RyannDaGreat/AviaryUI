/**
 * Box models for doors, gates, hatches and window shutters of the third wave. Same rules as devices.js: pure functions that return boxes
 * [x0, y0, z0, x1, y1, z1, tile spec] in 16ths of a block, only tiles that already exist, a face shows the part of its tile that lies at its place in the cell.
 *
 * A door of these kinds is a block that is there or is air (the dial, lock, key and chamber doors, the gates of the keeps and the lab): opening one replaces the
 * block by air, closing replaces air by the block. Nothing here changes that. The collision of a closed door must stay the whole cell, whatever the picture shows,
 * so these models are registered with `solidCell` (shapes/fixtures.js): the visible boxes are relief, the collision box is the cube.
 */
import {signBoxes, sunk, proud} from "./devices.js";

const IRON = "age_iron", STEEL = "fm_steel";

/**
 * Pure function. A slab door that can be read from all four sides (key doors, locks, seals): a plate core two pixels in from every side wearing the block's own
 * pictures, posts, rails and a raised boss of the picture on each side.
 *
 * @param {{faces: object, frame: string}} s - the six faces of the block's own tiles and the frame tile
 * @returns {Array}
 *
 * @example slabDoorBoxes({faces: {top: "t", bottom: "t", "+x": "a", "-x": "b", "+z": "c", "-z": "d"}, frame: "age_iron"}).length // 11
 */
export function slabDoorBoxes({faces, frame}) {
  const boss = (x0, y0, z0, x1, y1, z1, face) => [x0, y0, z0, x1, y1, z1, {all: frame, [face]: faces[face]}];
  return [
    ...signBoxes({faces, frame}),
    boss(4, 3, 1, 12, 13, 2, "-z"), boss(4, 3, 14, 12, 13, 15, "+z"), boss(1, 3, 4, 2, 13, 12, "-x"), boss(14, 3, 4, 15, 13, 12, "+x"),
  ];
}

/**
 * Pure function. A cage gate that looks the same from every side: rods in the corners and the middle of every side, a ring of bars at the top and at the foot.
 *
 * @param {string} tile - the block's own tile
 * @returns {Array}
 *
 * @example cageGateBoxes("cage_bars").length // 16
 */
export function cageGateBoxes(tile) {
  const m = {all: tile}, RODS = [[0, 0], [7, 0], [14, 0], [0, 7], [14, 7], [0, 14], [7, 14], [14, 14]];
  const ring = y => [[2, y, 0, 14, y + 2, 2, m], [2, y, 14, 14, y + 2, 16, m], [0, y, 2, 2, y + 2, 14, m], [14, y, 2, 16, y + 2, 14, m]];
  return [...RODS.map(([x, z]) => [x, 2, z, x + 2, 14, z + 2, m]), ...ring(0), ...ring(14)];
}

/**
 * Pure function. A hatch in a ceiling: the ceiling stone flush round a socket three pixels deep and a hatch plate in it showing the block's hatch picture.
 *
 * @param {{wall: string, hatch: string}} s - the ceiling tile and the hatch picture (the block's own bottom tile)
 * @returns {Array}
 *
 * @example ceilingHatchBoxes({wall: "lab_panel_dark", hatch: "lab_hatch"}).length // 7
 */
export function ceilingHatchBoxes({wall, hatch}) {
  const w = {all: wall};
  return [
    [0, 3, 0, 16, 16, 16, w], [0, 0, 0, 16, 3, 2, w], [0, 0, 14, 16, 3, 16, w], [0, 0, 2, 2, 3, 14, w], [14, 0, 2, 16, 3, 14, w],
    [3, 1, 3, 13, 3, 13, {all: wall, bottom: hatch}], [6, 0, 6, 10, 1, 10, {all: STEEL}],
  ];
}

/**
 * Pure function. A hatch on a roof: a body, a raised ring and a lid wearing the block's own hatch picture on top, with a hand wheel.
 *
 * @param {{side: string, top: string}} s - the hull tile and the hatch picture
 * @returns {Array}
 *
 * @example roofHatchBoxes({side: "hull_dark", top: "site_hatch"}).length // 4
 */
export function roofHatchBoxes({side, top}) {
  return [[0, 0, 0, 16, 11, 16, {all: side}], [1, 11, 1, 15, 13, 15, {all: side}], [2, 13, 2, 14, 15, 14, {side, top, bottom: side}], [6, 15, 6, 10, 16, 10, {all: IRON}]];
}

/**
 * Pure function. A lift door in a wall with its front on -z: the wall flush round the opening, two leaves of the door picture meeting in the middle with a seam,
 * and a steel frame.
 *
 * @param {{wall: string, door: string}} s - the wall tile and the tile of the door picture
 * @returns {Array}
 *
 * @example liftDoorBoxes({wall: "lim_wallpaper", door: "lim_elevator"}).length // 7
 */
export function liftDoorBoxes({wall, door}) {
  return [...sunk(wall, [1, 0, 15, 15], 4), proud([2, 0, 8, 14], 1, 4, door, STEEL), proud([8, 0, 14, 14], 1, 4, door, STEEL), [7, 0, 1, 9, 14, 2, {all: IRON}]];
}

/**
 * Pure function. A window shutter in a wall with its front on -z: the wall's back, a frame, and five slats. The first `open` slats stand on edge, the others lie
 * flat and shut.
 *
 * @param {string} tile - the block's own tile
 * @param {number} open - how many slats are open (0..5)
 * @returns {Array}
 *
 * @example shutterBoxes("age_shutter_0", 0).length // 10
 * @example shutterBoxes("age_shutter_2", 2).filter(b => b[5] - b[2] === 2).length // 2
 */
export function shutterBoxes(tile, open) {
  const m = {all: tile};
  return [
    [0, 0, 10, 16, 16, 16, m], [0, 0, 0, 16, 2, 10, m], [0, 14, 0, 16, 16, 10, m], [0, 2, 0, 2, 14, 10, m], [14, 2, 0, 16, 14, 10, m],
    ...[0, 1, 2, 3, 4].map(i => i < open ? [2, 2 + i * 2, 5, 14, 4 + i * 2, 7, m] : [2, 2 + i * 2, 3, 14, 4 + i * 2, 9, m]),
  ];
}

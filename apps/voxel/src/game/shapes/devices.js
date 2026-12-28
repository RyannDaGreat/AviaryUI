/**
 * Box models for the third wave of shaped blocks: devices that stand in or on a wall (outlets, call buttons, breaker panels, vending machines, directories,
 * store sign bands, chamber and glyph signs, hidden levers, a notice board) and the mirror of the Mirror Mere. Same rules as models.js and props.js: every
 * function is pure and returns boxes [x0, y0, z0, x1, y1, z1, tile spec] in 16ths of a block; only tiles that already exist are named (no new tile layer).
 *
 * A wall device is drawn with its front on -z and its back at z = 16 (the wall behind it). A block cannot stick out of its own cell, so a device sits in a
 * recess: the wall tile stays flush around a rectangle that is sunk a few pixels (`sunk`), and the device parts rise from the bottom of the recess to the wall
 * plane (`proud`). A face shows the part of its tile that lies at its place in the cell, so a raised box over the picture of a button shows that button.
 * Tile rows count from the top: tile row r is cell height y = 15 - r.
 */

const STEEL = "fm_steel", IRON = "age_iron", BRASS = "age_brass";

/**
 * Pure function. A wall cell with a rectangle sunk into it: the wall tile is flush all round the rectangle and the rectangle's floor is `depth` pixels back.
 * The boxes fill the whole cell, so it blocks light and sight like the wall it replaces.
 *
 * @param {string} wall - tile of the wall and of the recess floor
 * @param {number[]} rect - [x0, y0, x1, y1] of the recess in 16ths
 * @param {number} depth - how far the recess floor lies behind the wall plane
 * @returns {Array}
 *
 * @example sunk("w", [4, 0, 12, 9], 2) // [[0, 9, 0, 16, 16, 16, {all: "w"}], [0, 0, 0, 4, 9, 16, {all: "w"}], [12, 0, 0, 16, 9, 16, {all: "w"}], [4, 0, 2, 12, 9, 16, {all: "w"}]]
 */
export function sunk(wall, [x0, y0, x1, y1], depth) {
  const w = {all: wall};
  return [
    ...(y0 > 0 ? [[0, 0, 0, 16, y0, 16, w]] : []), ...(y1 < 16 ? [[0, y1, 0, 16, 16, 16, w]] : []),
    ...(x0 > 0 ? [[0, y0, 0, x0, y1, 16, w]] : []), ...(x1 < 16 ? [[x1, y0, 0, 16, y1, 16, w]] : []),
    [x0, y0, depth, x1, y1, 16, w],
  ];
}

/**
 * Pure function. A box over a rectangle of the front picture between two depths: its front shows that part of `front`, its other faces `trim`.
 *
 * @param {number[]} rect - [x0, y0, x1, y1] in 16ths
 * @param {number} z0 @param {number} z1 - depths (z0 nearer the viewer)
 * @param {string} front - tile of the picture
 * @param {string} trim - tile of the sides
 * @returns {Array} one box
 *
 * @example proud([6, 1, 10, 7], 0, 2, "outlet", "wall") // [6, 1, 0, 10, 7, 2, {all: "wall", "-z": "outlet"}]
 */
export const proud = ([x0, y0, x1, y1], z0, z1, front, trim) => [x0, y0, z0, x1, y1, z1, {all: trim, "-z": front}];

/**
 * Pure function. A wall outlet: wallpaper flush round a small recess, the cover plate in it and the socket one step nearer.
 *
 * @param {{wall: string, plate: string}} s - the wallpaper tile and the tile of the outlet picture
 * @returns {Array}
 *
 * @example outletBoxes({wall: "lim_wallpaper", plate: "lim_outlet"}).length // 6
 */
export function outletBoxes({wall, plate}) {
  return [...sunk(wall, [4, 0, 12, 9], 3), proud([6, 1, 10, 7], 1, 3, plate, wall), proud([7, 2, 9, 6], 0, 1, plate, STEEL)];
}

/**
 * Pure function. A call button plate of a lift: a steel plate in a recess with a lit button over a dark one.
 *
 * @param {{wall: string, plate: string}} s - the wall tile and the tile of the call button picture
 * @returns {Array}
 *
 * @example callBoxes({wall: "lim_wallpaper", plate: "lim_call"}).length // 8
 */
export function callBoxes({wall, plate}) {
  return [...sunk(wall, [5, 2, 11, 13], 3), proud([6, 4, 10, 11], 1, 3, plate, STEEL), proud([7, 8, 9, 10], 0, 1, plate, STEEL), proud([7, 5, 9, 7], 0, 1, plate, STEEL)];
}

/**
 * Pure function. A breaker panel: a dark metal recess, a grey box in it with two rows of switches proud of it and a hazard stripe along the foot.
 *
 * @param {{metal: string, panel: string}} s - the dark metal tile and the tile of the panel picture
 * @returns {Array}
 *
 * @example breakerBoxes({metal: "lim_dark_metal", panel: "lim_breaker"}).length // 5
 */
export function breakerBoxes({metal, panel}) {
  return [
    ...sunk(metal, [0, 0, 16, 16], 4), proud([0, 0, 16, 16], 1, 4, panel, metal),
    proud([3, 10, 13, 12], 0, 1, panel, IRON), proud([3, 5, 13, 7], 0, 1, panel, IRON), proud([2, 1, 14, 2], 0, 1, panel, IRON),
  ];
}

/**
 * Pure function. A vending machine half: a red body, a sign band and a coin panel proud of it, a tray with a lip (lower half) or a glass front with a frame, shelf
 * rails and a keypad (upper half). The two halves stack into one tall machine.
 *
 * @param {{side: string, front: string, upper: boolean}} s - the body tile, the front picture and whether it is the upper half
 * @returns {Array}
 *
 * @example vendingBoxes({side: "lim_vending_side", front: "lim_vending_lo", upper: false}).length // 10
 * @example vendingBoxes({side: "lim_vending_side", front: "lim_vending_hi", upper: true}).length // 11
 */
export function vendingBoxes({side, front, upper}) {
  const body = [1, 0, 3, 15, 16, 16, {all: side, "-z": front}];
  if (!upper) return [
    body, proud([2, 12, 11, 16], 2, 3, front, side), proud([12, 11, 15, 15], 1, 3, front, side),
    proud([2, 2, 12, 3], 1, 3, front, side), proud([2, 8, 12, 9], 1, 3, front, side), proud([2, 3, 3, 8], 1, 3, front, side), proud([11, 3, 12, 8], 1, 3, front, side),
    proud([5, 4, 9, 7], 2, 3, front, side), proud([1, 0, 15, 2], 0, 3, front, side), proud([3, 9, 11, 10], 2, 3, front, side),
  ];
  return [
    body, proud([2, 1, 11, 2], 2, 3, front, side), proud([2, 14, 11, 15], 2, 3, front, side), proud([2, 1, 3, 15], 2, 3, front, side), proud([10, 1, 11, 15], 2, 3, front, side),
    proud([2, 10, 11, 11], 1, 3, front, side), proud([2, 6, 11, 7], 1, 3, front, side), proud([2, 2, 11, 3], 1, 3, front, side),
    proud([12, 8, 15, 13], 1, 3, front, side), proud([13, 9, 14, 12], 0, 1, front, side), proud([0, 15, 16, 16], 0, 3, front, side),
  ];
}

/**
 * Pure function. A mall directory: a steel bezel flush with the wall round a map recessed three pixels, with the "you are here" marker proud of the map.
 *
 * @param {{steel: string, map: string}} s - the steel tile and the tile of the map picture
 * @returns {Array}
 *
 * @example directoryBoxes({steel: "mall_steel", map: "mall_directory"}).length // 6
 */
export function directoryBoxes({steel, map}) {
  return [
    [0, 0, 3, 16, 16, 16, {all: steel, "-z": map}], [0, 0, 0, 16, 1, 3, {all: steel}], [0, 15, 0, 16, 16, 3, {all: steel}], [0, 1, 0, 1, 15, 3, {all: steel}], [15, 1, 0, 16, 15, 3, {all: steel}],
    proud([11, 10, 14, 13], 1, 3, map, steel),
  ];
}

/**
 * Pure function. A store sign band: dark rails flush at the top and bottom, the lit board behind them and a bright strip of lettering proud of it.
 *
 * @param {string} tile - the block's own tile
 * @returns {Array}
 *
 * @example bandBoxes("mall_band_teal").length // 4
 */
export function bandBoxes(tile) {
  return [[0, 0, 3, 16, 16, 16, {all: tile}], [0, 13, 0, 16, 16, 3, {all: tile}], [0, 0, 0, 16, 3, 3, {all: tile}], proud([0, 6, 16, 10], 1, 3, tile, tile)];
}

/**
 * Pure function. A sign that can be read from all four sides (a chamber number, a glyph plaque): a plate core 2 pixels in from every side wearing the block's
 * own pictures, with rails above and below and posts in the corners. It stands in a wall that runs either way.
 *
 * @param {{faces: object, frame: string}} s - the six faces of the block's own tiles ({"+x", "-x", top, bottom, "+z", "-z"}) and the frame tile
 * @returns {Array}
 *
 * @example signBoxes({faces: {top: "t", bottom: "t", "+x": "a", "-x": "b", "+z": "c", "-z": "d"}, frame: "fm_steel"}).length // 7
 */
export function signBoxes({faces, frame}) {
  const f = {all: frame};
  return [[2, 1, 2, 14, 15, 14, faces], [0, 0, 0, 16, 1, 16, f], [0, 15, 0, 16, 16, 16, f], [0, 1, 0, 2, 15, 2, f], [14, 1, 0, 16, 15, 2, f], [0, 1, 14, 2, 15, 16, f], [14, 1, 14, 16, 15, 16, f]];
}

/**
 * Pure function. A porthole with its window facing -z: a square steel ring the thickness of the hull and a pane of the block's own glass tile in the middle.
 * The ring wears the tile's rust border, the pane its translucent green. Nothing stops light (the glass lets it through, as before).
 *
 * @param {string} tile - the block's own tile
 * @returns {Array}
 *
 * @example portholeBoxes("lt_porthole").length // 5
 */
export function portholeBoxes(tile) {
  const m = {all: tile};
  return [[0, 0, 2, 16, 2, 14, m], [0, 14, 2, 16, 16, 14, m], [0, 2, 2, 2, 14, 14, m], [14, 2, 2, 16, 14, 14, m], [2, 2, 6, 14, 14, 10, m]];
}

/**
 * Pure function. A hidden lever stone in a dungeon wall: the stone is flush round a niche three pixels deep, and the handprint slab sits in it. A lever that
 * waits stands out of the niche to the wall plane; a lever that is pushed in sits one pixel from the bottom of the niche.
 *
 * @param {string} tile - the block's own tile (wall stone with the handprint)
 * @param {boolean} pushed - the lever is pushed in
 * @returns {Array}
 *
 * @example leverStoneBoxes("hand", false).at(-1) // [3, 3, 0, 13, 13, 3, {all: "hand"}]
 * @example leverStoneBoxes("hand", true).at(-1) // [3, 3, 2, 13, 13, 3, {all: "hand"}]
 */
export function leverStoneBoxes(tile, pushed) {
  return [...sunk(tile, [2, 2, 14, 14], 3), [3, 3, pushed ? 2 : 0, 13, 13, 3, {all: tile}]];
}

/**
 * Pure function. A mirror of the Mirror Mere on a stand: a foot, a stem, a plate that shows the mirror picture on its top and a frame ring round it, one pixel
 * proud of the glass.
 *
 * @param {{frame: string, glass: string}} s - the frame tile and the tile of the mirror picture
 * @returns {Array}
 *
 * @example mirrorBoxes({frame: "age_mirror_frame", glass: "age_mirror_a"}).length // 7
 */
export function mirrorBoxes({frame, glass}) {
  const f = {all: frame};
  return [
    [3, 0, 3, 13, 2, 13, f], [6, 2, 6, 10, 6, 10, f], [2, 6, 2, 14, 10, 14, {side: frame, top: glass, bottom: frame}],
    [1, 6, 1, 15, 11, 2, f], [1, 6, 14, 15, 11, 15, f], [1, 6, 2, 2, 11, 14, f], [14, 6, 2, 15, 11, 14, f],
  ];
}

/**
 * Pure function. A notice board on two posts with its front on -z: two posts, the board with its picture, a plank frame one pixel proud of it and two papers
 * pinned on it.
 *
 * @param {{wood: string, face: string, paper: string}} s - plank tile, the tile of the board's face and the tile of a pinned paper
 * @returns {Array}
 *
 * @example boardBoxes({wood: "oak_planks", face: "townboard_face", paper: "age_paper"}).length // 9
 */
export function boardBoxes({wood, face, paper}) {
  const w = {all: wood};
  return [
    [2, 0, 9, 4, 8, 11, w], [12, 0, 9, 14, 8, 11, w], [1, 7, 7, 15, 15, 9, {all: wood, "-z": face}],
    [0, 6, 6, 16, 7, 10, w], [0, 15, 6, 16, 16, 10, w], [0, 7, 6, 1, 15, 10, w], [15, 7, 6, 16, 15, 10, w],
    [3, 10, 6, 6, 13, 7, {all: paper}], [9, 9, 6, 12, 12, 7, {all: paper}],
  ];
}

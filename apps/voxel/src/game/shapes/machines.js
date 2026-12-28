/**
 * Box models for the third wave, machines and their parts: a ship console, a reactor core, tyres and tracks, test lab emitter and lift, the Undermere winch,
 * weight and wick well, a beam pad, a thruster, a heart cage, hull ribs, a radiator, a porcelain insulator, a coil, cars, a gate frame, a barricade, scaffolding.
 * Same rules as models.js and props.js: every function is pure and returns boxes [x0, y0, z0, x1, y1, z1, tile spec] in 16ths of a block; only tiles that already
 * exist are named (no new tile layer). A model with a front is drawn with its front on -z. A face shows the part of its tile that lies at its place in the cell.
 */
import {octagon} from "./models.js";

const IRON = "age_iron", BRASS = "age_brass", STEEL = "fm_steel", DARK = "hull_dark", PLATE = "hull_plate", GLASS = "lab_glass";

/**
 * Pure function. A ship console with its front on -z: a cabinet, two steps that slope up to the back, a screen on top showing the block's own picture, and
 * three buttons on the desk.
 *
 * @param {string} tile - the block's own tile (the screen)
 * @returns {Array}
 *
 * @example hullConsoleBoxes("hull_console").length // 8
 */
export function hullConsoleBoxes(tile) {
  const hull = {all: DARK};
  return [
    [0, 0, 3, 16, 7, 16, {all: PLATE}], [0, 7, 6, 16, 9, 16, hull], [0, 9, 9, 16, 11, 16, hull], [1, 10, 11, 15, 16, 13, {all: DARK, "-z": tile}], [0, 0, 1, 16, 2, 3, hull],
    [3, 9, 7, 5, 10, 9, {all: "plaster_red"}], [7, 9, 7, 9, 10, 9, {all: "plaster_green"}], [11, 9, 7, 13, 10, 9, {all: BRASS}],
  ];
}

/**
 * Pure function. A reactor core: a glowing rod the height of the cell in a cage of four corner posts, with a ring at the top and the foot.
 *
 * @param {string} tile - the block's own glowing tile
 * @returns {Array}
 *
 * @example coreBoxes("core_glow").length // 7
 */
export function coreBoxes(tile) {
  const iron = {all: IRON};
  return [[4, 0, 4, 12, 16, 12, {all: tile}], [1, 0, 1, 15, 2, 15, iron], [1, 14, 1, 15, 16, 15, iron], ...[[1, 1], [13, 1], [1, 13], [13, 13]].map(([x, z]) => [x, 2, z, x + 2, 14, z + 2, iron])];
}

/**
 * Pure function. A tank track plate: a plate with four cleats across it, raised above the plate.
 *
 * @param {string} tile - the block's own tile
 * @returns {Array}
 *
 * @example trackBoxes("tread_tile").length // 5
 */
export function trackBoxes(tile) {
  return [[0, 0, 0, 16, 11, 16, {all: tile}], ...[1, 5, 9, 13].map(z => [0, 11, z, 16, 14, z + 2, {all: tile}])];
}

/**
 * Pure function. A tyre with its axle along x: a ring of eight boxes round a hole, a steel hub and a stub of axle. Seen from the side (the +x and -x faces) it
 * wears the block's hub tile, round the rim it wears the tread.
 *
 * @param {{hub: string, tread: string}} s - the block's own side tile (hub) and tread tile
 * @returns {Array}
 *
 * @example tireBoxes({hub: "tire_tile", tread: "tire_tread"}).length // 10
 */
export function tireBoxes({hub, tread}) {
  const t = {side: tread, top: tread, bottom: tread, "+x": hub, "-x": hub};
  return [
    [2, 13, 5, 14, 16, 11, t], [2, 0, 5, 14, 3, 11, t], [2, 5, 13, 14, 11, 16, t], [2, 5, 0, 14, 11, 3, t],
    [2, 10, 10, 14, 13, 13, t], [2, 10, 3, 14, 13, 6, t], [2, 3, 10, 14, 6, 13, t], [2, 3, 3, 14, 6, 6, t],
    [4, 5, 5, 12, 11, 11, {all: STEEL}], [0, 7, 7, 16, 9, 9, {all: IRON}],
  ];
}

/**
 * Pure function. The test lab's bridge emitter: a base plate, a short post and a head whose top wears the block's own glowing square.
 *
 * @param {{side: string, top: string}} s - the block's own tiles
 * @returns {Array}
 *
 * @example emitterBoxes({side: "lab_node_side", top: "lab_node_top"}).length // 5
 */
export function emitterBoxes({side, top}) {
  return [[1, 0, 1, 15, 4, 15, {side, top: side, bottom: side}], [6, 4, 6, 10, 8, 10, {all: IRON}], [3, 8, 3, 13, 14, 13, {side, top: side, bottom: side}], [4, 14, 4, 12, 15, 12, {side, top, bottom: side}], [6, 9, 2, 10, 12, 3, {all: top}]];
}

/**
 * Pure function. The Undermere wick well: a brass plinth, a stem, a bowl whose top is the block's own flame tile, and a wick over it.
 *
 * @param {{top: string}} s - the block's own top tile (the cold or the lit lamp)
 * @returns {Array}
 *
 * @example wellBoxes({top: "age_lamp_off"}).length // 6
 */
export function wellBoxes({top}) {
  const b = {all: BRASS};
  return [[2, 0, 2, 14, 3, 14, b], [5, 3, 5, 11, 7, 11, b], [2, 7, 2, 14, 11, 14, {side: BRASS, top, bottom: BRASS}], [1, 11, 1, 15, 13, 3, b], [7, 11, 7, 9, 15, 9, {all: top}], [3, 7, 3, 13, 8, 13, {all: IRON}]];
}

/**
 * Pure function. The Undermere winch: an iron base, two uprights, a drum between them wearing the block's own wheel tile on its ends and a crank handle.
 *
 * @param {{wheel: string}} s - the block's own wheel tile
 * @returns {Array}
 *
 * @example winchBoxes({wheel: "age_wheel"}).length // 7
 */
export function winchBoxes({wheel}) {
  const i = {all: IRON};
  return [[0, 0, 0, 16, 2, 16, i], [1, 2, 3, 3, 13, 13, i], [13, 2, 3, 15, 13, 13, i], [3, 4, 4, 13, 12, 12, {side: wheel, top: BRASS, bottom: BRASS, "+x": IRON, "-x": IRON}], [3, 11, 4, 13, 12, 12, {all: BRASS}], [15, 6, 7, 16, 8, 9, i], [15, 4, 7, 16, 10, 8, {all: BRASS}]];
}

/**
 * Pure function. The Undermere counterweight: an iron block with a lifting eye on top.
 *
 * @param {string} tile - the block's own iron tile
 * @returns {Array}
 *
 * @example weightBoxes("age_iron").length // 5
 */
export function weightBoxes(tile) {
  const m = {all: tile};
  return [[1, 0, 1, 15, 3, 15, m], [2, 3, 2, 14, 11, 14, m], [3, 11, 3, 13, 12, 13, {all: BRASS}], [6, 12, 6, 10, 14, 10, m], [5, 14, 7, 11, 16, 9, m]];
}

/**
 * Pure function. A beam pad: a base slab and a raised plate wearing the block's glowing top, with a rim and four lights at the corners.
 *
 * @param {{side: string, top: string}} s - the block's own tiles
 * @returns {Array}
 *
 * @example beamPadBoxes({side: "hull_dark", top: "core_glow"}).length // 7
 */
export function beamPadBoxes({side, top}) {
  const m = {all: side};
  return [[0, 0, 0, 16, 10, 16, m], [1, 10, 1, 15, 12, 15, {side, top, bottom: side}], [0, 10, 0, 16, 11, 1, m], [0, 10, 15, 16, 11, 16, m], [0, 10, 1, 1, 11, 15, m], [15, 10, 1, 16, 11, 15, m], [6, 12, 6, 10, 13, 10, {all: top}]];
}

/**
 * Pure function. A ship thruster: a housing, a flared nozzle and a rim round the exhaust; the exhaust face (+z) wears the block's own glow.
 *
 * @param {{side: string, back: string}} s - the hull tile and the tile of the exhaust
 * @returns {Array}
 *
 * @example thrusterBoxes({side: "hull_dark", back: "space_thruster"}).length // 7
 */
export function thrusterBoxes({side, back}) {
  const m = {all: side};
  return [[2, 2, 0, 14, 14, 8, m], [3, 3, 8, 13, 13, 11, {all: STEEL}], [2, 2, 11, 14, 14, 13, m], [4, 4, 13, 12, 12, 16, {side: STEEL, "+z": back}], [0, 5, 2, 2, 11, 6, m], [14, 5, 2, 16, 11, 6, m], [5, 0, 2, 11, 2, 6, m]];
}

/**
 * Pure function. The Heart's core cage of the Undermere: a glowing core the height of the cell in an iron grate of four posts and rings.
 *
 * @param {string} tile - the block's own core tile
 * @returns {Array}
 *
 * @example heartBoxes("um_heart_cold").length // 8
 */
export function heartBoxes(tile) {
  const i = {all: IRON};
  return [[4, 0, 4, 12, 16, 12, {all: tile}], ...[[0, 0], [13, 0], [0, 13], [13, 13]].map(([x, z]) => [x, 0, z, x + 3, 16, z + 3, i]), [0, 3, 0, 16, 4, 16, i], [0, 7, 0, 16, 8, 16, i], [0, 11, 0, 16, 12, 16, i]];
}

/**
 * Pure function. Rusted hull ribs seen from above: a deck plate with three ribs standing proud across it. The ribs reach the top of the cell, the plate is three
 * pixels lower between them.
 *
 * @param {string} tile - the block's own tile
 * @returns {Array}
 *
 * @example ribBoxes("lt_rust_ribs").length // 4
 */
export function ribBoxes(tile) {
  return [[0, 0, 0, 16, 13, 16, {all: tile}], ...[1, 7, 13].map(z => [0, 13, z, 16, 16, z + 2, {all: tile}])];
}

/**
 * Pure function. A radiator panel: a core with four wide fins round it, gaps between the fins. It looks the same from every side.
 *
 * @param {string} tile - the block's own tile
 * @returns {Array}
 *
 * @example radiatorBoxes("site_radiator").length // 5
 */
export function radiatorBoxes(tile) {
  return [[1, 0, 1, 15, 16, 15, {all: tile}], ...[1, 5, 9, 13].map(y => [0, y, 0, 16, y + 2, 16, {all: tile}])];
}

/**
 * Pure function. A porcelain insulator: a core with stacked discs on it, wide at the foot and narrower going up.
 *
 * @param {string} tile - the block's own tile
 * @returns {Array}
 *
 * @example insulatorBoxes("lvl_insulator").length // 5
 */
export function insulatorBoxes(tile) {
  return [[6, 0, 6, 10, 16, 10, {all: tile}], [2, 1, 2, 14, 3, 14, {all: tile}], [3, 5, 3, 13, 7, 13, {all: tile}], [3, 9, 3, 13, 11, 13, {all: tile}], [4, 13, 4, 12, 15, 12, {all: tile}]];
}

/**
 * Pure function. A copper coil: a round winding (octagon plan) with ridges every four pixels and a post through it.
 *
 * @param {string} tile - the block's own tile
 * @returns {Array}
 *
 * @example coilBoxes("lvl_coil").length // 9
 */
export function coilBoxes(tile) {
  const m = {all: tile};
  return [[6, 0, 6, 10, 16, 10, {all: IRON}], ...octagon(1, 15, 6, 2, m), ...[3, 7, 11].flatMap(y => octagon(y, y + 1, 7, 2, m))];
}

/**
 * Pure function. A small car with its front on -z: a body, a cabin with glass, four wheels and two lights each end.
 *
 * @param {string} tile - the block's own tile (the paint)
 * @returns {Array}
 *
 * @example carBoxes("lvl_car_0").length // 12
 */
export function carBoxes(tile) {
  const paint = {all: tile}, wheel = {all: "tire_tread"};
  return [
    [0, 3, 1, 16, 8, 15, paint], [3, 8, 4, 13, 12, 13, paint], [3, 9, 3, 13, 11, 4, {all: GLASS}], [3, 9, 13, 13, 11, 14, {all: GLASS}], [13, 9, 5, 14, 11, 12, {all: GLASS}], [2, 9, 5, 3, 11, 12, {all: GLASS}],
    ...[[1, 0], [11, 0], [1, 13], [11, 13]].map(([x, z]) => [x, 0, z + 1, x + 4, 4, z + 3, wheel]),
    [2, 4, 0, 5, 6, 1, {all: "age_gold"}], [11, 4, 0, 14, 6, 1, {all: "age_gold"}],
  ];
}

/**
 * Pure function. A gate frame beam: a squared beam with two raised bands, so a ring of them reads as a carved frame.
 *
 * @param {string} tile - the block's own tile
 * @returns {Array}
 *
 * @example frameBeamBoxes("cn_frame").length // 3
 */
export function frameBeamBoxes(tile) {
  const m = {all: tile};
  return [[1, 0, 1, 15, 16, 15, m], [0, 3, 0, 16, 5, 16, m], [0, 11, 0, 16, 13, 16, m]];
}

/**
 * Pure function. A barricade: two posts, three rails across and two crossed braces. The rails and braces leave gaps of three pixels, so nothing passes.
 *
 * @param {string} tile - the block's own tile
 * @returns {Array}
 *
 * @example barricadeBoxes("pl_barricade").length // 9
 */
export function barricadeBoxes(tile) {
  const m = {all: tile};
  return [[0, 0, 5, 3, 16, 11, m], [13, 0, 5, 16, 16, 11, m], ...[1, 7, 13].map(y => [3, y, 6, 13, y + 3, 10, m]), ...[0, 1, 2, 3].map(k => [3 + k * 2, 3 + k * 2, 4, 5 + k * 2, 6 + k * 2, 6, m])];
}

/**
 * Pure function. A scaffold: four corner poles, a deck frame on top and a cross brace, open between. Climbable (the block says so); the boxes are the picture.
 *
 * @param {{side: string, top: string}} s - the block's own tiles
 * @returns {Array}
 *
 * @example scaffoldBoxes({side: "scaffold_side", top: "scaffold_top"}).length // 9
 */
export function scaffoldBoxes({side, top}) {
  const m = {all: side};
  return [...[[0, 0], [14, 0], [0, 14], [14, 14]].map(([x, z]) => [x, 0, z, x + 2, 16, z + 2, m]), [2, 14, 0, 14, 16, 2, {side, top, bottom: side}], [2, 14, 14, 14, 16, 16, {side, top, bottom: side}], [0, 14, 2, 2, 16, 14, {side, top, bottom: side}], [14, 14, 2, 16, 16, 14, {side, top, bottom: side}], [2, 7, 7, 14, 9, 9, m]];
}

/**
 * Pure function. A dungeon trap plate in the floor: the floor tile one pixel under the top of the cell, and the pressure plate in it standing one pixel proud, up to
 * the top of the cell; pressed, the plate lies one pixel below the floor round it (the plate tile of the pressed state is the block's own top).
 *
 * @param {{floor: string, plate: string, down: boolean}} s - the floor tile, the block's own plate tile and whether the plate is pressed
 * @returns {Array}
 *
 * @example plateBoxes({floor: "f", plate: "p", down: false}) // [[0, 0, 0, 16, 15, 16, {all: "f"}], [2, 15, 2, 14, 16, 14, {side: "f", top: "p", bottom: "f"}]]
 * @example plateBoxes({floor: "f", plate: "p", down: true}).length // 5
 */
export function plateBoxes({floor, plate, down}) {
  const f = {all: floor};
  if (!down) return [[0, 0, 0, 16, 15, 16, f], [2, 15, 2, 14, 16, 14, {side: floor, top: plate, bottom: floor}]];
  return [[0, 0, 0, 16, 14, 16, {side: floor, top: plate, bottom: floor}], [0, 14, 0, 16, 15, 2, f], [0, 14, 14, 16, 15, 16, f], [0, 14, 2, 2, 15, 14, f], [14, 14, 2, 16, 15, 14, f]];
}

/**
 * Pure function. A spike trap floor: the floor with nine square holes (two pixels wide, three deep) in three rows, where the spikes stand up from. The top of
 * the cell is where it was. The holes are where the block's own picture draws them.
 *
 * @param {{floor: string, spikes: string}} s - the floor tile and the block's own top tile (the holes)
 * @returns {Array}
 *
 * @example spikeFloorBoxes({floor: "f", spikes: "s"}).length // 17
 * @example spikeFloorBoxes({floor: "f", spikes: "s"})[0] // [0, 0, 0, 16, 13, 16, {side: "f", top: "s", bottom: "f"}]
 */
export function spikeFloorBoxes({floor, spikes}) {
  const lid = {side: floor, top: spikes, bottom: floor}, SOLID = [[0, 3], [5, 7], [9, 11], [13, 16]], HOLES = [[3, 5], [7, 9], [11, 13]];
  return [
    [0, 0, 0, 16, 13, 16, lid],
    ...SOLID.map(([z0, z1]) => [0, 13, z0, 16, 16, z1, lid]),
    ...HOLES.flatMap(([z0, z1]) => SOLID.map(([x0, x1]) => [x0, 13, z0, x1, 16, z1, lid])),
  ];
}

/**
 * Pure function. A swinging blade's ceiling mount: the ceiling stone flush round a socket four pixels deep, a hub in the socket on a bar along the swing axis. The
 * blade hangs from the middle of the hub.
 *
 * @param {{wall: string, hub: string, axis: "x"|"z"}} s - the wall tile, the hub tile and the axis the blade swings along
 * @returns {Array}
 *
 * @example bladePivotBoxes({wall: "w", hub: "h", axis: "x"}).length // 7
 */
export function bladePivotBoxes({wall, hub, axis}) {
  const w = {all: wall}, bar = axis === "x" ? [2, 2, 6, 14, 4, 10] : [6, 2, 2, 10, 4, 14];
  return [
    [0, 4, 0, 16, 16, 16, w], [0, 0, 0, 16, 4, 3, w], [0, 0, 13, 16, 4, 16, w], [0, 0, 3, 3, 4, 13, w], [13, 0, 3, 16, 4, 13, w],
    [5, 1, 5, 11, 4, 11, {all: hub}], [...bar, {all: IRON}],
  ];
}

/**
 * Pure function. A blade hub: a post with a wide collar and four bolts.
 *
 * @param {string} tile - the block's own tile
 * @returns {Array}
 *
 * @example bladeHubBoxes("dg_blade_hub").length // 6
 */
export function bladeHubBoxes(tile) {
  return [[6, 0, 6, 10, 16, 10, {all: IRON}], [3, 5, 3, 13, 11, 13, {all: tile}], [5, 11, 5, 11, 12, 11, {all: IRON}], [2, 7, 7, 3, 9, 9, {all: IRON}], [13, 7, 7, 14, 9, 9, {all: IRON}], [5, 4, 5, 11, 5, 11, {all: IRON}]];
}

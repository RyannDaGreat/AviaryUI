/**
 * Layout data of the three built Ages: where islands, buildings, machines and notes stand. Plain data, shared by the generators (which
 * draw it), the machine code (which drives it) and the catalog (spawn points and notes). x east, y up, z south; all numbers are world blocks.
 */

/* ---------------------------------------------------------------- Kettle Isles ---------------------------------------------------------------- */

/** Water surface (the top water block) and the sea floor of the Kettle Isles. */
export const KETTLE_SEA = 32, KETTLE_FLOOR = 12;
/** Island discs: centre x, z, radius, top block y. Walking height is top + 1. */
export const KETTLE_ISLANDS = {
  landing: {x: 0, z: 0, r: 13, top: 35},
  boiler: {x: 46, z: 0, r: 19, top: 35},
  rotunda: {x: 46, z: -56, r: 14, top: 35},
  station: {x: 100, z: -56, r: 12, top: 35},
  dock: {x: 172, z: -56, r: 12, top: 35},
  lamp: {x: 172, z: 18, r: 5, top: 35},
};
/** Share of an island's radius that is flat at the top height; beyond it the shore slopes into the sea. */
export const KETTLE_FLAT = 0.85;
/** Drawbridge: pivot at the boiler isle's north shore, width 3 (x - 1 .. x + 1), length going north (-z). Deck y is the island top. */
export const KETTLE_BRIDGE = {x: 46, z0: -19, length: 26, y: 35, steps: 12};
/** Rotunda: centre, wall radii (outer, interior), floor y, wall height. Doors at rotation 0 open south and west. */
export const KETTLE_ROTUNDA = {x: 46, z: -56, outer: 6.4, inner: 5.2, floor: 35, height: 9, doorsAtZero: ["s", "w"], lever: [46, 36, -56]};
/** Pier from the landing to the boiler isle, catwalk from the rotunda's east door to the station. */
export const KETTLE_PIER = {x0: 12, x1: 29, z: 0};
export const KETTLE_CATWALK = {x0: 58, x1: 89, z: -56};
/**
 * Pressure Hall (a house on the boiler isle): wall box, floor y, interior height and the positions of its controls. The four dials
 * (plaques with 1..4 dots) sit on the south wall, the release wheel below them; lamps above the dials show the selection and
 * on the north wall the steam held by each machine.
 */
export const KETTLE_HALL = {
  x0: 40, z0: 6, x1: 51, z1: 16, floor: 35, height: 7,
  dials: [[42, 38, 15], [44, 38, 15], [46, 38, 15], [48, 38, 15]], selectLamps: [[42, 40, 15], [44, 40, 15], [46, 40, 15], [48, 40, 15]],
  wheel: [45, 36, 15], pressureLamps: [[50, 37, 11], [50, 38, 11], [50, 39, 11]],
  tankLamps: [[42, 40, 7], [44, 40, 7], [46, 40, 7], [48, 40, 7]], door: [45, 46],
};
/** Machines in selector order. */
export const KETTLE_MACHINES = ["bridge", "rotunda", "tram", "gate"];
/** Tram: rails run along x from the station platform to the dock; the arch peaks `rise` blocks above the deck. */
export const KETTLE_TRAM = {z: -56, x0: 108, x1: 163, deckY: 36, rise: 11, lever: [106, 36, -54], lamps: [[106, 38, -53], [106, 39, -53]], pump: [165, 36, -54]}; // the pump stands on the dock deck beside the lamp post at x=164 (at x=160 it floated off the dock edge, out of reach)
/** Sub: a slip cut into the dock's south shore closed by an iron gate; a ride along the sea floor to the dome's doorway. `landing` is where a rider is put when the sub comes home: on the dock beside the lever (the slip itself is water). */
export const KETTLE_SUB = {
  slip: {x: 172, z0: -49, z1: -45}, landing: [175.5, 36, -47.5], lever: [174, 36, -47], gate: [[171, 31, -44], [172, 31, -44], [173, 31, -44], [171, 32, -44], [172, 32, -44], [173, 32, -44], [171, 33, -44], [172, 33, -44], [173, 33, -44]],
  lamps: [[175, 37, -47], [175, 38, -47]],
  path: [[172.5, 32.5, -46.5], [172.5, 32.2, -41], [172.5, 27, -36], [172.5, 17, -22], [172.5, 14.8, -9], [172.5, 13.6, -3], [172.5, 13.1, 2.5]],
};
/** Dome: centre, outer radius, seabed y; the Age Lantern pedestal inside and the ladder shaft up to the lamp islet. */
export const KETTLE_DOME = {x: 172, z: 6, r: 10, base: 12, lamp: [172, 13, 8], shaft: [172, 15], lever: [170, 13, 2], chest: [166, 13, 9], book: [177, 13, 9]};
/** The boiler: a brass tank with a chimney; its roof holds a vault chest reached with the steam vent pad beside it. */
export const KETTLE_BOILER = {x: 46, z: 0, r: 4.4, height: 14, chimneyTop: 62, vent: [40, 35, 0], chest: [46, 50, 2]};
/** Spawn and the book lectern at the landing. */
export const KETTLE_ARRIVAL = {spawn: [2.5, 36, 0.5], yaw: Math.PI / 2, lectern: [4, 36, -3], note: [4, 36, 3]};

/* ---------------------------------------------------------------- Greatbough ---------------------------------------------------------------- */

/** The great tree: trunk centre, outer radius, ground y, height of the trunk top, shaft radius, floors (landing y values). */
export const BOUGH = {x: 0, z: 0, outer: 13, inner: 10, shaft: 3, ground: 30, top: 100, floors: [31, 48, 64, 80, 96], radius: 72};
/** Spiral stair around the trunk: band radii, start angle, steps, arc length per step, rise per step, first step height; the steps whose walking height lies between `gapFrom` and `gapTo` are missing (the lift is the way across). */
export const BOUGH_RAMP = {r0: 14, r1: 17, start: 0.6, steps: 140, arc: 0.9, rise: 0.5, y0: 31, gapFrom: 65, gapTo: 80};
/** Lift: the cage runs in the shaft at the trunk's centre between these landing y values (floor level), served by gates facing south. */
export const BOUGH_LIFT = {x: 0, z: 0, stops: [31, 48, 64, 80, 96], speed: 6};
/** Sap circuit: four wheels in order and where the lamps are; positions are filled in by the generator from the ramp angles. */
export const BOUGH_ARRIVAL = {spawn: [20.5, 31, 20.5], yaw: Math.PI * 0.75, lectern: [22, 31, 21], note: [23, 31, 19]};

/* ---------------------------------------------------------------- Noonwatch ---------------------------------------------------------------- */

/** Dial: plaza radius, floor y, three gnomons (base x, z, height), the crank, the target step and the allowed step range (per day: 96 steps). */
export const NOON = {
  x: 0, z: 0, plaza: 27, floor: 60, steps: 96, target: 33, minStep: 4, maxStep: 44, startStep: 14,
  gnomons: [{x: -13, z: 10, h: 10}, {x: -1, z: -7, h: 14}, {x: 4, z: 15, h: 18}],
  crank: [0, 61, 26], tilt: 0.3, door: 3.5,
  vault: {y: 48, lamp: [0, 49, 0], chest: [-5, 49, 3], book: [5, 49, 3]},
};
export const NOON_ISLETS = {
  arrival: {x: 0, z: 70, r: 7, top: 60},
  observatory: {x: -54, z: -20, r: 12, top: 66},
  garden: {x: 52, z: -26, r: 11, top: 56},
};
export const NOON_ARRIVAL = {spawn: [0.5, 61, 68.5], yaw: Math.PI, lectern: [3, 61, 70], note: [-3, 61, 70]};

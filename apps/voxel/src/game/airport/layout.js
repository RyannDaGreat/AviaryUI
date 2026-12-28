/**
 * The layout of the civil airport (airport/site.js plans it, draw.js and terminal.js draw it, runtime.js fills the hangars). Pure data and helpers, no imports, so the world workers
 * and the node tests read it cheaply.
 *
 * Local frame: u runs along the runway (east at rot 0), v runs across it to the south, y is world height. `L` is the ground level of the pad (the top block of the paving).
 * North (-v) is the landside: forecourt, terminal; south (+v) is the airside: runway. Everything below is inclusive and in blocks.
 *
 *   v -112..-80   forecourt: the car park, the road, the drop-off plaza, the shuttle stop, the name sign
 *   v  -78..-54   the terminal (u -44..44), the control tower (u 52), the fuel depot (u 62..88)
 *   v  -52..-22   the apron with the gate stands (the jet bridges reach it from the terminal), the hangars at both ends
 *   v  -21..-17   the taxiway; three connectors cross to the runway
 *   v   -7..7     the runway (u -80..80)
 */

/** The levelled pad: everything the airport draws stands inside it. */
export const PAD = {u0: -92, u1: 92, v0: -112, v1: 14};
/** The grade round the pad: ground within this many blocks of the pad is cut or filled so it rises or falls at most SKIRT_SLOPE per block toward the natural ground (an airport is flat; a gentle skirt hides the join). */
export const SKIRT = {reach: 40, slope: 0.5};
/** The runway, its width is 2 * half + 1. A biplane lifts off at speed 14 and a fighter at 24 (fleet/plane.js), so 161 blocks is long. */
export const RUNWAY = {u0: -80, u1: 80, half: 7};
/** The taxiway (v0..v1, u0..u1) and its connectors to the runway (centre u, half width). */
export const TAXIWAY = {v0: -21, v1: -17, u0: -84, u1: 84, connectors: [-70, 0, 70], connectorHalf: 2};
/** The apron: the parking area between the terminal and the taxiway. */
export const APRON = {u0: -60, u1: 60, v0: -53, v1: -22};
/** The terminal (outer walls). Wall height, the hall's extra height, and the half width of the central hall. */
export const TERMINAL = {u0: -44, u1: 44, v0: -78, v1: -54, wall: 6, hall: 5, hallHalf: 14};
/** The gates: u of each stand, and v of the plane's middle (planes park nose to the terminal). */
export const GATES = {u: [-30, -10, 10, 30], planeV: -35, bridgeV0: -53, bridgeV1: -44};
/** The hangars (outer walls), both open to the south onto the taxiway. */
export const HANGARS = [{u0: -88, u1: -62, v0: -52, v1: -30}, {u0: 62, u1: 88, v0: -52, v1: -30}];
/** The hangar wall height. */
export const HANGAR_H = 9;
/** The control tower: its middle, the half width of the shaft, the shaft height above the pad, and the cab's half width. */
export const TOWER = {u: 52, v: -66, half: 3, shaft: 16, cab: 4};
/** The fuel depot's fence (u0, u1, v0, v1), the gate gap (u0, u1 at v1) and the tanks (centre u, v, radius, height). */
export const FUEL = {u0: 62, u1: 88, v0: -80, v1: -58, gate: [72, 78], tanks: [[69, -73], [80, -73], [69, -64]], radius: 3, height: 6};
/** The forecourt: the road along the landside (centre line v, half width), the spur's start. */
export const FORECOURT = {roadV: -89, roadHalf: 3, plazaV0: -85, plazaV1: -79, parkV0: -108, parkV1: -93, spurHalf: 2};
/** Where a visitor arrives (Places, the demo): on the plaza in front of the terminal door, looking in, at the runway beyond. */
export const ARRIVAL = {u: 0, v: -84};
/** The shuttle stop on the forecourt (u of its shelter). */
export const SHUTTLE = {u: -32, v: -85};
/** The windsock's foot and pole height. */
export const WINDSOCK = {u: -20, v: 12, pole: 8};
/** Approach lights: a line of lamps along the centre line beyond each runway end, spaced this far, this many. */
export const APPROACH = {spacing: 6, count: 10, bar: 3};

/**
 * What waits at the airport and where, in local blocks. Planes face +u on the runway; at the gates they face the terminal (north, -v). `type` is a fleet/plane.js PLANES key, `livery` a
 * fleet/livery.js scheme. The flight school's tug (a biplane) has the glider hitched behind it on the runway's head: that is the scenic flight.
 */
export const AIRCRAFT = [
  {key: "gate1", u: -30, v: -35, face: "north", type: "biplane", livery: "arctic"},
  {key: "gate2", u: -10, v: -35, face: "north", type: "helicopter", livery: "urban"},
  {key: "hangar1", u: -75, v: -41, face: "south", type: "biplane", livery: "urban"},
  {key: "hangar2", u: 75, v: -41, face: "south", type: "transport_heli", livery: "none"},
  {key: "school", u: -52, v: 0, face: "east", type: "biplane", livery: "arctic", glider: true},
];

/** The block font of the runway numbers: 3 columns by 5 rows per digit, "1" is a set cell. */
const DIGITS = {
  0: ["111", "101", "101", "101", "111"], 1: ["010", "110", "010", "010", "111"], 2: ["111", "001", "111", "100", "111"], 3: ["111", "001", "111", "001", "111"], 4: ["101", "101", "111", "001", "001"],
  5: ["111", "100", "111", "001", "111"], 6: ["111", "100", "111", "101", "111"], 7: ["111", "001", "001", "001", "001"], 8: ["111", "101", "111", "101", "111"], 9: ["111", "101", "111", "001", "111"],
};
/** Blocks per cell of a painted digit, and the gap between two digits (blocks): two digits are 13 wide, the paved width inside the edge lines. */
export const DIGIT_SCALE = 2, DIGIT_GAP = 1;

/**
 * Pure function. The painted cells of a runway number as [across, along] offsets: `across` runs to the right of a pilot who approaches, `along` runs away from the pilot, both from the
 * number's near-left corner. The number reads upright to the pilot (its top is the far side).
 *
 * @param {string} text - two digits
 * @returns {number[][]}
 * @example numberCells("09").length // 36
 * @example Math.max(...numberCells("27").map(c => c[0])) // 12
 * @example Math.max(...numberCells("27").map(c => c[1])) // 9
 */
export function numberCells(text) {
  const cells = [];
  [...text].forEach((ch, i) => DIGITS[ch].forEach((row, r) => [...row].forEach((on, c) => {
    if (on !== "1") return;
    for (let dy = 0; dy < DIGIT_SCALE; dy++) for (let dx = 0; dx < DIGIT_SCALE; dx++) cells.push([i * (3 * DIGIT_SCALE + DIGIT_GAP) + c * DIGIT_SCALE + dx, (4 - r) * DIGIT_SCALE + dy]);
  })));
  return cells;
}

/**
 * Pure function. The runway numbers for a frame turned `rot` quarter turns: [at the u0 end (aircraft heading +u), at the u1 end]. The heading is the compass direction of the
 * landing in tens of degrees (north is -z, east +x), so a runway along x is 09 and 27, one along z is 18 and 36.
 *
 * @param {number} rot - quarter turns (structures/kit.js rotateOffset)
 * @returns {string[]}
 * @example runwayNumbers(0) // ["09", "27"]
 * @example runwayNumbers(1) // ["18", "36"]
 * @example runwayNumbers(2) // ["27", "09"]
 * @example runwayNumbers(3) // ["36", "18"]
 */
export function runwayNumbers(rot) {
  const names = ["09", "18", "27", "36"], r = ((rot % 4) + 4) % 4;
  return [names[r], names[(r + 2) % 4]];
}

/**
 * Pure function. The u of the runway's edge lamps: every `step` blocks along each edge.
 * @example edgeLampU(8).length // 21
 * @example edgeLampU(8)[0] // -80
 */
export const edgeLampU = step => Array.from({length: Math.floor((RUNWAY.u1 - RUNWAY.u0) / step) + 1}, (_, i) => RUNWAY.u0 + i * step);

/**
 * Pure function. Whether a local point is inside the pad.
 * @example inPad(0, -50) // true
 * @example inPad(0, 20) // false
 */
export const inPad = (u, v) => u >= PAD.u0 && u <= PAD.u1 && v >= PAD.v0 && v <= PAD.v1;

/**
 * Pure function. Distance from a local point to the pad rectangle (0 inside).
 * @example padDistance(0, 0) // 0
 * @example padDistance(100, 0) // 8
 * @example padDistance(100, 20) // 10
 */
export const padDistance = (u, v) => Math.hypot(Math.max(PAD.u0 - u, 0, u - PAD.u1), Math.max(PAD.v0 - v, 0, v - PAD.v1));

/**
 * Pure function. The yaw (radians, 0 faces -z, -PI/2 faces +x) of a plane that faces a local direction in a frame turned `rot` quarter turns.
 *
 * @param {"north"|"south"|"east"|"west"} face - local direction (north is -v, east is +u)
 * @param {number} rot
 * @example airYaw("east", 0) // -1.5707963267948966
 * @example airYaw("north", 0) // 0
 * @example airYaw("north", 1) // -1.5707963267948966
 */
export function airYaw(face, rot) {
  const local = {north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0]}[face];
  if (!local) throw new Error(`airport: unknown direction ${face}`);
  const r = ((rot % 4) + 4) % 4, [u, v] = local, [dx, dz] = [[u, v], [-v, u], [-u, -v], [v, -u]][r];
  return Math.atan2(-dx, -dz);
}

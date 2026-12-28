/**
 * Plan of the inside of the Tardis (a pocket world, the Age "tardis"): pure data and pure functions, no blocks. The console room is a big white hall with a hexagonal console
 * in the middle; corridors lead west (the wardrobe, the library and the bedrooms) and south (the workshop, the lounge and the engine room, the Dematerialisation circuit).
 * x is east, z is south, y is up; the floor of every room is at FLOOR. A room is an interior rectangle [x0, z0, x1, z1] (inclusive cells), its walls stand one cell outside it.
 * Reference: agents/.scratchpad/tardis295/research.md (the 1963 set: white roundel walls, a hexagonal console under a hexagonal canopy, a scanner in a scaffold, the
 * fault locator computer bank, the food machine, the wardrobe, the lounge, the workshop).
 */

/** The floor row of every room (the same in all of them), and the open rows above it per room kind. */
export const FLOOR = 64;
/** Open rows over the floor of the console room (a tall hall: the time rotor needs the height) and of the other rooms. */
export const HALL_H = 10, ROOM_H = 5, CORRIDOR_H = 5;
/** The console room's chamfer: cells with (12 - |x|) + (10 - |z|) under this are cut off the corners. */
export const CHAMFER = 4;

/** Where the outside door is: the cell of the wall in the north wall of the console room that the portal fills (x), and the z of that wall cell. */
export const DOOR = {x: 0, z: -11, y: FLOOR + 1};

/**
 * The rooms. `h` open rows. `kind` picks the drawing (gen.js).
 * @type {Array<{id: string, label: string, rect: number[], h: number, kind: string, blurb: string}>}
 */
export const ROOMS = [
  {id: "console", label: "The console room", rect: [-12, -10, 12, 10], h: HALL_H, kind: "console", blurb: "A white hall with round lights set into the walls, and a six-sided console with a glass column in the middle."},
  {id: "westhall", label: "The west corridor", rect: [-46, -2, -14, 2], h: CORRIDOR_H, kind: "corridor", blurb: "A long white corridor with round lights in the walls. Doors lead off it."},
  {id: "wardrobe", label: "The wardrobe", rect: [-28, -12, -18, -4], h: ROOM_H, kind: "wardrobe", blurb: "Rails and wardrobes full of coats and hats from every age, and a long mirror."},
  {id: "library", label: "The library", rect: [-28, 4, -18, 14], h: ROOM_H, kind: "library", blurb: "Bookcases to the ceiling, a reading table, armchairs and a globe."},
  {id: "bedroom1", label: "The first bedroom", rect: [-38, -9, -31, -4], h: ROOM_H, kind: "bedroom", blurb: "A narrow room with a bed, a wardrobe and a lamp."},
  {id: "bedroom2", label: "The second bedroom", rect: [-38, 4, -31, 9], h: ROOM_H, kind: "bedroom", blurb: "A narrow room with a bed, a desk and a lamp."},
  {id: "southhall", label: "The south corridor", rect: [-2, 12, 2, 33], h: CORRIDOR_H, kind: "corridor", blurb: "A corridor with round lights in the walls, going south from the console room."},
  {id: "workshop", label: "The workshop", rect: [-13, 15, -4, 25], h: ROOM_H, kind: "workshop", blurb: "Benches, drawers, instruments and a lamp on an arm. A screen on a stand shows the stars."},
  {id: "lounge", label: "The lounge", rect: [4, 15, 14, 25], h: ROOM_H, kind: "lounge", blurb: "A couch, a round table, armchairs and a food machine in the corner."},
  {id: "engine", label: "The engine room", rect: [-7, 35, 7, 49], h: HALL_H, kind: "engine", blurb: "The heart of the ship: tall glass tubes of light, brass rings and pipes. The Dematerialisation circuit hums here."},
];

/**
 * The doorways between rooms: through the wall of room `a` on `side` (0 north, 1 east, 2 south, 3 west) at the cell `at` (x for a north or south wall, z for an east or west one),
 * `width` cells wide and 3 high. The doorway opens into room `b`.
 */
export const DOORWAYS = [
  {a: "console", b: "westhall", side: 3, at: 0, width: 3},
  {a: "console", b: "southhall", side: 2, at: 0, width: 3},
  {a: "westhall", b: "wardrobe", side: 0, at: -23, width: 3},
  {a: "westhall", b: "library", side: 2, at: -23, width: 3},
  {a: "westhall", b: "bedroom1", side: 0, at: -35, width: 2},
  {a: "westhall", b: "bedroom2", side: 2, at: -35, width: 2},
  {a: "southhall", b: "workshop", side: 3, at: 18, width: 3},
  {a: "southhall", b: "lounge", side: 1, at: 18, width: 3},
  {a: "southhall", b: "engine", side: 2, at: 0, width: 3},
];

/** Cell steps of the four facings (0 north, 1 east, 2 south, 3 west): [dx, dz]. */
export const STEP_CELLS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
/**
 * The kind of console panel of each cell of the ring, clockwise from the cell north of the middle (consoleRing order). The Dematerialisation lever is the nearest to the doors.
 * Kinds: console.js PANEL_KINDS.
 */
export const CONSOLE_KINDS = ["demat", "plainA", "plainB", "door", "meters", "gravity", "time", "plainA", "selector", "plainB", "scanner", "plainA", "fastreturn", "meters", "plainB", "gravity", "time", "plainA", "plainB", "meters", "plainA", "time", "plainB", "plainA"];

/** Pure function. A room by id; throws for an unknown id. @example roomById("library").label // "The library" */
export function roomById(id) {
  const r = ROOMS.find(room => room.id === id);
  if (!r) throw new Error(`tardis: no room ${id}`);
  return r;
}

/**
 * Pure function. Whether a cell of the console room's rectangle is inside the room (the corners are cut).
 *
 * @example inConsoleRoom(0, 0) // true
 * @example inConsoleRoom(12, 10) // false (the corner is cut)
 * @example inConsoleRoom(12, 6) // true
 */
export function inConsoleRoom(x, z) {
  const [x0, z0, x1, z1] = ROOMS[0].rect;
  if (x < x0 || x > x1 || z < z0 || z > z1) return false;
  return (x1 - Math.abs(x)) + (z1 - Math.abs(z)) >= CHAMFER;
}

/**
 * Pure function. Whether a cell is open floor space of a room (interior).
 *
 * @example inRoom(ROOMS[1], -20, 0) // true
 * @example inRoom(ROOMS[1], -20, 3) // false
 */
export function inRoom(room, x, z) {
  if (room.id === "console") return inConsoleRoom(x, z);
  const [x0, z0, x1, z1] = room.rect;
  return x >= x0 && x <= x1 && z >= z0 && z <= z1;
}

/** Pure function. The first room whose interior holds a cell, or null. @example roomAt(0, 0).id // "console" */
export const roomAt = (x, z) => ROOMS.find(r => inRoom(r, x, z)) ?? null;

/**
 * Pure function. The cells of a doorway: the wall cells it opens (x, z) in the wall of room `a`, one cell thick (the corridor rooms are joined through a wall the two share).
 *
 * @param {{a: string, side: number, at: number, width: number}} d
 * @returns {number[][]} [[x, z], ...] ordered along the wall
 *
 * @example doorwayCells({a: "console", side: 3, at: 0, width: 3}) // [[-13, -1], [-13, 0], [-13, 1]]
 * @example doorwayCells({a: "southhall", side: 1, at: 18, width: 3}) // [[3, 17], [3, 18], [3, 19]]
 */
export function doorwayCells(d) {
  const [x0, z0, x1, z1] = roomById(d.a).rect, from = d.at - Math.floor(d.width / 2);
  return Array.from({length: d.width}, (_, k) => {
    const a = from + k;
    return [[a, z0 - 1], [x1 + 1, a], [a, z1 + 1], [x0 - 1, a]][d.side];
  });
}

/** Pure function. The cell just outside a doorway cell, going into the next room (one step further along the doorway's side). @example beyond({side: 3}, [-13, 0]) // [-14, 0] */
export const beyond = (d, [x, z]) => [[x, z - 1], [x + 1, z], [x, z + 1], [x - 1, z]][d.side];

/**
 * Where the player stands when they walk in through the outside door: on the floor of the console room, three and a half blocks inside the door (the door's own zone, door.js, reaches 2.4 blocks, so
 * the door is shut behind them) and facing the console. yaw 0 looks toward -z, so a player who looks south, at the console, has yaw PI.
 */
export const ARRIVAL = {x: 0.5, y: FLOOR + 1, z: -6.5, yaw: Math.PI};

/**
 * The portal frame of the inner side of the outside door: a plane on the room face of the north wall, facing into the room (south, +z). Built by manager.js (it needs portals.js).
 * The opening is 0.8 wide and 1.9 tall, as the box's own.
 */
export const DOOR_FRAME = {c: [DOOR.x + 0.5, FLOOR + 1.95, DOOR.z + 1], n: [0, 0, 1], u: [0, 1, 0]};

/** Places a visitor can be put at, by key: where the feet go and the yaw (0 looks toward -z). Used by Warp rows, demos and the tests. */
export const SPOTS = {
  console: {label: "The console", x: 0.5, y: FLOOR + 1, z: -6.5, yaw: Math.PI},
  scanner: {label: "The scanner", x: 8.5, y: FLOOR + 1, z: 0.5, yaw: -Math.PI / 2},
  door: {label: "The doors", x: 0.5, y: FLOOR + 1, z: -8.5, yaw: Math.PI},
  wardrobe: {label: "The wardrobe", x: -23.5, y: FLOOR + 1, z: -6.5, yaw: Math.PI / 2},
  library: {label: "The library", x: -23.5, y: FLOOR + 1, z: 8.5, yaw: Math.PI / 2},
  bedroom: {label: "The bedroom", x: -34.5, y: FLOOR + 1, z: -6.5, yaw: Math.PI},
  workshop: {label: "The workshop", x: -8.5, y: FLOOR + 1, z: 19.5, yaw: -Math.PI / 2},
  lounge: {label: "The lounge", x: 8.5, y: FLOOR + 1, z: 17.5, yaw: Math.PI},
  engine: {label: "The engine room", x: 0.5, y: FLOOR + 1, z: 38.5, yaw: Math.PI},
};

/** The spots tried, in order, when someone arrives inside by the door (tardis/manager.js settleArrival): the arrival, then other places on the console room's floor. */
export const ENTRY_SPOTS = [ARRIVAL, SPOTS.scanner, SPOTS.lounge];

/** Pure function. The hexagon of the console: whether a cell is under it (flat top and bottom, points to east and west). @example inConsole(0, 0) // true @example inConsole(5, 0) // true @example inConsole(5, 2) // false */
export const inConsole = (x, z) => Math.abs(z) <= CONSOLE.halfZ && Math.abs(x) + Math.abs(z) * CONSOLE.slope <= CONSOLE.radius;
/** The console: its hexagon's half height (cells in z), half width at the points (cells in x) and the slope of the sloping sides (x per z). */
export const CONSOLE = {halfZ: 3, radius: 5, slope: 0.6};

/**
 * Pure function. The ring of console cells (cells of the hexagon with a neighbour outside it), ordered clockwise from north, with the facing each one looks out toward
 * (0 north, 1 east, 2 south, 3 west) and its angle in turns (0 north, 0.25 east).
 *
 * @returns {Array<{x: number, z: number, f: number, turn: number}>}
 *
 * @example consoleRing().length // 24
 * @example consoleRing()[0].z // -3
 */
export function consoleRing() {
  const ring = [];
  for (let z = -CONSOLE.halfZ; z <= CONSOLE.halfZ; z++) for (let x = -CONSOLE.radius; x <= CONSOLE.radius; x++) {
    if (!inConsole(x, z) || !STEP_CELLS.some(([dx, dz]) => !inConsole(x + dx, z + dz))) continue;
    const out = STEP_CELLS.map(([dx, dz]) => (inConsole(x + dx, z + dz) ? 0 : 1));
    const f = Math.abs(z) === CONSOLE.halfZ ? (z < 0 ? 0 : 2) : (x < 0 ? 3 : 1);
    ring.push({x, z, f: out[f] ? f : out.indexOf(1), turn: ((Math.atan2(x, -z) / (2 * Math.PI)) + 1) % 1});
  }
  return ring.sort((a, b) => a.turn - b.turn);
}

/**
 * The shape of the Sunken Library (owner msg 295, 297: "terrible geometry", look at the Library of Alexandria, a big underground spiral, Hogwarts libraries with moving staircases),
 * as one pure function of the position: `modelCell(dx, ry, dz)` says what is at a cell, where (dx, dz) is the offset from the heart of the lens in blocks and `ry` the height over
 * the lens middle. The biome (sunken_library.js) turns the codes into the cave shape (air or rock) and into blocks; nothing here knows a block id.
 *
 * The plan (a cross seen from above):
 *  - the Great Rotunda: a round hall RR blocks in radius under a dome. A well RW blocks in radius stays open from the pit in the floor to the dome. Round it, five floors one
 *    STOREY apart hold a gallery ring (RR - RW wide) lined with bookshelves against the wall. The lowest floor is under water: the Sunken part.
 *  - four flights of stairs in the gallery ring, one a floor, each a quarter turn round the wall (FLIGHT_SPAN degrees wide). They are the sure way up. Between the floors, in the well,
 *    four more flights swing across it on their own (library_swing.js): that is the moving stairs. They dock at the gallery ring on the inner edge.
 *  - four naves, one on each side of the rotunda, ARM.len blocks long: a central void under a barrel vault, galleries on every floor along both sides, shelf rows and wall shelves.
 *
 * Floors are all the same heights in the rotunda and the naves (no step between them). Everything is a function of the position only (decorate.js slab independence).
 */

/** Codes of a cell of the model. OUT: not part of the library (the cave's own value). WALL: rock between and round the rooms. FLOOR: a floor slab or the ground. RAMP: a full block of a flight. */
export const M = {OUT: 0, AIR: 1, WALL: 2, FLOOR: 3, SHELF: 4, RAMP: 5, RAMP_SLAB: 6, DOME: 7};

/** Heights (blocks over the lens middle). Floor m (0 the lowest, the one under water) has its walking surface at G0 + STOREY * m. TOP is the roof of the top storey at the wall. */
export const G0 = -27, STOREY = 9, FLOORS = 5, TOP = G0 + STOREY * FLOORS;
/** The bottom of the model: the ground is a slab this thick under the lowest floor, so the province's caves do not open under it. */
export const FOUNDATION = 10, Y_MIN = G0 - FOUNDATION;
/** The water of the lowest floor stands this high over its walking surface (blocks); the biome's pool top is G0 + WATER_DEPTH - 1, relative to the lens middle. */
export const WATER_DEPTH = 4;
/** The rotunda: radius of the hall, of the open well (the gallery ring is the rest), thickness of its wall. */
export const RR = 26, RW = 20, WALL = 3;
/** The dome: height over TOP at the middle, and thickness of its shell. */
export const DOME = 16, SHELL = 3;
/** The pit in the ground of the well: radius of its floor and of the step round it, and how deep each is under G0 (the Archivist's vault is at the bottom). */
export const PIT = {floor: 8, step: 11, floorDepth: 6, stepDepth: 3};
/** The naves: half width of the air, thickness of each side wall, half width of the central void, length, thickness of the end wall, rise of the vault over TOP at the middle. */
export const ARM = {half: 9, wall: 3, nave: 3, len: 80, cap: 3, vault: 6};
/** Shelves: their height in blocks over the floor; the lane (distance from the nave's axis) of a row of free standing shelves and its period and length along the nave. */
/** The way in: each nave ends in a broken doorway DOOR.half blocks either side of the axis and DOOR.height tall over the ground floor, where the model leaves the stone to the province, so a cave behind the end wall runs into the nave (a closed library cannot be found). */
export const DOOR = {half: 3, height: 6};
export const SHELF_H = 5, ROW = {lane: 7, period: 6, length: 4};
/** Flights in the ring: each rises one storey over `span` degrees, starting `from` degrees past the arm's direction, one every `every` degrees (flight m starts at m * every + from). */
export const FLIGHT = {from: 22.5, span: 45, every: 90};
/** Directions of the four naves: [x, z]. */
export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
/** Top of the model, exclusive: over the vault of a nave and over the dome. */
export const Y_MAX = TOP + DOME + SHELL;

/** Pure function. The walking surface of floor m. @example floorY(0) // -27 @example floorY(4) // 9 */
export const floorY = m => G0 + STOREY * m;

/**
 * Pure function. The angle of an offset in degrees, 0 to 360, counted from +x towards +z.
 *
 * @example angleOf(1, 0) // 0
 * @example angleOf(0, 1) // 90
 * @example angleOf(-1, -1) // 225
 */
export const angleOf = (dx, dz) => (Math.atan2(dz, dx) * 180 / Math.PI + 360) % 360;

/**
 * Pure function. The flight (0 to 3) that climbs the gallery ring at an angle, or -1 when no flight is there. Flight m climbs from floor m to floor m + 1.
 *
 * @example flightAt(45) // 0
 * @example flightAt(135) // 1
 * @example flightAt(0) // -1
 * @example flightAt(10) // -1
 * @example flightAt(300) // 3
 */
export function flightAt(theta) {
  const a = (theta - FLIGHT.from + 360) % 360, m = Math.floor(a / FLIGHT.every);
  return a % FLIGHT.every < FLIGHT.span ? m : -1;
}

/**
 * Pure function. The height of a surface in half blocks: how many full blocks it has under it and whether a bottom slab tops them.
 *
 * @param {number} h - surface height over the model's zero (any number)
 * @returns {{full: number, slab: boolean}} cells below `full` are solid; a bottom slab sits in cell `full` when `slab`
 * @example halfBlocks(3) // {full: 3, slab: false}
 * @example halfBlocks(3.7) // {full: 3, slab: true}
 * @example halfBlocks(-26.4) // {full: -27, slab: true}
 */
export function halfBlocks(h) {
  const full = Math.floor(h);
  return {full, slab: h - full >= 0.5};
}

/**
 * Pure function. The surface height of flight m at an angle inside its window: it rises STOREY blocks over FLIGHT.span degrees.
 *
 * @param {number} m @param {number} theta
 * @returns {number}
 * @example rampSurface(0, 22.5) // -27
 * @example rampSurface(0, 45) // -22.5
 * @example rampSurface(1, 90 + 22.5) // -18
 */
export function rampSurface(m, theta) {
  const a = (theta - FLIGHT.from + 360) % 360 % FLIGHT.every;
  return floorY(m) + STOREY * a / FLIGHT.span;
}

/** Pure function. The roof of the rotunda over a distance d from its middle (underside, over the lens middle): TOP at the wall, TOP + DOME at the middle. @example domeRoof(0) // 34 @example domeRoof(26) // 18 */
export const domeRoof = d => TOP + Math.round(DOME * Math.sqrt(Math.max(0, 1 - (d / RR) ** 2)));

/** Pure function. The height of the ground in the well at a distance d from the middle: the pit, its step, the flat floor. @example groundTop(0) // -33 @example groundTop(9) // -30 @example groundTop(15) // -27 */
export const groundTop = d => G0 - (d < PIT.floor ? PIT.floorDepth : d < PIT.step ? PIT.stepDepth : 0);

/** Pure function. Whether a column lies in the line of a nave (its width on either side of the axis, on the nave's side of the heart): the wall of the rotunda is open there. @example inMouth(20, 0) // true @example inMouth(20, 12) // false */
export const inMouth = (dx, dz) => DIRS.some(([ex, ez]) => dx * ex + dz * ez > 0 && Math.abs(-dx * ez + dz * ex) <= ARM.half);

/**
 * Pure function. The code of a cell of the gallery ring or the ground (rotunda, distance d >= RW, below the dome) at one angle and height.
 *
 * @param {number} dx @param {number} dz @param {number} ry @param {number} d @param {number} theta
 * @returns {number} an M code
 */
function ringCell(dx, dz, ry, d, theta) {
  const m = flightAt(theta), k = Math.floor((ry - G0) / STOREY), local = ry - floorY(k);
  if (m >= 0 && ry >= floorY(m) && ry < floorY(m) + STOREY) { // the wedge of a flight: solid up to its surface
    const {full, slab} = halfBlocks(rampSurface(m, theta));
    if (ry < full) return M.RAMP;
    if (ry === full && slab) return M.RAMP_SLAB;
  }
  if (ry < G0) return M.FLOOR;
  if (local === STOREY - 1 && k < FLOORS - 1 && flightAt(theta) !== k) return M.FLOOR; // the slab of floor k + 1, but not over the flight that climbs to it
  if (d >= RR - 1 && local < SHELF_H && (m < 0 || (m !== k && m !== k - 1)) && !inMouth(dx, dz)) return M.SHELF; // shelves on the wall, not where a flight climbs nor at the mouth of a nave
  return M.AIR;
}

/**
 * Pure function. The code of a cell of the rotunda inside its wall (distance d < RR).
 *
 * @param {number} dx @param {number} ry @param {number} dz @param {number} d
 * @returns {number}
 */
function rotundaCell(dx, ry, dz, d) {
  const roof = domeRoof(d);
  if (ry >= roof) return ry < roof + SHELL ? M.DOME : M.OUT;
  if (d < RW) return ry < groundTop(d) ? M.FLOOR : M.AIR;
  return ringCell(dx, dz, ry, d, angleOf(dx, dz));
}

/**
 * Pure function. The code of a cell inside a nave: t blocks along it from the heart, au blocks from its axis.
 *
 * @param {number} t @param {number} au @param {number} ry
 * @returns {number}
 */
function naveCell(t, au, ry) {
  const vault = TOP + Math.round(ARM.vault * Math.sqrt(Math.max(0, 1 - (au / (ARM.half + 1)) ** 2)));
  if (ry >= vault) return ry < vault + SHELL ? M.DOME : M.OUT;
  if (ry < G0) return M.FLOOR;
  const k = Math.floor((ry - G0) / STOREY), local = ry - floorY(k), bay = au > ARM.nave;
  if (bay && local === STOREY - 1 && k < FLOORS - 1) return M.FLOOR;
  if (bay && local < SHELF_H && (au === ARM.half || (au === ROW.lane && t % ROW.period < ROW.length))) return M.SHELF;
  return M.AIR;
}

/** Pure function. Whether a column (dx, dz) belongs to the model at all: the rotunda with its wall, or a nave with its walls and its end. @example columnInModel(0, 0) // true @example columnInModel(200, 200) // false */
export function columnInModel(dx, dz) {
  if (Math.hypot(dx, dz) < RR + WALL) return true;
  return DIRS.some(([ex, ez]) => { const t = dx * ex + dz * ez, au = Math.abs(-dx * ez + dz * ex); return t > 0 && t < ARM.len + ARM.cap && au <= ARM.half + ARM.wall; });
}

/**
 * Pure function. What is at a cell of the library. `dx`, `dz` are the offsets of the cell from the heart's cell (blocks), `ry` the height over the lens middle.
 *
 * @param {number} dx @param {number} ry @param {number} dz
 * @returns {number} an M code
 * @example modelCell(0, 0, 0) // M.AIR (the well, over the pit)
 * @example modelCell(0, -34, 0) // M.FLOOR (under the pit's floor)
 * @example modelCell(100, 0, 0) // M.OUT
 * @example modelCell(30, G0, 0) // M.AIR (the floor of a nave, on the axis)
 * @example modelCell(30, G0 - 1, 0) // M.FLOOR
 * @example modelCell(24, G0 + 1, 0) // M.AIR (the mouth of a nave: the rotunda's wall is open there)
 * @example modelCell(ARM.len + 1, G0 + 1, 0) // M.OUT (the broken doorway at the end of a nave)
 */
export function modelCell(dx, ry, dz) {
  if (ry < Y_MIN || ry >= Y_MAX) return M.OUT;
  const d = Math.hypot(dx, dz);
  if (d < RR) return rotundaCell(dx, ry, dz, d);
  for (const [ex, ez] of DIRS) {
    const t = dx * ex + dz * ez, au = Math.abs(-dx * ez + dz * ex);
    if (t <= 0 || t >= ARM.len + ARM.cap || au > ARM.half + ARM.wall) continue;
    if (au <= ARM.half && t < ARM.len) return naveCell(t, au, ry);
    if (t >= ARM.len && au <= DOOR.half && ry >= G0 && ry < G0 + DOOR.height) return M.OUT;
    return ry < TOP + ARM.vault + SHELL ? M.WALL : M.OUT;
  }
  return d < RR + WALL && ry < TOP + 2 * SHELL ? M.WALL : M.OUT;
}

/**
 * Pure function. The moving stairs of the well. Flight m swings between floor m and floor m + 1; it is hinged on the inner edge of the gallery ring of floor m at angle `pivot`
 * (degrees), is `run` blocks long, rises STOREY blocks (slope STOREY / run), and docks at the inner edge of floor m + 1 at angles `pivot - dock` and `pivot + dock`.
 * The hinges are on the side of the ring opposite the fixed flight of their floor, and the docks clear every fixed flight (tests/library293_layout.mjs checks both).
 *
 * @returns {{m: number, pivot: number, run: number, dock: number, spread: number}[]} `spread` is the angle (degrees) between the flight's two docked directions
 * @example swingStairs().length // 4
 * @example swingStairs()[0].pivot // 225
 * @example Math.round(swingStairs()[0].dock) // 52
 */
export function swingStairs() {
  const run = SWING.run, reach = RW + SWING.overlap;
  const cosA = (run ** 2 + RW ** 2 - reach ** 2) / (2 * run * RW), alpha = Math.acos(cosA) * 180 / Math.PI;
  const sinDock = run * Math.sin(alpha * Math.PI / 180) / reach, dock = Math.asin(sinDock) * 180 / Math.PI;
  return Array.from({length: FLOORS - 1}, (_, m) => ({m, pivot: (FLIGHT.every * (m + 2) + FLIGHT.every / 2) % 360, run, dock, spread: 2 * alpha}));
}
/** The moving stairs: length of a flight in blocks (it climbs STOREY over it), how far into the gallery ring its far end reaches (blocks, so it overlaps the ring and never leaves a gap). */
export const SWING = {run: 18, overlap: 1};

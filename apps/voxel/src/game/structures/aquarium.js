/**
 * The City Aquarium (owner R267: "wants an aquarium"): a low blue-tiled hall on the block south of the Great Lantern in every Lantern City. One U-shaped tank of water, glass on the
 * walkway side, runs along the back and both sides of the hall: sand, coral, kelp and lights on the floor, fish, jellyfish and squid in the water. You come in by the front door, walk
 * the aisle between the two side tanks, and end at the long window of the back tank. Everything is drawn in the block's local frame (u across, v along; the front door is at v = -HALF).
 *
 * The plan is plain data (`TANKS`, `HALL`); `tankCells`, `glassCells` and `fishSpots` are pure functions of it, so the tests check the drawing without a world.
 */
import {ID} from "../blocks.js";
import {hash3} from "../noise.js";
import {furnId} from "../furniture/place.js";

/** Half width of the block the hall fills (the city's BLOCK_HALF: the walls stand on the block's edge), and the rows of the hall: open height, and the roof row over it. */
export const HALL = {half: 8, open: 7, roof: 8};
/** The three arms of the one tank, as inclusive local rectangles [u0, v0, u1, v1] (the walkway is the rest of the hall): the back arm along the back wall, and a side arm along each side wall. */
export const TANKS = [[-7, 4, 7, 7], [-7, -4, -5, 3], [5, -4, 7, 3]];
/** Rows the water fills over the floor (the glass is one row taller, so the tank has an air gap and no open edge), and the doorway of the front wall: half width and height. */
const WATER_ROWS = 6, DOOR = {half: 1, rows: 3};
/** Salt of the dice of the floor decoration, how many cells in ten carry coral, kelp (the rest of the sand is bare), and how many floor lights each arm gets (cells between lights). */
const KELP_ROWS = 2, SALT = 8821, CORAL_PER_TEN = 2, KELP_PER_TEN = 3, LIGHT_EVERY = 5;
/** The creatures of the tank: [kind, how many]. Fish in a school, a few jellyfish, two squid. */
const CREATURES = [["fish", 12], ["jellyfish", 4], ["squid", 2]];
/** Where a visitor starts (local u, v) and looks: inside the front door, down the aisle toward the back window. */
const VIEW = {u: 0.5, v: -6.5};

/**
 * Pure function. Whether a cell is inside the tank (water).
 * @example inTank(0, 5) // true
 * @example inTank(0, 0) // false: the aisle
 */
export const inTank = (u, v) => TANKS.some(([u0, v0, u1, v1]) => u >= u0 && u <= u1 && v >= v0 && v <= v1);

/**
 * Pure function. The cells of the hall's floor plan that are glass: every non-tank cell of the hall next to a tank cell (the window you look through).
 *
 * @returns {number[][]} [[u, v], ...]
 * @example glassCells().some(([u, v]) => u === 0 && v === 3) // true: the back window
 * @example glassCells().some(([u, v]) => u === -4 && v === 0) // true: the west window
 */
export function glassCells() {
  const inside = (u, v) => Math.abs(u) < HALL.half && Math.abs(v) < HALL.half, out = [];
  for (let v = -HALL.half + 1; v < HALL.half; v++) for (let u = -HALL.half + 1; u < HALL.half; u++) {
    if (inTank(u, v) || !inside(u, v)) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([du, dv]) => inTank(u + du, v + dv))) out.push([u, v]);
  }
  return out;
}

/**
 * Pure function. Where the creatures start: a list of [kind, u, row over the floor (above the kelp), v] spread over the water cells (the same for the same seed).
 *
 * @param {number} seed - the block's seed
 * @returns {Array<[string, number, number, number]>}
 * @example fishSpots(1).length // 18
 * @example fishSpots(1).every(([k, u, dy, v]) => inTank(u, v)) // true
 */
export function fishSpots(seed) {
  const cells = [];
  for (let v = -HALL.half; v <= HALL.half; v++) for (let u = -HALL.half; u <= HALL.half; u++) if (inTank(u, v)) cells.push([u, v]);
  const out = [];
  let n = 0;
  for (const [kind, count] of CREATURES) for (let i = 0; i < count; i++, n++) {
    const [u, v] = cells[(hash3(seed, n, SALT, 1) >>> 0) % cells.length];
    out.push([kind, u, KELP_ROWS + 1 + (hash3(seed, n, SALT, 2) >>> 0) % (WATER_ROWS - KELP_ROWS), v]); // above the kelp (which stands KELP_ROWS high), under the top of the water
  }
  return out;
}

/**
 * Pure function. The standing view of a visitor of an aquarium whose block is centred at (bx, bz) on ground L: inside the front door, looking down the aisle at the back window
 * (yaw is pi: the front door is on the north side of the block, as the city's block south of the plaza faces it).
 *
 * @example aquariumView(100, 50, 60).z // 43.5
 * @example aquariumView(100, 50, 60).y // 61
 */
export const aquariumView = (bx, bz, L) => ({x: bx + VIEW.u, y: L + 1, z: bz + VIEW.v + 0, yaw: Math.PI, pitch: 0.05, focus: {at: [bx + 0.5, L + 3, bz + 3.5], size: 3}});

/** Command. The sand floor, coral, kelp and floor lights of one tank cell column (the water is already in). */
function floorOf(f, L, u, v, seed) {
  const roll = (hash3(seed, u, v, SALT) >>> 0) % 10, lit = (u + v) % LIGHT_EVERY === 0 && (hash3(seed, u, v, SALT + 1) >>> 0) % 2 === 0;
  f.set(u, L, v, lit ? ID.lumen : ID.sand);
  if (lit) return;
  if (roll < CORAL_PER_TEN) f.set(u, L + 1, v, ID[["coral_pink", "coral_blue", "coral_orange"][(hash3(seed, u, v, SALT + 2) >>> 0) % 3]]);
  else if (roll < CORAL_PER_TEN + KELP_PER_TEN) for (let k = 1; k <= KELP_ROWS; k++) f.set(u, L + k, v, ID.kelp);
}

/**
 * Command. The aquarium: shell, roof, front door, the U tank with its glass, floor, decoration and creatures, lights and two benches facing the back window.
 *
 * @param {object} b - the column builder (spawn, set)
 * @param {object} f - the block's frame (structures/kit.js makeFrame)
 * @param {{L: number, seed: number}} s - ground level and the block's seed
 */
export function drawAquarium(b, f, s) {
  const {L, seed} = s, {half, open, roof} = HALL, top = L + open;
  f.fill(-half, L, -half, half, L, half, ID.slate_tile); // floor
  f.fill(-half, L + 1, -half, half, top, half, 0, id => id !== 0); // clear the block
  f.fill(-half, L + 1, -half, half, top, -half, ID.tile_blue); f.fill(-half, L + 1, half, half, top, half, ID.tile_blue); // front and back walls
  f.fill(-half, L + 1, -half, -half, top, half, ID.tile_blue); f.fill(half, L + 1, -half, half, top, half, ID.tile_blue); // side walls
  f.fill(-half, L + roof, -half, half, L + roof, half, ID.polished); // roof
  f.fill(-DOOR.half, L + 1, -half, DOOR.half, L + DOOR.rows, -half, 0); // the doorway
  f.fill(-DOOR.half - 1, L + DOOR.rows + 1, -half, DOOR.half + 1, L + DOOR.rows + 1, -half, ID.lumen); // a lit lintel over it
  for (const [u0, v0, u1, v1] of TANKS) {
    f.fill(u0, L + 1, v0, u1, L + WATER_ROWS, v1, ID.water_8);
    for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) floorOf(f, L, u, v, seed);
  }
  for (const [u, v] of glassCells()) f.fill(u, L + 1, v, u, top, v, ID.glass);
  for (let v = -half + 2; v < half; v += 3) for (const u of [-1, 1]) f.set(u * 2, L + roof, v, ID.lumen); // lights in the roof over the aisle
  for (const u of [-2, 2]) f.set(u, L + 1, 1, furnId("bench_cushion", f.face(2))); // two benches facing the back window (local facing 2 looks toward +v)
  for (const [kind, u, dy, v] of fishSpots(seed)) b.spawn(kind, f.wx(u, v) + 0.5, L + dy, f.wz(u, v) + 0.5);
}

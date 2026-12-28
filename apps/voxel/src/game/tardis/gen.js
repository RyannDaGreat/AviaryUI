/**
 * Generator of the inside of the Tardis (the Age "tardis"): the rooms of plan.js drawn into columns with the kit of ages/kit.js. Runs in the world workers, so it imports no DOM or three.js code.
 * Everything outside the rooms inside the building's footprint is solid (white wall), so a player who digs does not fall into a void; outside the footprint there is nothing.
 * The set pieces (the console, the furniture) are a list of cells made once (`PLACEMENTS`); each column writes the cells that fall in it.
 */
import {makeColumn} from "../ages/kit.js";
import {ID} from "../blocks.js";
import {furnKey} from "../furniture/blockdefs.js";
import {partsOf} from "../multiblock/define.js";
import {STEP_CELLS, FLOOR, HALL_H, ROOMS, DOORWAYS, DOOR, roomAt, doorwayCells, inConsole, CONSOLE, CONSOLE_KINDS, consoleRing, roomById} from "./plan.js";
import {interiorKey} from "./blocks.js";

/** Height (rows) of a doorway, and the margin (cells) of solid wall round the outermost rooms. */
const DOORWAY_H = 3, MARGIN = 2;
/** Rows of solid below the floor and above the tallest ceiling, so no light or void shows through. */
const BELOW = 2, ABOVE = 1;
/** Light panels in a ceiling: one every this many cells. */
const LIGHT_EVERY = 4;
/** Rows of roundels in the walls (rows over the floor, every second one) and the share of cells that carry one (every other cell, checkered). */
const ROUNDEL_FIRST = 2, ROUNDEL_ROW_STEP = 2;

/** Query. Block id by key; throws on an unknown key so a typo fails at generation time, not as a hole in the world. */
export function B(key) {
  const id = ID[key];
  if (id === undefined) throw new Error(`tardis: unknown block "${key}"`);
  return id;
}
/** Query. The block of a piece that faces f (0 n, 1 e, 2 s, 3 w). */
const faced = (key, f) => B(furnKey(key, f));

/** Cells of the doorways, as a Set of "x,z" keys. */
const DOORWAY_CELLS = new Set(DOORWAYS.flatMap(d => doorwayCells(d).map(([x, z]) => `${x},${z}`)));
/** Pure function. Whether a cell is a doorway cell. @example isDoorway(-13, 0) // true */
export const isDoorway = (x, z) => DOORWAY_CELLS.has(`${x},${z}`);

/** The footprint of the building: the rooms' bounds and a margin. */
export const FOOTPRINT = (() => {
  const xs = ROOMS.flatMap(r => [r.rect[0], r.rect[2]]), zs = ROOMS.flatMap(r => [r.rect[1], r.rect[3]]);
  return [Math.min(...xs) - MARGIN, Math.min(...zs) - MARGIN, Math.max(...xs) + MARGIN, Math.max(...zs) + MARGIN];
})();
/** The cells the whole building occupies, [x0, y0, z0, x1, y1, z1] inclusive: the footprint, from the rows of solid under the floor to the row of solid over the tallest ceiling. Nothing is generated outside it. */
export const BUILDING = [FOOTPRINT[0], FLOOR - BELOW, FOOTPRINT[1], FOOTPRINT[2], FLOOR + Math.max(...ROOMS.map(r => r.h)) + 1 + ABOVE, FOOTPRINT[3]];

/**
 * Pure function. How many rows open over the floor a cell has: the room's, a doorway's, or 0 for solid.
 *
 * @example openRows(0, 0) // 10
 * @example openRows(-13, 0) // 3
 * @example openRows(-13, 5) // 0
 */
export function openRows(x, z) {
  const r = roomAt(x, z);
  return r ? r.h : isDoorway(x, z) ? DOORWAY_H : 0;
}

/* ============================================================================================================ set pieces */

/** The cells the set pieces write: Map "x,y,z" -> block id. Built once. */
export const PLACEMENTS = new Map();
const put = (x, y, z, id) => PLACEMENTS.set(`${x},${y},${z}`, id);
const Y1 = FLOOR + 1;
/** Command. A one-block piece that faces f. */
const piece = (key, x, z, f = 0, y = Y1) => put(x, y, z, faced(key, f));
/** Command. A multiblock piece (a bed, a bookcase) with its first cell at (x, z) and its front toward facing f. */
const big = (kind, x, z, f, y = Y1) => { for (const [px, py, pz, id] of partsOf(kind, x, y, z, f)) put(px, py, pz, id); };
/** Command. A horizontal run of one block: from (x0, z0) to (x1, z1) inclusive. */
const run = (x0, z0, x1, z1, make, y = Y1) => { for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) put(x, y, z, make(x, z)); };

/** Command. The console: the ring of panels, the deck inside it, the time rotor in the middle and the canopy over it. */
function buildConsole() {
  const ring = consoleRing(), kinds = CONSOLE_KINDS;
  ring.forEach((cell, i) => {
    put(cell.x, Y1, cell.z, B(interiorKey(kinds[i], cell.f)));
  });
  const brass = B("brass_plate");
  for (let z = -CONSOLE.halfZ; z <= CONSOLE.halfZ; z++) for (let x = -CONSOLE.radius; x <= CONSOLE.radius; x++) {
    if (!inConsole(x, z) || ring.some(c => c.x === x && c.z === z)) continue;
    put(x, Y1, z, x === 0 && z === 0 ? B("lab_floor") : brass);
  }
  put(0, Y1, 0, B("tardis_rotor_foot"));
  for (let y = Y1 + 1; y <= Y1 + ROTOR_ROWS; y++) put(0, y, 0, B("tardis_rotor_tube"));
  put(0, Y1 + ROTOR_ROWS + 1, 0, B("tardis_rotor_foot"));
  for (let z = -CONSOLE.halfZ; z <= CONSOLE.halfZ; z++) for (let x = -CONSOLE.radius; x <= CONSOLE.radius; x++) if (inConsole(x, z)) put(x, FLOOR + HALL_H, z, B("tardis_canopy"));
}
/** Rows of glass in the time rotor's column. */
const ROTOR_ROWS = 5;

/** Command. The rest of the console room: the door, the scanner, the desk, the chairs, the clocks and the lamps. */
function furnishConsoleRoom() {
  // the doors: a blue door in a brass frame in the north wall (the portal fills the opening)
  put(DOOR.x, FLOOR + 1, DOOR.z, B("police_blue")); put(DOOR.x, FLOOR + 2, DOOR.z, B("police_blue"));
  for (const dx of [-1, 1]) for (const dy of [1, 2, 3]) put(DOOR.x + dx, FLOOR + dy, DOOR.z, B("brass_plate"));
  put(DOOR.x, FLOOR + 3, DOOR.z, B("brass_plate"));
  // the scanner: a wall of screens in the east wall
  for (let z = -1; z <= 1; z++) for (const dy of [2, 3]) put(13, FLOOR + dy, z, B(interiorKey("screen", 3)));
  for (let z = -2; z <= 2; z++) { put(13, FLOOR + 1, z, B("brass_plate")); }
  // a writing desk at the west of the room, a chair, a lamp; chairs by the scanner
  piece("desk_oak", -9, -6, 2); piece("lamp_desk", -9, -6, 2, Y1 + 1); piece("chair_oak", -9, -5, 0);
  for (const z of [-4, 4]) piece("armchair_blue", 10, z, 1);
  piece("table_round_oak", 10, 0); // no lamp on it: it would stand in front of the scanner
  for (const x of [-6, 6]) piece("clock_dark", x, -10, 2, FLOOR + 5);
  for (const [x, z] of [[-9, 7], [9, 7], [-9, -7], [9, -7]]) piece("lamp_floor_brass", x, z);
  for (const [x, z] of [[-4, 8], [4, 8]]) piece("mirror_standing", x, z, 0);
  run(-1, 8, 1, 9, () => B("rug_persian"), FLOOR + 1);
  for (const x of [-8, 8]) for (const z of [-4, 4]) put(x, FLOOR + 1, z, B("rug_red"));
}

/** Command. The west corridor's furniture: benches, sconces, a clock. */
function furnishCorridors() {
  const west = roomById("westhall"), south = roomById("southhall");
  for (const x of [-18, -30, -42]) { piece("bench_oak", x, west.rect[1], 2); piece("lamp_sconce", x, west.rect[3] + 1, 0, FLOOR + 3); }
  for (const z of [16, 30]) { piece("bench_oak", south.rect[0], z, 1); piece("clock_light", south.rect[2], z + 2, 3, FLOOR + 3); }
}

/** Command. The wardrobe: tall wardrobes along the north wall, mirrors, a table and a rug. */
function furnishWardrobe() {
  const [x0, z0, x1, z1] = roomById("wardrobe").rect;
  const woods = ["oak", "white", "pine", "black"];
  for (let x = x0; x <= x1; x++) big(`wardrobe_tall_${woods[(x - x0) % 4]}`, x, z0, 2);
  for (const x of [x0 + 1, x1 - 1]) piece("mirror_standing", x, z1 - 1, 0);
  piece("table_round_white", -23, -8); piece("lamp_table_white", -23, -8, 0, Y1 + 1);
  for (const x of [-25, -21]) piece("chair_white", x, -8, x < -23 ? 1 : 3);
  run(-25, -9, -21, -7, () => B("rug_persian"));
  piece("bench_cushion", x0 + 1, z1, 0);
}

/** Command. The library: bookcases on three walls, a reading table with chairs, two armchairs, a rug and lamps. */
function furnishLibrary() {
  const [x0, z0, x1, z1] = roomById("library").rect;
  for (let z = z0 + 1; z <= z1; z++) { big("bookcase_tall_oak", x0, z, 1); big("bookcase_tall_oak", x1, z, 3); }
  for (let x = x0 + 1; x <= x1 - 1; x++) if (x !== -23) big("bookcase_tall_birch", x, z1, 0);
  piece("table_round_oak", -23, 9); piece("lamp_table_green", -23, 9, 0, Y1 + 1);
  for (const [x, z, f] of [[-24, 9, 1], [-22, 9, 3], [-23, 8, 2], [-23, 10, 0]]) piece("chair_oak", x, z, f);
  piece("armchair_red", -26, 6, 1); piece("armchair_red", -20, 6, 3);
  run(-25, 7, -21, 11, () => B("rug_red"));
  piece("lamp_floor_brass", -26, 5); piece("lamp_floor_brass", -20, 5);
  piece("clock_dark", -23, z1 - 1, 0, FLOOR + 5);
}

/** Command. A bedroom: a bed with its head to the far wall, a wardrobe, a lamp, a rug and a desk or chair. */
function furnishBedroom(id, bed, other) {
  const [x0, z0, x1, z1] = roomById(id).rect, north = z0 < 0;
  big(bed, x0 + 1, north ? z0 : z1, north ? 2 : 0);
  big(other[0], x1, north ? z1 : z0, 3);
  piece(other[1], x0 + 3, north ? z0 : z1, north ? 2 : 0);
  piece("lamp_table_blue", x0, north ? z0 : z1, 0, Y1);
  run(x0 + 2, north ? z0 + 2 : z1 - 3, x1 - 2, north ? z0 + 3 : z1 - 2, () => B("rug_kids"));
  piece("mirror", x1, north ? z0 : z1, 3, FLOOR + 3);
}

/** Command. The workshop: long benches, drawers, instruments, a lamp on an arm and a screen on a stand. */
function furnishWorkshop() {
  const [x0, z0, x1, z1] = roomById("workshop").rect;
  for (let x = x0; x <= x1 - 1; x += 2) { big("desk_long_oak", x, z0, 2); piece("lamp_desk", x, z0, 2, Y1 + 1); }
  for (let z = z0 + 2; z <= z1 - 1; z += 2) piece("desk_drawers", x0, z, 1);
  big("desk_long_pc_white", -9, 21, 0);
  for (const x of [-9, -7]) piece("chair_office_black", x, 22, 0);
  for (const z of [17, 19]) put(x1, Y1, z, B("hull_console"));
  piece("lamp_floor_black", x1 - 1, z1 - 1);
  for (let z = z0; z <= z1; z += 3) put(x0 - 1 + 0, FLOOR + 3, z, B("lab_panel_dark"));
}

/** Command. The lounge: a long couch, armchairs, a round table, a rug and a food machine in the corner. */
function furnishLounge() {
  const [x0, z0, x1, z1] = roomById("lounge").rect;
  big("sofa_long_red", 7, z1, 0);
  piece("armchair_green", 6, 19, 1); piece("armchair_green", 12, 19, 3);
  piece("table_round_white", 9, 19); piece("lamp_table_coral", 9, 19, 0, Y1 + 1);
  run(7, 17, 11, 21, () => B("rug_blue"));
  put(x1, Y1, z0, B("lim_vending_lo_w")); put(x1, Y1 + 1, z0, B("lim_vending_hi_w"));
  put(x1, Y1, z0 + 1, B("lim_vending_lo_w")); put(x1, Y1 + 1, z0 + 1, B("lim_vending_hi_w"));
  big("bookcase_tall_white", x0, z0 + 2, 1);
  piece("clock_light", 9, z0, 2, FLOOR + 4);
  piece("lamp_floor_teal", x0, z1);
}

/** Command. The engine room: four tall glass tubes of light on a dais, brass rings, and panels along the walls. */
function furnishEngine() {
  const [x0, z0, x1, z1] = roomById("engine").rect;
  for (const [x, z] of [[-4, 38], [4, 38], [-4, 46], [4, 46], [0, 42]]) {
    put(x, Y1, z, B("tardis_rotor_foot"));
    for (let y = Y1 + 1; y <= Y1 + 7; y++) put(x, y, z, B("tardis_rotor_tube"));
    put(x, Y1 + 8, z, B("tardis_rotor_foot"));
  }
  for (let x = x0 + 1; x <= x1 - 1; x += 2) { put(x, Y1, z1, B(interiorKey(["plainA", "meters", "plainB", "time"][((x - x0) >> 1) % 4], 0))); put(x, Y1, z0, B(interiorKey("gravity", 2))); }
  for (let x = -2; x <= 2; x++) for (let z = 40; z <= 44; z++) if (Math.abs(x) + Math.abs(z - 42) >= 2 && Math.abs(x) + Math.abs(z - 42) <= 3) put(x, FLOOR, z, B("tile_checker"));
  for (const z of [37, 43, 47]) for (let x = x0; x <= x1; x++) if (Math.abs(x) === 7 || x === 0) put(x, FLOOR + 6, z, B("brass_plate"));
}

let built = false;
/** Command. Builds the placements once. */
function build() {
  if (built) return;
  built = true;
  buildConsole(); furnishConsoleRoom(); furnishCorridors(); furnishWardrobe(); furnishLibrary(); furnishWorkshop(); furnishLounge(); furnishEngine();
  furnishBedroom("bedroom1", "bed_blue", ["wardrobe_tall_white", "chair_oak"]);
  furnishBedroom("bedroom2", "bed_green", ["wardrobe_tall_oak", "chair_office_blue"]);
}

/* ============================================================================================================ columns */

/** Pure function. The facing (0 n, 1 e, 2 s, 3 w) from a wall cell toward an open neighbour, or -1 when it has none. @example wallFacing(0, 0, () => true) // 0 */
export function wallFacing(x, z, open) {
  for (let f = 0; f < 4; f++) if (open(x + STEP_CELLS[f][0], z + STEP_CELLS[f][1])) return f;
  return -1;
}

/**
 * Command. Paints one cell column (x, z) of the pocket into a kit column.
 *
 * @param {object} c - the column (ages/kit.js)
 * @param {number} x @param {number} z - world cell
 */
function paintCell(c, x, z) {
  const rows = openRows(x, z), top = FLOOR + HALL_H + ABOVE, room = roomAt(x, z);
  const wall = B("lab_panel_white"), roundelOf = f => B(interiorKey("roundel", f));
  c.box(x, FLOOR - BELOW, z, x, top, z, wall);
  if (rows === 0) {
    const f = wallFacing(x, z, (nx, nz) => openRows(nx, nz) > 0 && roomAt(nx, nz) !== null);
    if (f < 0) return;
    for (let y = FLOOR + ROUNDEL_FIRST; y < FLOOR + HALL_H; y += ROUNDEL_ROW_STEP) {
      const nx = x + STEP_CELLS[f][0], nz = z + STEP_CELLS[f][1], r = roomAt(nx, nz);
      if (y > FLOOR + r.h - 1 || (x + z + (y - FLOOR) / ROUNDEL_ROW_STEP) % 2 !== 0) continue;
      c.set(x, y, z, roundelOf(f));
    }
    return;
  }
  c.box(x, FLOOR + 1, z, x, FLOOR + rows, z, 0);
  const kind = room?.kind;
  c.set(x, FLOOR, z, B(FLOORS[kind] ?? "lab_floor_white"));
  if (room) c.set(x, FLOOR + rows + 1, z, (x % LIGHT_EVERY === 0 && z % LIGHT_EVERY === 0) ? B("lab_light") : B("lab_ceiling"));
  if (!room) c.set(x, FLOOR + rows + 1, z, B("lab_panel_dark")); // the lintel of a doorway
}
/** Floor block of each room kind. */
const FLOORS = {console: "lab_floor_white", corridor: "lab_floor_white", wardrobe: "parquet_dark", library: "parquet_oak", bedroom: "parquet_oak", workshop: "lab_floor", lounge: "carpet_blue", engine: "lab_floor"};

/**
 * Command. Paints the console room's floor inlay: two rings of dark tiles round the console.
 */
function inlay(c, x, z) {
  const r = Math.hypot(x, z * 1.2);
  if (roomAt(x, z)?.id === "console" && ((r > 7 && r < 8) || (r > 9.5 && r < 10.3))) c.set(x, FLOOR, z, B("lab_floor"));
}

/**
 * Query. The generator of the pocket (the contract of the Age terrain: `column`, `surfaceY`, `seed`).
 *
 * @param {number} seed - the home seed (the pocket is the same for every seed; kept for the contract)
 * @returns {{seed: number, column: Function, surfaceY: Function}}
 */
export function tardisGenerator(seed) {
  build();
  return {
    seed,
    column(cx, cz) {
      const c = makeColumn(cx, cz), [fx0, fz0, fx1, fz1] = FOOTPRINT;
      if (c.hits(fx0, fz0, fx1, fz1)) {
        for (let z = Math.max(c.z0, fz0); z <= Math.min(c.z1, fz1); z++) for (let x = Math.max(c.x0, fx0); x <= Math.min(c.x1, fx1); x++) { paintCell(c, x, z); inlay(c, x, z); }
        for (const [key, id] of PLACEMENTS) { const [x, y, z] = key.split(",").map(Number); c.set(x, y, z, id); }
      }
      return c.finish();
    },
    surfaceY: () => FLOOR,
  };
}

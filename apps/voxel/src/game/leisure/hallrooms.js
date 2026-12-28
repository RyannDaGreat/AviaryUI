/**
 * The rooms of the Rec Hall around its lanes (leisure/hall.js): the lobby with the shoe counter, lockers, snack bar and office, the arcade and pool lounge, and the details that
 * make the building look used. Modelled on a real bowling centre: a lobby that opens onto the lanes through one wide arch, a shoe rental counter with the shoes on shelves
 * behind it, lockers, a snack bar with its kitchen behind, a lounge with pool tables and an arcade with a prize counter, patterned carpet and a lot of light colour.
 *
 * Every room is built from a builder `b = {put, fill, furn}` (hall.js) in hall coordinates: x east, z south, y up from the floor line. Nothing here reads the world.
 */
import {ID} from "../blocks.js";
import {furnId} from "../furniture/place.js";
import {CABINETS} from "../arcade/cabinets.js";
import {cabinetId} from "../arcade/place.js";
import {bigPoolKey} from "./bigpoolblocks.js";
import {bigTableCells} from "./bigpoolsite.js";

/** Local facings of a piece: 0 north (-z), 1 east, 2 south, 3 west. */
const NORTH = 0, EAST = 1, SOUTH = 2, WEST = 3;
/** The rooms (hall coordinates, inclusive): the lobby, the lane hall, the lounge in the east, and the rows and columns that divide them. */
export const ROOMS = {
  lobby: {x0: 1, x1: 46, z0: -23, z1: -14}, lanes: {x0: 1, x1: 27, z0: -12, z1: 19}, lounge: {x0: 29, x1: 45, z0: -12, z1: 19},
  wallZ: -13, wallX: 28, arch: {x0: 9, x1: 26, height: 5}, loungeDoor: {x0: 36, x1: 39, height: 4}, lanesDoors: [[-7, -4], [8, 11]],
};
/** Pure function. A block id by key; throws for a key that is not a block (a misspelt piece must not place nothing). @example block("lumen") // the id of Lumen */
export const block = key => { const id = ID[key]; if (id === undefined) throw new Error(`rec hall: no block "${key}"`); return id; };

/**
 * Pure function. The floor block of the lobby: a checker, with a red carpet runner from the door to the arch.
 *
 * @example lobbyFloor(22, -20) // "lvl_carpet_red"
 * @example lobbyFloor(12, -20) // "tile_checker"
 */
export const lobbyFloor = (dx, dz) => dx >= 21 && dx <= 24 && dz <= -14 ? "lvl_carpet_red" : "tile_checker";

/**
 * Pure function. The floor block of the concourse behind the lanes: plum carpet with a blue diamond lattice (a diagonal every six blocks), as in a real centre's carpet.
 *
 * @example concourseFloor(0, 0) // "lvl_carpet_blue"
 * @example concourseFloor(1, 0) // "lvl_carpet_plum"
 */
export const concourseFloor = (dx, dz) => (dx + dz) % 6 === 0 || (dx - dz) % 6 === 0 ? "lvl_carpet_blue" : "lvl_carpet_plum";

/**
 * Pure function. The floor of the arcade: black with specks of coloured carpet, so it looks like a night sky (a speck where a prime-ish hash of the cell comes out zero).
 *
 * @example loungeFloor(0, 0) // "lvl_carpet_blue"
 * @example loungeFloor(1, 0) // "plaster_black"
 */
export const loungeFloor = (dx, dz) => {
  const h = (dx * 7 + dz * 13 + 55) % 11;
  return h === 0 ? "lvl_carpet_blue" : h === 5 ? "lvl_carpet_red" : h === 8 && dz % 3 === 0 ? "lvl_carpet_green" : "plaster_black";
};

/** Command. The floors of every room, one block under the floor line (the lane hall's own approach is wood). */
export function buildFloors(b) {
  const {lobby, lanes, lounge} = ROOMS;
  for (let x = lobby.x0 - 1; x <= lobby.x1 + 1; x++) for (let z = lobby.z0; z <= lobby.z1; z++) b.put(x, -1, z, block(lobbyFloor(x, z)));
  for (let x = lanes.x0; x <= lanes.x1; x++) for (let z = lanes.z0; z <= lanes.z1; z++) b.put(x, -1, z, block(concourseFloor(x, z)));
  for (let x = lounge.x0; x <= lounge.x1; x++) for (let z = lounge.z0; z <= lounge.z1; z++) b.put(x, -1, z, block(loungeFloor(x, z)));
  b.fill([ROOMS.wallX, -1, lanes.z0], [ROOMS.wallX, -1, lanes.z1], block("plaster_black"));
  b.fill([lobby.x0, -1, ROOMS.wallZ], [lobby.x1, -1, ROOMS.wallZ], block("marble_dark"));
}

/** Command. The walls that divide the rooms, with the wide arch from the lobby onto the lanes, the doorway to the lounge, and two doorways from the lanes into it. */
export function buildPartitions(b, wall) {
  const {lobby, lanes, arch, loungeDoor, wallZ, wallX} = ROOMS, top = wall;
  b.fill([lobby.x0, 0, wallZ], [lobby.x1, 2, wallZ], block("plaster_teal"));
  b.fill([lobby.x0, 3, wallZ], [lobby.x1, top, wallZ], block("plaster_white"));
  b.fill([arch.x0, 0, wallZ], [arch.x1, arch.height - 1, wallZ], 0);
  b.fill([loungeDoor.x0, 0, wallZ], [loungeDoor.x1, loungeDoor.height - 1, wallZ], 0);
  for (const x of [arch.x0 - 1, arch.x1 + 1]) b.fill([x, 0, wallZ], [x, top, wallZ], block("marble"));
  b.fill([arch.x0, arch.height, wallZ], [arch.x1, arch.height, wallZ], block("glass_amber")); // a warm glass band over the arch
  b.fill([wallX, 0, lanes.z0], [wallX, top, lanes.z1], block("plaster_purple"));
  for (const [z0, z1] of ROOMS.lanesDoors) b.fill([wallX, 0, z0], [wallX, 3, z1], 0);
  for (const [z0, z1] of ROOMS.lanesDoors) for (const z of [z0 - 1, z1 + 1]) b.fill([wallX, 0, z], [wallX, top, z], block("marble_dark"));
  for (const [z0, z1] of ROOMS.lanesDoors) b.fill([wallX, 4, z0], [wallX, 4, z1], block("glass_blue")); // neon over each doorway into the lounge
}

/** Command. Neon and warm light: a coloured strip along the top of each wall, and window lamps over the counters. */
export function buildNeon(b, wall) {
  const {lobby, lanes, lounge, wallZ, wallX} = ROOMS, y = wall - 1;
  b.fill([lanes.x0, y, lanes.z0], [lanes.x0, y, lanes.z1], block("glass_red"));
  b.fill([lounge.x0, y, lounge.z0], [lounge.x1, y, lounge.z0], block("glass_blue"));
  b.fill([lounge.x1, y, lounge.z0], [lounge.x1, y, lounge.z1], block("glass_green"));
  b.fill([lounge.x0, y, lounge.z1], [lounge.x1, y, lounge.z1], block("glass_red"));
  b.fill([lobby.x0, y, lobby.z1 - 1], [lobby.x1, y, lobby.z1 - 1], block("glass_amber"));
  for (let x = lounge.x0 + 2; x < lounge.x1; x += 6) for (let z = lounge.z0 + 3; z < lounge.z1; z += 6) { b.put(x, wall, z, block("lumen")); b.put(x + 1, wall, z, block("glass_blue")); b.put(x - 1, wall, z, block("glass_red")); }
}

/** Command. The shoe rental counter with the shoes on the shelves behind it, stools in front, and brass pendant lamps. */
export function buildShoeCounter(b) {
  const x0 = 10, x1 = 19, z = -19, shelf = -22, shoes = ["red_brick", "shingle_blue", "shingle_green", "chalk_brick", "plaster_orange", "plaster_pink"].map(block);
  b.fill([x0, 0, z], [x1, 0, z], block("oak_planks"));
  b.fill([x0, 4, z - 1], [x1, 4, z], block("oak_planks")); // a canopy over the counter, the lamps hang from it
  b.fill([x0, 0, shelf], [x1, 3, shelf], block("pine_planks"));
  for (let x = x0; x <= x1; x++) for (const dy of [0, 1, 2]) b.put(x, dy, shelf + 1, shoes[(x * 3 + dy * 5) % shoes.length]); // pairs of shoes, a different colour each
  b.fill([x0, 4, shelf], [x1, 4, shelf + 1], block("plaster_orange")); // the sign board over the shelves
  b.fill([x0 + 1, 4, shelf + 1], [x1 - 1, 4, shelf + 1], block("lumen"));
  for (const x of [12, 17]) b.furn(x, 3, z, "lamp_pendant_brass", NORTH);
  for (const x of [11, 13, 15, 17, 19]) b.furn(x, 0, z + 2, "stool_oak", NORTH);
  b.furn(x0 - 1, 0, z + 1, "plant_ficus", NORTH); b.furn(x1 + 1, 0, z + 1, "plant_palm", NORTH);
}

/** Command. Lockers in two colours along the lobby's west wall, a bench in front of them and a trash bin. */
export function buildLockers(b) {
  const colours = ["plaster_blue", "plaster_orange", "plaster_teal", "plaster_red"].map(block);
  for (let z = -17; z <= -14; z++) { b.put(1, 0, z, colours[(z + 17) % colours.length]); b.put(1, 1, z, colours[(z + 18) % colours.length]); b.put(1, 2, z, block("plaster_gray")); }
  b.furn(2, 0, -16, "bench_oak", WEST); b.furn(2, 0, -15, "bench_oak", WEST);
  b.furn(2, 0, -14, "trash_bin", NORTH);
}

/** Command. The snack bar: a counter with stools, the kitchen behind it (fridge, stove, coffee machine, shelves), tables and chairs, sofas and plants. */
export function buildSnackBar(b) {
  const x0 = 31, x1 = 43, z = -19;
  b.fill([x0, 0, z], [x1, 0, z], block("plaster_white"));
  b.fill([x0 - 1, 0, -23], [x0 - 1, 3, z + 1], block("plaster_yellow")); b.fill([x1 + 1, 0, -23], [x1 + 1, 3, z + 1], block("plaster_yellow"));
  b.fill([x0 - 1, 4, -23], [x1 + 1, 4, z + 1], block("plaster_yellow")); // the kitchen's own low ceiling
  b.fill([x0, 0, -23], [x1, 3, -23], block("plaster_white"));
  b.fill([x0, 0, -23], [x1, 0, -23], block("tile_white"));
  b.fill([x0, -1, -22], [x1, -1, -20], block("tile_white")); // the kitchen floor
  b.fill([x0 - 1, 0, -21], [x0 - 1, 2, -20], 0); b.furn(x0 - 1, 0, -21, "curtain_red", EAST); b.furn(x0 - 1, 0, -20, "curtain_red", EAST); // the staff door into the kitchen, a curtain
  b.furn(x0 + 1, 0, -22, "fridge", SOUTH); b.furn(x0 + 3, 0, -22, "fridge_black", SOUTH);
  b.furn(x0 + 5, 0, -22, "stove_lit", SOUTH); b.furn(x0 + 7, 0, -22, "stove", SOUTH); b.furn(x0 + 8, 0, -22, "range_hood", SOUTH);
  b.furn(x0 + 10, 0, -22, "counter_drawers_white", SOUTH); b.furn(x0 + 11, 0, -22, "counter_white", SOUTH);
  b.furn(x0 + 4, 1, z, "coffee_machine", SOUTH); b.furn(x0 + 9, 1, z, "speaker_box", SOUTH);
  for (let x = x0 + 1; x <= x1 - 1; x += 2) b.furn(x, 3, z, "lamp_pendant_white", NORTH);
  b.fill([x0, 3, z], [x1, 3, z], block("glass_red")); // the menu board's neon (the lamps hang in front of it)
  for (let x = x0 + 1; x <= x1; x += 2) b.furn(x, 0, z + 1, x % 4 === 3 ? "stool_bar_steel" : "stool_bar_black", NORTH);
  const tables = [[33, -15], [37, -15], [41, -15]];
  tables.forEach(([x, tz], i) => {
    b.furn(x, 0, tz, i === 1 ? "table_round_oak" : "table_round_white", NORTH);
    b.furn(x - 1, 0, tz, i === 1 ? "chair_oak" : "chair_white", EAST); b.furn(x + 1, 0, tz, i === 1 ? "chair_oak" : "chair_white", WEST);
  });
  for (const x of [30, 44]) b.furn(x, 0, -14, x === 30 ? "plant_monstera" : "plant_snake", NORTH);
  b.furn(45, 0, -17, "sofa_red_end_l", WEST); b.furn(45, 0, -16, "sofa_red_mid", WEST); b.furn(45, 0, -15, "sofa_red_end_r", WEST);
  b.furn(44, 0, -16, "table_coffee_walnut", NORTH);
}

/** Command. The manager's office behind the shoe counter's west end: a desk and chair, filing cabinets, a coat rack, a lamp and a plant; a red curtain for a door. */
export function buildOffice(b) {
  b.fill([8, 0, -23], [8, 4, -18], block("plaster_gray"));
  b.fill([1, 0, -18], [8, 4, -18], block("plaster_gray")); b.fill([4, 0, -18], [5, 2, -18], 0);
  b.furn(4, 0, -18, "curtain_red", SOUTH); b.furn(5, 0, -18, "curtain_red", SOUTH);
  b.furn(3, 0, -22, "desk_pc_oak", SOUTH); b.furn(3, 0, -21, "chair_office_black", NORTH);
  b.furn(2, 1, -22, "lamp_desk", SOUTH);
  b.furn(1, 0, -20, "filing_cabinet", EAST); b.furn(1, 0, -21, "filing_cabinet", EAST);
  b.furn(7, 0, -19, "coat_rack", NORTH); b.furn(7, 0, -22, "plant_fern", NORTH);
  b.furn(6, 0, -22, "tv_unit_on", SOUTH); b.furn(5, 0, -20, "rug_persian", NORTH);
}

/** Command. Seating behind the approaches: benches facing the lanes with a coffee table, a different plant at each end, sofas in the corner by the arch. */
export function buildSeating(b) {
  for (const [x0, x1] of [[3, 8], [15, 20]]) {
    for (let x = x0; x <= x1; x++) b.furn(x, 0, -12, x % 2 ? "bench_oak" : "bench_cushion", SOUTH);
    b.furn(x0 - 1, 0, -12, "plant_bush", NORTH); b.furn(x1 + 1, 0, -12, "plant_ficus_white", NORTH);
  }
  for (const x of [11, 12, 13, 14]) b.furn(x, 0, -12, x === 11 ? "sofa_blue_end_l" : x === 14 ? "sofa_blue_end_r" : "sofa_blue_mid", SOUTH);
  b.furn(22, 0, -12, "sofa_green", SOUTH); b.furn(23, 0, -12, "sofa_green", SOUTH);
  b.furn(25, 0, -12, "sofa_yellow", SOUTH); b.furn(26, 0, -12, "sofa_yellow", SOUTH);
}

/** Command. The trophy case on the lobby's far wall, two pictures and a clock. */
export function buildTrophies(b) {
  b.fill([28, 0, -14], [30, 0, -14], block("marble_dark"));
  b.fill([28, 1, -14], [30, 2, -14], block("glass"));
  for (const x of [28, 30]) b.put(x, 1, -14, block("lumen"));
  b.put(29, 1, -14, block("star_marble"));
  b.furn(27, 2, -14, "clock_light", NORTH); b.furn(31, 2, -14, "picture_hills", NORTH); b.furn(7, 2, -14, "picture_sea", NORTH);
}

/** Command. Two full-size pool tables on the lounge's west side with a pendant lamp over each, the jukebox against the wall, and a bar of stools. */
export function buildPoolLounge(b, o) {
  const tables = [[32, 1], [32, 8]];
  for (const [x, z] of tables) {
    bigTableCells(o.x + x, o.z + z, 0).forEach(([wx, wz], i) => b.world.setBlock(wx, o.y, wz, i === 0 ? ID[bigPoolKey(0)] : ID.pool_table_cell));
    b.fill([x, 4, z], [x + 3, 4, z + 1], block("oak_planks")); // a lamp rail over the table, hung on bars from the roof
    for (const px of [x, x + 3]) b.fill([px, 5, z], [px, 7, z], block("cage_bars"));
    b.furn(x + 1, 3, z, "lamp_pendant_brass", NORTH); b.furn(x + 2, 3, z + 1, "lamp_pendant_brass", NORTH);
  }
  b.put(30, 0, -11, block("jukebox")); b.furn(31, 0, -11, "speaker_box", SOUTH);
  for (let z = 14; z <= 18; z += 2) b.furn(30, 0, z, "stool_bar_black", EAST);
  b.fill([29, 0, 15], [29, 1, 18], block("plaster_blue"));
  for (const [x, z] of tables) { b.furn(x - 1, 0, z, "chair_office_red", EAST); b.furn(x + 4, 0, z, "chair_office_blue", WEST); }
}

/** Command. Arcade: the six cabinets along the east wall and again, in another order, back to back in an island, a prize counter with toys on the south wall, and a high-score screen. */
export function buildArcade(b) {
  const zs = [-10, -8, -6, -4, -2, 0], n = CABINETS.length;
  zs.forEach((z, i) => b.put(46, 0, z, cabinetId(CABINETS[i % n].id, WEST)));
  zs.forEach((z, i) => b.put(42, 0, z, cabinetId(CABINETS[(i + 3) % n].id, EAST)));
  b.fill([37, 0, 17], [44, 0, 17], block("oak_planks")); // the prize counter, toys on top, shelves behind
  b.fill([37, 0, 19], [44, 3, 19], block("pine_planks"));
  for (let x = 37; x <= 44; x++) b.furn(x, 1, 17, x % 3 === 0 ? "toy_bear" : x % 3 === 1 ? "toy_blocks" : "toy_chest", NORTH);
  b.furn(41, 3, 19, "tv_wall", NORTH);
}

/** Command. Plants in the corners of the lane hall, and a banner of colour on the arch's pillars. */
export function buildDecor(b) {
  const plants = ["plant_palm", "plant_ficus", "plant_bamboo", "plant_monstera"];
  [[1, -12], [27, -12], [1, 19], [27, 19]].forEach(([x, z], i) => b.furn(x, 0, z, plants[i], NORTH));
  for (const x of [8, 27]) b.fill([x, 1, -14], [x, 3, -14], block("plaster_orange"));
}

/** Command. The backboards of the menu boards over the snack bar's pass and of the shoe rental board over the shoe counter (hallsigns.js hangs the pictures on their fronts). */
export function buildBoards(b) {
  b.fill([31, 5, -18], [44, 6, -18], block("plaster_black"));
  b.fill([10, 5, -19], [19, 6, -19], block("plaster_black"));
}

/**
 * Command. Light where a real centre has it: fluorescent troffers (lumen blocks) in the kitchen's ceiling, wall lights along the lounge, and lumen lamps hanging low over the arcade and the
 * lounge's floor, so neither room is a dim box. (The engine has one white light level: a "colour" of a room is its neon glass and its carpet, the brightness is the number of lumens.)
 */
export function buildBrightness(b, wall) {
  const {lounge} = ROOMS;
  for (let x = 31; x <= 43; x += 3) for (const z of [-22, -20]) b.put(x, 4, z, block("lumen")); // troffers in the kitchen's low ceiling
  for (let z = lounge.z0 + 1; z <= lounge.z1 - 1; z += 4) { b.put(lounge.x0, 3, z, block("lumen")); b.put(lounge.x1, 3, z, block("lumen")); } // wall lights down both sides
  for (const x of [34, 38, 42]) for (let z = lounge.z0 + 2; z <= lounge.z1 - 2; z += 4) { // lamps hung low on a chain of bars
    if (z >= 0 && z <= 3 || z >= 7 && z <= 10) continue; // the pool tables have their own lamp rails
    b.put(x, 5, z, block("lumen")); b.fill([x, 6, z], [x, wall - 1, z], block("cage_bars"));
  }
  for (let x = 3; x <= 25; x += 4) b.put(x, 3, ROOMS.wallZ + 1, block("lumen")); // lights along the back of the lobby's partition, on the lane side
}

/**
 * Pure function. Where the gnomes with jobs and the patrons are (hallstaff.js) is in that file; this is only the table of quiet sounds below.
 * The quiet sounds of the room: [x, y, z, sound, volume, pitch, seconds between]. The arcade beeps, the kitchen sizzles, a cue ball clacks on the tables, the pinsetters of the busy lanes clunk.
 */
export const HALL_SOUNDS = [
  [44.5, 1, -8, "pickup", 0.2, 2.2, 3], [42.5, 1, -2, "pickup", 0.18, 1.7, 4.5], [46.5, 1, -4, "ui_click", 0.25, 1.4, 5],
  [37.5, 1, -21.5, "step_water", 0.2, 0.9, 6], [33.5, 1, 2.5, "impact_stone", 0.25, 2, 9], [33.5, 1, 9.5, "impact_stone", 0.25, 1.8, 11],
  [11.5, 1, 10, "ui_click", 0.2, 0.7, 7], [53.5, 1, 6, "cup_set_down", 0.2, 1.2, 12], [18.5, 1, -20.5, "cup_set_down", 0.2, 1.4, 14],
];

/**
 * The east wing and the back of the Rec Hall (leisure/hall.js): the VIP lane room, the sealed Hall of Fame, and the service corridor behind the pits with the mechanic's workshop
 * and the cleaner's closet. A real bowling centre is more than its lanes: behind the pins there is a machine room where the mechanic fixes jammed pinsetters, and the owner
 * keeps a wall for the people who bowled a perfect game.
 *
 * Every room is built from a builder `b = {put, fill, furn}` (hall.js builderFor) in hall coordinates: x east, z south, y up from the floor line. Nothing here reads the world.
 */
import {block} from "./hallrooms.js";

/** Local facings of a piece: 0 north (-z), 1 east (+x), 2 south (+z), 3 west (-x). */
const NORTH = 0, EAST = 1, SOUTH = 2, WEST = 3;

/**
 * The rooms of the wing, the corridor and the seals (hall coordinates, inclusive).
 *   vip      the VIP lane room, east of the lounge (door at x = wallX, z = door.z0..z1); its lane is in the middle (hall.js LANES)
 *   fame     the Hall of Fame, north of the VIP room: sealed with a wall of the lobby's stone until somebody bowls 300 (`seal`: x of the wall and its cells in z, from the floor up)
 *   service  the corridor behind the pits: its z range, the wall between it and the lanes, the door from the lounge, and where the workshop and the janitor's corner are (x range along the outer wall)
 */
export const WING = {
  vip: {x0: 48, x1: 57, z0: -12, z1: 19, wallX: 47, door: {z0: 6, z1: 9, height: 4}},
  fame: {x0: 48, x1: 57, z0: -23, z1: -14, wallZ: -13, seal: {x: 47, z0: -21, z1: -19, height: 3}, pedestal: {x: 52, z: -19}},
  service: {z0: 21, z1: 23, wallZ: 20, staffDoor: {x0: 33, x1: 34, height: 3}, workshop: {x0: 1, x1: 9}, closet: {x0: 38, x1: 44}},
};
/** Pure function. The block key of the seal's cells (the same stone as every wall of the hall, so the wall shows nothing). @example sealCells()[0] // [47, 0, -21] */
export const sealCells = () => {
  const {x, z0, z1, height} = WING.fame.seal, out = [];
  for (let z = z0; z <= z1; z++) for (let y = 0; y < height; y++) out.push([x, y, z]);
  return out;
};

/** Where the items fall when the Hall of Fame opens (the pedestal's top, hall coordinates), and what they are: [item key, how many]. */
export const FAME_PRIZE = {at: [52.5, 2, -18.5], items: [["gold_block", 2], ["statue", 1], ["star_marble", 8]]};

/** Command. The partition walls of the wing and the corridor, and every doorway in them (the seal of the Hall of Fame stays closed). */
export function buildWingWalls(b, wall) {
  const {vip, fame, service} = WING, top = wall;
  b.fill([vip.wallX, 0, fame.z0], [vip.wallX, top, vip.z1], block("stone_brick")); // the lounge's east wall and the lobby's: the wing is behind it
  b.fill([vip.wallX, 0, vip.door.z0], [vip.wallX, vip.door.height - 1, vip.door.z1], 0);
  b.fill([vip.wallX, vip.door.height, vip.door.z0], [vip.wallX, vip.door.height, vip.door.z1], block("glass_amber")); // a warm glass band over the VIP door
  for (const z of [vip.door.z0 - 1, vip.door.z1 + 1]) b.fill([vip.wallX, 0, z], [vip.wallX, top, z], block("marble_dark"));
  b.fill([fame.x0, 0, fame.wallZ], [fame.x1, top, fame.wallZ], block("stone_brick")); // between the Hall of Fame and the VIP room
  b.fill([service.workshop.x0 - 1, 0, service.wallZ], [vip.x1 + 1, top, service.wallZ], block("plaster_gray")); // the wall behind every pit
  b.fill([service.staffDoor.x0, 0, service.wallZ], [service.staffDoor.x1, service.staffDoor.height - 1, service.wallZ], 0);
}

/** Command. The doorways behind each lane's pit (one cell wide, three high): the mechanic goes through them to the pinsetter. @param {number[]} laneXs - the x of each lane's middle board */
export function buildPitDoors(b, laneXs) {
  for (const x of laneXs) { b.fill([x, 0, WING.service.wallZ], [x, 2, WING.service.wallZ], 0); b.fill([x, 3, WING.service.wallZ], [x, 3, WING.service.wallZ], block("marble_dark")); }
}

/** Command. The floor and the light of the service corridor: a plain grey concrete floor, a low ceiling and a lumen every few blocks. */
function buildCorridor(b) {
  const {service} = WING;
  b.fill([1, -1, service.z0], [57, -1, service.z1], block("plaster_gray"));
  b.fill([1, 4, service.z0], [57, 4, service.z1], block("plaster_gray"));
  for (let x = 2; x <= 56; x += 3) b.put(x, 4, 22, block("lumen"));
}

/** Command. The mechanic's workshop at the corridor's west end: a long bench along the outer wall with a tool board over it, crates of spare pins, stools, a lamp, a shelf of parts. */
function buildWorkshop(b) {
  const {workshop} = WING.service;
  b.fill([workshop.x0, 0, 23], [workshop.x1, 0, 23], block("workbench"));
  b.fill([workshop.x0, 1, 23], [workshop.x1, 3, 23], block("pine_planks")); // the tool board
  for (let x = workshop.x0 + 1; x <= workshop.x1 - 1; x += 2) { b.put(x, 2, 23, block("brass_plate")); b.put(x + (x % 4 ? 1 : -1), 1, 23, block("chalk_brick")); }
  for (const x of [2, 7]) b.furn(x, 0, 22, "stool_step", NORTH);
  b.put(9, 0, 21, block("crate")); b.put(9, 1, 21, block("crate")); b.fill([8, 0, 21], [8, 1, 21], block("plaster_white")); // a stack of spare pins in white
  b.furn(1, 1, 23, "lamp_desk", NORTH); b.furn(workshop.x1 + 1, 0, 23, "trash_bin", NORTH);
  b.furn(workshop.x0, 0, 21, "shelf_cubes_oak", SOUTH); b.furn(workshop.x0 + 1, 0, 21, "filing_cabinet", SOUTH);
}

/** Command. The janitor's corner against the outer wall: a sink, a washing machine, shelves of supplies, barrels, a laundry basket. */
function buildCloset(b) {
  const {closet} = WING.service;
  b.furn(closet.x0, 0, 23, "sink_kitchen_white", NORTH); b.furn(closet.x0 + 1, 0, 23, "washing_machine", NORTH);
  b.furn(closet.x0 + 2, 0, 23, "shelf_cubes_white", NORTH); b.furn(closet.x0 + 3, 0, 23, "shelf_cubes_white", NORTH);
  b.put(closet.x1 - 1, 0, 23, block("barrel")); b.put(closet.x1, 0, 23, block("barrel")); b.furn(closet.x1 + 1, 0, 23, "laundry_basket", NORTH);
  b.fill([closet.x0, 3, 23], [closet.x1, 3, 23], block("plaster_teal")); // the board the JANITOR sign hangs on
}

/** Command. The corridor, the workshop and the janitor's corner. */
export function buildService(b) { buildCorridor(b); buildWorkshop(b); buildCloset(b); }

/** Command. The VIP room: dark red carpet with a marble border, walls panelled in black, a bar with stools and a host's station by the door, leather sofas behind the approach, brass lamps. */
export function buildVip(b, laneX) {
  const {vip} = WING;
  for (let x = vip.x0; x <= vip.x1; x++) for (let z = vip.z0; z <= vip.z1; z++) b.put(x, -1, z, block(x === vip.x0 || x === vip.x1 || z === vip.z0 || z === vip.z1 ? "marble" : (x + z) % 2 ? "lvl_carpet_red" : "lvl_carpet_plum"));
  b.fill([vip.x1, 0, vip.z0], [vip.x1, 2, vip.z1], block("plaster_black")); // the east wall panelled
  b.fill([vip.x0, 0, vip.z0], [vip.x1, 0, vip.z0], block("plaster_black")); b.fill([vip.x0, 1, vip.z0], [vip.x1, 1, vip.z0], block("plaster_black")); // the back wall behind the sofas
  for (const x of [vip.x0 + 1, vip.x1 - 1]) b.fill([x, 1, vip.z0], [x, 2, vip.z0], block("gold_plate"));
  b.fill([vip.x0, 7, vip.z0], [vip.x1, 7, vip.z1], block("plaster_black")); // a dark ceiling with a few gold lights in it
  for (let x = vip.x0 + 1; x <= vip.x1 - 1; x += 4) for (let z = vip.z0 + 2; z <= vip.z1 - 2; z += 4) { b.put(x, 7, z, block("lumen")); b.furn(x, 6, z, "lamp_pendant_brass", NORTH); }
  // seating behind the approach: leather sofas facing the lane, a low table each side
  for (const [x0, x1] of [[vip.x0 + 1, vip.x0 + 3], [vip.x1 - 3, vip.x1 - 1]]) {
    b.furn(x0, 0, vip.z0 + 1, "sofa_red_end_l", SOUTH); b.furn(x0 + 1, 0, vip.z0 + 1, "sofa_red_mid", SOUTH); b.furn(x1, 0, vip.z0 + 1, "sofa_red_end_r", SOUTH);
    b.furn(x0 + 1, 0, vip.z0 + 3, "table_coffee_glass", NORTH);
  }
  b.furn(laneX - 1, 0, vip.z0 + 1, "armchair_red", SOUTH); b.furn(laneX + 1, 0, vip.z0 + 1, "armchair_red", SOUTH);
  // the bar along the west wall, south of the door
  b.fill([vip.x0, 0, 11], [vip.x0, 0, 17], block("marble_dark")); b.fill([vip.x0, 1, 11], [vip.x0, 3, 11], block("plaster_black"));
  for (let z = 12; z <= 17; z += 2) b.furn(vip.x0 + 1, 0, z, "stool_bar_black", WEST);
  for (const z of [12, 14, 16]) b.put(vip.x0, 1, z, block("glass"));
  b.furn(vip.x0, 1, 13, "coffee_machine", EAST); b.furn(vip.x0, 1, 15, "speaker_box", EAST);
  // the host's station inside the door: a console table and a plant either side of the way in
  b.furn(vip.x0 + 1, 0, vip.door.z0 - 1, "table_console", EAST); b.furn(vip.x0 + 1, 0, vip.door.z1 + 1, "plant_orchid", EAST);
  b.furn(vip.x1 - 1, 0, 8, "rug_persian", NORTH); b.furn(vip.x1 - 1, 0, 9, "plant_palm", WEST);
  b.furn(vip.x1 - 1, 0, 14, "tv_wall", WEST); b.furn(vip.x1 - 1, 0, 17, "plant_ficus", WEST);
  for (const z of [-6, 4, 12]) b.fill([vip.x1 - 1, 1, z], [vip.x1 - 1, 2, z], block("plaster_purple")); // velvet panels
}

/** Command. The Hall of Fame, closed: a marble floor with a red runner, glass cases of trophies along the north wall, a pedestal with a golden pin, the wall for the names, plants and lights. */
export function buildFame(b) {
  const {fame} = WING, {pedestal} = fame;
  for (let x = fame.x0; x <= fame.x1; x++) for (let z = fame.z0; z <= fame.z1; z++) b.put(x, -1, z, block(x >= 51 && x <= 53 ? "lvl_carpet_red" : "marble_dark"));
  b.fill([fame.x0, 0, fame.z0], [fame.x1, 3, fame.z0], block("plaster_black")); // the back wall behind the cases
  for (let x = fame.x0 + 1; x <= fame.x1 - 1; x += 3) {
    b.fill([x, 0, fame.z0 + 1], [x + 1, 0, fame.z0 + 1], block("marble_dark")); b.fill([x, 1, fame.z0 + 1], [x + 1, 2, fame.z0 + 1], block("glass"));
    b.put(x, 1, fame.z0 + 1, block("lumen")); b.put(x + 1, 1, fame.z0 + 1, block(x % 2 ? "star_marble" : "gold_block"));
  }
  b.fill([pedestal.x - 1, 0, pedestal.z - 1], [pedestal.x + 1, 0, pedestal.z + 1], block("marble")); // the pedestal, and on it the golden pin
  b.put(pedestal.x, 1, pedestal.z, block("marble_dark")); b.put(pedestal.x, 2, pedestal.z, block("gold_block")); b.put(pedestal.x, 3, pedestal.z, block("gold_plate")); b.put(pedestal.x, 4, pedestal.z, block("gold_block"));
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.put(pedestal.x + dx, 1, pedestal.z + dz, block("lumen"));
  for (const x of [fame.x0 + 1, fame.x1 - 1]) { b.furn(x, 0, fame.z0 + 3, "plant_palm", SOUTH); b.furn(x, 0, fame.z1 - 1, "plant_ficus", NORTH); }
  b.fill([fame.x0, 7, fame.z0], [fame.x1, 7, fame.z1], block("plaster_black"));
  for (let x = fame.x0 + 2; x <= fame.x1 - 2; x += 3) for (let z = fame.z0 + 2; z <= fame.z1 - 2; z += 3) b.put(x, 7, z, block("lumen"));
}

/** Command. The seal of the Hall of Fame: the wall it is cut from (the same stone as the rest). */
export function buildSeal(b) { for (const [x, y, z] of sealCells()) b.put(x, y, z, block("stone_brick")); }

/** Command. Opens the Hall of Fame: the seal's cells are air. @param {{world: object, o: object}} b @returns {number} how many cells were opened */
export function openSeal(b) {
  const cells = sealCells();
  for (const [x, y, z] of cells) b.put(x, y, z, 0);
  return cells.length;
}

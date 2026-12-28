/**
 * The works on the surface of the Deep Mine: the tipple where the slope's carts empty (a plank bin by the rail), the assay office where the ore is weighed and bought (a shopkeeper
 * gnome with the shop `mine_buyer`), the lamp room, the fan house over the ventilation shaft, and the carts of the miners with the gnomes who fill them. Offsets (x, z) from the middle of
 * the main shaft; the yard rail along z = 0 and the slope's rails are laid by underground.js. A pure function of the plan's kit and the column.
 */
import {B, writer} from "../mineshaft/draw.js";
import {oreBin, haulProp, BIN} from "../rails/haul.js";
import {SLOPE, TIPPLE_Z, LINE_Z, VENT, STOPE, routeOf} from "./layout.js";

/** The assay office (x range, z range of the walls), the lamp room, the fan house (walls round the shaft), in offsets. */
export const OFFICE = {x0: -32, x1: -24, z0: -10, z1: -4};
export const LAMP_ROOM = {x0: -20, x1: -14, z0: -8, z1: -4};
export const FAN_HOUSE = {x0: VENT.x - 2, x1: VENT.x + 2, z0: VENT.z - 2, z1: VENT.z + 2};
/** Height of the walls of the office and the fan house, and of the lamp room's (blocks above the ground). */
const WALL = 3, LAMP_WALL = 2;
/** The fan on the fan house's roof: radius, turn rate (rad/s), and height of its middle over the roof slab. */
const FAN = {r: 1.2, rate: 2.4, over: 1.2};

/** Command. A walled house: floor at the ground, walls of planks, a roof one block over, with a door gap of two blocks in the south wall at x = `doorX` (and none when it is null). */
function house(w, S, {x0, x1, z0, z1}, wall, doorX, roof = B.oak_planks) {
  w.fill(x0, S, z0, x1, S, z1, B.oak_planks);
  w.fill(x0, S + 1, z0, x1, S + wall, z1, B.oak_planks);
  w.fill(x0 + 1, S + 1, z0 + 1, x1 - 1, S + wall, z1 - 1, 0);
  if (doorX !== null) w.fill(doorX, S + 1, z1, doorX, S + 2, z1, 0);
  w.fill(x0 - 1, S + wall + 1, z0 - 1, x1 + 1, S + wall + 1, z1 + 1, roof);
}

/** Command. The assay office: the house, a counter across it, a lantern, windows, and the buyer behind the counter. */
function assayOffice(w, S) {
  const {x0, x1, z0, z1} = OFFICE, mid = Math.floor((x0 + x1) / 2), counter = z0 + 2;
  house(w, S, OFFICE, WALL, mid);
  w.fill(x0 + 2, S + 1, counter, x1 - 2, S + 1, counter, B.crate);
  w.set(mid, S + WALL, counter + 1, B.hang_lantern);
  for (const x of [x0 + 2, x1 - 2]) w.set(x, S + 2, z1, B.glass);
  w.spawn("gnome", mid, S + 1, z0 + 1, {shop: "mine_buyer"});
}

/** Command. The lamp room: the house, a bench, lanterns on a shelf of crates, a barrel of oil. */
function lampRoom(w, S) {
  const {x0, x1, z0, z1} = LAMP_ROOM, mid = Math.floor((x0 + x1) / 2);
  house(w, S, LAMP_ROOM, LAMP_WALL, mid);
  w.set(x0 + 1, S + 1, z0 + 1, B.workbench); w.set(x1 - 1, S + 1, z0 + 1, B.barrel);
  w.fill(x0 + 2, S + 1, z0 + 1, x1 - 2, S + 1, z0 + 1, B.crate); w.fill(x0 + 2, S + 2, z0 + 1, x1 - 2, S + 2, z0 + 1, B.lantern);
}

/** Command. The fan house over the ventilation shaft: walls round the shaft, a plank floor over it (but the ladder's cell), a door on the south, a roof, and the fan (a turning gear) on it. */
function fanHouse(w, b, kit) {
  const {x0, x1, z0, z1} = FAN_HOUSE, {S} = kit;
  w.fill(x0, S + 1, z0, x1, S + WALL, z1, B.oak_planks);
  w.fill(x0 + 1, S + 1, z0 + 1, x1 - 1, S + WALL, z1 - 1, 0);
  w.fill(x0 + 1, S, z0 + 1, x1 - 1, S, z1 - 1, B.oak_planks);
  w.fill(VENT.x, S, VENT.z - 1, VENT.x, S + 1, VENT.z - 1, B.ladder_s); // the ladder's cell is open at the floor (the deck has a hole for it) and climbs to the deck's level
  w.fill(VENT.x, S + 1, z1, VENT.x, S + 2, z1, 0);
  w.fill(x0, S + WALL + 1, z0, x1, S + WALL + 1, z1, B.oak_planks);
  b.prop("gear", kit.cx + VENT.x + 0.5, S + WALL + 1 + FAN.over, kit.cz + VENT.z + 0.5, {axis: "y", r: FAN.r, rate: FAN.rate});
}

/** Command. The tipple: a plank bin along the north leg of the slope's rail, west of it (the carts stop and tip at the cell TIPPLE_Z). */
function tipple(b, kit) {
  const line = kit.slope, end = line.path.findIndex(c => c[0] === SLOPE.portal && c[1] === TIPPLE_Z), cells = line.path.slice(end - BIN.length, end + 1);
  oreBin(b, {path: cells.map(([x, z]) => [kit.cx + x, kit.cz + z]), heights: line.heights.slice(end - BIN.length, end + 1)}, -1);
}

/** Command. The surface works of the site. */
export function drawSurface(b, kit) {
  const w = writer(b, kit.cx, kit.cz);
  assayOffice(w, kit.S); lampRoom(w, kit.S); fanHouse(w, b, kit); tipple(b, kit);
}

/**
 * Pure function. The route of the cart of level i in the cells of the world: [x + 0.5, y, z + 0.5] from the face to the bin or the tipple.
 *
 * @param {{cx: number, cz: number, S: number, faces: number[]}} kit @param {number} i - level
 * @returns {number[][]} cells for `haulProp`
 * @example hauledRoute({cx: 100, cz: 200, S: 60, faces: [15, 15, 15, 15]}, 3)[0] // [66.5, 37, 185.5]
 */
export const hauledRoute = (kit, i) => routeOf(kit.S, i, kit.faces[i - 1]).map(([x, y, z]) => [kit.cx + x + 0.5, y, kit.cz + z + 0.5]);

/** Command. The cart of level i: its prop (rides the haul route; the gnome miner stands at the face) at the face cell. Drawn in a part around the face cell. */
export function drawCart(b, kit, i) {
  const cells = hauledRoute(kit, i), [x, y, z] = cells[0];
  b.prop("cart", x, y, z, haulProp(cells));
}

/** Pure function. The face cell [x, z] (world) of level i, where its cart prop and its gnome miner stand. @example faceCell({cx: 0, cz: 0, S: 60, faces: [15, 15, 15, 15]}, 1) // [-34, -15] */
export const faceCell = (kit, i) => [kit.cx + STOPE.x, kit.cz + LINE_Z - kit.faces[i - 1]];

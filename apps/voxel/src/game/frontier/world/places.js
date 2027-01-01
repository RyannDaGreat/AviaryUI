/**
 * Places: where the things people use are KEPT in a Frontier lot, as stable world positions that the painters draw and the people walk to (a villager walks to the tool place, picks the
 * tool up, carries it, uses it, puts it back; the food comes from the larder, the meal is eaten at the table's seats). One module decides every place, so a painted object and the position
 * the rig, the meals, the work and the stage code read are the same thing.
 *
 * Positions are {x, y, z}: x and z the middle of the block cell, y the height of the surface the thing stands on or lies on (the floor top, the table top, a seat top), in blocks.
 * Facing is the world facing 0 n, 1 e, 2 s, 3 w (the direction a person at a seat or a stand looks).
 */
import {levelOf, idOf, doorOf, yardCell, lotFrame} from "./paint.js";
import {lotDesign, homeFrame} from "./homepaint.js";
import {venueLayout} from "./venues.js";
import {TABLE_TOP, SEAT_TOP} from "./meals/hall.js";
import {reachable, routeOver} from "./meals/grid.js";
import {doorKit} from "./homekit.js";

/** The tool each trade keeps at its door (what the villager picks up to work). Invented, not approved by owner: one tool per trade, named for the rig's prop. */
export const TOOL_OF = {
  farmer: "hoe", woodcutter: "axe", sawyer: "saw", smith: "hammer", miner: "pick", quarrier: "pick", fisher: "rod", baker: "peel", papermaker: "ladle", scribe: "quill", builder: "trowel",
  pyrotechnist: "ladle", trader: "scales", guard: "spear",
};
/** What a workshop takes in, as a stack at its door: the block of the stack (invented, not approved by owner). Trades with no entry take nothing in at the door (the pit, the field, the shore). */
export const INPUT_STACK = {smith: "iron_ore", sawyer: "oak_log", baker: "hay_bale", papermaker: "oak_log", pyrotechnist: "hay_bale", builder: "oak_planks"};
/** Blocks high the input stack is (a hand can reach down onto it; the same as the yard's output stack). */
export const INPUT_STACK_HEIGHT = 2;
/** Trades whose rig (acts3: shopplaces.js rackOf, shopcrew.js) draws its own tool rail in the tool cell and stands the worker in it: no fence post is painted there (a worker stood inside it). Grows as trades move onto the rig. */
export const RIG_RACK_JOBS = new Set(["smith", "sawyer", "baker"]);
/** Blocks high the fence post of a tool place is: the tool hangs at head height, above a hand held low (invented, not approved by owner). */
export const TOOL_POST_HEIGHT = 2;
/** A household of this many people or more stacks its firewood one block higher, and again at twice this many (a bigger hearth burns more; invented, not approved by owner). */
export const WOOD_PER_BLOCK = 3;
/** Cells from the door, along the frontage, that the tool place stands (clear of the yard stack two to one side and the porch posts at one). */
const TOOL_SIDE = -3;
/** Cells from the door that the input stack stands, on the side opposite the yard (output) stack, which is two cells the other way (paint.js yardCell). */
const INPUT_SIDE = -2;

/**
 * Pure function. How high a household's firewood stack is: one block, and one more for each WOOD_PER_BLOCK people.
 * @param {number} people - household size
 * @returns {number} blocks, 1 or more
 * @example woodStackHeight(2) // 1
 * @example woodStackHeight(5) // 2
 * @example woodStackHeight(9) // 4
 */
export const woodStackHeight = people => 1 + Math.floor(people / WOOD_PER_BLOCK);

/** Pure function. The block centre {x, y, z} of world cell [x, z] at surface height y. @example centre([3, 4], 41) // {x: 3.5, y: 41, z: 4.5} */
const centre = ([x, z], y) => ({x: x + 0.5, y, z: z + 0.5});

/**
 * Pure function. The cell a workshop's side place is on: out from the door by `side` cells along the frontage (negative one way, positive the other).
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {number} side
 * @returns {number[]} [x, z]
 * @example sideCell({x0: 10, z0: 10, x1: 16, z1: 16, face: "s"}, -3) // [10, 17]
 */
export function sideCell(lot, side) {
  const {out} = doorOf(lot), along = lot.face === "n" || lot.face === "s" ? [1, 0] : [0, 1];
  return [out[0] + along[0] * side, out[1] + along[1] * side];
}

/**
 * Pure function. The places of a workshop: its tool place beside the door, its input stack on the one side of the door and its output stack (the yard stack) on the other, and its work
 * stations (paint.js stationsOf).
 *
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string}} lot @param {string} job
 * @returns {{tool: {x: number, y: number, z: number, key: string}, input: {x: number, y: number, z: number, key: string, height: number}|null, output: {x: number, y: number, z: number}}}
 * @example workshopPlaces({x0: 10, z0: 10, x1: 16, z1: 16, face: "s"}, "smith").tool // {x: 10.5, y: 41, z: 17.5, key: "hammer"}
 * @example workshopPlaces({x0: 10, z0: 10, x1: 16, z1: 16, face: "s"}, "farmer").input // null
 */
export function workshopPlaces(lot, job) {
  const y = levelOf(lot) + 1, key = INPUT_STACK[job];
  return {
    tool: {...centre(sideCell(lot, TOOL_SIDE), y), key: TOOL_OF[job] ?? "hand", drawn: !RIG_RACK_JOBS.has(job)},
    input: key ? {...centre(sideCell(lot, INPUT_SIDE), y), key, height: INPUT_STACK_HEIGHT} : null,
    output: centre(yardCell(lot), y),
  };
}

/**
 * Pure function. The places of a house: the tool place by the door, the larder (food) with the cell a person stands on to take from it, the table with its seats, the firewood stack
 * and where a person stands to take from it. All read from the same design the painter draws (homepaint.js lotDesign).
 *
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string, home?: object}} lot - a house lot @param {object} [d] - the lot's design when the caller has it already (default lotDesign(lot))
 * @returns {{tool: object, food: {x: number, y: number, z: number, stand: object}, table: {x: number, y: number, z: number}[], seats: {x: number, y: number, z: number, facing: number}[], stack: {x: number, y: number, z: number, height: number, stand: object}, kit: object}} kit = homekit.js doorKit
 * @example housePlaces({x0: 0, z0: 0, x1: 8, z1: 8, face: "s", home: {people: [{id: 1, age: 30, slot: 0, partner: null}], tier: 1}}).seats.length // 2
 */
export function housePlaces(lot, d = lotDesign(lot)) {
  const fr = homeFrame(lot, d.W, d.D), y = levelOf(lot) + 1, cellOf = ([u, v]) => fr.at(u, v);
  const people = (lot.home?.people ?? []).length, kit = doorKit(fr, d.doorU, y);
  return {
    tool: {...centre(fr.at(Math.min(d.W - 1, d.doorU - TOOL_SIDE), -1), y), key: "any"},
    food: {...centre(cellOf(d.hall.larder.cell), y), stand: centre(cellOf(d.hall.larder.stand), y)},
    table: d.hall.table.map(c => centre(cellOf(c), y + TABLE_TOP)),
    seats: d.hall.seats.map(s => ({...centre(cellOf([s.u, s.v]), y + SEAT_TOP), facing: fr.face(s.lf)})),
    stack: {x: kit.pile.x, y, z: kit.pile.z, height: woodStackHeight(people), stand: {x: kit.pile.stand.x, y, z: kit.pile.stand.z}}, // the firewood is the last place of the door kit
    kit, // the lantern post, the bench, the chopping block and the firewood by the door (homekit.js): the evening's places
  };
}

/**
 * Command. Draws the tool place of a lot (a fence post, TOOL_POST_HEIGHT high, at the tool position) and, for a workshop with an input, the input stack.
 * @param {(x: number, y: number, z: number, id: number) => void} put @param {{tool: {x: number, y: number, z: number}, input?: object|null}} places
 */
export function paintPlaces(put, places) {
  const {tool, input} = places;
  if (tool.drawn !== false) for (let k = 0; k < TOOL_POST_HEIGHT; k++) put(Math.floor(tool.x), tool.y + k, Math.floor(tool.z), idOf("fence")); // drawn: false = the rig draws the rack
  if (input) for (let k = 0; k < input.height; k++) put(Math.floor(input.x), input.y + k, Math.floor(input.z), idOf(input.key));
}

/**
 * Pure function. All places of a lot: a house's (housePlaces) or a workshop's (workshopPlaces) with its work stations. The one entry point for the rig, the meals, the work and the stage.
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string, kind?: string, home?: object}} lot @param {string} [job] - the workshop's trade; none for a house
 * @returns {object}
 * @example placesOf({x0: 0, z0: 0, x1: 8, z1: 8, face: "s", home: {people: [], tier: 1}}).table.length // 1 or more
 */
export const placesOf = (lot, job) => (job ? workshopPlaces(lot, job) : lot.kind?.startsWith("venue:") ? venuePlaces(lot) : housePlaces(lot));

/**
 * Pure function. The standing room of a tavern or a hall: every floor cell with no table, seat, counter or barrel on it that a person can walk to from the door over such cells (the way in stays open,
 * venues.js), nearest the door first, each with the way there: the cell outside the door, the doorway, and the cells of the walk (all block centres [x, z]). A crowd that comes in out of the rain stands here.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string, kind: string}} lot - a "venue:tavern" or "venue:hall" lot
 * @returns {{spot: number[], route: number[][]}[]} spot = [x, z] where the person stands; route = [outside the door, in the doorway, ...cells..., spot]
 * @example venueFloor({x0: 0, z0: 0, x1: 14, z1: 12, face: "s", kind: "venue:hall"}).length > 40 // true
 * @example venueFloor({x0: 0, z0: 0, x1: 14, z1: 12, face: "s", kind: "venue:hall"})[0].route.length // 3 (outside, doorway, the cell inside the door: the nearest place)
 */
export function venueFloor(lot) {
  const {w: W, d: D} = lotFrame(lot), lay = venueLayout(lot.kind.split(":")[1], W, D), fr = homeFrame(lot, W, D), lastRow = D - 2, key = ([u, v]) => u + "," + v;
  const taken = new Set([...lay.tables, ...lay.seats.map(s => [s.u, s.v]), lay.cook, lay.pantry, lay.sink, ...lay.store].map(key));
  const open = (u, v) => u >= 1 && u <= W - 2 && v >= 1 && v <= lastRow && !taken.has(key([u, v]));
  const world = ([u, v]) => { const [x, z] = fr.at(u, v); return [x + 0.5, z + 0.5]; };
  const reached = [...reachable(open, [lay.doorU, 1])].map(k => k.split(",").map(Number)).filter(([u, v]) => open(u, v));
  return reached.map(c => ({c, d: Math.abs(c[0] - lay.doorU) + c[1]})).sort((a, b) => a.d - b.d || a.c[0] - b.c[0] || a.c[1] - b.c[1])
    .map(({c}) => ({spot: world(c), route: [world([lay.doorU, -1]), world([lay.doorU, 0]), ...routeOver(open, [lay.doorU, 1], c).map(world)]}));
}

/**
 * Pure function. The places of a tavern or a hall (venues.js venueLayout): the tables and the seats round them (as in a house: `table` the table top cells, `seats` one entry per seat with the
 * way its sitter looks), the hearth where the food is cooked (with the cook's stand), the pantry counter where it is kept (`food`, with the same stand as the hearth: the cook stands between them), and
 * the store of barrels and crates where the drink is kept. The painter (buildings.js) draws exactly these.
 *
 * @param {{x0: number, z0: number, x1: number, z1: number, face: string, kind: string}} lot - a "venue:tavern" or "venue:hall" lot
 * @returns {{tool: object, hearth: {x: number, y: number, z: number, stand: object}, food: {x: number, y: number, z: number, stand: object}, store: {x: number, y: number, z: number}[], table: {x: number, y: number, z: number}[], seats: {x: number, y: number, z: number, facing: number}[]}}
 * @example venuePlaces({x0: 0, z0: 0, x1: 12, z1: 10, face: "s", kind: "venue:tavern"}).seats.length >= 20 // true
 */
export function venuePlaces(lot) {
  const {w: W, d: D} = lotFrame(lot), lay = venueLayout(lot.kind.split(":")[1], W, D), fr = homeFrame(lot, W, D), y = levelOf(lot) + 1, cellOf = ([u, v]) => fr.at(u, v);
  const stand = centre(cellOf(lay.cook), y);
  return {
    tool: {...centre(fr.at(lay.doorU - TOOL_SIDE, -1), y), key: "any"}, // no tool is kept here: the cell beside the door, as a house has one
    hearth: {...centre(cellOf([lay.fire.u, lay.fire.v]), y), stand},
    food: {...centre(cellOf(lay.pantry), y), stand},
    store: lay.store.map(c => centre(cellOf(c), y)),
    table: lay.tables.map(c => centre(cellOf(c), y + TABLE_TOP)),
    seats: lay.seats.map(s => ({...centre(cellOf([s.u, s.v]), y + SEAT_TOP), facing: fr.face(s.lf)})),
  };
}

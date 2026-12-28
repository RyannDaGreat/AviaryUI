/**
 * Demo town: levels a plateau next to the spawn point, builds houses that pass the housing rules (a closed room with a wall behind every tile, a door, a light,
 * a table and a chair), furnishes them, and moves a townsperson into each one. Used by the "mid-game base" demo. DOM-free; works through the world API so that
 * the housing tracker sees every change.
 */
import {T, W as WALL} from "./data/tiles.js";
import {NPCS} from "./data/npcs.js";
import {TILE} from "./consts.js";

const HOUSE_W = 11, HOUSE_H = 8;  // outer size: roof row, six interior rows, floor row (same as the abandoned cabins)
const HOUSE_GAP = 4;  // open ground between two houses
const HOUSE_COUNT = 5;
const INTERIOR_ROWS = 6, DOOR_ROWS = 3, WINDOW_ROWS = 2, WINDOW_TOP = 4;
const PAD_MARGIN = 8;  // flat ground left and right of the row of houses
const SKY_CLEAR_ROWS = 22;  // rows above the plateau cleared of trees and plants
const SOIL_ROWS = 6;  // dirt under the plateau before the original ground takes over
const CHEST_SLOTS = 40;
const FURNITURE = [["table", 2], ["chair", 6]];  // [key, x offset from the left edge]; both stand on the floor and are two rows tall
const FURNITURE_ROWS = 2;
const STYLES = [  // wood style number = the furniture state that matches the walls
  {wood: T.hazel_wood, wall: WALL.hazel_wall},
  {wood: T.rimefir_wood, wall: WALL.rimefir_wall},
  {wood: T.mirewood, wall: WALL.mire_wall},
];

/** Pure function. Left edges of `count` houses in a row centred on `cx`. @example houseLefts(100, 2) // [81, 96] */
export function houseLefts(cx, count = HOUSE_COUNT) {
  const total = count * HOUSE_W + (count - 1) * HOUSE_GAP, first = Math.round(cx - total / 2);
  return Array.from({length: count}, (_, i) => first + i * (HOUSE_W + HOUSE_GAP));
}

/** Command. Make the ground flat at row `base` from x0 to x1 (grass on top, dirt below), clearing everything above it. */
export function levelPlateau(world, x0, x1, base) {
  for (let x = x0; x <= x1; x++) {
    for (let y = base - SKY_CLEAR_ROWS; y < base; y++) { if (world.get(x, y) !== 0) world.removeObjectAt(x, y); world.setLiquid(x, y, 0, 0); world.setWall(x, y, 0); }
    world.setTile(x, base, T.grass);
    for (let y = base + 1; y <= base + SOIL_ROWS; y++) world.setTile(x, y, T.dirt);
    world.meta.surface[x] = base;
  }
}

/** Command. One house with its floor row at `base` and left edge x0; the door is on the left or right side. */
function buildHouse(world, x0, base, styleNumber, doorOnLeft) {
  const style = STYLES[styleNumber];
  const y0 = base - INTERIOR_ROWS - 1;
  for (let y = y0; y <= base; y++) for (let x = x0; x < x0 + HOUSE_W; x++) {
    const shell = y === y0 || y === base || x === x0 || x === x0 + HOUSE_W - 1;
    world.setTile(x, y, shell ? style.wood : 0);
    world.setWall(x, y, style.wall);
  }
  const doorX = doorOnLeft ? x0 : x0 + HOUSE_W - 1, windowX = doorOnLeft ? x0 + HOUSE_W - 1 : x0;
  for (let y = base - DOOR_ROWS; y < base; y++) world.setTile(doorX, y, 0);
  world.placeObject(doorX, base - DOOR_ROWS, "door");
  for (let y = base - WINDOW_TOP; y < base - WINDOW_TOP + WINDOW_ROWS; y++) world.setTile(windowX, y, T.glass);
  world.placeObject(x0 + 2, base - INTERIOR_ROWS + 1, "torch");
  world.placeObject(x0 + HOUSE_W - 3, base - INTERIOR_ROWS + 1, "torch");
  for (const [key, dx] of FURNITURE) world.placeObject(x0 + dx + (doorOnLeft ? 0 : 1), base - FURNITURE_ROWS, key, styleNumber);
}

/** Command. A chest at (x, base - 2) holding `items` ([{id, n}]). */
function putChest(game, x, base, items) {
  const w = game.world;
  w.placeObject(x, base - 2, "chest", 0);
  const slots = Array.from({length: CHEST_SLOTS}, (_, i) => (items[i] ? {...items[i]} : null));
  w.chests.set(w.idx(x, base - 2), {items: slots});
}

/**
 * Command. Build the town around tile column `cx` and move one NPC into each house. Returns {base, lefts}.
 *
 * @param {import("./core/game.js").Game} game a fresh game on a generated world
 * @param {number} cx centre column of the town
 * @param {string[]} npcKeys residents, one per house (keys of data/npcs.js)
 * @param {{id: string, n: number}[]} chestItems what the first chest holds
 */
export function buildTown(game, cx, npcKeys, chestItems = []) {
  const world = game.world, lefts = houseLefts(cx, npcKeys.length), base = world.meta.surface[cx];
  levelPlateau(world, lefts[0] - PAD_MARGIN, lefts[lefts.length - 1] + HOUSE_W + PAD_MARGIN, base);
  lefts.forEach((x0, i) => buildHouse(world, x0, base, i % STYLES.length, i % 2 === 0));
  putChest(game, lefts[0] + HOUSE_W - 3, base, chestItems);
  const townStart = lefts[0], townEnd = lefts[lefts.length - 1] + HOUSE_W;
  const houses = game.npcManager.housing().filter(h => h.x >= townStart && h.x < townEnd);  // not the abandoned cabins elsewhere in the world
  npcKeys.forEach(key => {
    if (!NPCS[key]) throw new Error(`buildTown: unknown NPC "${key}"`);
    const house = houses.find(h => h.valid && !h.npc);
    if (!house) throw new Error(`buildTown: no valid free house for ${key}: ${houses.map(h => h.reason).join("; ")}`);
    const npc = game.npcManager.arrive(key, house, {x: (house.stand.x + 0.5) * TILE, y: (house.stand.y + 1) * TILE});
    npc.ai.mode = "town";
  });
  return {base, lefts};
}

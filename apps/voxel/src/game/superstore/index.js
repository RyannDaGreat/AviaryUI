/**
 * The Nookery, a flat-pack furniture superstore: planning. `planStore` turns a site (the middle of a Lantern City and the side the store stands on)
 * into drawing parts, small rectangles that draw themselves into whichever column touches them (structures.js). The store stands east or west of
 * its city, car park toward the city, and an approach road joins the city's street at 33 blocks from the middle.
 *
 * Parts run in order for every column: terrain, road, car park, shell, ground floor zones, showroom storey, escalators, sign.
 */
import {makeFrame, levelTerrain, localRect, growRect, rotateOffset} from "../structures/kit.js";
import {hash3, rng} from "../noise.js";
import {blockId} from "../furniture/place.js";
import {SEA} from "../constants.js";
import {BIOME} from "../biomes.js";
import {drawShell, drawSign, drawFlight, drawCarPark} from "./shell.js";
import {drawHall as drawGroundHall, drawCheckouts, drawMarket, drawPartition, drawRackPair, drawWarehouseFloor} from "./ground.js";
import {drawHall as drawShowHall, drawCorridors, drawShowroomRoom, drawCafe, roomPlan} from "./showroom.js";
import {atLeast, ERA_STORE} from "../world/era.js";
import {planGrandStore} from "./grand/plan.js";
import {HALF as GRAND_HALF, DEPTH as GRAND_DEPTH} from "./grand/layout.js";
import {HALF, DEPTH, PARK, PLATE, PARAPET, ROWS, ROOM_COUNT, ZONES, RACK, HALL, CAFE, LANES, FLIGHT_V0, ENTRANCE, rectDistance, roomRect} from "./layout.js";

/** Distance from the city middle to the car park's near edge (just outside the city's levelled disc), and the street offset the road follows. */
export const CITY_EDGE = 106, STREET_OFFSET = 33;
/** Where the road leaves the city's streets (distance from the middle along the street). */
const ROAD_START = 66;
/** Terrain blend width around the store, blocks cleared above the levelled ground, and the lowest ground a store may be built on (world lid margin). */
const BLEND = 12, CLEAR_ABOVE = 24, LID = 126;
/** The most blocks the grown store plan reaches from the middle of its front wall along x or z: its half width and its depth, the car park and the terrain blend are all inside it (a forced site passes it as its reach). */
export const GRAND_REACH = Math.max(GRAND_HALF, GRAND_DEPTH, PARK) + BLEND;
/** Slices of the building along u that draw their shell and car park separately (a column only runs the slices it touches). */
const SLICES = [[-HALF, -24], [-23, 0], [1, 23], [24, HALF]];
const SALT = 7810;
/** The place view: standing in the car park this far (blocks) in front of the front wall, facing the middle of the entrance (layout ENTRANCE). */
const VIEW_BACK = 20, ENTRANCE_MIDDLE = (ENTRANCE.u0 + ENTRANCE.u1) / 2;

/**
 * Pure function. Where the store frame sits for a city middle and a side: origin (the middle of the front wall) and the rotation, so the car park
 * faces the city. Side 1 is east of the city, -1 west.
 *
 * @example storeFrameOf(100, 200, 1) // {ox: 234, oz: 199, rot: 3}
 * @example storeFrameOf(100, 200, -1) // {ox: -34, oz: 202, rot: 1}
 */
export function storeFrameOf(cx, cz, side) {
  return {ox: cx + side * (CITY_EDGE + PARK), oz: side > 0 ? cz - 1 : cz + 2, rot: side > 0 ? 3 : 1};
}

/**
 * Pure function. East (1) or west (-1): the side with room for the store inside the 600 block cell of the city.
 *
 * @param {number} cx - city middle x
 * @param {number} cell - cell size (600)
 * @param {number} [era] - world era: the grown store (era 4) is deeper
 * @example storeSide(369, 600) // 1
 * @example storeSide(1100, 600) // -1
 */
export function storeSide(cx, cell, era = 1) {
  const rel = ((cx % cell) + cell) % cell, depth = era >= ERA_STORE ? GRAND_DEPTH : DEPTH;
  return rel <= cell - (CITY_EDGE + PARK + depth + BLEND + 1) ? 1 : -1;
}

/** Share (percent) of Lantern Cities that have a Nookery next to them, and the tallest ground difference over the site that still gets one. */
const STORE_SHARE = 60, SITE_RANGE = 14;

/**
 * Query. Whether a city gets a store: a hashed share of cities, and only when the site is dry land of one piece (not bay, canyon, island or landmark)
 * with ground within SITE_RANGE blocks of the city level.
 *
 * @param {object} gen
 * @param {{cx: number, cz: number, L: number, cell: number}} spec
 */
export function storeWanted(gen, {cx, cz, L, cell}) {
  if (hash3(gen.seed, cx, cz, SALT + 1) % 100 >= STORE_SHARE) return false;
  const grown = atLeast(gen, ERA_STORE), half = grown ? GRAND_HALF : HALF, depth = grown ? GRAND_DEPTH : DEPTH;
  const {ox, oz, rot} = storeFrameOf(cx, cz, storeSide(cx, cell, gen.era)), ys = [];
  for (const u of [-half, 0, half]) for (const v of [-PARK, depth / 2, depth]) {
    const [dx, dz] = rotateOffset(u, v, rot), x = ox + dx, z = oz + dz, p = gen.profile(x, z), y = gen.surfaceY(x, z);
    if (p.biome === BIOME.BAY || p.canF > 0 || p.isl || p.lm || y < SEA + 2) return false;
    ys.push(y);
  }
  return Math.max(...ys, L) - Math.min(...ys, L) <= SITE_RANGE;
}

/**
 * Query. A store on its own (forced request {kind: "superstore", x, z, side}): the middle of the front wall is (x, z), the car park lies toward -x for side 1
 * (toward +x for side -1). No city, no road.
 *
 * @example forcedStoreSpec({x: 0, z: 80, side: 1}) // {cx: -134, cz: 81, side: 1, road: false}
 */
export const forcedStoreSpec = ({x, z, side = 1}) => ({cx: x - side * (CITY_EDGE + PARK), cz: side > 0 ? z + 1 : z - 2, side, road: false});

/**
 * Query. Plans the store of a city.
 *
 * @param {object} gen - terrain generator (seed)
 * @param {{cx: number, cz: number, L: number, side: number, road?: boolean}} spec - city middle, ground level, side, and whether the approach road is drawn (a store without a city has none)
 * @returns {{rect: number[], parts: object[]}|null} null when the building would pass the world lid
 */
export function planStore(gen, {cx, cz, L, side, road = true}) {
  const {ox, oz, rot} = storeFrameOf(cx, cz, side), seed = hash3(gen.seed, cx, cz, SALT);
  if (atLeast(gen, ERA_STORE)) return planGrandStore(gen, {cx, cz, L, side, road, ox, oz, rot, seed, roadRect: roadRectOf(cx, cz, side), drawRoad, blend: BLEND, clearAbove: CLEAR_ABOVE, lid: LID}); // the grown store (grand/): worlds of era 4 and later
  if (L + PARAPET + 2 > LID) return null;
  const frame = b => makeFrame(b, ox, oz, rot), at = (u0, v0, u1, v1) => localRect(ox, oz, rot, u0, v0, u1, v1);
  const parts = [], add = (rect, draw) => parts.push({rect, draw});
  const site = at(-HALF, -PARK, HALF, DEPTH);
  const roadRect = roadRectOf(cx, cz, side);
  const level = (x, z) => road ? Math.min(rectDistance(x, z, site), rectDistance(x, z, roadRect)) : rectDistance(x, z, site);
  const target = (x, z, g) => { const d = level(x, z); if (d === 0) return L; if (d >= BLEND) return null; const t = d / BLEND, s = t * t * (3 - 2 * t); return Math.round(L + (g - L) * s); };
  const area = road ? growRect([Math.min(site[0], roadRect[0]), Math.min(site[1], roadRect[1]), Math.max(site[2], roadRect[2]), Math.max(site[3], roadRect[3])], BLEND) : growRect(site, BLEND);
  add(area, b => levelTerrain(b, target, CLEAR_ABOVE));
  if (road) add(roadRect, b => drawRoad(b, roadRect, L));
  for (const [u0, u1] of SLICES) add(at(u0, -PARK, u1, -1), b => drawCarPark(frame(b), L, u0, u1, rng(hash3(seed, u0, 1, 1))));
  for (const [u0, u1] of SLICES) add(at(u0, 0, u1, DEPTH), b => drawShell(frame(b), L, u0, u1));
  const zone = ([u0, v0, u1, v1]) => at(u0, v0, u1, v1);
  add(zone(ZONES.hall), b => drawGroundHall(frame(b), L));
  add(zone(ZONES.checkouts), b => drawCheckouts(frame(b), L));
  add(zone(ZONES.market), b => drawMarket(frame(b), L, rng(hash3(seed, 2, 0, 0))));
  add(at(9, 1, 9, DEPTH - 1), b => drawPartition(frame(b), L));
  add(at(10, 1, HALF - 1, DEPTH - 1), b => drawWarehouseFloor(frame(b), L));
  for (let i = 0; i < RACK.pairs; i++) add(at(RACK.u0 + i * RACK.pitch - 1, 1, RACK.u0 + i * RACK.pitch + 4, DEPTH - 1), b => drawRackPair(frame(b), L, i, rng(hash3(seed, 3, i, 0))));
  add(zone([HALL.u0, 1, HALL.u1, DEPTH - 1]), b => drawShowHall(frame(b), L));
  add(zone([-HALF + 1, 8, HALF - 1, 28]), b => drawCorridors(frame(b), L));
  add(zone(CAFE), b => drawCafe(frame(b), L));
  const plan = roomPlan(rng(hash3(seed, 4, 0, 0)));
  for (const row of ROWS) for (let k = 0; k < ROOM_COUNT; k++) {
    const [u0, v0, u1, v1] = roomRect(row, k), back = row.turns === 2 ? [v0 - 1, v1] : [v0, v1 + 1];
    add(at(u0 - 1, back[0], u1 + 1, back[1]), b => drawShowroomRoom(b, frame(b), L, row, k, plan[row.id][k], hash3(seed, 5, ROWS.indexOf(row), k)));
  }
  add(at(LANES.up - 2, FLIGHT_V0 - 1, LANES.down + 2, FLIGHT_V0 + PLATE), b => drawFlight(frame(b), L));
  add(at(-HALF, -1, HALF, -1), b => drawSign(frame(b), L));
  const [du, dv] = rotateOffset(ENTRANCE_MIDDLE, -VIEW_BACK, rot);
  return {rect: area, parts, view: {x: ox + du + 0.5, y: L + 1, z: oz + dv + 0.5, yaw: rot === 3 ? -Math.PI / 2 : Math.PI / 2}};
}

/** Pure function. The approach road's rectangle [x0, z0, x1, z1]: from the city's street (ROAD_START from the middle) to the car park's edge. @example roadRectOf(0, 0, 1) // [66, 31, 106, 35] */
export const roadRectOf = (cx, cz, side) => side > 0 ? [cx + ROAD_START, cz + STREET_OFFSET - 2, cx + CITY_EDGE, cz + STREET_OFFSET + 2] : [cx - CITY_EDGE, cz - STREET_OFFSET - 2, cx - ROAD_START, cz - STREET_OFFSET + 2];

/** Command. The approach road from the city's street to the car park: dark lanes with chalk kerbs and a lamp post every few blocks. */
export function drawRoad(b, rect, L) {
  const lane = blockId("basalt_brick"), kerb = blockId("chalk_brick"), LAMP_SPACING = 11;
  for (let z = Math.max(b.z0, rect[1]); z <= Math.min(b.z1, rect[3]); z++) for (let x = Math.max(b.x0, rect[0]); x <= Math.min(b.x1, rect[2]); x++) {
    const edge = z === rect[1] || z === rect[3];
    b.set(x, L, z, edge ? kerb : lane);
    b.fill(x, L + 1, z, x, L + 8, z, 0, id => id !== 0);
    if (edge && (x - rect[0]) % LAMP_SPACING === 5 && z === rect[1]) { b.fill(x, L + 1, z, x, L + 4, z, blockId("fence")); b.set(x, L + 5, z, blockId("lantern")); }
  }
}

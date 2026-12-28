/**
 * Tokyo: where the people stand. The same crowd system as Kyoto's (kyoto/folk.js: pure planning of one spawn point per cell, drawn by the part that owns the zone, so only the people
 * within SPAWN_POINT_RADIUS of the player become real gnomes (mobs.js spawnPointsNear) and a crowd of hundreds costs nothing while the player is away). Ordinary people only, of all
 * ages, in the everyday clothes the village rules give them: nothing is labelled and nobody is a costume. The crowd is thick at the scramble crossing, thins along the avenues and lanes
 * with the distance from it, and stands on the station platform, in the hall under it and on the tower plaza. Everything here is pure.
 */
import {HALF, RAIL_V, TOWER_AT, cellKind, axisOf} from "./layout.js";
import {DECK, PLATFORM, pierCells} from "./station.js";
import {furnitureAt} from "./streets.js";
import {vendingSpots} from "./buildings.js";
import {cellsIn, pickCells} from "../kyoto/folk.js";
import {roll} from "./palette.js";

/** The people of the crossing itself (the junction and its four crosswalks hold 325 cells), and the share of sidewalk cells next to the crossing that hold one; that share falls off by e per FALLOFF blocks and never below FAR_SHARE. */
export const CROSSING_PEOPLE = 170, NEAR_SHARE = 0.18, FALLOFF = 40, FAR_SHARE = 0.01;
/** The share of the platform's edge cells, of the cells of the hall under the platform and of the tower plaza that hold one. */
export const PLATFORM_SHARE = 0.3, HALL_SHARE = 0.08, PLAZA_SHARE = 0.04;
/** The crossing: the junction square (half width) and the crosswalk rows beyond it, as a list of rectangles [u0, v0, u1, v1]. */
const JUNCTION = 6, CROSSWALK_ROWS = [7, 9];
export const CROSSING_RECTS = [[-JUNCTION, -JUNCTION, JUNCTION, JUNCTION], ...[-1, 1].flatMap(s => [
  [-JUNCTION, Math.min(s * CROSSWALK_ROWS[0], s * CROSSWALK_ROWS[1]), JUNCTION, Math.max(s * CROSSWALK_ROWS[0], s * CROSSWALK_ROWS[1])],
  [Math.min(s * CROSSWALK_ROWS[0], s * CROSSWALK_ROWS[1]), -JUNCTION, Math.max(s * CROSSWALK_ROWS[0], s * CROSSWALK_ROWS[1]), JUNCTION]])];
/** The hall under the platform: its cells (u range, v range) and the ticket gates and tower plaza's keep-out (the tower's legs and foot hall, half width). */
const HALL = [PLATFORM.u0 + 1, RAIL_V - 3, PLATFORM.u1 - 1, RAIL_V + 3], TOWER_KEEP_OUT = 11;

/**
 * Pure function. The share of sidewalk cells that hold a person at distance `d` from the middle of the crossing.
 *
 * @param {number} d @returns {number}
 * @example sidewalkShare(0) // 0.19
 * @example sidewalkShare(400) // 0.01
 */
export const sidewalkShare = d => NEAR_SHARE * Math.exp(-d / FALLOFF) + FAR_SHARE;

/**
 * Pure function. Everyone of a district: `{u, v, dy, zone}` with the local cell, the standing height above the plateau ground L (a cell's top ground block + 1), and the zone
 * ("crossing", "sidewalk", "platform", "hall" or "plaza"). All on distinct cells that hold no pole, tree or vending machine.
 *
 * @param {number} seed - the plan's seed
 * @param {object[][]} blocks - the lots of every block (buildings.js lotsOf): their vending machines keep their cells, and so do the viaduct's piers
 * @returns {{u: number, v: number, dy: number, zone: string}[]}
 *
 * @example crowdSpots(1, []).filter(s => s.zone === "crossing").length // 170
 * @example new Set(crowdSpots(7, []).map(s => s.u + "," + s.v)).size === crowdSpots(7, []).length // true
 */
export function crowdSpots(seed, blocks) {
  const blocked = new Set([...blocks.flatMap(lots => lots.flatMap(lot => vendingSpots(lot, lots))).map(s => `${s.u},${s.v}`), ...pierCells().map(([u, v]) => `${u},${v}`)]);
  const [tu, tv] = TOWER_AT, free = (u, v) => !blocked.has(`${u},${v}`) && !furnitureAt(u, v, seed), taken = new Set(), out = [];
  /** Command (fills `out` and `taken`). One person on every cell of a list that passes `want(u, v)`. */
  const add = (cells, zone, dy, want) => { for (const [u, v] of cells) if (free(u, v) && !taken.has(`${u},${v}`) && want(u, v)) { taken.add(`${u},${v}`); out.push({u, v, dy, zone}); } };
  const crossing = pickCells(cellsIn(CROSSING_RECTS).filter(([u, v]) => free(u, v)), CROSSING_PEOPLE, seed + 1);
  add(crossing, "crossing", 1, () => true);
  const walks = [];
  for (let v = -HALF; v <= HALF; v++) for (let u = -HALF; u <= HALF; u++) if (cellKind(u, v) === "walk" && axisOf(u).kind !== "road" && axisOf(v).kind !== "road") walks.push([u, v]);
  add(walks, "sidewalk", 1, (u, v) => roll(seed, u, v, 5) < sidewalkShare(Math.hypot(u, v)));
  add(cellsIn([[PLATFORM.u0, RAIL_V - PLATFORM.half, PLATFORM.u1, RAIL_V - PLATFORM.half], [PLATFORM.u0, RAIL_V + PLATFORM.half, PLATFORM.u1, RAIL_V + PLATFORM.half]]), "platform", DECK + PLATFORM.rise + 1, (u, v) => roll(seed, u, v, 6) < PLATFORM_SHARE);
  add(cellsIn([HALL]), "hall", 1, (u, v) => roll(seed, u, v, 7) < HALL_SHARE && !(Math.abs(v - RAIL_V) === 2 && (u + 52) % 6 === 0));
  add(cellsIn([[tu - 12, tv - 12, tu + 12, tv + 12]]), "plaza", 1, (u, v) => Math.max(Math.abs(u - tu), Math.abs(v - tv)) > TOWER_KEEP_OUT && roll(seed, u, v, 8) < PLAZA_SHARE);
  return out;
}

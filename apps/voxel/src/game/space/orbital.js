/**
 * The Orbital Station's own world: a docking bay open to space with a ring corridor round it, four arms to four rooms (the book room with a
 * lectern for every world of the belt, the store, the control room, the gallery) and solar wings. A ship that docks in space comes into the bay
 * (space/index.js); a ship that climbs out of the bay is back in space beside the station. Nothing else in this world: it is the station.
 * Runs in the world workers and on the main thread (no DOM).
 */
import {makeColumn} from "../ages/kit.js";
import {B} from "../ages/gen/common.js";
import {kioskBooks} from "./station.js";
import {DECK_Y, BAY_HALF, RING, ARM, ARM_HALF, ROOM_HALF, ROOM_H, WING, WING_HALF, WING_GAP, LIGHT_STEP, rooms} from "./orbitalPlan.js";

/**
 * Query. The station's generator (the Age generator shape of ages/terrainAge.js: column and surfaceY).
 * @returns {{column: Function, surfaceY: Function}}
 */
export function stationGenerator() {
  return {
    column(cx, cz) {
      const c = makeColumn(cx, cz);
      drawStation(c);
      return c.finish();
    },
    surfaceY: () => DECK_Y,
  };
}

/** Command. Draws the whole station into a column (each box is clipped to the column by the kit). */
function drawStation(c) {
  const y = DECK_Y, top = y + ROOM_H, hull = B("hull_plate"), floor = B("hull_floor"), dark = B("hull_dark"), lit = B("hull_lit"), glass = B("ship_glass");
  const R = BAY_HALF + RING;
  // the bay: a dark landing floor with a ring of lights, open to space above
  c.box(-BAY_HALF, y - 1, -BAY_HALF, BAY_HALF, y - 1, BAY_HALF, dark);
  c.box(-BAY_HALF, y, -BAY_HALF, BAY_HALF, y, BAY_HALF, B("concrete_dark"));
  for (let k = -BAY_HALF + 2; k <= BAY_HALF - 2; k += LIGHT_STEP) for (const [x, z] of [[k, -BAY_HALF + 1], [k, BAY_HALF - 1], [-BAY_HALF + 1, k], [BAY_HALF - 1, k]]) c.set(x, y, z, lit);
  // the ring corridor round the bay: floor, roof, an outer wall with windows; open to the bay
  for (const [ax, az, bx, bz] of [[-R, -R, R, -BAY_HALF - 1], [-R, BAY_HALF + 1, R, R], [-R, -R, -BAY_HALF - 1, R], [BAY_HALF + 1, -R, R, R]]) {
    c.box(ax, y - 1, az, bx, y - 1, bz, dark); c.box(ax, y, az, bx, y, bz, floor); c.box(ax, top, az, bx, top, bz, hull);
  }
  for (let k = -R; k <= R; k++) for (const [x, z] of [[k, -R], [k, R], [-R, k], [R, k]]) for (let h = 1; h < ROOM_H; h++) c.set(x, y + h, z, h >= 2 && h <= 3 && k % 3 !== 0 ? glass : hull);
  for (let k = -R + 2; k <= R - 2; k += LIGHT_STEP) for (const [x, z] of [[k, -R + 3], [k, R - 3], [-R + 3, k], [R - 3, k]]) c.set(x, top, z, lit);
  // arms and rooms
  for (const r of rooms()) {
    const along = (a, b, p0, p1, h0, h1, id) => r.dx ? c.box(r.dx * a, h0, p0, r.dx * b, h1, p1, id) : c.box(p0, h0, r.dz * a, p1, h1, r.dz * b, id);
    along(R, R + ARM, -ARM_HALF - 1, ARM_HALF + 1, y - 1, top, hull); // the arm's shell
    along(R, R + ARM, -ARM_HALF, ARM_HALF, y + 1, top - 1, 0);
    along(R, R + ARM, -ARM_HALF, ARM_HALF, y, y, floor);
    along(R + 1, R + ARM - 1, 0, 0, top, top, lit);
    c.box(r.x - ROOM_HALF, y - 1, r.z - ROOM_HALF, r.x + ROOM_HALF, top, r.z + ROOM_HALF, hull); // the room's shell
    c.box(r.x - ROOM_HALF + 1, y + 1, r.z - ROOM_HALF + 1, r.x + ROOM_HALF - 1, top - 1, r.z + ROOM_HALF - 1, 0);
    c.box(r.x - ROOM_HALF + 1, y, r.z - ROOM_HALF + 1, r.x + ROOM_HALF - 1, y, r.z + ROOM_HALF - 1, floor);
    along(R + ARM, R + ARM, -ARM_HALF, ARM_HALF, y + 1, top - 1, 0); // the door from the arm into the room
    for (let k = -ROOM_HALF + 2; k <= ROOM_HALF - 2; k += LIGHT_STEP) c.set(r.x + k, top, r.z, lit);
    drawRoom(c, r, y, top);
  }
  // solar wings beyond the store and the control room: panels of blue glass on a dark spar
  for (const s of [1, -1]) {
    const x0 = s * (R + ARM + 2 * ROOM_HALF + 1), x1 = x0 + s * WING;
    c.box(x0, y + 2, -1, x1, y + 2, 1, dark);
    for (let k = 0; k < WING; k += WING_HALF + WING_GAP) c.box(x0 + s * k, y + 2, -WING_HALF - 2, x0 + s * (k + WING_HALF), y + 2, WING_HALF + 2, B("glass_tower"));
  }
}

/** The store room's counter: half its length (cells either side of the middle) and its distance from the room's middle toward the door (the keeper stands in the middle). */
const COUNTER_HALF = 4, COUNTER_FROM_MIDDLE = 2;

/** Command. The fittings of one room. */
function drawRoom(c, r, y, top) {
  const far = (k, h, id) => r.dx ? c.set(r.x + r.dx * (ROOM_HALF - 1), y + h, r.z + k, id) : c.set(r.x + k, y + h, r.z + r.dz * (ROOM_HALF - 1), id);
  if (r.kind === "books") kioskBooks("station").forEach((b, i, all) => far(2 * i - (all.length - 1), 1, B(`link_book_${b}`)));
  if (r.kind === "store") {
    for (let k = -ROOM_HALF + 2; k <= ROOM_HALF - 2; k += 2) { far(k, 1, B("crate")); if (k % 4 === 0) far(k, 2, B("crate")); }
    // the market counter: a row of workbenches across the room, and the keeper of the Space Outfitter behind it (he buys Asteroid Ore, the finds of the worlds and the Moon's goods too)
    for (let k = -COUNTER_HALF; k <= COUNTER_HALF; k++) r.dx ? c.set(r.x - r.dx * COUNTER_FROM_MIDDLE, y + 1, r.z + k, B("workbench")) : c.set(r.x + k, y + 1, r.z - r.dz * COUNTER_FROM_MIDDLE, B("workbench"));
    c.spawns.push({kind: "gnome", x: r.x, y: y + 1, z: r.z, shop: "spaceoutfit"});
  }
  if (r.kind === "control") for (let k = -ROOM_HALF + 2; k <= ROOM_HALF - 2; k++) far(k, 1, B("hull_console"));
  if (r.kind === "gallery") { // glass walls and roof: the belt all round
    c.box(r.x - ROOM_HALF, y + 1, r.z - ROOM_HALF, r.x + ROOM_HALF, top, r.z + ROOM_HALF, B("ship_glass"));
    c.box(r.x - ROOM_HALF + 1, y + 1, r.z - ROOM_HALF + 1, r.x + ROOM_HALF - 1, top - 1, r.z + ROOM_HALF - 1, 0);
    c.box(-ARM_HALF, y + 1, r.z - ROOM_HALF, ARM_HALF, top - 1, r.z - ROOM_HALF, 0); // its door
  }
  c.set(r.x, top - 1, r.z, B("lamp_pendant_white"));
}

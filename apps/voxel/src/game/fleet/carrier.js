/**
 * The aircraft carrier as one shared model (the Hesper's trick, vast/ship/model.js): a dense grid of block ids made once, and every column that
 * the ship crosses copies its cells. The ship is 200 blocks long: a flight deck with a runway and parking, a hangar under it with ladder hatches
 * down from the deck, crew quarters under the hangar, and an island (tower) on the starboard edge with a ready room, an operations room and the bridge.
 *
 * Frame and numbers: place.js (u east and toward the bow, v south and toward starboard, h over the water's top cell). A cell value of 0 means
 * "not part of the ship" (water or air outside); AIR means "part of the ship and open" (a room under the waterline stays dry).
 *
 * PALETTE (nothing else is placed on the ship):
 *   hull        hull_plate (slate above the waterline), hull_dark (graphite below it and the deck), hull_panel (blue grey waterline band and ceiling)
 *   deck        hull_dark with tile_white lines, concrete_yellow edge lines, hull_lit runway lights (the one bright thing), hull_panel catapult tracks
 *   inside      hull_floor, hull_panel ceilings, hull_lit ceiling lights, crates, barrels, bunks, lanterns, a ready room table and chairs
 *   bridge      ship_glass windows, hull_console screens, office chairs
 */
import {ID} from "../blocks.js";
import {SHIP, LIFT} from "./place.js";

/** Marks a ship cell that is open air or open room (the cell holds nothing; model cells that are 0 are outside the ship). */
export const AIR = 0xffff;

const {halfU, halfDeck, deckH, keelH, hMax} = SHIP;
/** Grid size: u from -halfU to halfU, v from -(halfDeck + 1) to halfDeck + 1, h from keelH to hMax. */
const NU = 2 * halfU + 1, NV = 2 * halfDeck + 3, NH = hMax - keelH + 1, V0 = -(halfDeck + 1);

/** Bow: the deck is full width up to this u and then rounds off to a point at halfU. Stern: full width to this u, then it narrows STERN_TAPER blocks of width per block. */
const BOW_START = 72, STERN_START = -96, STERN_TAPER = 3;
/** The hull under the deck is this much narrower than the deck (the overhang), and narrows this much per block of depth toward the keel. */
const OVERHANG = 2, HULL_TAPER = 0.55;
/** The hangar: u range, half width, clear height (h from HANGAR_FLOOR + 1 up), floor h and ceiling h. */
const HANGAR = {u0: -78, u1: 56, half: 12, floor: 2, ceiling: 8};
/** Blocks between the crates along the hangar's starboard wall. */
const CRATE_STEP = 7;
/** Deck hatches (ladders down to the hangar): u of each, on the port side (v = HATCH_V; the hangar wall is at v = HATCH_V - 1). */
const HATCH_U = [-70, -30, 10, 48], HATCH_V = -12;
/** Crew quarters under the hangar floor: u range, half width, floor h, and the ladder (u, v) that comes down from the hangar. */
const QUARTERS = {u0: -70, u1: -30, half: 8, floor: -4, ladder: [-50, -9]};
/** The island: u range and v range of its outer walls, the h of each room's floor (A is the deck), the roof h. Rooms are open plans. */
const ISLAND = {u0: -4, u1: 20, v0: 10, v1: 19, floorB: 14, floorC: 18, roof: 22, door: [4, 10], ladder: [2, 18]};
/** Radar mast: u, v of its pole, the h of its crossbar and its top light. */
const MAST = {u: 8, v: 15, bar: 28, top: 32};
/** Runway lights along each deck edge every this many blocks, and the dashes of the centre line (on, off). */
const LIGHT_STEP = 8, DASH = [3, 3];
/** Catapult tracks on the deck: v of the two tracks and the u range. */
const CATAPULT = {v: [-4, 4], u0: -60, u1: 60};

/**
 * Pure function. Half width of the flight deck at u (blocks): full over the middle, rounded to a point at the bow, a narrow transom at the stern.
 *
 * @param {number} u - cell along the ship
 * @returns {number} 0 beyond the ship's ends
 * @example deckHalfWidth(0) // 19
 * @example deckHalfWidth(100) // 0
 * @example deckHalfWidth(86) < deckHalfWidth(72) // true
 */
export function deckHalfWidth(u) {
  if (u > BOW_START) return halfDeck * Math.sqrt(Math.max(0, 1 - ((u - BOW_START) / (halfU - BOW_START)) ** 2));
  if (u < STERN_START) return Math.max(0, halfDeck - (STERN_START - u) * STERN_TAPER);
  return halfDeck;
}

/**
 * Pure function. Half width of the hull at u and height h (h under the deck): narrower than the deck, narrower still toward the keel.
 *
 * @example hullHalfWidth(0, 8) // 17
 * @example hullHalfWidth(0, -8) < hullHalfWidth(0, 0) // true
 */
export const hullHalfWidth = (u, h) => Math.max(-1, deckHalfWidth(u) - OVERHANG - (deckH - 1 - h) * HULL_TAPER);

/** Query (memoized). The ship: {cells: Uint16Array, at(u, v, h): number}. Built on first use (a few milliseconds). */
export const carrierModel = (() => {
  let model;
  return () => model ??= buildModel();
})();

/** Pure function. Index of a cell in the grid, or -1 outside it. @example cellIndex(-halfU, V0, keelH) // 0 */
export const cellIndex = (u, v, h) => u < -halfU || u > halfU || v < V0 || v > -V0 || h < keelH || h > hMax ? -1 : ((h - keelH) * NV + (v - V0)) * NU + u + halfU;

/** Command. Makes the grid: hull, hangar, quarters, deck, island, then the small things. */
function buildModel() {
  const cells = new Uint16Array(NU * NV * NH);
  const put = (u, v, h, id) => { const i = cellIndex(u, v, h); if (i >= 0) cells[i] = id; };
  const box = (u0, v0, h0, u1, v1, h1, id) => { for (let h = h0; h <= h1; h++) for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) put(u, v, h, id); };
  hull(put);
  hangar(put, box);
  quarters(put, box);
  deck(put);
  island(put, box);
  lift(put, box);
  return {cells, at: (u, v, h) => { const i = cellIndex(u, v, h); return i < 0 ? 0 : cells[i]; }};
}

/**
 * Command. The hangar elevator's shaft: an open well from the hull floor (one under the platform's lowest plate) through the deck, joined to the hangar's bow end, with a
 * yellow rim round the hole on the deck. The platform itself is an assembly (lift.js).
 */
function lift(put, box) {
  const {u0, u1, half, bottomH} = LIFT;
  box(u0, -half, bottomH - 1, u1, half, bottomH - 1, ID.hull_floor);
  box(u0, -half, bottomH, u1, half, deckH, AIR);
  for (let u = u0 - 1; u <= u1 + 1; u++) { put(u, -half - 1, deckH, ID.concrete_yellow); put(u, half + 1, deckH, ID.concrete_yellow); }
  for (let v = -half; v <= half; v++) { put(u0 - 1, v, deckH, ID.concrete_yellow); put(u1 + 1, v, deckH, ID.concrete_yellow); }
}

/** Command. The hull below the deck: solid plates, the waterline band, graphite below it. */
function hull(put) {
  for (let u = -halfU; u <= halfU; u++) for (let h = keelH; h < deckH; h++) {
    const half = Math.floor(hullHalfWidth(u, h));
    for (let v = -half; v <= half; v++) put(u, v, h, h > 0 ? ID.hull_plate : h === 0 ? ID.hull_panel : ID.hull_dark);
  }
}

/** Command. The hangar: air between a grating floor and a panel ceiling with lights, ladders up to the deck, crates along the starboard wall and a bow store. */
function hangar(put, box) {
  const {u0, u1, half, floor, ceiling} = HANGAR;
  box(u0, -half, floor + 1, u1, half, ceiling - 1, AIR);
  box(u0, -half, floor, u1, half, floor, ID.hull_floor);
  box(u0, -half, ceiling, u1, half, ceiling, ID.hull_panel);
  for (let u = u0 + 4; u <= u1 - 4; u += 8) for (const v of [-6, 6]) put(u, v, ceiling, ID.hull_lit);
  for (const u of HATCH_U) for (let h = floor + 1; h <= deckH; h++) put(u, HATCH_V, h, ID.ladder_s);
  for (let u = u0 + 6, n = 0; u <= u1 - 12; u += CRATE_STEP, n++) { put(u, half - 1, floor + 1, ID.crate); if (n % 2) put(u, half - 1, floor + 2, ID.barrel); }
  box(u1 - 8, -half + 1, floor + 1, u1 - 6, -half + 2, floor + 2, ID.crate); // the bow store, port side
  for (let u = u0 + 3; u <= u0 + 11; u += 4) put(u, -half + 1, floor + 1, ID.cot); // a few cots at the stern end
}

/** Command. The crew quarters under the hangar floor: bunks and crates, lanterns on the ceiling, a ladder hatch up to the hangar. */
function quarters(put, box) {
  const {u0, u1, half, floor, ladder} = QUARTERS;
  box(u0, -half, floor + 1, u1, half, 1, AIR);
  box(u0, -half, floor, u1, half, floor, ID.hull_floor);
  for (let u = u0 + 2; u <= u1 - 2; u += 4) { put(u, -half + 1, floor + 1, ID.bunk_low); put(u, half - 1, floor + 1, u % 8 ? ID.bunk_low : ID.crate); put(u, 0, 1, ID.lantern_chained); }
  for (let h = floor + 1; h <= HANGAR.floor; h++) put(ladder[0], ladder[1], h, ID.ladder_s); // the hatch: ladder cells through the hangar floor
}

/** Command. The flight deck: dark plates, edge lines, a dashed centre line, catapult tracks, runway lights, and the ladder hatches. */
function deck(put) {
  for (let u = -halfU; u <= halfU; u++) {
    const half = Math.floor(deckHalfWidth(u));
    for (let v = -half; v <= half; v++) put(u, v, deckH, ID.hull_dark);
    if (half < 1) continue;
    put(u, -half, deckH, ID.concrete_yellow); put(u, half, deckH, ID.concrete_yellow);
    if (u > -90 && u < 80 && ((u + 200) % (DASH[0] + DASH[1])) < DASH[0]) put(u, 0, deckH, ID.tile_white);
    if (u >= CATAPULT.u0 && u <= CATAPULT.u1) for (const v of CATAPULT.v) put(u, v, deckH, ID.hull_panel);
    if (u % LIGHT_STEP === 0 && u > -92 && u < 76) { put(u, -half + 1, deckH, ID.hull_lit); put(u, half - 1, deckH, ID.hull_lit); }
  }
  for (const u of HATCH_U) put(u, HATCH_V, deckH, ID.ladder_s);
}

/** Command. The island: three floors of open rooms, a ladder through them, a door onto the deck, the bridge windows and the radar mast. */
function island(put, box) {
  const {u0, u1, v0, v1, floorB, floorC, roof, door, ladder} = ISLAND, top = deckH + 1;
  box(u0, v0, top, u1, v1, roof, ID.hull_plate); // a solid block, then the rooms are cut out of it
  box(u0 + 1, v0 + 1, top, u1 - 1, v1 - 1, roof - 1, AIR);
  box(u0 + 1, v0 + 1, floorB, u1 - 1, v1 - 1, floorB, ID.hull_floor);
  box(u0 + 1, v0 + 1, floorC, u1 - 1, v1 - 1, floorC, ID.hull_floor);
  box(u0 - 1, v0 - 1, roof, u1 + 1, v1, roof, ID.hull_panel); // the roof overhangs
  box(door[0], door[1], top, door[0] + 1, door[1], top + 1, AIR); // the door onto the deck, two wide
  for (let h = top; h <= floorC + 3; h++) put(ladder[0], ladder[1], h, ID.ladder_n); // the ladder (wall behind it: the starboard wall at v1)
  box(u0 + 1, v0, floorC + 1, u1 - 1, v0, floorC + 3, ID.ship_glass); // the bridge windows: port side...
  box(u1, v0 + 1, floorC + 1, u1, v1 - 1, floorC + 3, ID.ship_glass); // ...and the front
  box(u0, v0 + 1, floorC + 1, u0, v1 - 1, floorC + 3, ID.ship_glass); // ...and the back
  for (let v = v0 + 1; v <= v1 - 1; v++) { put(u1 - 1, v, floorC + 1, ID.hull_console); if (v % 2) put(u1 - 3, v, floorC + 1, ID.chair_office_black); }
  for (let u = u0 + 3; u <= u1 - 3; u += 2) { put(u, v1 - 1, floorB + 1, ID.hull_console); put(u, v1 - 2, floorB + 1, ID.chair_office_black); } // operations room, along the starboard wall
  box(u0 + 1, v0 + 1, floorB + 1, u0 + 1, v0 + 1, floorB + 1, ID.hull_lit);
  put(8, 14, top, ID.table_dining_white); for (const [u, v] of [[7, 14], [9, 14], [8, 13], [8, 15]]) put(u, v, top, ID.chair_black); // ready room: a table and four chairs
  for (let v = v0 + 2; v <= v1 - 2; v++) put(u0 + 1, v, top, ID.shelf_cubes_black);
  for (const [u, h] of [[4, floorB - 1], [14, floorB - 1], [10, floorC - 1], [10, roof - 1]]) put(u, 14, h, ID.lantern_chained);
  for (let h = roof + 1; h <= MAST.top; h++) put(MAST.u, MAST.v, h, h === MAST.top ? ID.hull_lit : ID.hull_dark);
  for (let u = MAST.u - 3; u <= MAST.u + 3; u++) if (u !== MAST.u) put(u, MAST.v, MAST.bar, ID.iron_fence);
}

/**
 * The outside of the Nookery: walls, plates, roof, facade sign, escalators, the car park and the approach road. All draw into the store frame
 * (layout.js) with y relative to the ground level L.
 */
import {blockId} from "../furniture/place.js";
import {drawLamp} from "../structures/buildings.js";
import {escalatorId} from "../structures/citybuildings.js";
import {HALF, DEPTH, PARK, PLATE, ROOF, PARAPET, RISE, ENTRANCE, EXIT, LANES, FLIGHT_V0, GLYPHS, SIGN_TEXT, BAY} from "./layout.js";

/** Pier spacing along the glass front, windows rows (y) of the ground floor, the upper floor wall band rows, and the sign rows (y). */
const PIER_EVERY = 4, GLASS_ROWS = [1, 5], SIGN_ROWS = [PLATE + 1, PLATE + 6];
/** Spacing of the white pilasters on the side walls, and of the window piers in the cafe and hall walls. */
const PILASTER_EVERY = 8, WINDOW_PIER_EVERY = 6;
/** Letter cell geometry: glyph width, gap between letters. */
const GLYPH_W = 5, GLYPH_GAP = 1;
/** Colours of parked cars (plaster blocks). */
const CAR_COLOURS = ["plaster_red", "plaster_blue", "plaster_white", "plaster_yellow", "plaster_black", "plaster_teal", "plaster_orange", "plaster_gray"];
/** Car size: width across the bay, length along it, and the cabin length. */
const CAR = {w: 3, len: 4, cabin: 2};
/** Lamp posts in the car park: spacing along u and the v rows they stand on. */
const LAMP_EVERY = 12, LAMP_ROWS = [-21, -12];
/** Hanging lights under the ground floor plate: spacing along u and v, the y row they hang on. */
const CEILING_LIGHT_EVERY = 6, CEILING_LIGHT_Y = PLATE - 1;

/**
 * Pure function. The letter cells of the sign as [u, y] pairs, written so the sign reads left to right for a visitor in the car park (who looks
 * toward +v, so +u is on their left).
 *
 * @example signCells().length > 100 // true
 */
export function signCells() {
  const width = SIGN_TEXT.length * (GLYPH_W + GLYPH_GAP) - GLYPH_GAP, cells = [];
  [...SIGN_TEXT].forEach((ch, i) => GLYPHS[ch].forEach((row, r) => [...row].forEach((c, col) => {
    if (c === "#") cells.push([Math.floor(width / 2) - (i * (GLYPH_W + GLYPH_GAP) + col), SIGN_ROWS[1] - r]);
  })));
  return cells;
}

/** Command. Writes a vertical run of one block at (u, v) from y0 to y1 (relative to L). */
const column = (f, L, u, v, y0, y1, id) => f.fill(u, L + y0, v, u, L + y1, v, id);

/**
 * Command. The shell of the building for the slice u0..u1 of the footprint: ground floor, plates, roof, walls, windows, gaps, parapet.
 *
 * @param {object} f - store frame
 * @param {number} L - ground level
 * @param {number} u0 - first u of the slice (inclusive)
 * @param {number} u1 - last u of the slice
 */
export function drawShell(f, L, u0, u1) {
  const teal = blockId("plaster_teal"), band = blockId("plaster_orange"), trim = blockId("plaster_white"), glass = blockId("glass_tower");
  const ia = Math.max(u0, -HALF + 1), ib = Math.min(u1, HALF - 1);
  f.fill(u0, L, 0, u1, L, DEPTH, blockId("chalk_brick"));
  f.fill(u0, L + PLATE, 0, u1, L + PLATE, DEPTH, blockId("polished"));
  f.fill(u0, L + ROOF, 0, u1, L + ROOF, DEPTH, blockId("polished"));
  if (ia <= ib) { f.fill(ia, L + 1, 1, ib, L + PLATE - 1, DEPTH - 1, 0); f.fill(ia, L + PLATE + 1, 1, ib, L + ROOF - 1, DEPTH - 1, 0); }
  for (let u = u0; u <= u1; u++) {
    for (const v of [0, DEPTH]) {
      column(f, L, u, v, 1, PARAPET - 1, teal);
      f.set(u, L + PARAPET, v, trim); f.set(u, L + PLATE, v, band);
    }
    const pier = u % PIER_EVERY === 0 || Math.abs(u) === HALF;
    if (!pier) for (let y = GLASS_ROWS[0]; y <= GLASS_ROWS[1]; y++) f.set(u, L + y, 0, glass);
    const gap = (u >= ENTRANCE.u0 && u <= ENTRANCE.u1) || (u >= EXIT.u0 && u <= EXIT.u1);
    if (gap) column(f, L, u, 0, 1, GLASS_ROWS[1], 0);
  }
  for (const u of [-HALF, HALF]) if (u >= u0 && u <= u1) {
    for (let v = 0; v <= DEPTH; v++) {
      column(f, L, u, v, 1, PARAPET - 1, v % PILASTER_EVERY === 0 ? trim : teal);
      f.set(u, L + PARAPET, v, trim); f.set(u, L + PLATE, v, band);
      const window = v % WINDOW_PIER_EVERY !== 0 && v > 1 && v < DEPTH - 1;
      if (window && u === HALF) for (let y = PLATE + 1; y <= PLATE + 4; y++) f.set(u, L + y, v, glass); // cafe windows
      if (window && u === -HALF) for (let y = 1; y <= 4; y++) f.set(u, L + y, v, glass); // ground floor hall windows
      if (window && u === -HALF && v < 11) for (let y = PLATE + 1; y <= PLATE + 4; y++) f.set(u, L + y, v, glass); // showroom hall windows
    }
  }
}

/** Command. The facade sign: coral letters one block proud of the teal wall of the showroom storey (the rooms behind keep a plain wall). */
export function drawSign(f, L) {
  const coral = blockId("plaster_orange");
  for (const [u, y] of signCells()) f.set(u, L + y, -1, coral);
}

/**
 * Command. One escalator flight in the west hall: an up lane and a down lane side by side, rising toward +v from the ground floor to the showroom plate,
 * bricks under every step and a rail on both sides. The hole in the plate is cut by clearing the three blocks above each step.
 */
export function drawFlight(f, L) {
  const brick = blockId("basalt_brick"), fence = blockId("fence"), lo = Math.min(LANES.up, LANES.down), hi = Math.max(LANES.up, LANES.down), y0 = L + 1;
  for (let k = 0; k < RISE; k++) {
    const v = FLIGHT_V0 + k;
    for (const [u, kind] of [[LANES.up, "up"], [LANES.down, "down"]]) {
      f.fill(u, y0 - 1, v, u, y0 + k - 1, v, brick);
      f.set(u, y0 + k, v, escalatorId(kind, f.face(2)));
      f.fill(u, y0 + k + 1, v, u, y0 + k + 3, v, 0, id => id !== 0);
    }
    for (const u of [lo - 1, hi + 1]) { f.fill(u, y0 - 1, v, u, y0 + k, v, brick); f.set(u, y0 + k + 1, v, fence); }
  }
  for (const u of [LANES.up, LANES.down]) f.set(u, L + PLATE + 1, FLIGHT_V0 + 2, fence); // the plate edge north of the hole
}

/** Command. Hanging lights (lumen blocks) under the ground floor plate on a grid over a rectangle of the ground floor. */
export function hangLights(f, L, u0, v0, u1, v1) {
  const lumen = blockId("lumen");
  for (let v = v0; v <= v1; v += CEILING_LIGHT_EVERY) for (let u = u0; u <= u1; u += CEILING_LIGHT_EVERY) f.set(u, L + CEILING_LIGHT_Y, v, lumen);
}

/** Command. A little block car: body, cabin with glass, parked with its length along v. Local u, v are its first corner. */
function drawCar(f, L, u, v, colour) {
  const body = blockId(colour), glass = blockId("glass_tower"), dark = blockId("plaster_black");
  f.fill(u, L + 1, v, u + CAR.w - 1, L + 1, v + CAR.len - 1, body);
  f.fill(u, L + 2, v + 1, u + CAR.w - 1, L + 2, v + CAR.cabin, glass);
  f.fill(u, L + 2, v + CAR.cabin + 1, u + CAR.w - 1, L + 2, v + CAR.cabin + 1, body);
  for (const du of [0, CAR.w - 1]) for (const dv of [0, CAR.len - 1]) f.set(u + du, L, v + dv, dark);
}

/** Pure function. Whether column u lies in the lane in front of the entrance or the exit (one block wider each side), where no car parks. @example inDoorLane(-34) // true */
const inDoorLane = u => [ENTRANCE, EXIT].some(g => u >= g.u0 - 1 && u <= g.u1 + 1);

/**
 * Command. The car park slice u0..u1 in front of the building: dark paving, chalk bay lines, parked cars, lamp posts, a walkway to each gap.
 *
 * @param {() => number} rnd - random float source (a pure function of the slice and the seed)
 */
export function drawCarPark(f, L, u0, u1, rnd) {
  const paving = blockId("basalt_brick"), line = blockId("chalk_brick"), walk = blockId("chalk_brick");
  f.fill(u0, L, -PARK, u1, L, -1, paving);
  f.fill(u0, L + 1, -PARK, u1, L + 12, -1, 0, id => id !== 0);
  for (const v0 of BAY.rows) for (let u = u0; u <= u1; u++) {
    const m = ((u % BAY.wide) + BAY.wide) % BAY.wide;
    if (m === 0) f.fill(u, L, v0 - BAY.len + 1, u, L, v0, line);
    else if (m === 1 && Math.abs(u) < HALF - 1 && !inDoorLane(u) && rnd() < 0.55) drawCar(f, L, u, v0 - BAY.len + 1 + 1, CAR_COLOURS[Math.floor(rnd() * CAR_COLOURS.length)]);
  }
  for (const [g0, g1] of [[ENTRANCE.u0, ENTRANCE.u1], [EXIT.u0, EXIT.u1]]) if (g1 >= u0 && g0 <= u1) f.fill(Math.max(g0, u0), L, -9, Math.min(g1, u1), L, -1, walk);
  for (const v of LAMP_ROWS) for (let u = Math.ceil(u0 / LAMP_EVERY) * LAMP_EVERY; u <= u1; u += LAMP_EVERY) drawLamp(f, u, L, v);
}

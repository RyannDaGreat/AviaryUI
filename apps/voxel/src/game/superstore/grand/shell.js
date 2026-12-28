/**
 * The outside of the grown Nookery: walls, plates, the atrium void with its glass roof, the facade sign, the escalator flights, the roof car deck with its
 * people ramp, the car park. All draw into the store frame (layout.js) with y relative to the ground level L.
 */
import {blockId, put} from "../../furniture/place.js";
import {drawLamp} from "../../structures/buildings.js";
import {escalatorId} from "../../structures/citybuildings.js";
import {stairId} from "../../structures/kit.js";
import {HALF, DEPTH, PARK, PL, RF, RAIL_TOP, ENTRANCE, EXIT, ATRIUM, FLIGHT, ROOF_RAMP, BAY, GLYPHS, SIGN_TEXT} from "./layout.js";

/** Pier spacing along the glass front, the ground floor window rows (y), the sign rows (y), and the spacing of pilasters and window piers on the side walls. */
const PIER_EVERY = 4, GLASS_ROWS = [1, 5], SIGN_ROWS = [PL + 1, PL + 6], PILASTER_EVERY = 8, WINDOW_PIER_EVERY = 6;
/** Letter cell geometry: glyph width, gap between letters. */
const GLYPH_W = 5, GLYPH_GAP = 1;
/** Colours of parked cars (plaster blocks). */
const CAR_COLOURS = ["plaster_red", "plaster_blue", "plaster_white", "plaster_yellow", "plaster_black", "plaster_teal", "plaster_orange", "plaster_gray", "plaster_green", "plaster_purple"];
/** Car size: width across the bay, length along it, and the cabin's first row and length. */
const CAR = {w: 3, len: 5, cabin: 1, cabinLen: 3};
/** Lamp posts in the car park: spacing along u and the v rows they stand on. */
const LAMP_EVERY = 12, LAMP_ROWS = [-21, -12];
/** Hanging lights under the ground floor plate: spacing along u and v, and the y row they hang on. */
const CEILING_LIGHT_EVERY = 6, CEILING_LIGHT_Y = PL - 1;
/** Share (percent) of bays with a car, on the ground and on the roof deck (the deck is busier at the weekend). */
const GROUND_FILL = 55, DECK_FILL = 40;
/** Roof deck bays: rows (far edge v), bay width, car park lane, light post spacing. */
const DECK = {rows: [14, 36, 58], wide: 4, postEvery: 12};

/**
 * Pure function. The letter cells of the sign as [u, y] pairs, written so the sign reads left to right for a visitor in the car park (who looks toward +v, so +u is on their left).
 *
 * @example signCells().length > 100 // true
 */
export function signCells() {
  const width = SIGN_TEXT.length * (GLYPH_W + GLYPH_GAP) - GLYPH_GAP, cells = [];
  [...SIGN_TEXT].forEach((ch, i) => GLYPHS[ch].forEach((row, r) => [...row].forEach((c, col) => {
    if (c === "#") cells.push([Math.floor(width / 2) - (i * (GLYPH_W + GLYPH_GAP) + col) + SIGN_MIDDLE, SIGN_ROWS[1] - r]);
  })));
  return cells;
}
/** u of the middle of the facade sign: over the entrance, which is where the road leads. */
const SIGN_MIDDLE = Math.round((ENTRANCE.u0 + ENTRANCE.u1) / 2);

/** Command. Writes a vertical run of one block at (u, v) from y0 to y1 (relative to L). */
const column = (f, L, u, v, y0, y1, id) => f.fill(u, L + y0, v, u, L + y1, v, id);

/**
 * Pure function. Whether a cell lies in the atrium void.
 *
 * @example inAtrium(-60, 30) // true
 * @example inAtrium(0, 30) // false
 */
export const inAtrium = (u, v) => u >= ATRIUM.u0 && u <= ATRIUM.u1 && v >= ATRIUM.v0 && v <= ATRIUM.v1;

/**
 * Command. The shell of the building for the slice u0..u1: ground floor, plates, roof, walls, windows, gaps, parapet, the atrium void with its skylight.
 *
 * @param {object} f - store frame
 * @param {number} L - ground level
 * @param {number} u0 - first u of the slice (inclusive)
 * @param {number} u1 - last u of the slice
 */
export function drawShell(f, L, u0, u1) {
  const teal = blockId("plaster_teal"), band = blockId("plaster_orange"), trim = blockId("plaster_white"), glass = blockId("glass_tower"), polished = blockId("polished");
  const ia = Math.max(u0, -HALF + 1), ib = Math.min(u1, HALF - 1);
  f.fill(u0, L, 0, u1, L, DEPTH, blockId("chalk_brick"));
  f.fill(u0, L + PL, 0, u1, L + PL, DEPTH, polished);
  f.fill(u0, L + RF, 0, u1, L + RF, DEPTH, polished);
  if (ia <= ib) { f.fill(ia, L + 1, 1, ib, L + PL - 1, DEPTH - 1, 0); f.fill(ia, L + PL + 1, 1, ib, L + RF - 1, DEPTH - 1, 0); }
  const cut = [Math.max(u0, ATRIUM.u0), Math.min(u1, ATRIUM.u1)];
  if (cut[0] <= cut[1]) { f.fill(cut[0], L + PL, ATRIUM.v0, cut[1], L + PL, ATRIUM.v1, 0); f.fill(cut[0], L + RF, ATRIUM.v0, cut[1], L + RF, ATRIUM.v1, glass); }
  for (let u = u0; u <= u1; u++) {
    for (const v of [0, DEPTH]) {
      column(f, L, u, v, 1, RAIL_TOP - 1, teal);
      f.set(u, L + RAIL_TOP, v, trim); f.set(u, L + PL, v, band);
    }
    const pier = u % PIER_EVERY === 0 || Math.abs(u) === HALF;
    if (!pier) for (let y = GLASS_ROWS[0]; y <= GLASS_ROWS[1]; y++) f.set(u, L + y, 0, glass);
    const west = u <= -28, east = u >= 54;
    if ((west || east) && !pier) for (let y = PL + 1; y <= PL + 4; y++) f.set(u, L + y, 0, glass); // the showroom hall and the restaurant look at the car park
    if (u >= ENTRANCE.u0 && u <= ENTRANCE.u1 || u >= EXIT.u0 && u <= EXIT.u1) column(f, L, u, 0, 1, GLASS_ROWS[1], 0);
    if (u >= ROOF_RAMP.u0 && u <= ROOF_RAMP.u1) { column(f, L, u, 0, RF + 1, RAIL_TOP, 0); }
    if (!pier && u >= -80 && u <= 80 && u % 2 === 0) for (const y of [6, 7]) f.set(u, L + y, DEPTH, glass); // clerestory of the warehouse and the market
  }
  for (const u of [-HALF, HALF]) if (u >= u0 && u <= u1) {
    for (let v = 0; v <= DEPTH; v++) {
      column(f, L, u, v, 1, RAIL_TOP - 1, v % PILASTER_EVERY === 0 ? trim : teal);
      f.set(u, L + RAIL_TOP, v, trim); f.set(u, L + PL, v, band);
      const window = v % WINDOW_PIER_EVERY !== 0 && v > 1 && v < DEPTH - 1;
      if (window) {
        if (u === HALF) for (let y = PL + 1; y <= PL + 4; y++) f.set(u, L + y, v, glass); // restaurant and kitchens hall
        else { for (let y = 1; y <= GLASS_ROWS[1]; y++) f.set(u, L + y, v, glass); for (let y = PL + 1; y <= PL + 4; y++) f.set(u, L + y, v, glass); } // the west spine looks out on both floors
      }
    }
  }
}

/** Command. The facade sign: coral letters one block proud of the teal wall over the entrance. */
export function drawSign(f, L) {
  const coral = blockId("plaster_orange");
  for (const [u, y] of signCells()) f.set(u, L + y, -1, coral);
}

/**
 * Command. One escalator flight pair in the arrival hall: an up lane and a down lane side by side, rising toward +v from the ground floor to the plate,
 * bricks under every step and a rail on both sides. The hole in the plate is cut by clearing the three blocks above each step.
 */
export function drawFlight(f, L) {
  const brick = blockId("basalt_brick"), fence = blockId("fence"), lo = Math.min(FLIGHT.up, FLIGHT.down), hi = Math.max(FLIGHT.up, FLIGHT.down), y0 = L + 1;
  for (let k = 0; k < PL; k++) {
    const v = FLIGHT.v0 + k;
    for (const [u, kind] of [[FLIGHT.up, "up"], [FLIGHT.down, "down"]]) {
      f.fill(u, y0 - 1, v, u, y0 + k - 1, v, brick);
      f.set(u, y0 + k, v, escalatorId(kind, f.face(2)));
      f.fill(u, y0 + k + 1, v, u, y0 + k + 3, v, 0, id => id !== 0);
    }
    for (const u of [lo - 1, hi + 1]) { f.fill(u, y0 - 1, v, u, y0 + k, v, brick); f.set(u, y0 + k + 1, v, fence); }
  }
  for (const u of [FLIGHT.up, FLIGHT.down]) f.set(u, L + PL + 1, FLIGHT.v0 + PL + 1, blockId("lumen")); // lamp over the landing is cheap and shows where to step off
}

/** Command. Hanging lights (lumen blocks) under the ground floor plate on a grid over a rectangle of the ground floor. */
export function hangLights(f, L, u0, v0, u1, v1) {
  const lumen = blockId("lumen");
  for (let v = v0; v <= v1; v += CEILING_LIGHT_EVERY) for (let u = u0; u <= u1; u += CEILING_LIGHT_EVERY) if (!inAtrium(u, v)) f.set(u, L + CEILING_LIGHT_Y, v, lumen);
}

/**
 * Command. A little block car, front toward `front` (+1 or -1 along v): a low body, a cabin of glass with a roof in the body colour, black wheels,
 * pale headlights at the nose and red tail lights.
 *
 * @param {number} y - floor y (relative to nothing: a world y) of the surface the car stands on
 */
export function drawCar(f, y, u, v, colour, front = 1) {
  const body = blockId(colour), glass = blockId("glass_tower"), dark = blockId("plaster_black"), lamp = blockId("lumen"), tail = blockId("plaster_red");
  const v0 = v, v1 = v + CAR.len - 1, nose = front > 0 ? v1 : v0, rear = front > 0 ? v0 : v1;
  f.fill(u, y + 1, v0, u + CAR.w - 1, y + 1, v1, body);
  for (const du of [0, CAR.w - 1]) for (const dv of [1, CAR.len - 2]) f.set(u + du, y, v0 + dv, dark); // wheels stand on the ground, under the body
  const c0 = v0 + CAR.cabin, c1 = c0 + CAR.cabinLen - 1;
  f.fill(u, y + 2, c0, u + CAR.w - 1, y + 2, c1, glass);
  f.fill(u, y + 3, c0 + 1, u + CAR.w - 1, y + 3, c1 - 1, body); // the roof
  f.set(u, y + 1, nose, lamp); f.set(u + CAR.w - 1, y + 1, nose, lamp);
  f.set(u, y + 1, rear, tail); f.set(u + CAR.w - 1, y + 1, rear, tail);
  f.set(u + 1, y + 1, nose, dark); // the grille
}

/** Pure function. Whether column u lies in the lane in front of the entrance, the exit or the ramp (one block wider each side), where no car parks. @example inDoorLane(-34) // true */
export const inDoorLane = u => [ENTRANCE, EXIT, ROOF_RAMP].some(g => u >= g.u0 - 1 && u <= g.u1 + 1);

/**
 * Command. The car park slice u0..u1 in front of the building: dark paving, chalk bay lines, parked cars, lamp posts, a walkway to each gap, the people ramp
 * to the roof deck, a trolley bay by the entrance.
 *
 * @param {() => number} rnd - random float source (a pure function of the slice and the seed)
 */
export function drawCarPark(f, L, u0, u1, rnd) {
  const paving = blockId("basalt_brick"), line = blockId("chalk_brick"), walk = blockId("chalk_brick");
  f.fill(u0, L, -PARK, u1, L, -1, paving);
  f.fill(u0, L + 1, -PARK, u1, L + RAIL_TOP, -1, 0, id => id !== 0);
  for (const v0 of BAY.rows) for (let u = u0; u <= u1; u++) {
    const m = ((u % BAY.wide) + BAY.wide) % BAY.wide;
    if (m === 0) f.fill(u, L, v0 - BAY.len + 1, u, L, v0, line);
    else if (m === 1 && Math.abs(u) < HALF - 1 && !inDoorLane(u) && rnd() * 100 < GROUND_FILL) drawCar(f, L, u, v0 - BAY.len + 1, CAR_COLOURS[Math.floor(rnd() * CAR_COLOURS.length)], v0 === BAY.rows[0] ? 1 : -1);
  }
  for (const [g0, g1] of [[ENTRANCE.u0, ENTRANCE.u1], [EXIT.u0, EXIT.u1]]) if (g1 >= u0 && g0 <= u1) f.fill(Math.max(g0, u0), L, -9, Math.min(g1, u1), L, -1, walk);
  for (const v of LAMP_ROWS) for (let u = Math.ceil(u0 / LAMP_EVERY) * LAMP_EVERY; u <= u1; u += LAMP_EVERY) drawLamp(f, u, L, v);
  if (u0 <= -26 && u1 >= -30) drawTrolleyBay(f, L);
}

/** Command. The trolley bay by the entrance: a fenced pen of chalk-edged paving with a row of trolleys and a basket stack. */
function drawTrolleyBay(f, L) {
  const fence = blockId("fence");
  for (let v = -8; v <= -5; v++) { f.set(-30, L + 1, v, fence); f.set(-26, L + 1, v, fence); }
  for (let u = -30; u <= -26; u++) f.set(u, L + 1, -8, fence);
  for (let v = -7; v <= -5; v++) put(f, -28, L + 1, v, "shopping_trolley", 0);
  put(f, -27, L + 1, -6, "shopping_basket"); put(f, -29, L + 1, -6, "shopping_basket");
}

/**
 * Command. The roof car deck slice u0..u1: dark paving over the roof plate with chalk bay lines, parked cars, light posts, the rail round the edge (the wall
 * columns of the shell carry it), the skylight left alone, and the top of the people ramp.
 */
export function drawDeck(f, L, u0, u1, rnd) {
  const paving = blockId("basalt_brick"), line = blockId("chalk_brick"), y = L + RF;
  for (let v = 1; v < DEPTH; v++) for (let u = Math.max(u0, -HALF + 1); u <= Math.min(u1, HALF - 1); u++) if (!inAtrium(u, v)) f.set(u, y, v, paving);
  for (const v1 of DECK.rows) for (let u = Math.max(u0, -HALF + 2); u <= Math.min(u1, HALF - 2); u++) {
    const m = ((u % DECK.wide) + DECK.wide) % DECK.wide, v0 = v1 - BAY.len + 1;
    if (inAtrium(u, v0) || inAtrium(u, v1)) continue;
    if (m === 0) f.fill(u, y, v0, u, y, v1, line);
    else if (m === 1 && !inDoorLane(u) && rnd() * 100 < DECK_FILL) drawCar(f, y, u, v0, CAR_COLOURS[Math.floor(rnd() * CAR_COLOURS.length)], v1 === DECK.rows[0] ? -1 : 1);
  }
  for (const v of [8, 29, 50, 67]) for (let u = Math.ceil(u0 / DECK.postEvery) * DECK.postEvery; u <= u1; u += DECK.postEvery) if (Math.abs(u) < HALF - 1 && !inAtrium(u, v)) drawLamp(f, u, y, v);
}

/** Command. The people ramp up to the roof deck: stairs rising toward +v through the car park, a rail on both sides, to the gap in the front wall. */
export function drawRoofRamp(f, L) {
  const lo = ROOF_RAMP.u0, hi = ROOF_RAMP.u1, steps = RF, fence = blockId("fence"), brick = blockId("basalt_brick");
  for (let j = 0; j < steps; j++) {
    const v = ROOF_RAMP.vTop - (steps - 1) + j, y = L + 1 + j;
    for (let u = lo; u <= hi; u++) { f.fill(u, L, v, u, y - 1, v, brick); f.set(u, y, v, stairId("polished", f.face(2))); f.fill(u, y + 1, v, u, y + 3, v, 0, id => id !== 0); }
    for (const u of [lo - 1, hi + 1]) { f.fill(u, L, v, u, y, v, brick); f.set(u, y + 1, v, fence); f.set(u, y + 2, v, fence); }
  }
}

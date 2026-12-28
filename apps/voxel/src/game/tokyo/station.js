/**
 * Tokyo: the rail line and its station. A viaduct of concrete piers and a deck runs over the lane at v = RAIL_V from one edge of the district to the other (the cross streets pass
 * under it), with two tracks, a rail on each side of an island platform with a roof, lights and yellow edges, a train standing at each platform edge, two stairways down to the
 * lane (one at each end of the platform), and ticket gates in the hall under the platform. The rails are the game's mine-cart track, so a cart will run on them.
 * Commands draw into a frame (kit.js makeFrame) at the plateau level L.
 */
import {HALF, RAIL_V, axisOf} from "./layout.js";
import {T, stair} from "./palette.js";

/** Height of the deck's top block above the plateau, and the deck's half width (the lane's road and both sidewalks: 11 blocks). */
export const DECK = 8, DECK_HALF = 5;
/** The two tracks' offsets from the line's middle (the island platform lies between them). */
export const TRACK_OFF = 3;
/** The island platform: u range, half width (a 3 block wide island), and its height above the deck (one block: the step up from the deck). */
export const PLATFORM = {u0: -63, u1: -23, half: 1, rise: 1};
/** Stairs: nine steps, one block up for each block along, from the lane to the platform's two ends. */
export const STAIR_STEPS = 9, STAIR_WEST_U = PLATFORM.u0 - STAIR_STEPS, STAIR_EAST_U = PLATFORM.u1 + 1;
/** The first step whose head would meet the deck (a step at y has head room to y + 2, the deck is DECK above the plateau, step i is at i + 1). */
const HEAD_FROM = DECK - 3;
/** Pier spacing along the viaduct, a canopy post every CANOPY_SPACING along the platform, its height above the platform, and the height of a train car's body. */
const PIER_SPACING = 8, CANOPY_SPACING = 8, CANOPY_H = 5, CAR_H = 3;
/** A train: cars per train, blocks long a car is (with the gap between two), and the first car's west end. */
export const CARS = 2, CAR_LEN = 18, CAR_GAP = 1, TRAIN_U0 = PLATFORM.u0 + 1;

/**
 * Pure function. The cells where the viaduct's piers stand: one at each edge of the deck every PIER_SPACING blocks, never in the road of a cross street.
 *
 * @returns {number[][]} [u, v] pairs
 * @example pierCells()[0] // [-96, -45]
 */
export const pierCells = () => Array.from({length: Math.floor(2 * HALF / PIER_SPACING) + 1}, (_, k) => -HALF + 4 + k * PIER_SPACING).filter(u => u <= HALF && axisOf(u).kind !== "road").flatMap(u => [[u, RAIL_V - DECK_HALF], [u, RAIL_V + DECK_HALF]]);

/** Command. A vertical pier from the ground to the deck. @param {object} f @param {number} L @param {number} u @param {number} v */
const pier = (f, L, u, v) => f.fill(u, L + 1, v, u, L + DECK - 1, v, T.grey);

/**
 * Command. One train car: a white body with a teal stripe, a row of lit windows, doors that open onto the platform side, a flat roof with an air-conditioning unit. 3 blocks wide
 * and 3 high, hollow (one block wide inside), standing on the deck on the track at `vc`.
 *
 * @param {object} f @param {number} L @param {number} u0 - west end @param {number} vc - middle v of the track @param {number} towardPlatform - +1 when the platform is at larger v, else -1
 */
function drawCar(f, L, u0, vc, towardPlatform) {
  const u1 = u0 + CAR_LEN - 1, y0 = L + DECK + 1;
  f.fill(u0, y0, vc - 1, u1, y0 + CAR_H, vc + 1, T.white);
  f.fill(u0 + 1, y0 + 1, vc, u1 - 1, y0 + CAR_H - 1, vc, 0);
  f.fill(u0, y0 + 1, vc - 1, u1, y0 + 1, vc + 1, T.teal, id => id === T.white); // the stripe
  for (let u = u0 + 1; u <= u1 - 1; u++) for (const s of [-1, 1]) {
    const door = s === towardPlatform && ((u - u0) % 6 === 3 || (u - u0) % 6 === 4);
    f.fill(u, y0 + 2, vc + s, u, y0 + 2, vc + s, door ? 0 : u % 3 === 0 ? T.glass : T.lit);
    if (door) f.set(u, y0 + 1, vc + s, 0);
  }
  f.fill(u0, y0 + 2, vc, u0, y0 + 2, vc, T.glass); f.fill(u1, y0 + 2, vc, u1, y0 + 2, vc, T.glass); // the end windows
  f.set(u0 + 6, y0 + CAR_H + 1, vc, T.grating); f.set(u0 + 12, y0 + CAR_H + 1, vc, T.grating);
  f.set(u0 + 1, y0 + 1, vc, T.chair); f.set(u1 - 1, y0 + 1, vc, T.chair); f.set(u0 + CAR_LEN / 2, y0 + 1, vc, T.ceiling);
}

/**
 * Command. The viaduct, the platform, the trains, the stairs and the ticket gates (the part of the district that is on or under the rail line), as far as the frame's column reaches.
 *
 * @param {object} f - frame @param {number} L - plateau level
 */
export function drawStation(f, L) {
  const v0 = RAIL_V - DECK_HALF, v1 = RAIL_V + DECK_HALF, deck = L + DECK;
  f.fill(-HALF, deck, v0, HALF, deck, v1, T.grey);
  f.fill(-HALF, deck + 1, v0, HALF, deck + 1, v0, T.fence); f.fill(-HALF, deck + 1, v1, HALF, deck + 1, v1, T.fence); // the railings
  for (const off of [-TRACK_OFF, TRACK_OFF]) f.fill(-HALF, deck + 1, RAIL_V + off, HALF, deck + 1, RAIL_V + off, T.track);
  for (const [u, v] of pierCells()) pier(f, L, u, v);
  // the island platform with a canopy
  const {u0, u1, half, rise} = PLATFORM, pv0 = RAIL_V - half, pv1 = RAIL_V + half;
  f.fill(u0, deck + rise, pv0, u1, deck + rise, pv1, T.grey);
  f.fill(u0, deck + rise, pv0, u1, deck + rise, pv0, T.yellow); f.fill(u0, deck + rise, pv1, u1, deck + rise, pv1, T.yellow);
  for (let u = u0 + 3; u <= u1 - 2; u += CANOPY_SPACING) f.fill(u, deck + rise + 1, RAIL_V, u, deck + rise + CANOPY_H, RAIL_V, T.steel);
  f.fill(u0, deck + rise + CANOPY_H + 1, RAIL_V - 2, u1, deck + rise + CANOPY_H + 1, RAIL_V + 2, T.grey);
  for (let u = u0 + 5; u <= u1 - 4; u += 4) f.set(u, deck + rise + CANOPY_H, RAIL_V, T.ceiling);
  for (let u = u0 + 5; u <= u1 - 4; u += 10) { f.set(u, deck + rise + 1, RAIL_V, T.bench); f.set(u + 1, deck + rise + 1, RAIL_V, T.bench); }
  // two trains, one on each track, each of CARS cars
  for (let c = 0; c < CARS; c++) {
    const cu = TRAIN_U0 + c * (CAR_LEN + CAR_GAP);
    drawCar(f, L, cu, RAIL_V - TRACK_OFF, 1); drawCar(f, L, cu + 3, RAIL_V + TRACK_OFF, -1);
  }
  // the west stairway climbs east to the platform's west end, the east stairway climbs west to its east end: step i is i + 1 blocks above the plateau and solid below. Where the
  // deck would cut a head off (the steps from HEAD_FROM), the deck is cut open; the top step stands where the deck's own block would be.
  for (let i = 0; i < STAIR_STEPS; i++) {
    const y = L + 1 + i;
    for (const [u, dir] of [[STAIR_WEST_U + i, 1], [STAIR_EAST_U + STAIR_STEPS - 1 - i, 3]]) {
      if (i >= HEAD_FROM && i < STAIR_STEPS - 1) f.fill(u, deck, pv0, u, deck, pv1, 0);
      f.fill(u, L + 1, pv0, u, y - 1, pv1, T.grey);
      f.fill(u, y, pv0, u, y, pv1, stair("polished", f.face(dir)));
    }
  }
  // the ticket gates in the hall under the platform: two rows of dark counters with a signal lamp on each, an open lane between them
  for (let u = -52; u <= -34; u += 6) for (const v of [RAIL_V - 2, RAIL_V + 2]) { f.set(u, L + 1, v, T.counterDark); f.set(u, L + 2, v, T.signal); }
}

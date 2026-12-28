/**
 * The grown Nookery: planning (world era 4 and later). Turns a site into drawing parts, small rectangles that draw themselves into whichever column touches
 * them (structures.js). The frame, the road and the site rules are the old store's (superstore/index.js passes them in), so the store stands where the old one
 * stood and the road still meets the entrance; only the building is bigger.
 *
 * Size: 169 x 72 blocks of building (12 168 cells per floor, about 3.5 times the old 93 x 37), two floors plus a roof car deck, and a basement of three levels.
 * Cost: a plan is a list of about 300 rectangles; a column draws only the parts that touch it (rooms 7 x 7, rack pairs, lanes), so a column costs what a column
 * of the old store cost, plus the basement fill under the building.
 *
 * Parts run in order for every column: terrain, road, car park, shell, interior modules (ground, showroom, structures, basement), deck, sign.
 */
import {makeFrame, levelTerrain, localRect, growRect, rotateOffset} from "../../structures/kit.js";
import {hash3, rng} from "../../noise.js";
import {HALF, DEPTH, PARK, PL, RF, RAIL_TOP, ENTRANCE, FLIGHT, ROOF_RAMP, BASE, rectsMeet} from "./layout.js";
import {drawShell, drawSign, drawFlight, drawCarPark, drawDeck, drawRoofRamp} from "./shell.js";
import {planGround} from "./ground.js";
import {planShowroom} from "./showroom.js";
import {planBasement} from "./basement.js";

/** Terrain: blocks cleared above the levelled ground (the deck lamps stand 22 above it) and the slices of the shell along u (a column runs only the slices it touches). */
const CLEAR_ABOVE = 28, SLICE = 24;
/** The place view: standing in the car park this far (blocks) in front of the front wall, facing the middle of the entrance. */
const VIEW_BACK = 20, ENTRANCE_MIDDLE = (ENTRANCE.u0 + ENTRANCE.u1) / 2;
/** Ground that must stay above the sea floor under the basement: the lowest basement floor (y relative to L) plus a margin, so water never meets the walls (world floor is y 1). */
const BASEMENT_DEPTH = BASE.pitch * BASE.levels;

/** The width and depth the era 4 store has, for the site rules in superstore/index.js. */
export {HALF as GRAND_HALF, DEPTH as GRAND_DEPTH};

/**
 * Pure function. The slices [u0, u1] of the shell along u, SLICE wide.
 *
 * @example slices(-4, 4, 4) // [[-4, -1], [0, 3], [4, 4]]
 */
export function slices(from, to, width = SLICE) {
  const out = [];
  for (let u = from; u <= to; u += width) out.push([u, Math.min(u + width - 1, to)]);
  return out;
}

/**
 * Query. Plans the grown store of a city (or a forced site).
 *
 * @param {object} gen - terrain generator (seed, era)
 * @param {object} s - {cx, cz, L, side, road, ox, oz, rot, seed, roadRect, drawRoad, blend, lid}: the old store's frame and road, passed in by superstore/index.js
 * @returns {{rect: number[], parts: object[], view: object, box: object}|null} null when the building would pass the world lid or its basement the world floor
 */
export function planGrandStore(gen, {cx, cz, L, side, road, ox, oz, rot, seed, roadRect, drawRoad, blend, lid}) {
  if (L + RAIL_TOP + 2 > lid || L - BASEMENT_DEPTH - 2 < 1) return null;
  const frame = b => makeFrame(b, ox, oz, rot), at = (u0, v0, u1, v1) => localRect(ox, oz, rot, u0, v0, u1, v1);
  const parts = [], add = (rect, draw) => parts.push({rect, draw});
  const site = at(-HALF, -PARK, HALF, DEPTH);
  const distance = (x, z, r) => Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - z, 0, z - r[3]));
  const level = (x, z) => road ? Math.min(distance(x, z, site), distance(x, z, roadRect)) : distance(x, z, site);
  const target = (x, z, g) => { const d = level(x, z); if (d === 0) return L; if (d >= blend) return null; const t = d / blend, s = t * t * (3 - 2 * t); return Math.round(L + (g - L) * s); };
  const area = road ? growRect([Math.min(site[0], roadRect[0]), Math.min(site[1], roadRect[1]), Math.max(site[2], roadRect[2]), Math.max(site[3], roadRect[3])], blend) : growRect(site, blend);
  add(area, b => levelTerrain(b, target, CLEAR_ABOVE));
  if (road) add(roadRect, b => drawRoad(b, roadRect, L));
  for (const [u0, u1] of slices(-HALF, HALF)) add(at(u0, -PARK, u1, -1), b => drawCarPark(frame(b), L, u0, u1, rng(hash3(seed, u0, 1, 1))));
  for (const [u0, u1] of slices(-HALF, HALF)) add(at(u0, 0, u1, DEPTH), b => drawShell(frame(b), L, u0, u1));
  const ctx = {add, at, frame, L, seed, rnd: (a, b, c) => rng(hash3(seed, a, b, c))};
  planGround(ctx);
  planShowroom(ctx);
  planBasement(ctx); // last of the interior: the lift housing and the stair opening cut through what the ground floor drew
  add(at(FLIGHT.up - 2, FLIGHT.v0 - 1, FLIGHT.down + 2, FLIGHT.v0 + PL + 1), b => drawFlight(frame(b), L));
  for (const [u0, u1] of slices(-HALF, HALF)) add(at(u0, 1, u1, DEPTH - 1), b => drawDeck(frame(b), L, u0, u1, rng(hash3(seed, u0, 9, 9))));
  add(at(ROOF_RAMP.u0 - 1, ROOF_RAMP.vTop - RF, ROOF_RAMP.u1 + 1, ROOF_RAMP.vTop), b => drawRoofRamp(frame(b), L));
  add(at(-HALF, -1, HALF, -1), b => drawSign(frame(b), L));
  const [du, dv] = rotateOffset(ENTRANCE_MIDDLE, -VIEW_BACK, rot);
  const corners = [at(-HALF, -PARK, HALF, DEPTH)][0];
  const inside = (u, y, v, facingLocal) => { const [wu, wv] = rotateOffset(u, v, rot); return {x: ox + wu + 0.5, y: L + y, z: oz + wv + 0.5, yaw: rot === 3 ? facingLocal : facingLocal + Math.PI}; };
  return {
    basementView: inside(54, -6, 10, -Math.PI / 2), seamView: inside(65, -20, 62, Math.PI), // staff level 1 (facing +v) and the foot of the stack hall (facing the seam, -u)
    rect: area, parts, view: {x: ox + du + 0.5, y: L + 1, z: oz + dv + 0.5, yaw: rot === 3 ? -Math.PI / 2 : Math.PI / 2},
    store: {ox, oz, rot, L, box: [...corners, L - BASEMENT_DEPTH, L + RAIL_TOP]}, // for the run time (superstore/runtime.js): where the building is, as [x0, z0, x1, z1, yLow, yHigh]
  };
}

/** Pure function. Whether two parts' rectangles touch (the overlap test uses it). @example partsMeet({rect: [0, 0, 1, 1]}, {rect: [1, 1, 2, 2]}) // true */
export const partsMeet = (a, b) => rectsMeet(a.rect, b.rect);

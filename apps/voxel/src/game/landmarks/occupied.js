/**
 * The occupied quarter: a flat concrete city (grid of blocks, two straight canals, a great spire in the middle) under a low grey sky, and
 * far from it, a ghost mining town on a rock hill. The city ground is one flat level, so the plan can lay blocks on exact heights.
 * Local frame as in sites.js. The sky is overcast but dry (`gloom`).
 */
import {SEA} from "../constants.js";
import {fbm2, smoothstep, lerp} from "../noise.js";
import {noiseFor} from "./common.js";
import {toLocal} from "./sites.js";

/** Ground height of the city: a few blocks over the water line so the canals have walls. Canal water is at SEA, the canal bed 3 below. */
export const CITY_Y = SEA + 5, CANAL_BED = SEA - 3;
/** City cells: the grid pitch (a block and its street), the block and the street width, and how many cells reach each way from the spire. */
export const CELL = 44, STREET = 8, BLOCK = CELL - STREET, CELL_REACH = 3;
/** Half extent of the city, and the radius where it fades into the land around it. */
export const CITY_HALF = CELL * (CELL_REACH + 0.5), CITY_FADE = [190, 235];
/** Canals: the street line each one fills (u of the east-west one, w of the north-south one) and their width. */
export const CANAL_U = -CELL * 1.5, CANAL_W = CELL * 1.5, CANAL_WIDTH = STREET;
/** The mining hill: where it stands (u, w), its radius and height above the plain, and how far its foot reaches. */
export const MINE_AT = [290, -180], MINE_RADIUS = 70, MINE_HEIGHT = 26;
/** Overcast level over the whole site (0..1) and in the mining town. */
const GLOOM = 0.75;

/** Pure function. Whether a local point is a canal cell. @example inCanal(CANAL_U, 0) // true */
export const inCanal = (u, w) => (Math.abs(u - CANAL_U) < CANAL_WIDTH / 2 && Math.abs(w) < CITY_HALF) || (Math.abs(w - CANAL_W) < CANAL_WIDTH / 2 && Math.abs(u) < CITY_HALF);

/**
 * Query. The terrain of an occupied-quarter site at a world point.
 *
 * @returns {{h: number, amp: number, strata: boolean, noTrees: boolean, gloom: number, u: number, w: number, city: number, mine: number}} city is 1 on the flat city ground
 */
export function shapeOccupied(site, seed, x, z, hNat) {
  const N = noiseFor(seed, "occupied"), [u, w] = toLocal(site, x, z), d = Math.hypot(u, w);
  const weight = smoothstep(site.radius - 4, site.radius - 60, d), gloom = GLOOM * weight;
  if (weight <= 0) return {h: hNat, amp: 0.25, strata: false, noTrees: false, gloom: 0, u, w, city: 0, mine: 0};
  const city = smoothstep(CITY_FADE[1], CITY_FADE[0], d);
  const inside = Math.abs(u) <= CITY_HALF && Math.abs(w) <= CITY_HALF;
  const ground = inside && city >= 1 ? (inCanal(u, w) ? CANAL_BED : CITY_Y) : lerp(hNat, CITY_Y, city);
  const dm = Math.hypot(u - MINE_AT[0], w - MINE_AT[1]), mine = smoothstep(MINE_RADIUS * 1.4, MINE_RADIUS * 0.5, dm);
  const base = lerp(hNat, ground, Math.max(city, 0));
  const h = mine > 0 ? Math.max(base, lerp(hNat, hNat + MINE_HEIGHT, mine) + 2 * fbm2(N.n2, x / 18, z / 18, 2)) : base;
  return {h: lerp(hNat, h, weight), amp: 0.1, strata: false, noTrees: city > 0.05 || mine > 0.05, gloom, u, w, city, mine};
}

/**
 * Shafts: the ways down from the caves of the surface band into the deep. A shaft is a wobbly vertical chasm with a helical ramp of rock
 * winding down its wall (walk down it, or jump in where the shaft ends in water). It is a pure function of the seed, so the surface generator
 * (`carveClassic`, which carves it up from y 0 until it opens into a cave) and the deep generator (from y -1 down to its bottom) agree on
 * every cell, in any slab order.
 */
import {hash3, rand01} from "../noise.js";

/** Shafts stand on a grid of cells this wide (blocks); a cell holds one with this chance. */
export const SHAFT_CELL = 112, SHAFT_CHANCE = 0.55;
/** Radius range of a shaft (blocks), the bulge of the radius along its depth (blocks) and the drift of its middle (blocks). */
const RADIUS = [2.6, 4.4], BULGE = 1.1, DRIFT = 2.5;
/** Depth range of a shaft's bottom (y). */
const BOTTOM = [-110, -36];
/** The ramp: how wide it stands out of the wall (blocks), how thick it is (blocks, vertical), and how steep (blocks down per block along the wall: a walk with small drops). */
const RAMP_WIDTH = 1.7, RAMP_THICK = 2, RAMP_SLOPE = 0.85;
/** How far above y 0 the surface part of a shaft may rise looking for a cave (blocks). */
export const RISE_MAX = 56;
/** The widest a shaft reaches from its grid point: the largest radius, its bulge and the drift. */
export const SHAFT_REACH = Math.ceil(RADIUS[1] + BULGE + DRIFT);
/** Hash salt of the shaft grid. */
const SALT = 9103;

/**
 * Pure function. The shaft of a grid cell, or null.
 *
 * @param {number} seed @param {number} ix @param {number} iz - cell coordinates
 * @returns {{x: number, z: number, r: number, bottom: number, phase: number}|null}
 * @example const s = shaftOfCell(5, 0, 0); s === null || (s.bottom < 0 && s.r > 2) // true
 */
export function shaftOfCell(seed, ix, iz) {
  const h = k => rand01(hash3(seed + SALT, ix, k, iz));
  if (h(0) >= SHAFT_CHANCE) return null;
  const margin = SHAFT_REACH + 2;
  return {
    x: ix * SHAFT_CELL + margin + h(1) * (SHAFT_CELL - 2 * margin), z: iz * SHAFT_CELL + margin + h(2) * (SHAFT_CELL - 2 * margin),
    r: RADIUS[0] + h(3) * (RADIUS[1] - RADIUS[0]), bottom: Math.round(BOTTOM[0] + h(4) * (BOTTOM[1] - BOTTOM[0])), phase: h(5) * Math.PI * 2,
  };
}

/**
 * Pure function. Every shaft whose cells may reach into the box x0..x1, z0..z1 (inclusive).
 *
 * @param {number} seed @param {number} x0 @param {number} z0 @param {number} x1 @param {number} z1
 * @returns {object[]} shafts (see shaftOfCell)
 * @example shaftsNear(5, 0, 0, 15, 15).every(s => Math.abs(s.x - 8) < SHAFT_CELL) // true
 */
export function shaftsNear(seed, x0, z0, x1, z1) {
  const out = [];
  for (let iz = Math.floor((z0 - SHAFT_REACH) / SHAFT_CELL); iz <= Math.floor((z1 + SHAFT_REACH) / SHAFT_CELL); iz++)
    for (let ix = Math.floor((x0 - SHAFT_REACH) / SHAFT_CELL); ix <= Math.floor((x1 + SHAFT_REACH) / SHAFT_CELL); ix++) {
      const s = shaftOfCell(seed, ix, iz);
      if (s && s.x + SHAFT_REACH >= x0 && s.x - SHAFT_REACH <= x1 && s.z + SHAFT_REACH >= z0 && s.z - SHAFT_REACH <= z1) out.push(s);
    }
  return out;
}

/** Cell kinds a shaft gives. */
export const SHAFT_NONE = 0, SHAFT_AIR = 1, SHAFT_RAMP = 2;

/**
 * Pure function. What a shaft makes of a cell: SHAFT_NONE outside it (or below its bottom), SHAFT_RAMP on its ramp, SHAFT_AIR inside it.
 * The ramp descends one turn every RAMP_SLOPE * 2 pi r blocks, standing RAMP_WIDTH out of the wall.
 *
 * @param {{x: number, z: number, r: number, bottom: number, phase: number}} s @param {number} x @param {number} y @param {number} z
 * @returns {number}
 * @example shaftCell({x: 0, z: 0, r: 3, bottom: -50, phase: 0}, 40, -10, 40) // SHAFT_NONE (outside)
 * @example shaftCell({x: 0, z: 0, r: 3, bottom: -50, phase: 0}, 0, -80, 0) // SHAFT_NONE (below the bottom)
 * @example shaftCell({x: 0, z: 0, r: 4, bottom: -50, phase: 0}, 0, -20, 0) // SHAFT_AIR (the middle)
 */
export function shaftCell(s, x, y, z) {
  if (y < s.bottom) return SHAFT_NONE;
  const mx = s.x + DRIFT * Math.sin(y / 23 + s.phase), mz = s.z + DRIFT * Math.cos(y / 31 + s.phase);
  const dx = x + 0.5 - mx, dz = z + 0.5 - mz, d = Math.hypot(dx, dz), r = s.r + BULGE * Math.sin(y / 9 + 2 * s.phase);
  if (d > r) return SHAFT_NONE;
  if (d < r - RAMP_WIDTH) return SHAFT_AIR;
  const turn = RAMP_SLOPE * 2 * Math.PI * s.r, along = (Math.atan2(dz, dx) + Math.PI) / (2 * Math.PI) * turn;
  const m = (((along + y) % turn) + turn) % turn;
  return m < RAMP_THICK ? SHAFT_RAMP : SHAFT_AIR;
}

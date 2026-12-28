/**
 * Shape of the Maintenance Chasm, as pure functions of (seed, x, z): the height of the ground, the walls of the great concrete slabs that
 * stand in the canyons, and the openings cut into them. Nothing here touches blocks (gen.js turns the answers into columns).
 *
 * The ground is a stack of terraces: a smooth noise field is cut into TERRACE_STEP-high levels, so wherever the field crosses a level the
 * ground steps by a whole step, a sheer cliff of 40 blocks or, where the field is steep, of several steps together. Two designed places sit
 * over it: the PLATEAU round the origin (the gallery wing stands on it) and, south of it, the CHASM, a canyon down to the lowest level, with a
 * great slab across it. Slabs also stand in the other canyons, on a coarse grid.
 *
 * Heights: y = 0 is bedrock; the lowest level (the canyon floors) is LOW, the plateau is PLATEAU, the world is COLUMN_H tall.
 */
import {hash3, rand01, makeNoise, fbm2} from "../../../noise.js";

/** Height of every column of the level (a multiple of 16). Technical: the column array is allocated whole, 16 x 16 x COLUMN_H cells of 2 bytes, so this is also the memory of a column. */
export const COLUMN_H = 384;
/** Terrace levels: the lowest top, the height of a step, the number of levels. The plateau is level 5. */
export const LOW = 24, TERRACE_STEP = 40, TERRACES = 9;
export const PLATEAU = LOW + 5 * TERRACE_STEP;
/** Scale of the terrace noise (blocks per noise unit) and its octaves. */
const TERRACE_SCALE = 380, TERRACE_OCTAVES = 3;
/** The designed places: the plateau box [x0, z0, x1, z1] (its south edge is the chasm's north cliff), and the chasm box. */
export const PLATEAU_BOX = [-420, -420, 420, 60], CHASM_BOX = [-420, 60, 420, 330];
/** How rough the chasm's north cliff is: the edge wanders by up to EDGE_WANDER blocks over EDGE_PERIOD blocks. */
const EDGE_WANDER = 3, EDGE_PERIOD = 23;
/** Slab: thickness, spacing of openings along its face, width of an opening, height of an opening, rows' spacing, depth of a blind opening, and the lengths of random slabs. */
export const SLAB = {thick: 40, pitch: 10, width: 4, high: 4, rowPitch: 12, depth: 14, lengthMin: 200, lengthRange: 160, grid: 640, share: 0.6};
/** The slab across the chasm: along x, from x0 to x1 (inclusive), z from z0 for SLAB.thick blocks, top y. The opening columns start at x0, so x0 = -2 (mod pitch) lines an opening up with x = -2..1. */
export const CHASM_SLAB = {axis: "x", x0: -302, x1: 297, z0: 200, z1: 239, top: PLATEAU + 72};
/** The one opening whose corridor runs through a whole slab face to a portal: its first x, and its row's floor y. */
export const DOOR_OPENING = {x0: -2, y0: PLATEAU + 1, depth: 24};

/**
 * Query. The terrain of a seed: noise fields built once.
 *
 * @param {number} seed - integer seed
 * @returns {{heightAt: Function, slabsNear: Function, strataAt: Function, seed: number}}
 */
export function chasmTerrain(seed) {
  const n = makeNoise(seed, "chasm").n2, rough = makeNoise(seed, "chasm_rough").n2, band = makeNoise(seed, "chasm_band").n2;
  const slabCache = new Map();

  /** Pure function (of the seed). The z of the chasm's north cliff at a given x. */
  const edgeZ = x => CHASM_BOX[1] + Math.round(EDGE_WANDER * n(x / EDGE_PERIOD, 7.7) + 0.5 * EDGE_WANDER * n(x / 5, 3.3));
  /** Pure function (of the seed). The height of the highest solid block at (x, z). */
  function heightAt(x, z) {
    if (x >= PLATEAU_BOX[0] && x <= PLATEAU_BOX[2] && z >= PLATEAU_BOX[1] && z < edgeZ(x)) return PLATEAU;
    if (x >= CHASM_BOX[0] && x <= CHASM_BOX[2] && z >= edgeZ(x) && z <= CHASM_BOX[3]) return LOW + (rough(x / 9, z / 9) > 0.55 ? 1 : 0);
    const e = fbm2(n, x / TERRACE_SCALE, z / TERRACE_SCALE, TERRACE_OCTAVES) + 0.012 * rough(x / 6, z / 6); // the second term roughens the faces of the cliffs
    const k = Math.max(0, Math.min(TERRACES - 1, Math.floor((e * 0.5 + 0.5) * TERRACES * 1.15 - 0.075 * TERRACES)));
    return LOW + k * TERRACE_STEP;
  }

  /** Pure function (of the seed). The strata block index (0..2) at a height in a solid column, banded every few blocks and bent by noise. */
  const strataAt = (x, y, z) => { const b = Math.floor((y + 9 * band(x / 70, z / 70)) / 5); return b % 3 === 0 ? 0 : b % 3 === 1 ? 1 : (b & 4) ? 2 : 0; };

  /**
   * Pure function (of the seed). The slabs that may touch the square [x0 - m, z0 - m, x1 + m, z1 + m], as {axis, x0, z0, x1, z1, top, fixed}.
   * The designed slab across the chasm is always there; others stand on a coarse grid, one per cell at most, never over the plateau or the chasm.
   */
  function slabsNear(x0, z0, x1, z1) {
    const out = [];
    if (x1 >= CHASM_SLAB.x0 && x0 <= CHASM_SLAB.x1 && z1 >= CHASM_SLAB.z0 && z0 <= CHASM_SLAB.z1) out.push({...CHASM_SLAB, fixed: true});
    const g = SLAB.grid, reach = SLAB.lengthMin + SLAB.lengthRange;
    for (let gj = Math.floor((z0 - reach) / g); gj <= Math.floor((z1 + reach) / g); gj++) for (let gi = Math.floor((x0 - reach) / g); gi <= Math.floor((x1 + reach) / g); gi++) {
      const key = gi * 100003 + gj, hit = slabCache.get(key) ?? slabCache.set(key, randomSlab(seed, gi, gj)).get(key);
      if (hit && hit.x1 >= x0 && hit.x0 <= x1 && hit.z1 >= z0 && hit.z0 <= z1) out.push(hit);
    }
    return out;
  }
  return {heightAt, slabsNear, strataAt, edgeZ, seed};
}

/**
 * Pure function. The random slab of a grid cell, or null. It lies along x or z, 40 thick, 200 to 360 long, and stands clear of the plateau
 * and the chasm (those have their own); its top is set by the cell, 150 to 330 up.
 *
 * @example randomSlab(1, 0, 0) // null (the cell that holds the origin is the plateau)
 */
export function randomSlab(seed, gi, gj) {
  const g = SLAB.grid, h = k => rand01(hash3(seed ^ 0x51ab, gi, gj, k));
  if (h(0) >= SLAB.share) return null;
  const len = Math.round(SLAB.lengthMin + h(1) * SLAB.lengthRange), axis = h(2) < 0.5 ? "x" : "z";
  const ax = gi * g + Math.floor(h(3) * (g - len)), az = gj * g + Math.floor(h(4) * (g - SLAB.thick));
  const slab = axis === "x" ? {axis, x0: ax, x1: ax + len - 1, z0: az, z1: az + SLAB.thick - 1} : {axis, x0: ax, x1: ax + SLAB.thick - 1, z0: az, z1: az + len - 1};
  const pad = 10, over = (b, s) => s.x1 >= b[0] - pad && s.x0 <= b[2] + pad && s.z1 >= b[1] - pad && s.z0 <= b[3] + pad;
  if (over(PLATEAU_BOX, slab) || over(CHASM_BOX, slab)) return null;
  return {...slab, top: LOW + 150 + Math.floor(h(5) * 5) * TERRACE_STEP, fixed: false};
}

/**
 * Pure function. Whether (x, y, z) lies in an opening of a slab: a recess SLAB.depth deep from each face, in columns SLAB.pitch apart and rows
 * SLAB.rowPitch apart (rows are on the same absolute heights in every slab, so catwalks and ledges line up with them). The designed slab's
 * DOOR_OPENING runs DOOR_OPENING.depth deep from its first face instead (it ends in a portal).
 *
 * @param {object} s - a slab
 * @returns {boolean}
 * @example openingAt({axis: "x", x0: -2, x1: 597, z0: 0, z1: 39, top: 300, fixed: false}, 0, 225, 3) // true
 * @example openingAt({axis: "x", x0: -2, x1: 597, z0: 0, z1: 39, top: 300, fixed: false}, 5, 225, 3) // false
 */
export function openingAt(s, x, y, z) {
  const u = s.axis === "x" ? x - s.x0 : z - s.z0, v = s.axis === "x" ? z - s.z0 : x - s.x0; // u along the face, v across the slab (0 at the first face)
  if (u % SLAB.pitch >= SLAB.width || y < LOW + 6 || y > s.top - 4) return false;
  const row = (y - (PLATEAU + 1)) % SLAB.rowPitch;
  if ((row < 0 ? row + SLAB.rowPitch : row) >= SLAB.high) return false;
  const isDoor = s.fixed && x >= DOOR_OPENING.x0 && x < DOOR_OPENING.x0 + SLAB.width && y >= DOOR_OPENING.y0 && y < DOOR_OPENING.y0 + SLAB.high;
  const reach = isDoor ? DOOR_OPENING.depth : SLAB.depth; // (the door's opening is the one at x = DOOR_OPENING.x0..+3, not the slab's first one)
  return v < reach || SLAB.thick - 1 - v < SLAB.depth;
}

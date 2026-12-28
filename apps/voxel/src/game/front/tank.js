/**
 * The Vanguard tank of the Tank Run (route.js "tankrun"): a flat pad at the ford where it waits, and the code that puts it there. Reuses the game's tank (vehicles/: no fuel, a cannon,
 * the C key to climb in). One tank waits at the pad; when the mission starts and none is near, a new one is put there (the player may have lost the old one far down the road).
 */
import {centreZ} from "./route.js";
import {STEEL} from "./act3.js";

/** The pad: x of its middle, half length (flat part), width each side of the road (flat part) and the blend out to the rough ground. */
export const PAD = {x: 915, halfLen: 9, halfWid: 9, blend: 8};
/** The x of every pad: the ford's (mission 4) and the Steelfields' (Act III). */
export const PAD_XS = [PAD.x, STEEL.tank];
/** The tank is put 6 blocks along the road from the pad's middle so the pad's start is in front of it, and faces east (yaw -PI/2: yaw 0 faces -z). */
const TANK_OFFSET = 6, EAST = -Math.PI / 2;
/** A tank this near the pad (blocks) counts as the waiting one. */
const WAITING_RADIUS = 60;

/**
 * Pure function. How much the pad flattens the ground at a cell: 1 on the pad, 0 outside its blend, smooth between.
 * @param {number} x @param {number} off - distance from the road's middle
 * @returns {number} 0..1
 * @example padWeight(915, 0) // 1
 * @example padWeight(915 + 9 + 8, 0) // 0
 * @example padWeight(915, 40) // 0
 */
export function padWeight(x, off) {
  const across = Math.max(0, off - PAD.halfWid) / PAD.blend;
  let best = 0;
  for (const px of PAD_XS) { // a plain loop: this runs for every cell of every column
    const k = Math.max(Math.max(0, Math.abs(x - px) - PAD.halfLen) / PAD.blend, across);
    if (k < 1) best = Math.max(best, 1 - k * k * (3 - 2 * k));
  }
  return best;
}

/**
 * Command. Puts the waiting tank on a pad unless one is already near. Mutates the world's assemblies.
 * @param {object} g - the game @param {{gen: object, origin: number[]}} site - the Front's generator and where its local (0, 0) lies in the world ([x, z]) @param {number} [padX] - the pad's x (default: the ford's)
 * @returns {boolean} whether a tank was added
 */
export function ensureTank(g, site, padX = PAD.x) {
  const {gen, origin} = site, at = padX + TANK_OFFSET, z = Math.round(centreZ(at)), wx = at + origin[0], wz = z + origin[1];
  if (g.military.vehicles.all.some(a => a.kind === "tank" && Math.hypot(a.pos[0] - wx, a.pos[2] - wz) < WAITING_RADIUS)) return false;
  g.military.vehicles.spawn("tank", [wx + 0.5, gen.groundAt(at, z) + 1, wz + 0.5], EAST, "forest");
  return true;
}

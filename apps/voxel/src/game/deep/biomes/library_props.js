/**
 * What stands in the air of the Sunken Library (library_layout.js has the walls, floors, shelves and stairs): the railings along every open edge, the lanterns hung under the floors,
 * the chandelier in the dome, the reading desks in the naves, the circulation desk and the vault in the pit. Everything is a pure function of the position, so no slab of the
 * generator has to know about another (decorate.js slab independence). Block keys only (strings): the biome maps them to ids.
 */
import {M, G0, STOREY, FLOORS, RR, RW, ARM, DIRS, modelCell, floorY, angleOf, swingStairs, PIT} from "./library_layout.js";

/** Keys of the blocks that count as a floor under a railing. */
const WALKED = new Set([M.FLOOR, M.RAMP, M.RAMP_SLAB]);
/** The four horizontal neighbours as [dx, dz]. */
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** A railing leaves a gap this many degrees to either side of a hinge or a dock of a swinging flight (the flight is 4 blocks wide: 11.5 degrees at the inner edge). */
export const DOCK_GAP = 9;
/** Hanging lanterns: one under the floor at every LANTERN_STEP blocks (a lattice of the position), offset so none lands on a shelf row. */
export const LANTERN_STEP = 8, LANTERN_OFFSET = 3;
/** Reading desks stand in the gap of a shelf row, one in DESK_EVERY blocks along a nave, with a stool beside; on floors from DESK_FROM (the lowest floor is under water). */
export const DESK_EVERY = 18, DESK_AT = 4, DESK_FROM = 1;
/** The chandelier: a chain from the middle of the dome down to CHANDELIER_LOW over the lens middle, and four shorter ones round it at CHANDELIER_RING blocks. */
export const CHANDELIER_LOW = 23, CHANDELIER_RING = 3, CHANDELIER_RING_LOW = 25;
/** The circulation desk stands on floor DESK_FLOOR in the gallery ring: three desks in a row at these offsets from the heart, a rug before them, and the librarian behind them. */
export const CIRCULATION = {floor: 1, desks: [[-16, -17], [-15, -17], [-14, -17]], rugs: [[-16, -16], [-15, -16], [-14, -16]], librarian: [-15, -18], guards: [[-18, -16], [-12, -20]]};
/** The reading room vaults: one chest at the end of each nave on floor VAULT_FLOOR, in the gallery lane, this many blocks from the end wall. */
export const VAULT_FLOOR = 2, VAULT_BACK = 3, VAULT_LANE = 5;

/**
 * Pure function. The smallest difference between two angles in degrees. @example angleGap(350, 10) // 20 @example angleGap(90, 100) // 10
 */
export const angleGap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

/**
 * Pure function. The angles (degrees) where a swinging flight is hinged on floor `floor` or docks on it: the places a railing must leave open.
 *
 * @param {number} floor
 * @returns {number[]}
 * @example dockAngles(1).length // 3: floor 1 has the hinge of flight 1 and the two docks of flight 0
 */
export function dockAngles(floor) {
  const out = [];
  for (const s of swingStairs()) {
    if (s.m === floor) out.push(s.pivot);
    if (s.m + 1 === floor) out.push((s.pivot - s.dock + 360) % 360, (s.pivot + s.dock) % 360);
  }
  return out;
}
/** The open angles of every floor (dockAngles), made once. */
const DOCKS = Array.from({length: FLOORS}, (_, floor) => dockAngles(floor));

/**
 * Pure function of the position. Whether a railing stands at a cell: an air cell right over a floor, a flight or a gallery, with a drop beside it (a neighbouring cell at the same
 * height whose floor is missing). Not on the lowest floor (a pit's edge is the swimmer's), and not where a swinging flight docks.
 *
 * @param {number} dx @param {number} ry @param {number} dz
 * @returns {boolean}
 * @example hasRailing(RW, floorY(1), 0) // true (the inner edge of floor 1's gallery ring, where no flight docks)
 * @example hasRailing(0, floorY(1), 0) // false (the middle of the well)
 */
export function hasRailing(dx, ry, dz) {
  if (ry < floorY(1) || modelCell(dx, ry, dz) !== M.AIR || !WALKED.has(modelCell(dx, ry - 1, dz))) return false;
  if (!AROUND.some(([a, b]) => modelCell(dx + a, ry - 1, dz + b) === M.AIR && modelCell(dx + a, ry, dz + b) === M.AIR)) return false;
  const theta = angleOf(dx, dz), d = Math.hypot(dx, dz);
  if (d >= RW - 1 && d < RR) for (let m = 0; m < FLOORS; m++) if (ry === floorY(m) && DOCKS[m].some(a => angleGap(theta, a) < DOCK_GAP)) return false;
  return true;
}

/**
 * Pure function of the position. The key of the block that stands in the air cell, or null. `ceil` is whether the cell under a roof or a floor (solid above it).
 *
 * @param {number} dx @param {number} ry @param {number} dz @param {boolean} ceil
 * @returns {string|null}
 * @example propAt(0, CHANDELIER_LOW + 3, 0, false) // "chain"
 * @example propAt(0, CHANDELIER_LOW, 0, false) // "hang_lantern"
 * @example propAt(CIRCULATION.desks[0][0], floorY(1), CIRCULATION.desks[0][1], false) // "desk_oak"
 */
export function propAt(dx, ry, dz, ceil) {
  if (modelCell(dx, ry, dz) !== M.AIR) return null;
  if (!dx && !dz && ry >= CHANDELIER_LOW) return ry === CHANDELIER_LOW ? "hang_lantern" : "chain";
  if (ry >= CHANDELIER_RING_LOW && ((Math.abs(dx) === CHANDELIER_RING && !dz) || (!dx && Math.abs(dz) === CHANDELIER_RING))) return ry === CHANDELIER_RING_LOW ? "hang_lantern" : "chain";
  if (ry === floorY(CIRCULATION.floor)) {
    if (CIRCULATION.desks.some(([x, z]) => x === dx && z === dz)) return "desk_oak";
    if (CIRCULATION.rugs.some(([x, z]) => x === dx && z === dz)) return "rug_red";
  }
  if (ry === floorY(VAULT_FLOOR) && vaultCells().some(([x, z]) => x === dx && z === dz)) return "hoard_chest";
  if (ry === G0 - PIT.floorDepth && !dx && !dz) return "hoard_chest";
  if (ceil && (dx + LANTERN_OFFSET) % LANTERN_STEP === 0 && (dz + LANTERN_OFFSET) % LANTERN_STEP === 0) return "hang_lantern";
  const desk = deskKey(dx, ry, dz);
  if (desk) return desk;
  return hasRailing(dx, ry, dz) ? "fence" : null;
}

/** Pure function. The cells of the four reading room vaults ([dx, dz]); each lies in the gallery lane of a nave, VAULT_BACK blocks from its end. @example vaultCells().length // 4 */
export const vaultCells = () => DIRS.map(([ex, ez]) => { const t = ARM.len - VAULT_BACK; return [ex * t - ez * VAULT_LANE, ez * t + ex * VAULT_LANE]; });

/**
 * Pure function of the position. The reading desk and its stool in a gap of the shelf row of a nave gallery, or null: a desk at the row's lane, a stool one lane nearer the aisle.
 *
 * @param {number} dx @param {number} ry @param {number} dz
 * @returns {string|null}
 * @example deskKey(34, floorY(2), 7) // "desk_oak"
 * @example deskKey(34, floorY(2), 6) // "stool_oak"
 * @example deskKey(34, floorY(0), 7) // null (the lowest floor is under water)
 */
export function deskKey(dx, ry, dz) {
  const k = Math.floor((ry - G0) / STOREY);
  if (k < DESK_FROM || ry !== floorY(k)) return null;
  for (const [ex, ez] of DIRS) {
    const t = dx * ex + dz * ez, u = -dx * ez + dz * ex;
    if (t <= RR || t >= ARM.len - 2 || (t - DESK_AT) % DESK_EVERY !== 0) continue;
    if (Math.abs(u) === ARM.nave + 4) return "desk_oak";
    if (Math.abs(u) === ARM.nave + 3) return "stool_oak";
  }
  return null;
}

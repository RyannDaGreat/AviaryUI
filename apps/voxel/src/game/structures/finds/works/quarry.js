/**
 * The quarry: a round terraced pit cut into the ground with a stair ramp down its south side, a derrick with a hanging crate over the edge, piles of
 * cut stone, a plank shed with a forge and workers. A working face of ore in the pit wall, a gnome miner there, and a haul line of real rails (owner msg 282):
 * from the face across the pit floor, up the ramp as an incline (the rails take the ramp's middle; the stairs stay on both sides) and along the rim to an ore bin
 * beside a station. A cart rides it between face and bin (rails/haul.js, finds/propkinds.js `cart`).
 */
import {ID} from "../../../blocks.js";
import {stairId} from "../../kit.js";
import {pieceKeys, dirTo} from "../../../rails/route.js";
import {railCells, haulProp, oreFace, oreBin, oreWall} from "../../../rails/haul.js";
import {planFixed, roll} from "../vaults/shared.js";

/** Terrace edges: a cell at radius r is cut DEPTHS[i] deep when r is inside RINGS[i] (outermost ring first); the pit's outer radius is RINGS[0]. */
const RINGS = [11, 8.5, 6, 3.5], DEPTHS = [3, 6, 9, 12];
/** The ramp: half width and its first and last v (it climbs from the pit floor to the rim at the south). */
const RAMP_HALF = 1, RAMP_FROM = 1, RAMP_TO = 12;
/** The derrick: mast position, height; the boom reaches this far toward the pit; the rope hangs this long. */
const DERRICK = {u: 10, v: -5, height: 9, boom: 4, rope: 4};
/** The shed: centre (u, v) and half size. */
const SHED = {u: -14, v: 1, half: 2};
const REACH = 26, LEVEL = [-15, -15, 15, 25];
/**
 * The haul line in local (u, v) with its height as an offset from the ground level L: the face (v = -3, in the pit wall), across the pit floor to the foot of the ramp, up the ramp's
 * middle column one block per cell, onto the rim, then along the rim to the bin station: south to v = BIN_V, then west to u = BIN_U.
 */
const FACE_V = -3, BIN_V = 22, BIN_U = -12, FLOOR_RISE = -DEPTHS[3] + 1;

/**
 * Pure function. How deep the quarry is cut at (u, v): 0 outside the pit, more toward the middle in terraces.
 *
 * @example quarryDepth(0, 0) // 12
 * @example quarryDepth(7, 0) // 6
 * @example quarryDepth(10, 0) // 3
 * @example quarryDepth(12, 0) // 0
 */
export function quarryDepth(u, v) {
  const r = Math.hypot(u, v);
  for (let i = RINGS.length - 1; i >= 0; i--) if (r < RINGS[i]) return DEPTHS[i];
  return 0;
}

/** Command. The pit: cut every cell to its depth, leave a rubble lip at the rim. */
function drawPit(f, L) {
  const R = Math.ceil(RINGS[0]);
  for (let u = -R; u <= R; u++) for (let v = -R; v <= R; v++) {
    const d = quarryDepth(u, v);
    if (!d) continue;
    f.fill(u, L - d + 1, v, u, L + 1, v, 0, () => true);
    f.set(u, L - d, v, ID.stone);
  }
  for (let v = RAMP_FROM; v <= RAMP_TO; v++) {
    const y = L - (RAMP_TO - v);
    f.fill(-RAMP_HALF, y + 1, v, RAMP_HALF, y + 4, v, 0);
    f.fill(-RAMP_HALF, y - 1, v, RAMP_HALF, y - 1, v, ID.stone_brick);
    f.fill(-RAMP_HALF, y, v, RAMP_HALF, y, v, stairId("stone_brick", f.face(2)));
  }
  for (const side of [-1, 1]) f.fill(side * (RAMP_HALF + 1), L + 1, RAMP_FROM + 4, side * (RAMP_HALF + 1), L + 1, RAMP_TO, ID.fence);
}

/**
 * Pure function. The cells [u, rise, v] of the haul line: `rise` is the rail block's y above the ground level L.
 *
 * @example haulLine()[0] // [0, -11, -3] (the face, on the pit floor)
 * @example haulLine().find(c => c[2] === 12) // [0, 0, 12] (the top of the ramp)
 * @example haulLine().at(-1) // [-12, 1, 22] (the bin station on the rim)
 */
export function haulLine() {
  const rise = v => v < RAMP_FROM ? FLOOR_RISE : Math.min(v - RAMP_TO, 1), cells = [];
  for (let v = FACE_V; v <= BIN_V; v++) cells.push([0, rise(v), v]);
  for (let u = -1; u >= BIN_U; u--) cells.push([u, rise(BIN_V), BIN_V]);
  return cells;
}

/** Command. The derrick with its boom over the edge and a crate on a rope, cut stone piles, the shed and the carts. */
function drawWorks(f, L, seed) {
  const {u, v, height, boom, rope} = DERRICK, top = L + height;
  for (const du of [-1, 1]) f.fill(u + du, L + 1, v, u + du, top, v, ID.oak_log);
  f.fill(u, top, v, u - boom, top, v, ID.oak_log);
  f.fill(u - boom, top - 1, v, u - boom, top - rope, v, ID.rope); f.set(u - boom, top - rope - 1, v, ID.crate);
  for (const [pu, pv] of [[-9, -10], [-5, -12], [4, -12]]) {
    const n = 2 + Math.floor(roll(seed, pu, pv, L, 1) * 2);
    for (let a = 0; a < n; a++) for (let b = 0; b < 2; b++) for (let y = 0; y < 1 + (a + b) % 2; y++) f.set(pu + a, L + 1 + y, pv + b, roll(seed, pu + a, pv + b, L + y, 2) < 0.5 ? ID.stone_brick : ID.polished);
  }
  const s = SHED.half;
  f.fill(SHED.u - s, L, SHED.v - s, SHED.u + s, L, SHED.v + s, ID.oak_planks);
  f.fill(SHED.u - s, L + 1, SHED.v - s, SHED.u + s, L + 3, SHED.v + s, ID.oak_planks); f.fill(SHED.u - s + 1, L + 1, SHED.v - s + 1, SHED.u + s - 1, L + 3, SHED.v + s - 1, 0);
  f.fill(SHED.u + s, L + 1, SHED.v, SHED.u + s, L + 2, SHED.v, 0);
  f.fill(SHED.u - s - 1, L + 4, SHED.v - s - 1, SHED.u + s + 1, L + 4, SHED.v + s + 1, ID.thatch);
  f.set(SHED.u, L + 1, SHED.v - 1, ID.forge); f.set(SHED.u - 1, L + 1, SHED.v + 1, ID.workbench); f.set(SHED.u + 1, L + 1, SHED.v + 1, ID.crate); f.set(SHED.u, L + 3, SHED.v, ID.lantern);
  f.spawn("gnome", SHED.u + s + 1, L + 1, SHED.v); f.spawn("gnome", 0, L - DEPTHS[3] + 1, 0); f.spawn("gnome", 7, L - DEPTHS[1] + 1, -2);
}

/** Command. The haul line: rails from the face to the bin station (over the ramp's middle stairs), the vein at the face, the ore bin, the miner's cart. */
function drawHaul(f, b, L, seed) {
  const line = haulLine(), path = line.map(([u, , v]) => [f.wx(u, v), f.wz(u, v)]), heights = line.map(([, rise]) => L + rise), keys = pieceKeys(path, heights, {special: new Map([[line.length - 1, "station"]])});
  line.forEach(([u, , v], i) => f.set(u, heights[i], v, ID[keys[i]]));
  const route = {path, heights};
  oreFace(b, path[0], dirTo(path[1], path[0]), heights[0], seed);
  oreWall(b, path.slice(0, 9).reverse(), heights[0], seed);
  oreBin(b, route);
  b.prop("cart", path[0][0] + 0.5, heights[0], path[0][1] + 0.5, haulProp(railCells(route)));
}

/** Command. The quarry's drawing in a frame `f` at ground level L. */
function drawQuarry(f, b, {L, seed}) {
  drawPit(f, L);
  drawWorks(f, L, seed);
  drawHaul(f, b, L, seed);
}

/** The quarry type. */
export const QUARRY = {
  key: "quarry", name: "Stone Quarry", weight: 2, reach: REACH, poi: "works",
  plan: (gen, spec) => planFixed(spec, REACH, LEVEL, drawQuarry),
};

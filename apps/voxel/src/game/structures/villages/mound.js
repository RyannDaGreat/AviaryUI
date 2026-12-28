/**
 * Turf homes: a half-ellipsoid mound of earth with a grass roof, a wooden front face (door, round-ish windows) at the cut side, a hollow room
 * inside and a little chimney pipe on top. The mound is built on the land as it is: where the hill is higher than the mound it is simply
 * dug into, where the ground falls away the mound's earth runs down to meet it. Drawn through a frame with the builder attached (homes.homeFrame).
 */
import {ID} from "../../blocks.js";
import {B} from "./homes.js";

/** Height of the earth over the floor at the middle of the facade, by mound half width: wider mounds rise higher. */
const HEIGHT_PER_HW = 0.9, HEIGHT_MIN = 3;
/** Smallest room height kept when carving: a shell thinner than this is left solid. */
const ROOM_MIN_ROWS = 2;
/** Cells above the mound top that are cleared of trees. */
const CLEAR_ABOVE_MOUND = 12;

/**
 * Pure function. The height of the mound's earth over the floor at local (u, v), or -1 outside the mound. The mound is the half of an ellipsoid
 * with its cut face at v = 0.
 *
 * @param {number} hw - half width
 * @param {number} d - depth
 * @param {number} H - height at the middle of the facade
 * @param {number} u @param {number} v - local cell (v >= 0)
 * @returns {number} rows of earth above the floor (0 means the edge)
 *
 * @example moundHeight(3, 5, 4, 0, 0) // 4
 * @example moundHeight(3, 5, 4, 3, 0) // 2
 * @example moundHeight(3, 5, 4, 5, 3) // -1
 */
export function moundHeight(hw, d, H, u, v) {
  const q = (u / (hw + 0.5)) ** 2 + (v / (d - 0.5)) ** 2;
  return q > 1 ? -1 : Math.round(H * Math.sqrt(1 - q));
}

/** Pure function. The mound height of a half width: {@link HEIGHT_PER_HW} rows per cell of half width, at least {@link HEIGHT_MIN}. @example moundRise(4) // 4 */
export const moundRise = hw => Math.max(HEIGHT_MIN, Math.round(hw * HEIGHT_PER_HW));

/**
 * Command. Draws a turf home.
 *
 * @param {object} f - frame made by homeFrame (door wall cell at local (0, 0), the body toward +v)
 * @param {object} s - spec: L floor y, hw, d, door (kind key), seed, chimney bool, flowers bool, wall (facade block key), beam (key)
 */
export function drawMound(f, s) {
  const {L, hw, d} = s, H = moundRise(hw), b = f.b, wall = B(s.wall), beam = B(s.beam);
  for (let v = 0; v < d; v++) for (let u = -hw; u <= hw; u++) {
    const rows = moundHeight(hw, d, H, u, v);
    if (rows < 0) continue;
    const x = f.wx(u, v), z = f.wz(u, v);
    if (!b.inside(x, z)) continue;
    const g = b.groundAt(x, z), top = Math.max(g, L + rows), grass = b.get(x, g, z);
    if (top > g) { b.fill(x, g + 1, z, x, top - 1, z, ID.dirt); b.set(x, top, z, grass); }
    b.fill(x, top + 1, z, x, top + CLEAR_ABOVE_MOUND, z, 0, id => id !== 0);
    if (v === 0) f.fill(u, L + 1, 0, u, Math.max(L + 1, L + rows), 0, wall); // the cut face
  }
  carveRoom(f, s, H);
  facade(f, s, wall, beam);
  if (s.chimney) { const u = hw - 1, v = d - 3, rows = moundHeight(hw, d, H, u, v), y = L + rows; f.fill(u, y + 1, v, u, y + 2, v, B("rubble_brick")); f.set(u, y + 3, v, B("stone_wall")); }
  if (s.flowers) for (const u of [-hw + 1, hw - 1]) f.set(u, L + 1, -1, [ID.flower_sunpoppy, ID.flower_bluebell, ID.flower_pinkwhorl][(u + hw + 3) % 3]);
}

/** Command. The room: a rounded hollow inside the mound with a plank floor and a few things in it. */
function carveRoom(f, s, H) {
  const {L, hw, d} = s;
  for (let v = 1; v <= d - 2; v++) for (let u = -hw + 1; u <= hw - 1; u++) {
    const q = (u / (hw - 0.5)) ** 2 + (v / (d - 1.5)) ** 2;
    if (q > 1) continue;
    const rows = Math.round((H - 1) * Math.sqrt(1 - q));
    f.set(u, L, v, ID.oak_planks);
    if (rows >= ROOM_MIN_ROWS) f.fill(u, L + 1, v, u, L + rows, v, 0);
  }
  const back = d - 3;
  f.set(0, L + 1, 1, 0); f.set(0, L + 2, 1, 0);
  f.set(-hw + 2, L + 1, back, ID.crate);
  if (hw >= 3) { f.set(hw - 2, L + 1, back, ID.barrel); f.set(0, L + 1, Math.floor(d / 2), ID.table_round_oak); f.set(-1, L + 1, Math.floor(d / 2), ID.stool_oak); f.set(1, L + 1, Math.floor(d / 2) + 1, ID.stool_oak); }
  f.set(0, L + 3, Math.floor(d / 2), ID.lantern_hanging);
}

/** Command. The wooden front: a door in a timber frame, and windows either side on wide mounds. */
function facade(f, s, wall, beam) {
  const {L, hw} = s;
  f.fill(-1, L + 1, 0, -1, L + 3, 0, beam); f.fill(1, L + 1, 0, 1, L + 3, 0, beam); f.fill(-1, L + 3, 0, 1, L + 3, 0, beam);
  f.set(0, L + 1, 0, 0); f.set(0, L + 2, 0, 0);
  f.mb(s.door, 0, L + 1, 0, 0);
  if (hw >= 3) { const pane = B("glass"); for (const u of [-hw + 1, hw - 1]) { f.set(u, L + 2, 0, pane); } }
}

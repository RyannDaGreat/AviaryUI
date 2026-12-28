/**
 * Small buildings and furniture shared by the landmark builders, drawn through a kit frame (structures/kit.js `makeFrame`):
 * local u runs across the front, v runs from the front (v = 0) to the back, y is world height. Every function is a Command.
 */
import {ID} from "../blocks.js";
import {stairId, slabId, torchId, ladderId, footing, makeFrame} from "../structures/kit.js";
import {drawGableRoof} from "../structures/townparts.js";
import {FACE_STEP} from "./common.js";

/**
 * Pure function. The frame rotation whose back (+v) points along a world facing vector: the front then faces the opposite way.
 *
 * @param {number} dx @param {number} dz - world unit step (one of them 0)
 * @returns {number} rot 0..3
 *
 * @example rotForBack(0, -1) // 2 (the back is north, the front faces south)
 * @example rotForBack(1, 0) // 3
 */
export function rotForBack(dx, dz) {
  const i = FACE_STEP.findIndex(([sx, sz]) => sx === -Math.sign(dx) && sz === -Math.sign(dz));
  if (i < 0) throw new Error(`rotForBack: (${dx}, ${dz}) is not a unit axis step`);
  return i;
}

/** Command. Clears a box of the frame to air except air itself (trees, plants, rock) and lays a floor of `floor`, with a footing below. */
export function pad(b, f, u0, v0, u1, v1, y, floor, clear = 8) {
  f.fill(u0, y + 1, v0, u1, y + clear, v1, 0, id => id !== 0);
  for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) {
    f.set(u, y, v, floor);
    footing(b, f.wx(u, v), y, f.wz(u, v), ID.stone);
  }
}

/**
 * Command. A small cabin: planks floor, log corners, wall blocks, a door on the front, windows, a gable roof, a bed, a lantern and a crate.
 *
 * @param {object} f - frame (front at v = 0)
 * @param {number} L - floor y
 * @param {{hw: number, d: number, wall?: string, roof?: string, beam?: string, floor?: string, wallH?: number, interior?: boolean}} o
 */
export function drawCabin(f, L, o) {
  const {hw, d} = o, wallH = o.wallH ?? 3, wall = ID[o.wall ?? "oak_planks"], beam = ID[o.beam ?? "oak_log"], top = L + wallH + 1;
  f.fill(-hw, L, 0, hw, L, d - 1, ID[o.floor ?? "oak_planks"]);
  f.fill(-hw, L + 1, 0, hw, top, d - 1, 0);
  for (const [u0, v0, u1, v1] of [[-hw, 0, hw, 0], [-hw, d - 1, hw, d - 1], [-hw, 0, -hw, d - 1], [hw, 0, hw, d - 1]]) f.fill(u0, L + 1, v0, u1, L + wallH, v1, wall);
  for (const [u, v] of [[-hw, 0], [hw, 0], [-hw, d - 1], [hw, d - 1]]) f.fill(u, L + 1, v, u, L + wallH, v, beam);
  f.mb(o.door ?? "door_oak", 0, L + 1, 0, 0);
  for (const u of [-Math.max(1, hw - 1), Math.max(1, hw - 1)]) if (u !== 0) f.set(u, L + 2, 0, ID.glass);
  for (const v of [Math.floor(d / 2)]) { f.set(-hw, L + 2, v, ID.glass); f.set(hw, L + 2, v, ID.glass); }
  drawGableRoof(f, {y0: L + wallH + 1, hw, d, family: o.roof ?? "shingle_red", wall: o.wall ?? "oak_planks"});
  if (o.interior !== false) {
    f.set(hw - 1, L + 1, d - 2, ID.cot); f.set(-hw + 1, L + 1, d - 2, ID.crate);
    f.set(0, L + wallH, Math.floor(d / 2), ID.lantern);
  }
  f.set(-1, L + 3, 1, torchId(f.face(2)));
}

/** Command. A wedge tent of coloured fluff: `len` long along v, `half` wide each side, with a dark door end. */
export function drawTent(f, L, colour, len = 4, half = 2) {
  for (let v = 0; v < len; v++) for (let k = -half; k <= half; k++) {
    const hgt = half - Math.abs(k) + 1;
    for (let y = 1; y <= hgt; y++) {
      const edge = y === hgt || Math.abs(k) === half;
      const end = v === 0 || v === len - 1;
      if (edge || end) f.set(k, L + y, v, ID[`fluff_${colour}`]);
      else f.set(k, L + y, v, 0);
    }
  }
  f.set(0, L + 1, 0, 0); f.set(0, L + 2, 0, 0);
}

/** Command. A lamp post: a fence post with a lantern on top. */
export function drawPost(f, u, L, v, height = 4) {
  f.fill(u, L + 1, v, u, L + height - 1, v, ID.fence);
  f.set(u, L + height, v, ID.lantern);
}

/** Command. A bench: two stairs side by side facing `face` (a local facing 0..3). */
export function drawBench(f, u, L, v, face = 2, family = "oak_planks") {
  f.set(u, L + 1, v, stairId(family, f.face(face))); f.set(u + 1, L + 1, v, stairId(family, f.face(face)));
}

/** Command. A fenced pen (corral): a ring of fence with a gate gap at the front, a trough and hay. */
export function drawCorral(f, L, hw, d, spawnKind = null) {
  for (let u = -hw; u <= hw; u++) for (const v of [0, d - 1]) if (!(v === 0 && Math.abs(u) <= 1)) f.set(u, L + 1, v, ID.fence);
  for (let v = 0; v < d; v++) for (const u of [-hw, hw]) f.set(u, L + 1, v, ID.fence);
  f.set(hw - 1, L + 1, d - 2, ID.hay_bale); f.set(-hw + 1, L + 1, d - 2, ID.barrel);
  if (spawnKind) { f.spawn(spawnKind, 0, L + 1, Math.floor(d / 2)); f.spawn(spawnKind, 1, L + 1, Math.floor(d / 2) + 1); }
}

/** Command. A rope railing run along a frame row from u0 to u1 at (v): posts every 3, rope rail between. */
export function drawRail(f, u0, u1, L, v) {
  for (let u = u0; u <= u1; u++) f.set(u, L + 1, v, (u - u0) % 3 === 0 ? ID.fence : ID.rope_rail);
}

export {makeFrame, slabId, stairId, ladderId, torchId};

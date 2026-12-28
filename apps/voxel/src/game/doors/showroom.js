/**
 * The Door Hall: a paved pad with one bay for every door kind (a stone wall with the door in it, trapdoors in the floor) and, behind the bays, every
 * wall and floor material of materials.js as a floor patch with a wall column. It is the demo of the whole door system (demos.js "doors") and the
 * place to see a kind next to its neighbours. A forced structure: `{kind: "doors", x, z}` (structures/kinds.js).
 *
 * Layout (local frame, front toward +v, the visitor stands south and looks north): door rows from v = -ROWS_Z0 southward, bays BAY_W wide, rows ROW_PITCH
 * apart; materials in rows behind (more +v).
 */
import {ID} from "../blocks.js";
import {KINDS} from "../multiblock/define.js";
import {MATERIALS} from "./materials.js";
import {makeFrame, levelTerrain, discTarget} from "../structures/kit.js";

/** Bays per row, bay width and row pitch in blocks (a bay is wide enough for the 4-wide automatic door and its wall). */
const BAYS_PER_ROW = 7, BAY_W = 7, ROW_PITCH = 9;
/** Height of a bay wall: one above the tallest kind (the portcullis, 4). */
const BAY_WALL = 5;
/** Local v of the first row's wall; rows follow toward +v. A row keeps 4 free blocks in front for walking. */
const FIRST_ROW_V = -22;
/** Materials per row, patch size (floor patch and wall column are this wide) and the pitch between patches. */
const MAT_PER_ROW = 10, MAT_SIZE = 3, MAT_PITCH = 5, MAT_WALL = 4;
/** Pad radius and blend around the hall, and sky clearing above it. */
const PAD_RADIUS = 52, PAD_BLEND = 10, CLEAR_ABOVE = 30;
/** Items of each kind a visitor gets. */
const KIT_COUNT = 4;
/** Trapdoor pit depth under a floor trapdoor. */
const PIT = 3;

/** Query. Every door kind as a kit for `give` (demos.js): [[key, KIT_COUNT], ...]. @example DOOR_KIT[0] // ["door_oak", 4] */
export const DOOR_KIT = [...KINDS.keys()].map(key => [key, KIT_COUNT]);

/** Pure function. Centre u of bay `i` of a row of BAYS_PER_ROW. @example bayU(3) // 0 */
const bayU = i => (i - (BAYS_PER_ROW - 1) / 2) * BAY_W;

/** Command. One bay: a wall across the bay with the kind in it, or a trapdoor in a pit in the floor. */
function drawBay(f, L, key, u0, v0) {
  const [w, , d] = KINDS.get(key).size, reach = Math.floor(BAY_W / 2);
  if (key.startsWith("trapdoor")) {
    f.fill(u0 - 1, L, v0 - 1, u0 + 1, L, v0 + 1, ID.stone_brick);
    f.fill(u0, L - PIT + 1, v0, u0, L - 1, v0, 0); f.set(u0, L - PIT, v0, ID.stone_brick);
    f.mb(key, u0, L, v0, 2);
    return;
  }
  f.fill(u0 - reach, L + 1, v0, u0 + reach, L + BAY_WALL, v0, ID.stone_brick);
  f.mb(key, u0 - Math.floor(w / 2), L + 1, v0 - Math.floor(d / 2), 2, {corner: true});
  f.set(u0 - reach, L + 1, v0 + 1, ID.lantern);
}

/** Command. One material: a floor patch with a wall column standing on its far edge. */
function drawMaterial(f, L, material, u0, v0) {
  const id = ID[material.key], half = (MAT_SIZE - 1) / 2;
  f.fill(u0 - half, L, v0 - half, u0 + half, L, v0 + half, id);
  f.fill(u0 - half, L + 1, v0 + half, u0 + half, L + MAT_WALL, v0 + half, id);
}

/**
 * Command. Draws the whole hall into the builder's column.
 *
 * @param {object} b - column builder
 * @param {{x: number, z: number, L: number}} s - middle of the hall and ground level
 */
function drawHall(b, s) {
  const {x, z, L} = s, f = makeFrame(b, x, z, 0);
  levelTerrain(b, discTarget(x, z, L, PAD_RADIUS, PAD_BLEND), CLEAR_ABOVE);
  const keys = [...KINDS.keys()], rows = Math.ceil(keys.length / BAYS_PER_ROW), matRows = Math.ceil(MATERIALS.length / MAT_PER_ROW);
  const lastV = FIRST_ROW_V + rows * ROW_PITCH, matV0 = lastV + 2, extent = (BAYS_PER_ROW * BAY_W) / 2 + 2;
  f.fill(-extent, L, FIRST_ROW_V - 4, extent, L, matV0 + matRows * MAT_PITCH, ID.pavers);
  keys.forEach((key, i) => drawBay(f, L, key, bayU(i % BAYS_PER_ROW), FIRST_ROW_V + Math.floor(i / BAYS_PER_ROW) * ROW_PITCH));
  MATERIALS.forEach((m, i) => drawMaterial(f, L, m, (((i % MAT_PER_ROW) - (MAT_PER_ROW - 1) / 2) * MAT_PITCH), matV0 + Math.floor(i / MAT_PER_ROW) * MAT_PITCH));
}

/**
 * Query. Plan of the Door Hall for a forced request.
 *
 * @param {object} gen - terrain generator (unused; the hall is flat)
 * @param {{x: number, z: number, L: number}} spec - middle and ground level
 * @returns {{rect: number[], parts: object[], kind: string, centre: number[], radius: number}}
 */
export function planDoorHall(gen, spec) {
  const {x, z} = spec, full = PAD_RADIUS + PAD_BLEND, rect = [x - full, z - full, x + full, z + full];
  return {rect, parts: [{rect, draw: b => drawHall(b, spec)}], kind: "doors", centre: [x, z], radius: full};
}

/**
 * Tokyo: the small shrine hidden between two towers. A seven-block alley runs through the shrine block (layout.js SHRINE_BLOCK) from one lane to the other between two tall towers: a
 * vermilion gate at the north mouth, a gravel and flagstone path with two stone lanterns, a ginkgo, a stone planter, and a small timber hall at the south end with a stepped tile
 * roof, an offering box and a lantern. Nothing is labelled. Commands draw into a frame (kit.js makeFrame) at the plateau level L; the vermilion, timber and lantern blocks are
 * the Kyoto palette's (kyoto/palette.js), so a shrine here and a shrine there are the same stuff.
 */
import {BLOCK_SPANS, SHRINE_BLOCK} from "./layout.js";
import {T, K} from "./palette.js";
import {drawGinkgo} from "./streets.js";

/** The alley: u from the west tower's wall to the east tower's, and v from the north mouth to the south mouth (the block's span). */
const [BU0, BU1] = BLOCK_SPANS[SHRINE_BLOCK[0]], [BV0, BV1] = BLOCK_SPANS[SHRINE_BLOCK[1]];
/** The towers beside the alley are this many blocks wide (buildings.js lotsOf), so the alley is the middle of the block's width. */
const TOWER_W = 9;
export const ALLEY = {u0: BU0 + TOWER_W, u1: BU1 - TOWER_W, v0: BV0, v1: BV1};
/** The middle line of the alley and the hall's place: the hall is HALL_D deep at the south end, one block shorter than the alley is wide on each side. */
export const MID_U = (ALLEY.u0 + ALLEY.u1) >> 1, HALL_D = 6, HALL_V0 = ALLEY.v1 - HALL_D - 1;
/** The gate: blocks from the mouth, post height, and the width between the posts. */
const GATE_IN = 2, GATE_H = 5, GATE_HALF = 2;

/** Command. A stone lantern: two blocks of stone pillar and a warm paper lantern on top. @param {object} f @param {number} L @param {number} u @param {number} v */
const stoneLantern = (f, L, u, v) => { f.fill(u, L + 1, v, u, L + 2, v, K.pillarStone); f.set(u, L + 3, v, K.warmLamp); };

/**
 * Command. The shrine alley: paving, gate, path, lanterns, basin, tree and hall.
 *
 * @param {object} f - frame @param {number} L - plateau level
 */
export function drawShrine(f, L) {
  const {u0, u1, v0, v1} = ALLEY, gateV = v0 + GATE_IN;
  f.fill(u0, L, v0, u1, L, v1, T.gravel);
  f.fill(MID_U - 1, L, v0, MID_U + 1, L, v1, T.flag); // the path
  // the gate: two vermilion posts, a tie beam, a black top beam that overhangs
  for (const s of [-GATE_HALF, GATE_HALF]) f.fill(MID_U + s, L + 1, gateV, MID_U + s, L + GATE_H, gateV, K.vermilion);
  f.fill(MID_U - GATE_HALF, L + GATE_H - 1, gateV, MID_U + GATE_HALF, L + GATE_H - 1, gateV, K.vermilion);
  f.fill(MID_U - GATE_HALF - 1, L + GATE_H + 1, gateV, MID_U + GATE_HALF + 1, L + GATE_H + 1, gateV, K.black);
  f.set(MID_U, L + GATE_H - 2, gateV, K.redLamp);
  // two stone lanterns along the path, a stone planter, a ginkgo in the corner
  for (const s of [-2, 2]) for (const v of [v0 + 6, v0 + 12]) stoneLantern(f, L, MID_U + s, v);
  f.fill(u1, L + 1, v0 + 8, u1, L + 1, v0 + 9, K.stone); f.set(u1, L + 2, v0 + 8, K.flowerPot);
  drawGinkgo(f, u0, L, v0 + 8, 0.4);
  // the hall: timber posts, a plank floor one step up, an open front, back wall, a stepped tile roof, an altar block with a lantern, an offering box in front
  const hu0 = u0 + 1, hu1 = u1 - 1, hv0 = HALL_V0, hv1 = v1 - 1;
  f.fill(hu0, L + 1, hv0, hu1, L + 1, hv1, K.timberLight);
  for (const [u, v] of [[hu0, hv0], [hu1, hv0], [hu0, hv1], [hu1, hv1]]) f.fill(u, L + 2, v, u, L + 4, v, K.timberRed);
  f.fill(hu0, L + 2, hv1, hu1, L + 4, hv1, K.timber); f.fill(hu0, L + 2, hv0, hu0, L + 4, hv1, K.timber); f.fill(hu1, L + 2, hv0, hu1, L + 4, hv1, K.timber);
  f.fill(hu0 + 1, L + 2, hv0 + 1, hu1 - 1, L + 4, hv1 - 1, 0);
  for (const s of [-1, 1]) f.fill(MID_U + s, L + 2, hv0, MID_U + s, L + 4, hv0, K.timberRed); // the posts of the open front
  for (let k = 0; k < 3; k++) f.fill(hu0 - 1 + k, L + 5 + k, hv0 - 1 + k, hu1 + 1 - k, L + 5 + k, hv1 + 1 - k, K.tileSlab);
  f.set(MID_U, L + 2, hv1 - 1, K.timberLight); f.set(MID_U, L + 3, hv1 - 1, K.warmLamp); // the altar and its lantern
  f.set(MID_U, L + 1, hv0 - 1, K.crate); // the offering box on the step in front
  f.spawn("gnome", MID_U - 1, L + 1, hv0 - 2, {}); f.spawn("gnome", MID_U + 1, L + 1, v0 + 7, {});
}

/**
 * Kyoto: the old town drawn at the south of the district (layout.js: v from -26 to V_FRONT). Every function is a Command that draws into a frame (kit.js makeFrame,
 * u east, v south) and takes the plateau level L (the top ground block of the town); the standing height of a person is L + 1.
 *
 * Streets: the main road (u -2..2) runs from the foot of the hill to the south edge; lane A (v -3..-1), the canal lane and the market street (v 26..28) run east to
 * west. The machiya (wooden townhouses) stand in rows on both sides of lane A and of the market street, a canal with three arched bridges runs along v 12..15, and
 * the south band holds a small castle on a stone base, a pond garden, a bamboo grove and a shrine with a water basin at the foot of the hill.
 */
import {ladderId, turnFacing} from "../structures/kit.js";
import {ID} from "../blocks.js";
import {P, stair, slab, gableRoof, roll, blockOf} from "./palette.js";
import {drawTree, drawBamboo, groveStalks} from "./trees.js";

/** Machiya: ground storey height, the first y of the upper storey above the ground, and its height. The roof starts above them. */
const STOREY = 3, UPPER = 5, UPPER_H = 2;
/** The canal: v range (inclusive), depth of the water (cells) and the bed below. */
export const CANAL_V0 = 12, CANAL_V1 = 15, WATER_DEPTH = 2;
/** Houses in a row stand from the road outward to this |u|. */
export const ROW_END_U = 62;
/** Where the machiya rows stand: the front line v, the direction the house runs from its front (+1 south, -1 north) and the depth. */
export const ROWS = [
  {name: "A", front: -4, dir: -1, depth: 8}, {name: "B", front: 0, dir: 1, depth: 8},
  {name: "C", front: 25, dir: -1, depth: 7}, {name: "D", front: 29, dir: 1, depth: 8},
];
/** Cells a roadside house can be one of: widths and how often each kind is drawn (a tea house every few). */
const WIDTHS = [5, 6, 7], TEA_EVERY = 5;

/**
 * Pure function. The houses of one side of a road: consecutive slots from `from` outward (direction `side`) until |u| passes ROW_END_U, each {u0, w, kind, seed}.
 *
 * @param {number} rowIx - index in ROWS (the seed of the row) @param {number} side - +1 east, -1 west @param {number} from - first |u| (just past the road)
 * @returns {{u0: number, w: number, kind: "house"|"tea", seed: number}[]} u0 is the west-most cell of the house
 * @example slotsOf(0, 1, 4)[0].u0 // 4
 * @example slotsOf(0, -1, 4)[0].u0 + slotsOf(0, -1, 4)[0].w - 1 // -4
 * @example slotsOf(0, 1, 4).every(s => s.u0 + s.w - 1 <= 62) // true
 */
export function slotsOf(rowIx, side, from) {
  const out = [];
  for (let at = from, i = 0; at < ROW_END_U; i++) {
    const w = WIDTHS[Math.floor(roll(rowIx, side, i) * WIDTHS.length)];
    if (at + w - 1 > ROW_END_U) break;
    const kind = i % TEA_EVERY === TEA_EVERY - 1 ? "tea" : "house";
    out.push({u0: side > 0 ? at : -at - w + 1, w, kind, seed: Math.floor(roll(rowIx, side, i, 9) * 1e6)});
    at += w;
  }
  return out;
}

/**
 * Command. One machiya: a narrow wooden townhouse with a lattice front, a deep tiled roof with eaves, two storeys (or one low one), tatami and a low table inside, and a
 * ladder up. Its front is at v = `front`; the body runs `dir` (+1 south, -1 north) for `depth` cells. A tea house (`kind: "tea"`) has an open front with a bench,
 * red lanterns and cushions.
 *
 * @param {object} f - frame @param {number} L - ground (top block) @param {{u0: number, w: number, kind: string, seed: number}} s
 * @param {{front: number, dir: number, depth: number}} row
 */
export function drawHouse(f, L, s, row) {
  const {u0, w} = s, u1 = u0 + w - 1, {front, dir, depth} = row, r = i => roll(s.seed, i);
  const at = dd => front + dir * dd, vBack = at(depth - 1), vLo = Math.min(front, vBack), vHi = Math.max(front, vBack);
  const two = r(1) > 0.25, top = L + (two ? UPPER + UPPER_H - 1 : STOREY + 1), tea = s.kind === "tea";
  const wallLow = r(2) > 0.5 ? P.timber : P.black, wallHigh = r(3) > 0.3 ? P.white : P.tealPlaster;
  const inLo = Math.min(at(1), at(depth - 2)), inHi = Math.max(at(1), at(depth - 2));
  f.fill(u0, L, vLo, u1, L, vHi, P.timberLight); // floor
  f.fill(u0, L + 1, vLo, u1, top, vHi, wallLow); // the shell
  f.fill(u0 + 1, L + 1, inLo, u1 - 1, top, inHi, 0); // the rooms
  if (two) for (let y = L + UPPER; y <= top; y++) { // upper storey: plaster face and back
    f.fill(u0, y, front, u1, y, front, wallHigh); f.fill(u0, y, vBack, u1, y, vBack, wallHigh);
    for (const u of [u0, u1]) f.fill(u, y, vLo, u, y, vHi, wallHigh);
  }
  if (two) f.fill(u0 + 1, L + STOREY + 1, inLo, u1 - 1, L + STOREY + 1, inHi, P.timberLight); // the floor of the upper storey
  f.fill(u0, L + STOREY + 1, front, u1, L + STOREY + 1, front, P.black); // beam over the front
  for (const u of [u0, u1]) f.fill(u, L + 1, front, u, L + STOREY, front, P.timberRed); // front corner posts
  f.fill(u0 + 1, L + 1, front, u1 - 1, L + 2, front, tea ? 0 : P.lattice); // the lattice front
  f.fill(u0 + 1, L + STOREY, front, u1 - 1, L + STOREY, front, P.timber);
  const doorU = u0 + 1 + (w > 5 ? Math.floor(r(4) * (w - 4)) : 0), facing = dir < 0 ? 2 : 0; // the door faces the street
  f.fill(doorU, L + 1, front, doorU + 1, L + 2, front, 0);
  if (!tea) f.mb("door_shoji", doorU, L + 1, front, facing, {corner: true});
  if (two) { // slatted upper window, paper window, and a ladder up in the back corner
    f.fill(u0 + 1, L + UPPER, front, u1 - 1, L + UPPER, front, P.lattice); f.fill(u0 + 1, L + UPPER + 1, front, u1 - 1, L + UPPER + 1, front, P.shoji);
    const lu = u1 - 1, lv = at(depth - 2);
    f.fill(lu, L + STOREY + 1, lv, lu, L + STOREY + 1, lv, 0);
    f.fill(lu, L + 1, lv, lu, L + STOREY + 1, lv, ladderId(turnFacing(facing, f.rot))); // points toward the front: its wall is the back wall
  }
  f.fill(u0 - 1, L + STOREY + 1, at(-1), u1 + 1, L + STOREY + 1, at(-1), slab("slate_tile")); // the little eave over the lattice
  f.fill(u0 + 1, L + 1, at(2), u1 - 1, L + 1, at(2), P.tatami); // tatami
  f.set(u0 + 2, L + 1, at(4), P.table); f.set(u0 + 2, L + 1, at(3), P.cushion); f.set(u0 + 2, L + 1, at(5), P.cushion);
  f.set(u1 - 1, L + 1, at(depth - 3), P.warmLamp);
  const ridge = gableRoof(f, u0, u1, vLo, vHi, top + 1, {over: 1, gable: wallHigh});
  f.fill(u0 - 1, ridge, Math.round((vLo + vHi) / 2), u1 + 1, ridge, Math.round((vLo + vHi) / 2), P.black, id => id === P.tile || id === 0);
  if (tea) { // open front: a bench under a red lantern and a pair of cushions
    f.set(u0 + 1, L + 1, at(-1), P.bench); f.set(u1 - 1, L + 1, at(-1), P.bench); f.set(u0 + 1, L + 3, at(-1), P.redLamp); f.set(u1 - 1, L + 3, at(-1), P.redLamp);
    f.set(u0 + 2, L + 1, at(1), P.cushion); f.set(u1 - 2, L + 1, at(1), P.cushion);
  } else if (r(5) > 0.4) f.set(u0 - 0, L + 3, at(-1), P.redLamp); // a lantern by the door
}

/**
 * Command. The roads, lanes and the plaza at the foot of the hill: a paved main road with a stone border, lane A, the canal banks and the market street.
 *
 * @param {object} f @param {number} L
 */
export function drawStreets(f, L) {
  const lane = (u0, v0, u1, v1) => { f.fill(u0, L, v0, u1, L, v1, P.cobble); };
  lane(-76, -3, 76, -1); lane(-76, 10, 76, 11); lane(-76, 16, 76, 17); lane(-76, 26, 76, 28); // the lanes
  f.fill(-2, L, -26, 2, L, 62, P.flag); // the main road
  for (let v = -26; v <= 62; v += 2) { f.set(-3, L, v, P.mossy); f.set(3, L, v, P.mossy); }
  f.fill(-20, L, -26, 20, L, -16, P.flag); // the plaza at the foot of the hill
  for (const [u, v] of [[-18, -18], [18, -18], [-18, -24], [18, -24]]) toro(f, u, v, L);
  f.fill(-76, L, 8, 76, L, 9, P.gravel); // back yards of row B
  f.fill(-76, L, 18, 76, L, 24, P.gravel); f.fill(-76, L, 37, 76, L, 38, P.gravel);
}

/**
 * Command. A stone lantern (a toro): a base, a post, a lit box and a cap.
 *
 * @param {object} f @param {number} u @param {number} v @param {number} y - ground
 */
export function toro(f, u, v, y) {
  f.set(u, y + 1, v, P.pillarStone); f.set(u, y + 2, v, P.warmLamp); f.set(u, y + 3, v, slab("stone_brick"));
}

/**
 * Command. The canal along v CANAL_V0..CANAL_V1 with a stone bed and stone banks, three arched bridges (the main road and one each side) and cherry trees on the banks.
 *
 * @param {object} f @param {number} L
 */
export function drawCanal(f, L) {
  const u0 = -76, u1 = 76;
  f.fill(u0, L - WATER_DEPTH - 1, CANAL_V0, u1, L - WATER_DEPTH - 1, CANAL_V1, P.stone);
  f.fill(u0, L - WATER_DEPTH, CANAL_V0, u1, L - 1, CANAL_V1, P.water);
  f.fill(u0, L, CANAL_V0, u1, L + 9, CANAL_V1, 0);
  for (const v of [CANAL_V0 - 1, CANAL_V1 + 1]) f.fill(u0, L - 1, v, u1, L - 1, v, P.mossy); // bank stones
  for (const uc of [0, -30, 30]) bridge(f, L, uc, uc === 0 ? 2 : 1);
  for (let u = -70; u <= 70; u += 14) if (Math.abs(u) > 6 && Math.abs(Math.abs(u) - 30) > 4) { drawTree(f, u, L, CANAL_V0 - 2 + (u > 0 ? 0 : 0), roll(u, 4), "cherry"); }
}

/**
 * Command. An arched bridge over the canal: tile stairs up, a flat deck, stairs down, rails of lattice and a vermilion post with a lantern at each end.
 *
 * @param {object} f @param {number} L @param {number} uc - middle @param {number} half - half width
 */
export function bridge(f, L, uc, half) {
  const v0 = CANAL_V0 - 1, u0 = uc - half, u1 = uc + half;
  f.fill(u0, L + 1, v0, u1, L + 1, v0, stair("oak_planks", 2));
  f.fill(u0, L + 1, v0 + 1, u1, L + 1, v0 + 1, P.timberLight);
  f.fill(u0, L + 2, v0 + 2, u1, L + 2, v0 + 2, stair("oak_planks", 2));
  f.fill(u0, L + 2, v0 + 3, u1, L + 2, v0 + 3, stair("oak_planks", 0));
  f.fill(u0, L + 1, v0 + 4, u1, L + 1, v0 + 4, P.timberLight);
  f.fill(u0, L + 1, v0 + 5, u1, L + 1, v0 + 5, stair("oak_planks", 0));
  for (const u of [u0, u1]) { f.fill(u, L + 2, v0 + 1, u, L + 2, v0 + 1, P.lattice); f.fill(u, L + 3, v0 + 2, u, L + 3, v0 + 3, P.lattice); f.fill(u, L + 2, v0 + 4, u, L + 2, v0 + 4, P.lattice);
    f.fill(u, L + 2, v0 - 1, u, L + 4, v0 - 1, P.vermilion); f.set(u, L + 5, v0 - 1, P.redLamp); f.fill(u, L + 2, v0 + 6, u, L + 4, v0 + 6, P.vermilion); f.set(u, L + 5, v0 + 6, P.redLamp); }
}

/**
 * Command. A shrine at the foot of the hill: a big vermilion gate, a gravel court, stone lanterns, a water basin under a small roof (the ablution basin) and the shrine hall.
 *
 * @param {object} f @param {number} L @param {number} cu @param {number} cv - middle of the court
 */
export function drawShrine(f, L, cu, cv) {
  f.fill(cu - 14, L, cv - 5, cu + 14, L, cv + 5, P.gravel); f.fill(cu - 1, L, cv - 5, cu + 1, L, cv + 5, P.flag);
  // the big gate at the south edge of the court
  for (const s of [-4, 4]) f.fill(cu + s, L + 1, cv + 5, cu + s, L + 6, cv + 5, P.vermilion);
  f.fill(cu - 6, L + 7, cv + 5, cu + 6, L + 7, cv + 5, P.vermilion); f.fill(cu - 5, L + 8, cv + 5, cu + 5, L + 8, cv + 5, P.blackSlab); f.fill(cu - 4, L + 5, cv + 5, cu + 4, L + 5, cv + 5, P.black);
  for (const u of [-9, 9]) toro(f, cu + u, cv + 3, L);
  // the water basin pavilion (chozuya): four posts, a small roof, a stone trough with water and ladles
  const bu = cu + 9, bv = cv - 1;
  for (const [a, b] of [[-2, -1], [2, -1], [-2, 1], [2, 1]]) f.fill(bu + a, L + 1, bv + b, bu + a, L + 3, bv + b, P.vermilion);
  f.fill(bu - 2, L + 4, bv - 1, bu + 2, L + 4, bv + 1, P.timber);
  gableRoof(f, bu - 2, bu + 2, bv - 1, bv + 1, L + 5, {over: 1, gable: P.white});
  f.fill(bu - 1, L + 1, bv, bu + 1, L + 1, bv, P.stone); f.fill(bu - 1, L + 2, bv, bu + 1, L + 2, bv, P.water);
  f.fill(bu - 1, L + 3, bv, bu - 1, L + 3, bv, 0); f.set(bu, L + 3, bv, P.lattice);
  // the shrine hall at the back
  const hu = cu - 5, hv = cv - 5;
  f.fill(hu - 4, L + 1, hv - 4, hu + 4, L + 1, hv, P.stone);
  f.fill(hu - 3, L + 2, hv - 3, hu + 3, L + 5, hv - 1, P.white); f.fill(hu - 2, L + 2, hv - 2, hu + 2, L + 5, hv - 1, 0);
  for (const u of [-3, 3]) for (const v of [-3, -1]) f.fill(hu + u, L + 2, hv + v, hu + u, L + 5, hv + v, P.vermilion);
  f.fill(hu - 1, L + 2, hv - 1, hu + 1, L + 3, hv - 1, P.shoji); f.set(hu, L + 2, hv - 2, P.gold);
  gableRoof(f, hu - 3, hu + 3, hv - 3, hv - 1, L + 6, {over: 2, gable: P.white});
  f.fill(hu - 1, L + 1, hv + 1, hu + 1, L + 1, hv + 2, stair("stone_brick", 0)); f.fill(hu - 1, L, hv + 3, hu + 1, L, hv + 3, stair("stone_brick", 0));
}

/**
 * Command. A pond garden: a pond of irregular shape with lily pads and stepping stones, raked gravel with three standing rocks, a stone lantern, maples and cherries,
 * a pine on an island and a small open tea pavilion on the north side.
 *
 * @param {object} f @param {number} L @param {number[]} box - [u0, v0, u1, v1] @param {number} seed
 */
export function drawGarden(f, L, [u0, v0, u1, v1], seed) {
  f.fill(u0, L, v0, u1, L, v1, P.moss, id => true);
  const cu = Math.round((u0 + u1) / 2) + 3, cv = Math.round((v0 + v1) / 2) + 3, ru = 8, rv = 6;
  for (let u = cu - ru - 1; u <= cu + ru + 1; u++) for (let v = cv - rv - 1; v <= cv + rv + 1; v++) {
    const d = Math.hypot((u - cu) / ru, (v - cv) / rv) + (roll(seed, u, v) - 0.5) * 0.35;
    if (d < 1) { f.fill(u, L - 2, v, u, L - 1, v, P.water); f.set(u, L - 3, v, P.stone); f.fill(u, L, v, u, L + 5, v, 0); if (roll(seed, v, u, 3) > 0.8) f.set(u, L, v, P.lily); }
    else if (d < 1.2) f.set(u, L, v, P.mossy);
  }
  for (let i = 0; i < 7; i++) f.set(cu - 6 + i * 2, L - 1, cv + 1 - (i % 3), P.flag); // stepping stones
  f.fill(cu + 4, L - 1, cv - 3, cu + 5, L, cv - 2, P.moss); drawTree(f, cu + 4, L, cv - 3, 0.9, "pine"); // an island with a pine
  const rake = [u0 + 1, v1 - 8, u0 + 10, v1 - 1];
  for (let u = rake[0]; u <= rake[2]; u++) for (let v = rake[1]; v <= rake[3]; v++) f.set(u, L, v, (v + u) % 2 ? P.sand : P.gravel);
  for (const [du, dv] of [[2, 2], [6, 4], [4, 6]]) { f.fill(rake[0] + du, L + 1, rake[1] + dv, rake[0] + du + 1, L + 2, rake[1] + dv + (du % 2), P.cobble); f.set(rake[0] + du, L + 3, rake[1] + dv, 0); }
  toro(f, u1 - 3, v1 - 4, L); toro(f, cu - ru - 2, cv, L);
  for (const [du, dv, k] of [[-12, 4, "maple"], [10, 5, "cherry"], [-9, -9, "cherry"], [8, -8, "maple"], [14, -1, "maple"]]) drawTree(f, Math.min(u1 - 2, Math.max(u0 + 2, cu + du)), L, Math.min(v1 - 2, Math.max(v0 + 2, cv + dv)), roll(seed, du, dv), k);
  // the open tea pavilion on the north side
  const pu = cu - 2, pv = v0 + 4;
  for (const [a, b] of [[-3, -2], [3, -2], [-3, 2], [3, 2]]) f.fill(pu + a, L + 1, pv + b, pu + a, L + 3, pv + b, P.timberRed);
  f.fill(pu - 3, L, pv - 2, pu + 3, L, pv + 2, P.timberLight); f.fill(pu - 3, L + 4, pv - 2, pu + 3, L + 4, pv + 2, P.timber);
  gableRoof(f, pu - 3, pu + 3, pv - 2, pv + 2, L + 5, {over: 1, gable: null});
  f.set(pu - 1, L + 1, pv, P.table); f.set(pu + 1, L + 1, pv, P.cushion); f.set(pu - 1, L + 1, pv + 1, P.cushion); f.set(pu, L + 3, pv, P.redLamp);
}

/**
 * Command. A bamboo grove with a stone path through it and lanterns along the path.
 *
 * @param {object} f @param {number} L @param {number[]} box - [u0, v0, u1, v1] @param {number} seed
 */
export function drawGrove(f, L, box, seed) {
  const [u0, v0, u1, v1] = box, laneV = Math.round((v0 + v1) / 2);
  f.fill(u0, L, v0, u1, L, v1, P.moss);
  f.fill(u0, L, laneV - 1, u1, L, laneV + 1, P.flag);
  for (const s of groveStalks(seed, box, laneV, 1)) drawBamboo(f, s.u, L, s.v, s.h);
  for (let u = u0 + 3; u <= u1; u += 7) { toro(f, u, laneV - 2, L); }
}

/**
 * Command. A small castle: a stone base that rises in steps one block in and one up (so it can be walked up on every side), then a keep of three storeys of white plaster
 * whose tile roofs narrow toward the top, a black ridge and a gold ornament.
 *
 * @param {object} f @param {number} L @param {number} cu @param {number} cv - middle
 */
export function drawCastle(f, L, cu, cv) {
  const HALF = 13, STEPS = 6;
  for (let i = 0; i < STEPS; i++) {
    const r = HALF - i, y = L + 1 + i;
    f.fill(cu - r + 1, y, cv - r + 1, cu + r - 1, y, cv + r - 1, P.stone);
    f.fill(cu - r, y, cv - r, cu + r, y, cv - r, stair("stone_brick", 2)); f.fill(cu - r, y, cv + r, cu + r, y, cv + r, stair("stone_brick", 0));
    f.fill(cu - r, y, cv - r, cu - r, y, cv + r, stair("stone_brick", 1)); f.fill(cu + r, y, cv - r, cu + r, y, cv + r, stair("stone_brick", 3));
    for (const [a, b] of [[-r, -r], [r, -r], [-r, r], [r, r]]) f.set(cu + a, y, cv + b, P.stone);
    f.fill(cu - r + 1, L, cv - r + 1, cu + r - 1, y - 1, cv + r - 1, P.stone);
  }
  const top = L + STEPS + 1;
  let y = top;
  for (const [t, hw] of [6, 5, 4].entries()) {
    f.fill(cu - hw, y, cv - hw, cu + hw, y + 3, cv + hw, P.white); f.fill(cu - hw + 1, y, cv - hw + 1, cu + hw - 1, y + 3, cv + hw - 1, 0);
    f.fill(cu - hw + 1, y - 1, cv - hw + 1, cu + hw - 1, y - 1, cv + hw - 1, P.timberLight);
    for (const [a, b] of [[-hw, -hw], [hw, -hw], [-hw, hw], [hw, hw]]) f.fill(cu + a, y, cv + b, cu + a, y + 3, cv + b, P.black);
    f.fill(cu - hw + 2, y + 1, cv + hw, cu + hw - 2, y + 2, cv + hw, P.shoji); f.fill(cu - hw + 2, y + 1, cv - hw, cu + hw - 2, y + 2, cv - hw, P.shoji);
    f.fill(cu - hw - 1, y + 3, cv - hw - 1, cu + hw + 1, y + 3, cv + hw + 1, P.black, id => id === 0);
    const e = y + 4;
    for (let r = hw + 2, h = e; r >= (t === 2 ? 0 : hw - 1); r--, h++) {
      if (r === 0) { f.set(cu, h, cv, P.tile); break; }
      f.fill(cu - r, h, cv - r, cu - r, h, cv + r, stair("slate_tile", 1)); f.fill(cu + r, h, cv - r, cu + r, h, cv + r, stair("slate_tile", 3));
      f.fill(cu - r, h, cv - r, cu + r, h, cv - r, stair("slate_tile", 2)); f.fill(cu - r, h, cv + r, cu + r, h, cv + r, stair("slate_tile", 0));
      for (const [a, b] of [[-r, -r], [r, -r], [-r, r], [r, r]]) f.set(cu + a, h, cv + b, P.tile);
    }
    y = e + (t === 2 ? 0 : 2);
  }
  f.fill(cu, y + 4, cv, cu, y + 7, cv, P.black); f.set(cu, y + 8, cv, P.gold);
  f.fill(cu, L + STEPS, cv + 7, cu, L + STEPS + 1, cv + 7, 0); // the door in the south wall of the keep
  f.set(cu - 3, top, cv + 5, P.warmLamp);
}

/**
 * Command. A market stall: four posts, a red awning of slabs, a counter and goods (crates, barrels, flower pots). Faces `dir` (+1 the stall's front is toward +v).
 *
 * @param {object} f @param {number} L @param {number} u - west-most cell @param {number} v - front cell @param {number} dir @param {number} seed
 */
export function drawStall(f, L, u, v, dir, seed) {
  for (const a of [0, 4]) for (const b of [0, dir * 2]) f.fill(u + a, L + 1, v + b, u + a, L + 3, v + b, P.timberRed);
  const v0 = Math.min(v, v + dir * 2), v1 = Math.max(v, v + dir * 2);
  f.fill(u - 1, L + 4, v0 - 1, u + 5, L + 4, v1 + 1, P.vermilionSlab);
  f.fill(u + 1, L + 1, v + dir, u + 3, L + 1, v + dir, P.table);
  const goods = [P.crate, P.barrel, P.flowerPot, P.crate, P.barrel];
  for (let i = 0; i < 3; i++) f.set(u + 1 + i, L + 2, v + dir, goods[Math.floor(roll(seed, i) * goods.length)]);
  f.set(u + 2, L + 3, v, P.redLamp);
  f.spawn("gnome", u + 2, L + 1, v + 2 * dir, {shop: ["greengrocer", "provisions", "candy", "pets"][Math.floor(roll(seed, 8) * 4)]});
}

/**
 * Command. The market street: stalls along lane M on its north and south side in the gaps of the houses (the houses of rows C and D leave the first slots to stalls).
 *
 * @param {object} f @param {number} L
 */
export function drawMarket(f, L) {
  for (const [i, u] of [-50, -39, -28, -17, 12, 23, 34, 45].entries()) drawStall(f, L, u, 26, 1, i);
}

/** Pure function. The block id of a name, exported so tests can check that the town's blocks exist. @example blockOfName("gravel") === ID.gravel // true */
export const blockOfName = blockOf;
export const ALL_IDS = ID;

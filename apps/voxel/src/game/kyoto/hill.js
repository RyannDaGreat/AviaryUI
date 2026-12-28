/**
 * Kyoto: the hill of the thousand gates and the temple on top (layout.js has the numbers). Every function is a Command that draws into a frame (kit.js makeFrame,
 * local u east, v south) and takes the plateau level L (the ground of the town). Heights on the hill come from layout.js `hillRise`, which the terrain target of plan.js
 * also uses, so the path is the top of the ground exactly.
 */
import {ID} from "../blocks.js";
import {GATES_PER_ROW, GATE_U0, GATE_PITCH, TURN_U, rowV, gatesOfRow, turnSide, hillRise, TERRACE_V0, TERRACE_V1, TERRACE_RISE, ROW0_V, HALL, PAGODA_AT} from "./layout.js";
import {P, stair, slab, gableRoof, roll} from "./palette.js";
import {drawTree} from "./trees.js";

/** Posts of a gate: blocks above the ground the opening is high, where the tie beam sits, and the width of the long top beam (3 either side of the path's middle). */
const POST_HEIGHT = 5, TIE_DY = 4, LINTEL_SPAN = 3;
/** Every this many gates one red paper lantern hangs in the opening. */
const LANTERN_EVERY = 5;
/** The turn lane is this wide (cells), the path of a row 3 wide. */
const PATH_HALF = 1;
/** Trees on the skirt of the hill: one every this many cells along a row end. */
const TREE_PITCH = 5;

/**
 * Command. One vermilion gate on a row: two posts a path-width apart (v - 2 and v + 2), a black tie beam between them, a long vermilion lintel on top that reaches one
 * block past each post and a black cap on it. Ten wood blocks of posts, three beam, seven lintel and five cap.
 *
 * @param {object} f - frame @param {number} u - the gate's line @param {number} v - the middle of the row @param {number} y - ground (top block) of the row
 * @param {boolean} [lamp] - hang a red paper lantern in the opening
 */
export function drawGate(f, u, v, y, lamp = false) {
  for (const s of [-2, 2]) { f.set(u, y, v + s, P.stone); f.fill(u, y + 1, v + s, u, y + POST_HEIGHT - 1, v + s, P.vermilion); }
  f.fill(u, y + TIE_DY, v - 1, u, y + TIE_DY, v + 1, P.black);
  f.fill(u, y + POST_HEIGHT, v - LINTEL_SPAN, u, y + POST_HEIGHT, v + LINTEL_SPAN, P.vermilion);
  f.fill(u, y + POST_HEIGHT + 1, v - 2, u, y + POST_HEIGHT + 1, v + 2, P.blackSlab);
  if (lamp) f.set(u, y + TIE_DY - 1, v, P.redLamp);
}

/**
 * Command. The path of one row, its gates, the stone lip of its south edge and the turn lane to the next row (or the stairs to the temple terrace after the last).
 *
 * @param {object} f - frame @param {number} k - row 0..GATE_ROWS - 1 @param {number} L - plateau level
 */
export function drawRow(f, k, L) {
  const v = rowV(k), y = L + k + 1, side = turnSide(k);
  f.fill(-TURN_U - PATH_HALF, y, v - PATH_HALF, TURN_U + PATH_HALF, y, v + PATH_HALF, P.gravel); // the path, three wide
  for (let u = GATE_U0; u <= -GATE_U0; u += GATE_PITCH) f.set(u, y, v, P.flag);
  f.fill(-TURN_U - 2, y, v + 3, TURN_U + 2, y, v + 3, P.mossy); // the south lip: a stone face to the row below
  for (const [i, [u]] of gatesOfRow(k).entries()) drawGate(f, u, v, y, i % LANTERN_EVERY === 2);
  // the turn lane: from this row's path to the next row, up one block by a stair
  const lane = side * TURN_U;
  f.fill(lane - PATH_HALF, y, v - 2, lane + PATH_HALF, y, v, P.gravel);
  f.fill(lane - PATH_HALF, y + 1, v - 3, lane + PATH_HALF, y + 1, v - 3, stair("stone_brick", 0)); // the step up (climbs north)
  f.fill(lane - PATH_HALF, y + 1, v - 6 + 1, lane + PATH_HALF, y + 1, v - 4, P.gravel);
  for (const s of [-PATH_HALF - 1, PATH_HALF + 1]) f.fill(lane + s, y + 1, v - 3, lane + s, y + 1, v, P.wall); // low walls along the lane
  // trees on both skirts of the hill, and a lantern at each end of the path
  for (const e of [-1, 1]) {
    for (let u = TURN_U + 4 + Math.floor(roll(k, e) * 3); u <= TURN_U + 16; u += TREE_PITCH) {
      const h = L + hillRise(e * u, v);
      if (h > L) drawTree(f, e * u, h, v + Math.round((roll(k, u, e) - 0.5) * 4), roll(k, u, e + 2));
    }
    f.set(e * (TURN_U - 1), y + 1, v + 2, P.pillarStone); f.set(e * (TURN_U - 1), y + 2, v + 2, P.warmLamp);
  }
}

/**
 * Command. The foot of the hill: the stairs from the town up to row 0, with a pair of stone lanterns on each side.
 *
 * @param {object} f @param {number} L
 */
export function drawFoot(f, L) {
  const y = L + 1;
  f.fill(-2, y, ROW0_V + 3, 2, y, ROW0_V + 3, stair("stone_brick", 0));
  for (const u of [-4, 4]) { f.set(u, L + 1, ROW0_V + 4, P.pillarStone); f.set(u, L + 2, ROW0_V + 4, P.warmLamp); }
}

/**
 * Command. A square ring of tile stairs that climb toward the middle (the corners are whole tiles) at height h and half width r.
 *
 * @param {object} f @param {number} cu @param {number} cv @param {number} r @param {number} h
 */
function tileRing(f, cu, cv, r, h) {
  f.fill(cu - r, h, cv - r, cu + r, h, cv - r, stair("slate_tile", 2)); f.fill(cu - r, h, cv + r, cu + r, h, cv + r, stair("slate_tile", 0));
  f.fill(cu - r, h, cv - r, cu - r, h, cv + r, stair("slate_tile", 1)); f.fill(cu + r, h, cv - r, cu + r, h, cv + r, stair("slate_tile", 3));
  for (const [du, dv] of [[-r, -r], [r, -r], [-r, r], [r, r]]) f.set(cu + du, h, cv + dv, P.tile);
}

/**
 * Command. A five tier pagoda: a stone plinth, then five storeys whose walls and tile eaves narrow toward a spire. Vermilion corner posts, white plaster, paper windows,
 * a door in the south face of the lowest storey and a lantern inside each storey. The top storey wears a full pointed roof.
 *
 * @param {object} f @param {number} cu @param {number} cv - middle @param {number} y - ground (top block) it stands on
 * @returns {number} y of the top of the spire
 */
export function drawPagoda(f, cu, cv, y) {
  const halves = [4, 4, 3, 3, 2], STOREY = 4;
  f.fill(cu - 6, y, cv - 6, cu + 6, y, cv + 6, P.stone); f.fill(cu - 5, y + 1, cv - 5, cu + 5, y + 1, cv + 5, P.stoneSlab); // plinth
  let base = y + 2;
  for (const [t, hw] of halves.entries()) {
    const eave = base + STOREY;
    f.fill(cu - hw, base, cv - hw, cu + hw, eave - 1, cv + hw, P.white);
    f.fill(cu - hw + 1, base, cv - hw + 1, cu + hw - 1, eave - 1, cv + hw - 1, 0); // hollow storey
    for (const [pu, pv] of [[-hw, -hw], [hw, -hw], [-hw, hw], [hw, hw]]) f.fill(cu + pu, base, cv + pv, cu + pu, eave - 1, cv + pv, P.vermilion);
    for (const [du, dv] of [[0, -hw], [0, hw], [-hw, 0], [hw, 0]]) f.fill(cu + du, base + 1, cv + dv, cu + du, base + 2, cv + dv, P.shoji); // paper windows
    f.fill(cu - hw, eave - 1, cv - hw, cu + hw, eave - 1, cv + hw, P.black); // the storey's tie beam, also the floor of the next
    f.fill(cu - hw + 1, base, cv - hw + 1, cu + hw - 1, base, cv + hw - 1, P.timber); f.set(cu, base + 1, cv, P.warmLamp);
    if (t === 0) { f.fill(cu, base, cv + hw, cu, base + 1, cv + hw, 0); f.fill(cu, y + 1, cv + hw + 1, cu, y + 1, cv + 5, stair("stone_brick", 2)); } // the door and the steps
    if (t < halves.length - 1) { f.fill(cu - hw - 1, eave - 1, cv - hw - 1, cu + hw + 1, eave - 1, cv + hw + 1, P.timber, id => id === 0); tileRing(f, cu, cv, hw + 1, eave); f.fill(cu - hw - 2, eave, cv - hw - 2, cu + hw + 2, eave, cv - hw - 2, slab("slate_tile")); }
    else for (let r = hw + 2, h = eave; r >= 0; r--, h++) r === 0 ? f.set(cu, h, cv, P.tile) : tileRing(f, cu, cv, r, h);
    base = eave + 1;
  }
  const spire = base + 1;
  f.fill(cu, spire, cv, cu, spire + 5, cv, P.vermilion);
  for (const dy of [1, 3, 5]) f.set(cu, spire + dy, cv, P.gold);
  return spire + 5;
}

/**
 * Command. The main hall of the temple: a stone base two steps high, a wide veranda of timber, white walls between vermilion posts with paper screens on the south face and a
 * great gable roof of tile stairs with a black ridge. Open on the south at the middle (two shoji doors).
 *
 * @param {object} f @param {number} cu @param {number} cv - middle @param {number} y - ground it stands on @param {number} hw @param {number} hd - half width (u) and half depth (v)
 * @returns {number} the ridge y
 */
export function drawHall(f, cu, cv, y, hw, hd) {
  f.fill(cu - hw - 2, y, cv - hd - 2, cu + hw + 2, y, cv + hd + 2, P.stone);
  f.fill(cu - hw - 1, y + 1, cv - hd - 1, cu + hw + 1, y + 1, cv + hd + 1, P.timber); // veranda
  const wall = y + 2, top = wall + 5;
  f.fill(cu - hw, wall, cv - hd, cu + hw, top, cv + hd, P.white);
  f.fill(cu - hw + 1, wall, cv - hd + 1, cu + hw - 1, top, cv + hd - 1, 0);
  f.fill(cu - hw + 1, wall - 1, cv - hd + 1, cu + hw - 1, wall - 1, cv + hd - 1, P.tatami);
  for (let u = cu - hw; u <= cu + hw; u += 4) for (const v of [cv - hd, cv + hd]) f.fill(u, wall, v, u, top, v, P.vermilion);
  for (const v of [cv - hd, cv + hd]) f.fill(cu - hw, top, v, cu + hw, top, v, P.black); // beam
  for (const u of [cu - hw, cu + hw]) for (let v = cv - hd; v <= cv + hd; v += 4) f.fill(u, wall, v, u, top, v, P.vermilion);
  for (let u = cu - hw + 2; u <= cu + hw - 2; u += 4) f.fill(u, wall + 1, cv + hd, u, wall + 3, cv + hd, P.shoji);
  f.fill(cu - 1, wall, cv + hd, cu, wall + 1, cv + hd, 0); f.mb("door_shoji", cu - 1, wall, cv + hd, 2, {corner: true});
  f.fill(cu - 1, y + 1, cv + hd + 2, cu, y + 1, cv + hd + 3, P.stone); f.fill(cu - 1, y, cv + hd + 3, cu, y, cv + hd + 3, stair("stone_brick", 0));
  const ridge = gableRoof(f, cu - hw, cu + hw, cv - hd, cv + hd, top + 1, {over: 2, gable: P.white});
  f.fill(cu - hw - 2, ridge, cv, cu + hw + 2, ridge, cv, P.black);
  for (let u = cu - hw + 2; u <= cu + hw - 2; u += 6) { f.set(u, wall + 3, cv, P.hangLamp); f.set(u, wall, cv + hd - 2, P.cushion); }
  f.set(cu, wall, cv - hd + 2, P.gold); f.set(cu, wall - 0, cv - hd + 3, P.table);
  return ridge;
}

/**
 * Command. The wooden stage: a deck level with the terrace that reaches out over the east flank of the hill on a forest of stilts with cross beams, a rail round it
 * and a lantern on each corner post. The stilts stand on the skirt of the hill, so each is as long as the ground is deep under it.
 *
 * @param {object} f @param {number} L @param {number} u0 @param {number} u1 @param {number} v0 @param {number} v1 - the deck's local box
 * @param {number} y - deck level (the top of the terrace)
 */
export function drawStage(f, L, u0, u1, v0, v1, y) {
  f.fill(u0, y, v0, u1, y, v1, P.timber);
  const STILT = 4, BEAM_EVERY = 4;
  for (let u = u0 + 1; u <= u1; u += STILT) for (let v = v0 + 1; v <= v1; v += STILT) {
    const ground = L + hillRise(u, v);
    if (ground < y - 1) f.fill(u, ground + 1, v, u, y - 1, v, P.timberRed);
    for (let h = ground + BEAM_EVERY; h < y - 1; h += BEAM_EVERY) {
      f.fill(u - STILT, h, v, u, h, v, P.timberRed); f.fill(u, h, v - STILT, u, h, v, P.timberRed);
    }
  }
  for (const [a, b, c, d] of [[u0, u1, v0, v0], [u0, u1, v1, v1], [u1, u1, v0, v1]]) f.fill(a, y + 1, c, b, y + 1, d, P.lattice);
  for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) { f.fill(u, y + 1, v, u, y + 2, v, P.timberRed); f.set(u, y + 3, v, P.redLamp); }
}

/**
 * Command. A bell frame: two posts, a tile-roofed beam and a bronze bell hanging from it.
 *
 * @param {object} f @param {number} u @param {number} v @param {number} y - ground
 */
export function drawBellFrame(f, u, v, y) {
  for (const s of [-1, 1]) f.fill(u + s, y + 1, v, u + s, y + 4, v, P.timberRed);
  f.fill(u - 2, y + 5, v, u + 2, y + 5, v, P.black);
  f.fill(u - 2, y + 6, v, u + 2, y + 6, v, stair("slate_tile", 2)); f.fill(u - 1, y + 6, v + 1, u + 1, y + 6, v + 1, 0);
  f.set(u, y + 4, v, P.bell);
}

/**
 * Command. The big two-storey gate of the temple (a gatehouse): two stone footings, thick vermilion posts, a tile roof on each storey and a hall of white plaster on top.
 *
 * @param {object} f @param {number} cu @param {number} cv @param {number} y
 */
export function drawGatehouse(f, cu, cv, y) {
  const hw = 6, hd = 2;
  f.fill(cu - hw - 1, y, cv - hd - 1, cu + hw + 1, y, cv + hd + 1, P.stone);
  for (const s of [-hw, -hw + 3, hw - 3, hw]) for (const t of [-hd, hd]) f.fill(cu + s, y + 1, cv + t, cu + s, y + 5, cv + t, P.vermilion);
  f.fill(cu - hw, y + 5, cv - hd, cu + hw, y + 5, cv + hd, P.vermilion);
  f.fill(cu - hw + 1, y + 6, cv - hd, cu + hw - 1, y + 8, cv + hd, P.white); f.fill(cu - hw + 2, y + 6, cv - hd + 1, cu + hw - 2, y + 8, cv + hd - 1, 0);
  for (const u of [-4, -2, 2, 4]) f.fill(cu + u, y + 7, cv + hd, cu + u, y + 7, cv + hd, P.shoji);
  f.fill(cu - 1, y + 1, cv - hd, cu + 1, y + 4, cv + hd, 0); // the way through
  f.fill(cu - hw - 1, y + 6, cv - hd - 1, cu + hw + 1, y + 6, cv + hd + 1, slab("slate_tile")); // lower eave
  const ridge = gableRoof(f, cu - hw, cu + hw, cv - hd, cv + hd, y + 9, {over: 2, gable: P.white});
  f.fill(cu - hw - 2, ridge, cv, cu + hw + 2, ridge, cv, P.black);
  for (const u of [-3, 3]) f.set(cu + u, y + 4, cv, P.hangLamp);
}

/**
 * Command. The temple terrace on top of the hill: gravel court with flagstone walks, the gatehouse at the south-west corner where the path arrives, the main hall,
 * the pagoda, a bell frame, the wooden stage over the east flank, maples and a low wall.
 *
 * @param {object} f @param {number} L - plateau level
 * @param {boolean} [stageOnly]
 */
export function drawTerrace(f, L) {
  const y = L + TERRACE_RISE, v0 = TERRACE_V0, v1 = TERRACE_V1 + 1;
  f.fill(-TURN_U, y, v1, TURN_U, y, v0, P.gravel);
  f.fill(-TURN_U, y, v1, -TURN_U, y, v0, P.mossy); f.fill(TURN_U, y, v1, TURN_U, y, v0, P.mossy);
  f.fill(-3, y, v1 + 4, 3, y, v0 - 1, P.flag); // the long walk to the hall
  f.fill(-TURN_U + 1, y + 1, v0, -TURN_U + 1, y + 1, v1, P.wall); f.fill(TURN_U - 1, y + 1, v0, TURN_U - 1, y + 1, v1, P.wall);
  f.fill(-TURN_U + 1, y + 1, v1, TURN_U - 1, y + 1, v1, P.wall);
  drawGatehouse(f, -44, v0 - 4, y);
  drawHall(f, HALL.cu, HALL.cv, y, HALL.hw, HALL.hd);
  drawPagoda(f, PAGODA_AT[0], PAGODA_AT[1], y);
  drawBellFrame(f, 34, v0 - 8, y);
  drawStage(f, L, TURN_U + 1, TURN_U + 15, v1 + 8, v1 + 24, y);
  f.fill(TURN_U - 1, y + 1, v1 + 10, TURN_U - 1, y + 2, v1 + 22, 0); // the wall opens onto the stage
  for (let i = 0; i < 9; i++) drawTree(f, -46 + i * 11, y, v1 + 2 + (i % 2) * 2, roll(i, 77), "maple");
}

/** Pure function. How many gate columns a row holds (so the tests need not import layout). @example gatesPerRow() // 50 */
export const gatesPerRow = () => GATES_PER_ROW;

/**
 * The front garden of a village house. In a lot village the yard between the lane and the door is a few rows deep; this fences it (wrought iron, white
 * iron, hedge or picket), hangs a gate where the front path comes in, lines the path with edging and fills the beds, topiary, a birdbath and a lamp.
 * A house with a one row yard gets no fence, only edging and flower beds under the windows.
 *
 * Local frame of a home (structures/villages/homes.js): u across (the door at u = 0), v deep, the door wall at v = 0, the yard at v = -1, -2, ...
 * The path from the lane runs down u = 0 and is left alone.
 */
import {ID} from "../blocks.js";
import {isSoft} from "../structures/kit.js";
import {hash3} from "../noise.js";

/**
 * Rows of yard the garden may use at most. A village part covers its lot plus two cells (villages/assemble.js ITEM_REACH), and the lot starts at v = -1,
 * so the part reaches v = -3: a fence further out would be cut off at the part's edge.
 */
export const MAX_YARD_ROWS = 3;
/** Share (percent) of eligible houses that get a garden, and the hash salt that decides it. */
const GARDEN_PERCENT = 70, GARDEN_SALT = 0x9a2d;
/** Fence and gate of each style, and the block that flanks the gate (an ivy trellis makes an arch with hedges and pickets). */
export const STYLES = {
  iron: {fence: "iron_fence", gate: "gate_iron", flank: "iron_fence"},
  white: {fence: "iron_fence_white", gate: "gate_iron", flank: "iron_fence_white"},
  hedge: {fence: "hedge", gate: "gate_oak", flank: "trellis_ivy"},
  picket: {fence: "fence", gate: "gate_oak", flank: "trellis_ivy"},
};
const STYLE_NAMES = Object.keys(STYLES);
/** Houses at least this half width get beds, topiary and edging; the beds start this far from the path (edging stands at 1 on both sides of it). */
const PATH_EDGED_MIN_HW = 2, BED_FIRST_U = 2;
/** Flower bed blocks, one chosen per side by the flavour. */
const BEDS = ["flower_bed_pink", "flower_bed_yellow", "flower_bed_blue", "flower_bed_mixed"];

/**
 * Pure function. The pieces of a front garden in local cells. A piece is {u, v, key}; the gate is {u, v, gate: key}.
 *
 * @param {object} o
 * @param {number} o.hw - half width of the house (the door at u = 0)
 * @param {number} o.rows - free yard rows in front of the wall (v = -1 .. -rows), 1 or more
 * @param {keyof STYLES} o.style
 * @param {number} [o.flavour] - picks the bed colours
 * @returns {{fenced: boolean, pieces: Array<{u: number, v: number, key?: string, gate?: string}>}}
 *
 * @example frontGardenPlan({hw: 2, rows: 1, style: "iron"}).pieces.map(p => p.key).join() // "edging_stone,edging_stone,flower_bed_blue,flower_bed_mixed"
 * @example frontGardenPlan({hw: 1, rows: 2, style: "iron"}).pieces.filter(p => p.gate).length // 1 (one gate, in the middle of the street side)
 * @example frontGardenPlan({hw: 3, rows: 3, style: "iron"}).pieces.filter(p => p.key === "iron_fence").length // 12 (the street row of 9 less the gate, plus 2 sides of 2)
 */
export function frontGardenPlan({hw, rows, style, flavour = 0}) {
  const {fence, gate, flank} = STYLES[style], pieces = [], bed = k => BEDS[(flavour + k) % BEDS.length];
  const at = (u, v, key) => pieces.push({u, v, key});
  const fenced = rows >= 2, outer = hw + 1;
  if (fenced) {
    for (let u = -outer; u <= outer; u++) {
      if (u === 0) pieces.push({u, v: -rows, gate});
      else at(u, -rows, Math.abs(u) === 1 ? flank : fence);
    }
    for (let v = -(rows - 1); v <= -1; v++) for (const u of [-outer, outer]) at(u, v, fence);
  }
  if (hw >= PATH_EDGED_MIN_HW) { // a narrow house keeps its yard open: the cells beside the path are the way round a stair or an eave
    for (let v = -1; v >= -(fenced ? rows - 1 : 1); v--) {
      for (const u of [-1, 1]) at(u, v, "edging_stone");
      for (let u = BED_FIRST_U; u <= hw; u++) {
        if (v === -1) for (const side of [-1, 1]) at(side * u, v, rows === 2 && side === 1 && u === hw ? "lamp_post_low" : bed(u + (side > 0 ? 1 : 0)));
        else if (u === BED_FIRST_U) { at(-u, v, "hedge_ball"); at(u, v, "hedge_cone"); }
        else if (u === hw && hw >= 3) { at(-u, v, "birdbath"); at(u, v, "lamp_post_low"); }
      }
    }
  }
  return {fenced, pieces};
}

/**
 * Pure function. Which style a house gets, or null for no garden, from a hash of its position.
 *
 * @param {number} h - uint32 hash
 * @returns {{style: keyof STYLES, flavour: number}|null}
 *
 * @example gardenChoice(0).style // "iron"
 * @example gardenChoice(70) // null (a hash whose last two digits are 70 or more gets no garden)
 */
export function gardenChoice(h) {
  if (h % 100 >= GARDEN_PERCENT) return null;
  return {style: STYLE_NAMES[(h >>> 8) % STYLE_NAMES.length], flavour: (h >>> 16) % BEDS.length};
}

/**
 * Command. Draws the front garden of a home into its frame: every piece on the ground of its cell (a piece never replaces a built block, only air and
 * plants). A house gets no garden when its front is taken (balcony, outside stairs, stilts), when it is not a home of a lot village (no `yard` rows),
 * or by chance.
 *
 * @param {object} f - frame made by homeFrame (set, mb, wx, wz, b)
 * @param {object} s - home spec: kind, hw, yard (free rows, set by villages/lots.js), balcony, stairs, stilts
 */
export function drawFrontGarden(f, s) {
  if (s.kind !== "home" || !s.yard || s.balcony || s.stairs === "front" || s.stilts) return;
  const choice = gardenChoice(hash3(f.wx(0, 0), f.wz(0, 0), 0, GARDEN_SALT));
  if (!choice) return;
  const {pieces} = frontGardenPlan({hw: s.hw, rows: Math.min(s.yard, MAX_YARD_ROWS), ...choice});
  for (const p of pieces) {
    const x = f.wx(p.u, p.v), z = f.wz(p.u, p.v);
    if (!f.b.inside(x, z)) continue;
    const y = f.b.groundAt(x, z) + 1, old = f.b.get(x, y, z);
    if (!isSoft(old)) continue;
    if (p.gate) f.mb(p.gate, p.u, y, p.v, 0); else f.set(p.u, y, p.v, ID[p.key]);
  }
}

/**
 * The arch house: a house of a terrace with a covered passage through its ground floor, as in old towns where a carriage way runs under the
 * upper rooms to the yards behind the street. The passage is three wide and three high under a plank ceiling; the storeys above are closed
 * lofts (storage, no stairs: the people of the terrace reach them from their own houses); the roof is a gable end to the street like its
 * neighbours. Behind the arch lies a small cobbled courtyard with a bench, barrels and flowers, and at the back of it a house whose door opens
 * onto the court and looks at the arch: a home away from the street.
 *
 * Local frame as in homes.js: u across, v deep, front (v = 0) faces the lane, the passage runs along v.
 */
import {ID} from "../../blocks.js";
import {paneKeyOf} from "../../shapes/materials.js";
import {localRect} from "../kit.js";
import {homeSpec} from "./spec.js";
import {drawHome, drawRoof, homeFrame, STOREY, B, storeyShapes} from "./homes.js";
import {padRect} from "./pads.js";
import {partyLot} from "./lots.js";

/** Half width and depth of the arch house body: the passage is 2 * hw - 1 wide and d long. */
export const ARCH_HW = 2, ARCH_D = 5;
/** The courtyard behind the arch (cells deep), and the house at its back (half width, depth); the house fills the width of the passage. */
export const COURT_D = 4, BACK_HW = 1, BACK_D = 4;
/** Cells of clear air over the pad of the arch and the court (the roof of a three storey arch house, trees). */
const ARCH_CLEAR_BASE = 12;
/** Height (rows above the court floor) of the courtyard walls. */
const COURT_WALL = 2;

/**
 * Pure function of the random stream. An arch house item: spec of a house of the terrace plus the house at the back of its court.
 *
 * @param {() => number} rnd - random floats
 * @param {object} v - vocabulary (spec.homeSpec)
 * @returns {object} {kind: "arch", hw, d, storeys, shapes, walls, ..., margins, back: home spec}; margins.b holds the court and the back house
 *
 * @example archSpec(rnd, vocabFor("lowland")).kind // "arch"
 */
export function archSpec(rnd, v) {
  const base = homeSpec(rnd, {hw: ARCH_HW, d: ARCH_D, L: 0}, v), storeys = rnd() < 0.7 ? 2 : 3;
  const back = homeSpec(rnd, {hw: BACK_HW, d: BACK_D, L: 0}, v);
  return {
    ...base, kind: "arch", storeys, shapes: storeyShapes(ARCH_HW, ARCH_D, storeys, "plain"), roof: {kind: "gable", family: base.roof.family ?? "thatch"}, chimney: false, balcony: false, stairs: null, leanTo: false, flowers: false, stilts: false, spawns: 0,
    roughLot: true, pad: false, // it levels its own ground (drawArch): the court is narrower than the lot of a house
    margins: {l: 0, r: 0, f: 0, b: COURT_D + BACK_D + 1},
    back: {kind: "home", ...back, chimney: false, balcony: false, stairs: null, leanTo: false, ceiling: true, age: 1, seed: Math.floor(rnd() * 4294967296)},
  };
}

/**
 * Pure function. World rectangles an arch house levels: its body (without a wall column shared with the neighbour on the left, which that house owns)
 * and the court with the back house (the court columns between the walls).
 *
 * @param {object} h - placed arch: ox, oz, rot, hw, d, party
 * @returns {number[][]} [body rect, court rect]
 */
export function archPads(h) {
  return [partyLot({...h, margins: {l: 0, r: 0, f: 0, b: 0}}, h.party ?? {l: false, r: false}, 0), localRect(h.ox, h.oz, h.rot, -h.hw + 1, h.d, h.hw - 1, h.d + COURT_D + BACK_D)];
}

/**
 * Command. Draws an arch house, its courtyard and the house at the back.
 *
 * @param {object} f - frame made by homeFrame
 * @param {object} h - placed arch (see archSpec): L, hw, d, storeys, walls, beam, floor, pane, roof, party, back
 */
export function drawArch(f, h) {
  const {L, hw, d, storeys: n} = h, wall = B(h.walls[0]), upper = B(h.walls[1] ?? h.walls[0]), beam = B(h.beam), floor = B(h.floor), pane = B(paneKeyOf(h.pane ?? "glass"));
  const b = f.b, ys = k => L + STOREY * k, topY = ys(n - 1) + STOREY - 1;
  for (const rect of archPads(h)) padRect(b, rect, L, {clear: ARCH_CLEAR_BASE + n * STOREY});
  for (let k = 0; k < n; k++) {
    const y0 = ys(k), w = k === 0 ? wall : upper;
    f.fill(-hw, y0, 0, hw, y0, d - 1, floor);
    for (const [u0, v0, u1, v1] of [[-hw, 0, hw, 0], [-hw, d - 1, hw, d - 1], [-hw, 0, -hw, d - 1], [hw, 0, hw, d - 1]]) { f.fill(u0, y0 + 1, v0, u1, y0 + STOREY - 1, v1, w); f.fill(u0, y0, v0, u1, y0, v1, beam); }
    f.fill(-hw + 1, y0 + 1, 1, hw - 1, y0 + STOREY - 1, d - 2, 0);
    for (const [u, v] of [[-hw, 0], [hw, 0], [-hw, d - 1], [hw, d - 1]]) f.fill(u, y0 + 1, v, u, y0 + STOREY - 1, v, beam);
    if (k > 0) for (const u of [-hw + 1, hw - 1]) for (const v of [0, d - 1]) f.set(u, y0 + 2, v, pane);
    if (k > 0) for (const u of [-hw, hw]) if (!(u < 0 ? h.party?.l : h.party?.r)) f.set(u, y0 + 2, Math.floor(d / 2), pane);
  }
  f.fill(-hw + 1, L, 0, hw - 1, L, d - 1, ID.cobble); // the passage floor
  for (const v of [0, d - 1]) { f.fill(-hw + 1, L + 1, v, hw - 1, L + 2, v, 0); f.fill(-hw + 1, L + 3, v, hw - 1, L + 3, v, beam); } // the two mouths of the passage, a timber lintel over each
  f.set(0, L + 3, Math.floor(d / 2), B("lantern_hanging"));
  drawRoof(f, {hw, d}, h, topY, beam);
  /* the courtyard: cobbles, walls on the sides (only where nothing stands: a neighbour's wall is already there), a bench, barrels, a lamp */
  const cd0 = d, cd1 = d + COURT_D - 1;
  f.fill(-hw + 1, L, cd0, hw - 1, L, cd1, ID.cobble);
  for (const u of [-hw, hw]) for (let v = cd0; v <= cd1 + BACK_D; v++) courtWall(f, u, v, L);
  f.set(-hw + 1, L + 1, cd0 + 1, ID.bench_oak); f.set(hw - 1, L + 1, cd1, ID.barrel); f.set(hw - 1, L + 1, cd1 - 1, ID.crate);
  f.set(-hw + 1, L + 1, cd1, ID.flower_bluebell);
  f.spawn("gnome", 0, L + 1, cd0 + 1);
  const bf = homeFrame(b, f.wx(0, cd1 + 1), f.wz(0, cd1 + 1), f.rot); // the back house: its front faces the arch, so it faces the way the arch does (towards the lane)
  const back = {...h.back, L};
  drawHome(bf, back);
}

/** Command. One cell of a courtyard wall at local (u, v): stone from the ground up to the wall top, placed only into air. */
function courtWall(f, u, v, L) {
  const x = f.wx(u, v), z = f.wz(u, v);
  if (!f.b.inside(x, z)) return;
  const g = f.b.groundAt(x, z);
  if (g > L + COURT_WALL) return; // the ground is already above the wall top: a hill edge
  f.fill(u, Math.min(g, L) + 1, v, u, L + COURT_WALL, v, ID.stone_wall, id => id === 0);
}

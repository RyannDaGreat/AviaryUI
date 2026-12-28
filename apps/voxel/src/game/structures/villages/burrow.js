/**
 * Burrow village: turf homes dug into rolling hills. Round-faced mounds with grass roofs, wooden fronts and little chimney pipes sit along a
 * winding lane that follows the contours, turned to face it. One big hall mound, a hearth ring where neighbours gather, kitchen gardens and
 * wood piles between. Nothing is flattened: each mound meets the hill as it finds it.
 */
import {hash3} from "../../noise.js";
import {planLane} from "./lanes.js";
import {cellSet} from "./grid.js";
import {lotsAlong} from "./lots.js";
import {itemSpec} from "./items.js";
import {vocabFor} from "./vocab.js";
import {lanePart, itemParts, walkersPart, finishPlan} from "./assemble.js";

/** Half size of the area a burrow village uses, and how far in the lane ends sit. */
const REACH = 31, LANE_INSET = 3;
/** Mound half widths with their weights (a few small, most middling), the hall's half width, and the depth beyond the half width. */
const MOUND_HW = [2, 3, 3, 4, 4], HALL_HW = 5, DEPTH_EXTRA = 2;
/** Most mounds, chance of a chimney pipe, of front flowers. */
const MAX_MOUNDS = 9, CHIMNEY_CHANCE = 0.55, FLOWER_CHANCE = 0.6;
/** Largest ground height range under a mound's body (the hill may fall away behind). */
const MAX_RANGE = 7;
/** Doors of the turf homes, and their facade and beam blocks. */
const DOORS = ["door_oak", "door_barn", "door_panel_oak"], FACADES = ["logwall_oak", "panelled_oak", "logwall_pine"];

/**
 * Query. Plans a burrow village.
 *
 * @param {object} site - assemble.makeSite result
 * @returns {object} plan record
 */
export function planBurrow(site) {
  const {cx, cz, rnd, survey, seed} = site, v = vocabFor("hamlet");
  const alongX = rnd() < 0.5, drift = () => Math.round((rnd() * 2 - 1) * 8);
  const a = alongX ? [cx - REACH + LANE_INSET, cz + drift()] : [cx + drift(), cz - REACH + LANE_INSET];
  const b = alongX ? [cx + REACH - LANE_INSET, cz + drift()] : [cx + drift(), cz + REACH - LANE_INSET];
  const laneSet = cellSet(), taken = [];
  const lane = planLane(survey, rnd, seed, a, b, {width: 2, sway: 9, waypoints: 3, into: laneSet, blocked: survey.wet});
  const rect = [cx - REACH - 2, cz - REACH - 2, cx + REACH + 2, cz + REACH + 2];
  const fits = r => r[0] >= cx - REACH && r[2] <= cx + REACH && r[1] >= cz - REACH && r[3] <= cz + REACH;
  const queue = ["burrow", "hearth", "burrow", "burrow", "garden", "burrow", "woodpile", "burrow", "burrow", "bench", "burrow"];
  let hall = true, count = 0;
  const size = t => {
    const kind = t === 0 ? queue[count++ % queue.length] : queue[(count - 1) % queue.length];
    if (kind === "burrow") { const hw = hall ? HALL_HW : Math.max(2, MOUND_HW[Math.floor(rnd() * MOUND_HW.length)] - t); return {kind, hw, d: hw + DEPTH_EXTRA + Math.floor(rnd() * 2)}; }
    return {kind, hw: kind === "hearth" ? 2 : 1, d: 3};
  };
  const spec = sz => {
    if (sz.kind !== "burrow") return {...itemSpec(sz.kind, rnd, v), gapAfter: 1};
    const isHall = hall && sz.hw === HALL_HW; hall = hall && !isHall;
    return {kind: "burrow", hw: sz.hw, d: sz.d, margins: {l: 0, r: 0, f: 0, b: 0}, pad: false, door: DOORS[Math.floor(rnd() * DOORS.length)], wall: FACADES[Math.floor(rnd() * FACADES.length)],
      beam: "oak_log", chimney: isHall || rnd() < CHIMNEY_CHANCE, flowers: rnd() < FLOWER_CHANCE, seed: Math.floor(rnd() * 4294967296), gapAfter: 2};
  };
  const items = lotsAlong({survey, rnd, cells: lane.cells, laneSet, taken, fits, size, spec, opt: {gap: 2, yard: [1, 3], maxRange: MAX_RANGE, max: MAX_MOUNDS + 5}});
  const parts = [lanePart(laneSet, {surface: "dirt", clear: 12}), ...itemParts(items), walkersPart(lane.cells, laneSet, 2)];
  return finishPlan(site, parts, {rect, houses: items.filter(h => h.kind === "burrow").length, radius: REACH, level: survey.h(cx, cz), layout: []});
}

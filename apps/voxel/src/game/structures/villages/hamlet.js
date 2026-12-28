/**
 * Scattered hamlet: farmsteads strung along one winding lane across open country. Each steading is a farmhouse, often a barn, a crop field
 * and a small thing (kitchen garden, wood pile, haystack), then a long gap of meadow before the next. Houses turn their fronts to the lane,
 * wherever it bends; the lane follows the ground; every house sits on its own small pad so the land keeps its shape.
 */
import {vocabFor} from "./vocab.js";
import {planLane} from "./lanes.js";
import {cellSet} from "./grid.js";
import {lotsAlong} from "./lots.js";
import {itemSpec, homeItem} from "./items.js";
import {lanePart, itemParts, walkersPart, finishPlan} from "./assemble.js";
import {atLeast, ERA_FACING} from "../../world/era.js";

/** Chance that a farmhouse of a hamlet of era 20 or later stands gable-end to the lane (lots.js `sideOn`): the farmsteads of a real hamlet turn every which way. */
const HAMLET_SIDE_ON = 0.35;

/** Half size of the area the hamlet may use (the plan rectangle stays inside a column cell of 112). */
const REACH = 31;
/** Lane ends sit this far in from the edge of the area. */
const LANE_INSET = 3;
/** The lane's sideways drift limit, and its waypoints. */
const SWAY = 8, WAYPOINTS = 3;
/** Cells of meadow between steadings (cursor advance after the last item of a steading). */
const STEADING_GAP = 7;
/** Chances in a steading: a barn, a field, one small thing. */
const BARN_CHANCE = 0.7, FIELD_CHANCE = 0.55;
/** Farmhouse half widths and depths. */
const HOUSE_HW = [2, 2, 3], HOUSE_D = [5, 6, 7, 8];

/**
 * Query. Plans a hamlet.
 *
 * @param {object} site - assemble.makeSite result
 * @returns {object} plan record (see assemble.finishPlan)
 */
export function planHamlet(site) {
  const {cx, cz, rnd, survey, seed} = site;
  const v = vocabFor(site.palette, {storeys: [[1, 4], [2, 2]], modes: [["plain", 3], ["jetty", 1]], chimney: 0.75, leanTo: 0.3, balcony: 0.15, stairs: 0.2, flowers: 0.6, spawnChance: 0.7});
  const alongX = rnd() < 0.5, drift = () => Math.round((rnd() * 2 - 1) * 6);
  const a = alongX ? [cx - REACH + LANE_INSET, cz + drift()] : [cx + drift(), cz - REACH + LANE_INSET];
  const b = alongX ? [cx + REACH - LANE_INSET, cz + drift()] : [cx + drift(), cz + REACH - LANE_INSET];
  const laneSet = cellSet(), taken = [];
  const lane = planLane(survey, rnd, seed, a, b, {width: 2, sway: SWAY, waypoints: WAYPOINTS, into: laneSet, blocked: survey.wet});
  const rect = [cx - REACH - 2, cz - REACH - 2, cx + REACH + 2, cz + REACH + 2];
  const fits = r => r[0] >= cx - REACH && r[2] <= cx + REACH && r[1] >= cz - REACH && r[3] <= cz + REACH;
  const queue = [];
  let wells = 1, benches = 1;
  /** Next item kind: a steading is a house, maybe a barn, maybe a field, a small thing, then the long gap. */
  const nextKind = () => {
    if (!queue.length) {
      queue.push("home");
      if (rnd() < BARN_CHANCE) queue.push("barn");
      if (rnd() < FIELD_CHANCE) queue.push("field");
      const small = ["garden", "woodpile", "haystack", ...(wells-- > 0 ? ["well"] : []), ...(benches-- > 0 ? ["bench"] : [])];
      queue.push(small[Math.floor(rnd() * small.length)]);
    }
    const kind = queue.shift();
    return {kind, last: queue.length === 0};
  };
  let current = null;
  const size = t => {
    if (t === 0) current = nextKind();
    const {kind, last} = current;
    if (kind === "home") return {kind, last, hw: HOUSE_HW[Math.floor(rnd() * HOUSE_HW.length)] - (t > 0 ? 1 : 0), d: HOUSE_D[Math.floor(rnd() * HOUSE_D.length)] - t};
    return {kind, last, ...(kind === "barn" ? {hw: 3, d: 9} : {hw: 1, d: 3})};
  };
  const spec = sz => {
    const item = sz.kind === "home" ? homeItem(rnd, sz, v) : itemSpec(sz.kind, rnd, v);
    item.gapAfter = sz.last ? STEADING_GAP : 1;
    return item;
  };
  const items = lotsAlong({survey, rnd, cells: lane.cells, laneSet, taken, fits, size, spec, opt: {gap: 1, yard: [1, 3], maxRange: 4, sideOn: atLeast(site.gen, ERA_FACING) ? HAMLET_SIDE_ON : 0, why: site.why}});
  const parts = [lanePart(laneSet, {surface: "dirt", clear: 9}), ...itemParts(items), walkersPart(lane.cells, laneSet, 2)];
  return finishPlan(site, parts, {rect, houses: items.filter(h => h.kind === "home").length, radius: REACH, level: survey.h(cx, cz), layout: []});
}

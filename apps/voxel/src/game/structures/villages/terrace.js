/**
 * Hillside terrace village: the slope is cut into level steps that follow its contours, held by stone faces. Small houses sit on the steps
 * along a stair lane that climbs the hill, the lower steps are flooded paddy fields (water held by earth bunds) or planted ones, and a
 * lantern stands at the top of the stairs. The land keeps its shape: nothing is flattened, the steps are the hill's own heights rounded.
 */
import {ID} from "../../blocks.js";
import {hash3} from "../../noise.js";
import {median, growRect} from "../kit.js";
import {vocabFor} from "./vocab.js";
import {planLane} from "./lanes.js";
import {cellSet} from "./grid.js";
import {lotsAlong, lotOf, MIN_HOME_DEPTH} from "./lots.js";
import {itemSpec, homeItem} from "./items.js";
import {lanePart, itemParts, walkersPart, finishPlan} from "./assemble.js";
import {groundTo, pickWeighted} from "./pads.js";

/** Radius of the terraced disc, and the half size of the plan rectangle (blend zone included). */
const RV = 27, HALF = 31;
/** Smoothing of the survey before it is cut into steps (half size of the box), and the range of step heights. */
const SMOOTH = 2, STEP_MIN = 2, STEP_MAX = 4;
/** Slope (blocks of height per block of run) that maps to a step height: step = slope * STEP_PER_SLOPE. */
const STEP_PER_SLOPE = 7;
/** Salt of the terrace hashes. */
const SALT = 7401;
/** A riser shorter than this shows as plain earth; at this height and above it becomes a stone face. */
const WALL_FROM = 2;
/** Wall block weights of the stone faces. */
const WALL_BLOCKS = [[ID.stone_brick, 4], [ID.rubble_brick, 3], [ID.mossy_brick, 2], [ID.cobble, 1]];
/** Paddy kinds by hash: flooded, flooded with lily pads, planted. */
const PADDY_KINDS = 3, LILY_CHANCE = 0.1;
/** Cells (a square this wide) that share one paddy kind, so a plot looks like one field. */
const PLOT_CELLS = 6;
/** Most house lots on the stair lane. */
const MAX_HOUSES = 9;
/** Clear air above a terrace cell (trees, tall plants). */
const CLEAR = 16;

/** Share of unused terrace cells that are planted in rows (by plot), and the crop blocks. */
const PLANTED_PLOT_SHARE = 0.45, ROW_CROPS = [ID.sprout_a, ID.sprout_b, ID.flower_sunpoppy];

/**
 * Command. A dry terrace cell: plots (PLOT_CELLS wide, chosen by hash) are planted in rows along x, every other row, one crop per plot.
 *
 * @param {object} b - column builder
 * @param {number} x @param {number} z - cell
 * @param {number} t - ground height of the cell
 */
function dryCrops(b, x, z, t) {
  const plot = hash3(b.ctx.gen.seed, Math.floor(x / PLOT_CELLS), Math.floor(z / PLOT_CELLS), SALT + 1);
  if (plot / 4294967296 >= PLANTED_PLOT_SHARE || z % 2) return;
  if (b.get(x, t + 1, z) === 0) b.set(x, t + 1, z, ROW_CROPS[plot % ROW_CROPS.length]);
}

/**
 * Query. Plans a terrace village.
 *
 * @param {object} site - assemble.makeSite result
 * @returns {object} plan record
 */
export function planTerrace(site) {
  const {cx, cz, rnd, survey, seed} = site;
  const side = 2 * RV + 1, at = (x, z) => (z - cz + RV) * side + (x - cx + RV), inDisc = (x, z) => Math.hypot(x - cx, z - cz) <= RV;
  const hs = new Int16Array(side * side);
  for (let z = cz - RV; z <= cz + RV; z++) for (let x = cx - RV; x <= cx + RV; x++) hs[at(x, z)] = survey.mean(x, z, SMOOTH);
  const base = hs[at(cx, cz)], range = Math.max(...hs) - Math.min(...hs.filter(v => v > 0));
  const step = Math.max(STEP_MIN, Math.min(STEP_MAX, Math.round(range / (2 * RV) * STEP_PER_SLOPE)));
  const T = new Int16Array(side * side);
  for (let i = 0; i < T.length; i++) T[i] = base + step * Math.round((hs[i] - base) / step);
  const T0 = (x, z) => T[at(x, z)];
  // the stair lane runs from the foot of the hill to the top, bending sideways as it goes
  const gx = hs[at(cx + 12, cz)] - hs[at(cx - 12, cz)], gz = hs[at(cx, cz + 12)] - hs[at(cx, cz - 12)], gl = Math.hypot(gx, gz);
  const dir = gl < 2 ? [Math.cos(rnd() * 6.283), Math.sin(rnd() * 6.283)] : [gx / gl, gz / gl], span = RV - 4;
  const a = [Math.round(cx - dir[0] * span), Math.round(cz - dir[1] * span)], b = [Math.round(cx + dir[0] * span), Math.round(cz + dir[1] * span)];
  const laneSet = cellSet(), taken = [];
  const lane = planLane(survey, rnd, seed, a, b, {width: 2, sway: 7, waypoints: 3, into: laneSet, blocked: (x, z) => !inDisc(x, z) || survey.wet(x, z)});
  const v = vocabFor("highland", {walls: [["cobble", "logwall_pine"], ["cobble", "halftimber_cream"], ["flagstone", "panelled_pine"], ["stone_brick", "logwall_pine"]], roofs: [[{kind: "gable", family: "slate_tile"}, 3], [{kind: "gable", family: "thatch"}, 2]],
    storeys: [[1, 3], [2, 3], [3, 1]], modes: [["plain", 3], ["jetty", 1], ["stacked", 1]], chimney: 0.6, balcony: 0.3, stairs: 0.2, leanTo: 0.05, flowers: 0.7, spawnChance: 0.6});
  const fits = r => [[r[0], r[1]], [r[2], r[1]], [r[0], r[3]], [r[2], r[3]]].every(([x, z]) => Math.hypot(x - cx, z - cz) <= RV - 1);
  let kinds = 0;
  const size = t => ({kind: "home", hw: Math.max(1, 1 + Math.floor(rnd() * 2) + (rnd() < 0.15 ? 1 : 0) - (t > 0 ? 1 : 0)), d: Math.max(MIN_HOME_DEPTH, 4 + Math.floor(rnd() * 3) - t)});
  const spec = sz => homeItem(rnd, sz, v);
  const items = lotsAlong({survey, rnd, cells: lane.cells, laneSet, taken, fits, size, spec, opt: {gap: 1, yard: [1, 3], maxRange: step * 2, max: MAX_HOUSES, levelOf: (body, front) => T0(front[0], front[1])}});
  // small things between the houses
  const smalls = lotsAlong({survey, rnd, cells: lane.cells, laneSet, taken, fits, size: () => ({kind: ["garden", "woodpile", "bench"][kinds++ % 3], hw: 1, d: 3}), spec: sz => itemSpec(sz.kind, rnd, v),
    opt: {gap: 1, yard: [1, 2], maxRange: step * 2, max: 4, start: 4, levelOf: (body, front) => T0(front[0], front[1])}});
  items.push(...smalls);
  // the target heights: the steps, then the lane (a ramp through them) and the house pads
  const used = new Uint8Array(side * side), setT = (x, z, y) => { if (inDisc(x, z)) { T[at(x, z)] = y; used[at(x, z)] = 1; } };
  for (const [x, z, c] of laneSet.cells()) setT(x, z, c.y);
  for (const h of items) { const r = lotOf(h, 0); for (let z = r[1]; z <= r[3]; z++) for (let x = r[0]; x <= r[2]; x++) setT(x, z, h.L); }
  const houseLevel = items.length ? median(items.map(h => h.L)) : base;
  // paddies: steps below the houses that no lot or lane touches
  const near = (x, z, f) => { for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (inDisc(x + dx, z + dz) && f(x + dx, z + dz)) return true; return false; };
  const paddyCell = (x, z) => inDisc(x, z) && !used[at(x, z)] && T[at(x, z)] <= houseLevel && !survey.wet(x, z);
  const paddy = new Uint8Array(side * side);
  for (let z = cz - RV; z <= cz + RV; z++) for (let x = cx - RV; x <= cx + RV; x++) {
    const t = T[at(x, z)];
    if (paddyCell(x, z) && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => paddyCell(x + dx, z + dz) && T[at(x + dx, z + dz)] === t) && !near(x, z, (px, pz) => used[at(px, pz)])) paddy[at(x, z)] = 1;
  }
  const naturalOutside = (x, z) => (inDisc(x, z) ? T[at(x, z)] : survey.h(x, z));
  const wallBlock = (x, z, y) => pickWeighted(WALL_BLOCKS, hash3(seed, x, y, z));
  const rect = [cx - HALF, cz - HALF, cx + HALF, cz + HALF];
  const ground = {rect, draw: b => {
    for (let z = Math.max(b.z0, cz - RV); z <= Math.min(b.z1, cz + RV); z++) for (let x = Math.max(b.x0, cx - RV); x <= Math.min(b.x1, cx + RV); x++) {
      if (!inDisc(x, z) || laneSet.has(x, z)) continue; // lane cells are drawn by the lane part
      const t = T[at(x, z)];
      const kind = paddy[at(x, z)] ? hash3(seed, Math.floor(x / PLOT_CELLS), Math.floor(z / PLOT_CELLS), SALT) % PADDY_KINDS : -1;
      if (kind < 0) { groundTo(b, x, z, t, {clear: CLEAR}); dryCrops(b, x, z, t); }
      else if (kind === 2) { groundTo(b, x, z, t - 1, {top: ID.mud, clear: CLEAR}); b.set(x, t, z, hash3(seed, x, 0, z) & 1 ? ID.sprout_a : ID.sprout_b); }
      else { groundTo(b, x, z, t - 2, {top: ID.mud, clear: CLEAR}); b.set(x, t - 1, z, ID.water_8); if (kind === 1 && (hash3(seed, x, 1, z) & 255) / 256 < LILY_CHANCE * 3) b.set(x, t, z, ID.lily_pad); }
      const low = Math.min(...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => naturalOutside(x + dx, z + dz)));
      if (t - low >= WALL_FROM && kind < 0) for (let y = low + 1; y < t; y++) b.set(x, y, z, wallBlock(x, z, y));
    }
  }};
  const top = lane.cells[lane.cells.length - 1], topY = laneSet.get(top[0], top[1]).y;
  const lantern = {rect: growRect([top[0], top[1], top[0], top[1]], 2), draw: b => {
    const x = top[0] + 2, z = top[1];
    groundTo(b, x, z, topY, {top: ID.flagstone, clear: 6});
    b.fill(x, topY + 1, z, x, topY + 2, z, ID.stone_wall); b.set(x, topY + 3, z, ID.lantern);
    b.set(x + 1, topY + 1, z, ID.bench_oak);
  }};
  const parts = [ground, lanePart(laneSet, {surface: "gravel", stairFamily: "stone_brick", clear: CLEAR}), ...itemParts(items), lantern, walkersPart(lane.cells, laneSet, 2)];
  return finishPlan(site, parts, {rect, houses: items.filter(h => h.kind === "home").length, radius: HALF, level: base, layout: [], step});
}
